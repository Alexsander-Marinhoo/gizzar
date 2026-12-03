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

import { getMercadoPagoPayment } from "@/lib/mercadopago";
import { serverApproveOrderAndDeductStock } from "@/lib/supabase-server";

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
