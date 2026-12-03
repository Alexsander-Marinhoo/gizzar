/**
 * ============================================================
 *  INTEGRAÇÃO MERCADO PAGO — Checkout Pro (Pix e Cartão)
 *
 *  Fluxo:
 *   1. O navegador envia a sacola, dados da cliente e CEP para /api/checkout.
 *   2. O servidor recalcula preços e frete no Supabase/Correios, grava o
 *      pedido pendente e cria uma Preferência no Mercado Pago Checkout Pro.
 *   3. A cliente paga no ambiente seguro do Mercado Pago (Pix com aprovação
 *      imediata ou Cartão de Crédito em até 6x).
 *   4. Após o pagamento, volta automaticamente para /pedido/sucesso e o
 *      Mercado Pago notifica /api/webhooks/mercadopago, aprovando o pedido
 *      e baixando o estoque no Supabase.
 * ============================================================
 */

import { siteConfig } from "@/config/site";
import { onlyDigits } from "@/lib/format";

const MP_API_BASE = "https://api.mercadopago.com";

export type MercadoPagoCheckoutItem = {
  id: string;
  name: string;
  shortDescription?: string;
  color?: string;
  image?: string;
  quantity: number;
  price: number;
};

export type MercadoPagoPreferenceInput = {
  orderId: string;
  orderCode: string;
  items: MercadoPagoCheckoutItem[];
  shippingCost: number;
  shippingName: string;
  returnOrigin: string;
  webhookOrigin: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    cpf?: string;
  };
  address: {
    cep: string;
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string;
  };
};

export type MercadoPagoPaymentInfo = {
  id: string;
  status: string;
  statusDetail: string;
  externalReference: string | null;
  paymentTypeId: string;
  paymentMethodId: string;
  installments: number;
  lastFourDigits?: string;
  transactionAmount: number;
};

export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim());
}

function getAccessToken(): string {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurado.");
  }
  return token;
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] || "Cliente";
  const lastName = parts.length > 1 ? parts.slice(1).join(" ") : "GIZZAR";
  return { firstName, lastName };
}

function parseBrPhone(phone: string): { area_code: string; number: string } | undefined {
  const digits = onlyDigits(phone).replace(/^55/, "");
  if (digits.length < 10) return undefined;
  return {
    area_code: digits.slice(0, 2),
    number: digits.slice(2),
  };
}

export async function createMercadoPagoPreference(
  input: MercadoPagoPreferenceInput
): Promise<{ url: string; preferenceId: string }> {
  const token = getAccessToken();
  const { firstName, lastName } = splitFullName(input.customer.name);
  const phoneObj = parseBrPhone(input.customer.phone);
  const cpfDigits = onlyDigits(input.customer.cpf ?? "");
  const cepDigits = onlyDigits(input.address.cep);

  const mpItems = input.items.map((item) => {
    const title = item.color
      ? `${item.name} — Cor: ${item.color}`
      : item.name;
    const pictureUrl =
      item.image && item.image.startsWith("https://")
        ? item.image
        : item.image
        ? `${input.webhookOrigin}${item.image.startsWith("/") ? "" : "/"}${item.image}`
        : undefined;

    return {
      id: item.id,
      title,
      description: (item.shortDescription || title).slice(0, 250),
      picture_url: pictureUrl,
      category_id: "fashion",
      quantity: item.quantity,
      currency_id: "BRL",
      unit_price: Number(item.price.toFixed(2)),
    };
  });

  // Inclui o frete como item explícito caso positivo, evitando qualquer conflito com Mercado Envios (me2) em contas de vendedor ML
  if (input.shippingCost > 0) {
    mpItems.push({
      id: "frete-correios",
      title: `Frete (${input.shippingName})`,
      description: `Entrega Correios para CEP ${cepDigits}`,
      picture_url: undefined,
      category_id: "services",
      quantity: 1,
      currency_id: "BRL",
      unit_price: Number(input.shippingCost.toFixed(2)),
    });
  }

  const isHttpsReturn = input.returnOrigin.startsWith("https://");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const payload: Record<string, unknown> = {
    external_reference: input.orderId,
    statement_descriptor: "GIZZAR",
    items: mpItems,
    payer: {
      name: firstName,
      surname: lastName,
      email: input.customer.email.trim(),
      ...(phoneObj ? { phone: phoneObj } : {}),
      ...(cpfDigits.length === 11
        ? { identification: { type: "CPF", number: cpfDigits } }
        : {}),
      address: {
        zip_code: cepDigits,
        street_name: input.address.street || "Endereço",
        street_number: input.address.number || "S/N",
      },
    },
    payment_methods: {
      excluded_payment_types: [{ id: "ticket" }],
      installments: siteConfig.payment.maxInstallments,
    },
    back_urls: {
      success: `${input.returnOrigin}/pedido/sucesso?order_id=${input.orderId}&order_nsu=${input.orderCode}`,
      pending: `${input.returnOrigin}/pedido/sucesso?order_id=${input.orderId}&order_nsu=${input.orderCode}&mp_state=pending`,
      failure: `${input.returnOrigin}/checkout?mp_error=cancelled`,
    },
    ...(isHttpsReturn ? { auto_return: "approved" } : {}),
    notification_url: `${input.webhookOrigin}/api/webhooks/mercadopago`,
    expires: true,
    expiration_date_to: expiresAt,
    metadata: {
      order_id: input.orderId,
      order_code: input.orderCode,
    },
  };

  const res = await fetch(`${MP_API_BASE}/checkout/preferences`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": `pref-${input.orderId}`,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("[MercadoPago] Erro ao criar preferência:", res.status, data);
    throw new Error("Não foi possível iniciar o pagamento no Mercado Pago. Tente novamente.");
  }

  const checkoutUrl: string | undefined = data.init_point;
  if (!checkoutUrl || !data.id) {
    console.error("[MercadoPago] Resposta sem init_point:", data);
    throw new Error("Resposta inesperada do Mercado Pago.");
  }

  return {
    url: checkoutUrl,
    preferenceId: String(data.id),
  };
}

/**
 * Consulta diretamente a API oficial do Mercado Pago (`GET /v1/payments/{id}`)
 * para validar se um pagamento foi realmente aprovado.
 */
export async function getMercadoPagoPayment(
  paymentId: string
): Promise<MercadoPagoPaymentInfo | null> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token || !paymentId) return null;

  try {
    const res = await fetch(
      `${MP_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      console.warn("[MercadoPago] Falha ao consultar pagamento:", paymentId, res.status);
      return null;
    }

    const data = await res.json();
    return {
      id: String(data.id),
      status: String(data.status || ""),
      statusDetail: String(data.status_detail || ""),
      externalReference: data.external_reference
        ? String(data.external_reference)
        : null,
      paymentTypeId: String(data.payment_type_id || ""),
      paymentMethodId: String(data.payment_method_id || ""),
      installments: Number(data.installments || 1),
      lastFourDigits: data.card?.last_four_digits
        ? String(data.card.last_four_digits)
        : undefined,
      transactionAmount: Number(data.transaction_amount || 0),
    };
  } catch (err) {
    console.error("[MercadoPago] Erro de rede ao consultar pagamento:", err);
    return null;
  }
}
