import { siteConfig } from "@/config/site";
import { getProductById } from "@/data/products";
import { formatOrderNumber, type AdminOrder } from "@/lib/admin-store";
import { onlyDigits } from "@/lib/format";
import {
  createMercadoPagoPreference,
  isMercadoPagoConfigured,
} from "@/lib/mercadopago";
import { quoteShipping, ShippingError, type ShippingItem } from "@/lib/shipping";
import { ensureUuid, fetchSupabaseProductById } from "@/lib/supabase";
import { serverCreateOrder } from "@/lib/supabase-server";

type CheckoutBody = {
  items: (ShippingItem & { color?: string })[];
  shippingOptionId: "pac" | "sedex";
  customer: { name: string; email: string; phone: string; cpf?: string };
  address: { cep: string; number: string; complement?: string };
};

function resolveOrigins(request: Request) {
  const reqOrigin = new URL(request.url).origin;
  const configuredPublicUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || siteConfig.url
  ).replace(/\/$/, "");

  const returnOrigin = reqOrigin || configuredPublicUrl;
  const webhookOrigin = reqOrigin.startsWith("https://")
    ? reqOrigin
    : configuredPublicUrl;

  return { returnOrigin, webhookOrigin };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CheckoutBody;
    const { customer, address } = body;

    if (!body.items?.length) return error("Seu carrinho está vazio.");
    if (
      !customer?.name?.trim() ||
      !customer.email?.includes("@") ||
      onlyDigits(customer.phone ?? "").length < 10
    ) {
      return error("Preencha nome, e-mail e WhatsApp corretamente.");
    }
    if (!address?.number?.trim()) {
      return error("Informe o número do endereço.");
    }

    // Recalcula preços e estoque diretamente do banco de dados Supabase no servidor
    const items = await Promise.all(
      body.items.map(async (line) => {
        const product =
          (await fetchSupabaseProductById(line.productId)) ??
          getProductById(line.productId);
        if (!product) {
          throw new ShippingError("Um dos produtos não está mais disponível.");
        }
        if (product.stock <= 0) {
          throw new ShippingError(
            `A peça "${product.name}" acabou de esgotar.`
          );
        }
        const quantity = Math.max(
          1,
          Math.min(product.stock, Math.floor(line.quantity))
        );
        const chosenColor = line.color || product.colors?.[0]?.name;
        return { product, quantity, color: chosenColor };
      })
    );

    const quote = await quoteShipping(address.cep, body.items);
    const shipping =
      quote.options.find((o) => o.id === body.shippingOptionId) ??
      quote.options[0];

    const orderId = ensureUuid();
    const orderCode = formatOrderNumber(orderId);
    const { returnOrigin, webhookOrigin } = resolveOrigins(request);

    const subtotal = Number(
      items
        .reduce((acc, i) => acc + i.product.price * i.quantity, 0)
        .toFixed(2)
    );
    const shippingCost = shipping.free ? 0 : Number(shipping.price.toFixed(2));
    const total = Number((subtotal + shippingCost).toFixed(2));

    const orderRecord: AdminOrder = {
      id: orderId,
      date: new Date().toISOString(),
      status: isMercadoPagoConfigured() ? "pending" : "paid",
      customer: {
        name: customer.name.trim(),
        email: customer.email.trim(),
        phone: customer.phone.trim(),
        cpf: customer.cpf?.trim() || "Não informado",
      },
      shippingAddress: {
        recipientName: customer.name.trim(),
        street: quote.address.street || "Endereço",
        number: address.number.trim(),
        complement: address.complement?.trim() || undefined,
        neighborhood: quote.address.neighborhood || "",
        city: quote.address.city,
        state: quote.address.state,
        cep: address.cep.trim(),
      },
      shippingMethod: shipping.name,
      shippingCost,
      items: items.map(({ product, quantity, color }) => ({
        id: product.id,
        slug: product.slug,
        name: product.name,
        price: product.price,
        quantity,
        image: product.images[0] || "/brand/hero.jpg",
        color,
      })),
      paymentMethod: "pix",
      subtotal,
      total,
    };

    if (!isMercadoPagoConfigured()) {
      await serverCreateOrder(orderRecord, { demo: true }, true);
      return Response.json({
        url: `${returnOrigin}/pedido/sucesso?order_id=${orderId}&order_nsu=${orderCode}&demo=1`,
        orderId,
        orderNsu: orderCode,
        demo: true,
      });
    }

    const { url, preferenceId } = await createMercadoPagoPreference({
      orderId,
      orderCode,
      items: items.map(({ product, quantity, color }) => ({
        id: product.id,
        name: product.name,
        shortDescription: product.shortDescription,
        color,
        image: product.images[0],
        quantity,
        price: product.price,
      })),
      shippingCost,
      shippingName: shipping.name,
      returnOrigin,
      webhookOrigin,
      customer: {
        name: customer.name.trim(),
        email: customer.email.trim(),
        phone: customer.phone.trim(),
        cpf: customer.cpf,
      },
      address: {
        cep: quote.cep,
        street: quote.address.street,
        number: address.number.trim(),
        complement: address.complement?.trim(),
        neighborhood: quote.address.neighborhood,
        city: quote.address.city,
        state: quote.address.state,
      },
    });

    await serverCreateOrder(
      orderRecord,
      { mpPreferenceId: preferenceId },
      false
    );

    return Response.json({ url, orderId, orderNsu: orderCode });
  } catch (err) {
    console.error("[checkout]", err);
    return error(
      err instanceof Error ? err.message : "Erro ao processar o pedido."
    );
  }
}

function error(message: string) {
  return Response.json({ error: message }, { status: 400 });
}
