/**
 * ============================================================
 *  SUPABASE SERVER SERVICE — Operações Autenticadas no Servidor
 *
 *  Usado exclusivamente pelas rotas de API do Next.js (/api/checkout,
 *  /api/webhooks/mercadopago e /api/orders/confirm) para criar pedidos,
 *  confirmar pagamentos e dar baixa atômica no estoque respeitando
 *  100% as políticas de RLS (`TO authenticated`).
 * ============================================================
 */

import type { AdminOrder, OrderStatus } from "@/lib/admin-store";
import { SUPABASE_ANON_KEY, SUPABASE_URL, ensureUuid } from "@/lib/supabase";

const REST_URL = `${SUPABASE_URL}/rest/v1`;
const AUTH_URL = `${SUPABASE_URL}/auth/v1`;

let cachedServerJwt: { token: string; expiresAt: number } | null = null;

async function getServerAuthToken(): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedServerJwt && cachedServerJwt.expiresAt - nowSec > 120) {
    return cachedServerJwt.token;
  }

  const email = process.env.SUPABASE_SERVICE_EMAIL?.trim();
  const password = process.env.SUPABASE_SERVICE_PASSWORD?.trim();

  if (!email || !password) {
    throw new Error(
      "SUPABASE_SERVICE_EMAIL / SUPABASE_SERVICE_PASSWORD não configuradas nas variáveis de ambiente do servidor."
    );
  }

  const res = await fetch(`${AUTH_URL}/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("[SupabaseServer] Erro ao autenticar conta de serviço:", errText);
    throw new Error("Erro interno de autenticação com o banco de dados.");
  }

  const data = (await res.json()) as {
    access_token: string;
    expires_in?: number;
    expires_at?: number;
  };

  cachedServerJwt = {
    token: data.access_token,
    expiresAt: data.expires_at || nowSec + (data.expires_in || 3600),
  };

  return cachedServerJwt.token;
}

async function serverHeaders(extra?: Record<string, string>) {
  const jwt = await getServerAuthToken();
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${jwt}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

export interface ServerOrderDetails extends AdminOrder {
  stockDeducted?: boolean;
}

interface DbOrderServerRow {
  id: string;
  date: string;
  status: OrderStatus;
  customer: AdminOrder["customer"];
  shipping_address: AdminOrder["shippingAddress"];
  shipping_method: string;
  shipping_cost: number | string;
  tracking_code?: string | null;
  items: AdminOrder["items"];
  payment_method: "pix" | "credit_card";
  payment_details?: Record<string, unknown> | null;
  subtotal: number | string;
  total: number | string;
  notes?: string | null;
  stock_deducted?: boolean;
}

function mapRow(row: DbOrderServerRow): ServerOrderDetails {
  return {
    id: row.id,
    date: row.date,
    status: row.status,
    customer: row.customer,
    shippingAddress: row.shipping_address,
    shippingMethod: row.shipping_method,
    shippingCost: Number(row.shipping_cost),
    trackingCode: row.tracking_code ?? undefined,
    items: Array.isArray(row.items) ? row.items : [],
    paymentMethod: row.payment_method,
    paymentDetails: (row.payment_details as AdminOrder["paymentDetails"]) ?? undefined,
    subtotal: Number(row.subtotal),
    total: Number(row.total),
    notes: row.notes ?? undefined,
    stockDeducted: Boolean(row.stock_deducted),
  };
}

export async function serverCreateOrder(
  order: AdminOrder,
  extraPaymentDetails?: Record<string, unknown>,
  deductStockImmediately = false
): Promise<ServerOrderDetails> {
  const headers = await serverHeaders({
    Prefer: "resolution=merge-duplicates,return=representation",
  });

  const payload = {
    id: ensureUuid(order.id),
    date: order.date,
    status: order.status,
    customer: order.customer,
    shipping_address: order.shippingAddress,
    shipping_method: order.shippingMethod,
    shipping_cost: order.shippingCost,
    tracking_code: order.trackingCode ?? null,
    items: order.items,
    payment_method: order.paymentMethod,
    payment_details: {
      ...(order.paymentDetails ?? {}),
      ...(extraPaymentDetails ?? {}),
    },
    subtotal: order.subtotal,
    total: order.total,
    notes: order.notes ?? null,
    stock_deducted: deductStockImmediately,
    updated_at: new Date().toISOString(),
  };

  const res = await fetch(`${REST_URL}/orders?on_conflict=id`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  if (!res.ok) {
    console.error("[SupabaseServer] Erro ao criar pedido:", await res.text());
    throw new Error("Não foi possível registrar o pedido no banco de dados.");
  }

  const rows = (await res.json()) as DbOrderServerRow[];
  const created = rows[0] ? mapRow(rows[0]) : { ...order, stockDeducted: deductStockImmediately };

  if (deductStockImmediately) {
    await deductItemsStock(created.items);
  }

  return created;
}

export async function serverGetOrderById(
  orderId: string
): Promise<ServerOrderDetails | null> {
  try {
    const headers = await serverHeaders();
    const res = await fetch(
      `${REST_URL}/orders?id=eq.${encodeURIComponent(orderId)}&select=*&limit=1`,
      {
        method: "GET",
        headers,
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as DbOrderServerRow[];
    return rows[0] ? mapRow(rows[0]) : null;
  } catch {
    return null;
  }
}

/**
 * Busca todos os pedidos pertencentes exatamente ao par (E-mail + CPF) informado pela cliente.
 */
export async function serverLookupCustomerOrders(
  email: string,
  cpfDigits: string
): Promise<ServerOrderDetails[]> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanCpf = cpfDigits.replace(/\D/g, "");
  if (!cleanEmail || cleanCpf.length !== 11) return [];

  const headers = await serverHeaders();
  const res = await fetch(
    `${REST_URL}/orders?customer->>email=ilike.${encodeURIComponent(
      cleanEmail
    )}&select=*&order=date.desc&limit=100`,
    {
      method: "GET",
      headers,
      cache: "no-store",
    }
  );

  if (!res.ok) {
    throw new Error("Não foi possível consultar os pedidos no momento.");
  }

  const rows = (await res.json()) as DbOrderServerRow[];
  return rows
    .map(mapRow)
    .filter((order) => {
      const orderEmail = (order.customer?.email || "").trim().toLowerCase();
      const orderCpf = (order.customer?.cpf || "").replace(/\D/g, "");
      return orderEmail === cleanEmail && orderCpf === cleanCpf;
    });
}

async function adjustItemsStock(
  items: AdminOrder["items"],
  direction: "deduct" | "restore"
): Promise<void> {
  const headers = await serverHeaders();

  for (const item of items) {
    try {
      const prodRes = await fetch(
        `${REST_URL}/products?id=eq.${encodeURIComponent(item.id)}&select=id,stock&limit=1`,
        {
          method: "GET",
          headers,
          cache: "no-store",
        }
      );
      if (!prodRes.ok) continue;
      const prodRows = (await prodRes.json()) as Array<{ id: string; stock: number }>;
      if (!prodRows[0]) continue;

      const currentStock = Number(prodRows[0].stock ?? 0);
      const nextStock =
        direction === "deduct"
          ? Math.max(0, currentStock - item.quantity)
          : currentStock + item.quantity;

      await fetch(`${REST_URL}/products?id=eq.${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          stock: nextStock,
          updated_at: new Date().toISOString(),
        }),
        cache: "no-store",
      });
    } catch (err) {
      console.error(
        `[SupabaseServer] Erro ao ${direction === "deduct" ? "baixar" : "estornar"} estoque do item:`,
        item.id,
        err
      );
    }
  }
}

