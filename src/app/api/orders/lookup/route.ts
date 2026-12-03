import { formatOrderNumber } from "@/lib/admin-store";
import { onlyDigits } from "@/lib/format";
import { serverLookupCustomerOrders } from "@/lib/supabase-server";

type LookupBody = {
  email?: string;
  cpf?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as LookupBody;
    const email = (body.email || "").trim().toLowerCase();
    const cpfDigits = onlyDigits(body.cpf || "");

    if (!email || !email.includes("@")) {
      return Response.json(
        { error: "Informe o e-mail utilizado na compra." },
        { status: 400 }
      );
    }

    if (cpfDigits.length !== 11) {
      return Response.json(
        { error: "Informe os 11 números do CPF utilizado na compra." },
        { status: 400 }
      );
    }

    const matchedOrders = await serverLookupCustomerOrders(email, cpfDigits);

    const safeOrders = matchedOrders.map((o) => ({
      id: o.id,
      orderCode: formatOrderNumber(o.id),
      date: o.date,
      status: o.status,
      paymentMethod: o.paymentMethod,
      installments: o.paymentDetails?.installments,
      subtotal: o.subtotal,
      shippingCost: o.shippingCost,
      total: o.total,
      shippingMethod: o.shippingMethod,
      trackingCode: o.trackingCode || null,
      shippingAddress: {
        recipientName: o.shippingAddress.recipientName,
        street: o.shippingAddress.street,
        number: o.shippingAddress.number,
        complement: o.shippingAddress.complement,
        neighborhood: o.shippingAddress.neighborhood,
        city: o.shippingAddress.city,
        state: o.shippingAddress.state,
        cep: o.shippingAddress.cep,
      },
      items: o.items.map((item) => ({
        id: item.id,
        slug: item.slug,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        image: item.image,
        color: item.color,
      })),
    }));

    return Response.json({ orders: safeOrders });
  } catch (err) {
    console.error("[orders/lookup]", err);
    return Response.json(
      { error: "Não foi possível consultar seus pedidos agora. Tente novamente." },
      { status: 500 }
    );
  }
}
