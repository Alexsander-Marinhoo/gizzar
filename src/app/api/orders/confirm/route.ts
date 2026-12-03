import { formatOrderNumber } from "@/lib/admin-store";
import { getMercadoPagoPayment, isMercadoPagoConfigured } from "@/lib/mercadopago";
import {
  serverApproveOrderAndDeductStock,
  serverGetOrderById,
} from "@/lib/supabase-server";

type ConfirmBody = {
  orderId?: string;
  paymentId?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as ConfirmBody;
    let orderId = body.orderId?.trim() || "";
    const paymentId = body.paymentId?.trim() || "";

    let mpStatus: string | undefined;

    if (paymentId && isMercadoPagoConfigured()) {
      const payment = await getMercadoPagoPayment(paymentId);
      if (payment) {
        mpStatus = payment.status;
        if (!orderId && payment.externalReference) {
          orderId = payment.externalReference;
        }

        if (orderId && payment.status === "approved") {
          const paymentMethod: "pix" | "credit_card" =
            payment.paymentMethodId === "pix" ||
            payment.paymentTypeId === "bank_transfer"
              ? "pix"
              : "credit_card";

          const updated = await serverApproveOrderAndDeductStock(
            orderId,
            paymentMethod,
            {
              installments: payment.installments,
              last4: payment.lastFourDigits,
              mpPaymentId: payment.id,
              mpStatus: payment.status,
            }
          );

          if (updated) {
            return Response.json({
              orderCode: formatOrderNumber(updated.id),
              status: updated.status,
              mpStatus,
              paymentMethod: updated.paymentMethod,
              installments: updated.paymentDetails?.installments,
              total: updated.total,
              shippingMethod: updated.shippingMethod,
              customerName: updated.customer.name,
              addressSummary: `${updated.shippingAddress.street}, ${updated.shippingAddress.number} — ${updated.shippingAddress.city}/${updated.shippingAddress.state} (CEP ${updated.shippingAddress.cep})`,
              items: updated.items.map((i) => ({
                name: i.name,
                quantity: i.quantity,
                color: i.color,
                price: i.price,
              })),
            });
          }
        }
      }
    }

    if (!orderId) {
      return Response.json({ found: false }, { status: 404 });
    }

    const existing = await serverGetOrderById(orderId);
    if (!existing) {
      return Response.json({ found: false }, { status: 404 });
    }

    return Response.json({
      orderCode: formatOrderNumber(existing.id),
      status: existing.status,
      mpStatus: mpStatus || existing.status,
      paymentMethod: existing.paymentMethod,
      installments: existing.paymentDetails?.installments,
      total: existing.total,
      shippingMethod: existing.shippingMethod,
      customerName: existing.customer.name,
      addressSummary: `${existing.shippingAddress.street}, ${existing.shippingAddress.number} — ${existing.shippingAddress.city}/${existing.shippingAddress.state} (CEP ${existing.shippingAddress.cep})`,
      items: existing.items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        color: i.color,
        price: i.price,
      })),
    });
  } catch (err) {
    console.error("[orders/confirm]", err);
    return Response.json({ error: "Erro ao consultar pedido." }, { status: 500 });
  }
}