async function deductItemsStock(items: AdminOrder["items"]): Promise<void> {
  return adjustItemsStock(items, "deduct");
}

async function restoreItemsStock(items: AdminOrder["items"]): Promise<void> {
  return adjustItemsStock(items, "restore");
}

/**
 * Marca o pedido como "paid" e desconta o estoque de forma ATÔMICA
 * (`stock_deducted=eq.false` -> `true`), garantindo que mesmo se o Webhook
 * e o retorno da página de sucesso rodarem ao mesmo tempo, o estoque só seja
 * descontado uma única vez.
 */
export async function serverApproveOrderAndDeductStock(
  orderId: string,
  paymentMethod: "pix" | "credit_card",
  paymentDetails: {
    installments?: number;
    last4?: string;
    mpPaymentId?: string;
    mpStatus?: string;
  }
): Promise<ServerOrderDetails | null> {
  const headers = await serverHeaders({
    Prefer: "return=representation",
  });

  // Tentativa atômica: só atualiza se stock_deducted ainda for false
  const atomicRes = await fetch(
    `${REST_URL}/orders?id=eq.${encodeURIComponent(orderId)}&stock_deducted=eq.false`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        status: "paid",
        payment_method: paymentMethod,
        payment_details: paymentDetails,
        stock_deducted: true,
        updated_at: new Date().toISOString(),
      }),
      cache: "no-store",
    }
  );

  if (atomicRes.ok) {
    const updatedRows = (await atomicRes.json()) as DbOrderServerRow[];
    if (updatedRows.length > 0) {
      const approvedOrder = mapRow(updatedRows[0]);
      await deductItemsStock(approvedOrder.items);
      return approvedOrder;
    }
  }

  // Caso já tenha sido aprovado anteriormente, apenas retorna o pedido atualizado
  return serverGetOrderById(orderId);
}

/**
 * Cancela o pedido quando estornado/cancelado no Mercado Pago e estorna
 * atomicamente o estoque se já tiver sido descontado (`stock_deducted=eq.true`).
 */
export async function serverCancelOrderAndRestoreStock(
  orderId: string,
  mpStatus?: string
): Promise<ServerOrderDetails | null> {
  const headers = await serverHeaders({
    Prefer: "return=representation",
  });

  const existing = await serverGetOrderById(orderId);
  const nextDetails = {
    ...(existing?.paymentDetails ?? {}),
    ...(mpStatus ? { mpStatus } : {}),
  };

  // 1. Tentativa atômica para pedidos que já tiveram baixa de estoque
  const restoreRes = await fetch(
    `${REST_URL}/orders?id=eq.${encodeURIComponent(orderId)}&stock_deducted=eq.true`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        status: "cancelled",
        payment_details: nextDetails,
        stock_deducted: false,
        updated_at: new Date().toISOString(),
      }),
      cache: "no-store",
    }
  );

  if (restoreRes.ok) {
    const updatedRows = (await restoreRes.json()) as DbOrderServerRow[];
    if (updatedRows.length > 0) {
      const cancelledOrder = mapRow(updatedRows[0]);
      await restoreItemsStock(cancelledOrder.items);
      return cancelledOrder;
    }
  }

  // 2. Caso o estoque ainda não tenha sido baixado (ex.: cancelado enquanto pending)
  const cancelRes = await fetch(
    `${REST_URL}/orders?id=eq.${encodeURIComponent(orderId)}&status=neq.cancelled`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        status: "cancelled",
        payment_details: nextDetails,
        updated_at: new Date().toISOString(),
      }),
      cache: "no-store",
    }
  );

  if (cancelRes.ok) {
    const updatedRows = (await cancelRes.json()) as DbOrderServerRow[];
    if (updatedRows.length > 0) {
      return mapRow(updatedRows[0]);
    }
  }

  return serverGetOrderById(orderId);
}
