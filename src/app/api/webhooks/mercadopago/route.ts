/**
 * ============================================================
 *  WEBHOOK MERCADO PAGO — Confirmação Automática de Pagamentos
 *
 *  Suporta tanto Webhooks v2 (JSON `type: "payment"`, `data.id`)
 *  quanto notificações IPN (`?topic=payment&id=...`).
 *  Consulta a API oficial do Mercado Pago (`GET /v1/payments/{id}`)
 *  antes de aprovar o pedido e baixar o estoque no Supabase.
 * ============================================================
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { getMercadoPagoPayment } from "@/lib/mercadopago";
import {
  serverApproveOrderAndDeductStock,
  serverCancelOrderAndRestoreStock,
} from "@/lib/supabase-server";

function extractPaymentId(
  request: Request,
  body: Record<string, unknown> | null
): string | null {
  const url = new URL(request.url);
  const queryTopic = url.searchParams.get("topic") || url.searchParams.get("type");
  const queryDataId = url.searchParams.get("data.id") || url.searchParams.get("id");

  if (body) {
    const type = String(body.type || body.topic || "");
    const action = String(body.action || "");
    const dataObj = body.data as { id?: string | number } | undefined;

    if ((type === "payment" || action.startsWith("payment.")) && dataObj?.id) {
      return String(dataObj.id);
    }
  }

  if (queryTopic === "payment" && queryDataId) {
    return queryDataId;
  }

  return null;
}

function verifyMercadoPagoSignature(
  request: Request,
  paymentId: string
): boolean {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
  if (!secret) return true;

  const signatureHeader = request.headers.get("x-signature");
  const requestId = request.headers.get("x-request-id");
  if (!signatureHeader || !requestId) return false;

  let ts = "";
  let v1 = "";
  for (const part of signatureHeader.split(",")) {
    const [rawKey, ...rest] = part.trim().split("=");
    const key = rawKey?.trim();
    const val = rest.join("=").trim();
    if (key === "ts") ts = val;
    if (key === "v1") v1 = val;
  }

  if (!ts || !v1) return false;

  const url = new URL(request.url);
  const dataId = url.searchParams.get("data.id") || paymentId;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(v1.toLowerCase(), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;

  return timingSafeEqual(expectedBuf, actualBuf);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    const paymentId = extractPaymentId(request, body);

    if (!paymentId) {
      return Response.json({ received: true, ignored: true });
    }

    if (!verifyMercadoPagoSignature(request, paymentId)) {
      console.warn("[webhook:mercadopago] Assinatura x-signature inválida.");
      return Response.json({ error: "Assinatura inválida." }, { status: 401 });
    }

    const payment = await getMercadoPagoPayment(paymentId);
    if (!payment || !payment.externalReference) {
      return Response.json({ received: true, found: false });
    }

    if (payment.status === "approved") {
      const paymentMethod: "pix" | "credit_card" =
        payment.paymentMethodId === "pix" ||
        payment.paymentTypeId === "bank_transfer"
          ? "pix"
          : "credit_card";

      await serverApproveOrderAndDeductStock(
        payment.externalReference,
        paymentMethod,
        {
          installments: payment.installments,
          last4: payment.lastFourDigits,
          mpPaymentId: payment.id,
          mpStatus: payment.status,
        }
      );
    } else if (
      payment.status === "refunded" ||
      payment.status === "charged_back" ||
      payment.status === "cancelled"
    ) {
      await serverCancelOrderAndRestoreStock(
        payment.externalReference,
        payment.status
      );
    }

    return Response.json({
      received: true,
      paymentId: payment.id,
      status: payment.status,
    });
  } catch (err) {
    console.error("[webhook:mercadopago]", err);
    return Response.json({ received: true }, { status: 200 });
  }
}

export async function GET() {
  return Response.json({ ok: true, provider: "mercadopago" });
}
