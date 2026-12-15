"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckIcon,
  WhatsAppIcon,
  ArrowRightIcon,
} from "@/components/ui/Icons";
import { useCart } from "@/lib/cart";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/config/site";

interface ConfirmedOrderSummary {
  orderCode: string;
  status: string;
  mpStatus?: string;
  paymentMethod: "pix" | "credit_card";
  installments?: number;
  total: number;
  shippingMethod: string;
  customerName: string;
  addressSummary: string;
  items: Array<{
    name: string;
    quantity: number;
    color?: string;
    price: number;
  }>;
}

function SuccessContent() {
  const searchParams = useSearchParams();
  const orderId =
    searchParams.get("order_id") ||
    searchParams.get("external_reference") ||
    "";
  const paymentId =
    searchParams.get("payment_id") ||
    searchParams.get("collection_id") ||
    "";
  const initialOrderCode = searchParams.get("order_nsu") || "GZ-PEDIDO";
  const mpStateParam =
    searchParams.get("status") ||
    searchParams.get("collection_status") ||
    searchParams.get("mp_state") ||
    "";
  const isDemo = searchParams.get("demo") === "1";

  const { clear } = useCart();
  const [summary, setSummary] = useState<ConfirmedOrderSummary | null>(null);
  const [confirming, setConfirming] = useState(Boolean(orderId || paymentId));

  useEffect(() => {
    clear();
  }, [clear]);

  useEffect(() => {
    if (!orderId && !paymentId) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/orders/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId, paymentId }),
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as ConfirmedOrderSummary;
          if (data?.orderCode) {
            setSummary(data);
          }
        }
      } catch {
        // fallback visual sem quebrar
      } finally {
        if (!cancelled) setConfirming(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [orderId, paymentId]);

  const displayCode = summary?.orderCode || initialOrderCode;
  const isPaid = isDemo
    ? true
    : summary
    ? summary.status === "paid" ||
      summary.status === "shipped" ||
      summary.status === "delivered"
    : mpStateParam === "approved";

  const whatsappMessage = summary
    ? [
        `Olá! Acabei de realizar o Pedido #${displayCode} no site da GIZZAR:`,
        ...summary.items.map(
          (i) =>
            `• ${i.quantity}x ${i.name}${i.color ? ` (${i.color})` : ""} — ${formatPrice(
              i.price * i.quantity
            )}`
        ),
        `• Frete: ${summary.shippingMethod}`,
        `• Total: ${formatPrice(summary.total)} (${
          summary.paymentMethod === "pix"
            ? "Pix"
            : `Cartão${summary.installments ? ` ${summary.installments}x` : ""}`
        })`,
        `• Entrega: ${summary.addressSummary}`,
      ].join("\n")
    : `Olá! Acabei de fazer o pedido #${displayCode} no site da GIZZAR e gostaria de acompanhar o envio.`;

  return (
    <div className="mx-auto max-w-xl text-center py-12 px-4 sm:px-6">
      <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-sand text-gold-dark shadow-inner">
        <CheckIcon size={40} className="animate-pop" />
      </div>

      <span className="eyebrow">
        {isPaid ? "Pagamento Confirmado" : "Pedido Registrado"}
      </span>
      <h1 className="heading-display mt-3 text-4xl sm:text-5xl">
        Obrigada pela sua compra!
      </h1>

      <p className="mt-4 text-base text-taupe leading-relaxed">
        {isPaid
          ? "Seu pagamento foi aprovado pelo Mercado Pago e seu pedido já está em preparação no nosso atelier."
          : "Recebemos o seu pedido! Assim que o Mercado Pago confirmar a compensação do pagamento, iniciaremos o envio."}
      </p>

      <div className="mt-8 rounded-2xl border border-stone/70 bg-white/80 p-6 shadow-xs text-left space-y-4">
        <div className="flex items-center justify-between border-b border-stone/40 pb-4">
          <div>
            <span className="text-xs uppercase tracking-wider text-taupe block">
              Número do Pedido
            </span>
            <span className="font-mono text-lg font-bold text-ink">
              #{displayCode}
            </span>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isPaid
                ? "bg-success/15 text-success"
                : "bg-gold/15 text-gold-dark"
            }`}
          >
            {confirming
              ? "Validando..."
              : isPaid
              ? "Pago"
              : "Aguardando confirmação"}
          </span>
        </div>

        {summary && (
          <div className="space-y-3 border-b border-stone/40 pb-4 text-xs">
            <p className="font-semibold uppercase tracking-wider text-taupe">
              Resumo das Peças
            </p>
            {summary.items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between text-ink">
                <span>
                  {item.quantity}x {item.name}
                  {item.color ? ` (${item.color})` : ""}
                </span>
                <span className="font-semibold">
                  {formatPrice(item.price * item.quantity)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between pt-2 border-t border-stone/30 text-sm font-bold text-ink">
              <span>Total</span>
              <span>{formatPrice(summary.total)}</span>
            </div>
          </div>
        )}

        {isDemo && (
          <div className="rounded-xl bg-sand/50 p-3.5 text-xs text-taupe leading-relaxed">
            <span className="font-semibold text-gold-dark block mb-1">
              Modo Demonstração
            </span>
            Este pedido foi concluído em modo de simulação local.
          </div>
        )}

        <div className="space-y-2 text-xs text-taupe">
          <p>
            • <strong>Pagamento:</strong> Processado com segurança via{" "}
            <strong>Mercado Pago</strong> (
            {summary
              ? summary.paymentMethod === "pix"
                ? "Pix Instantâneo"
                : `Cartão de Crédito${
                    summary.installments ? ` em ${summary.installments}x` : ""
                  }`
              : "Pix / Cartão"}
            ).
          </p>
          <p>
            • <strong>Envio:</strong>{" "}
            {summary?.shippingMethod || "Embalagem premium com rastreamento Correios"}.
          </p>
          {summary?.addressSummary && (
            <p>
              • <strong>Destino:</strong> {summary.addressSummary}
            </p>
          )}
        </div>
      </div>

      <div className="mt-8 flex flex-col sm:flex-row flex-wrap gap-3 justify-center">
        <a
          href={whatsappLink(whatsappMessage)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn bg-[#25D366] text-white hover:brightness-105"
        >
          <WhatsAppIcon size={18} /> Enviar confirmação no WhatsApp
        </a>
        <Link href="/meus-pedidos" className="btn-primary">
          Acompanhar em Meus Pedidos <ArrowRightIcon size={16} />
        </Link>
        <Link href="/catalogo" className="btn-outline">
          Continuar Comprando
        </Link>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <div className="container-page pt-10 sm:pt-16 pb-20">
      <Suspense
        fallback={
          <div className="text-center py-24 text-taupe">
            Confirmando detalhes do seu pedido...
          </div>
        }
      >
        <SuccessContent />
      </Suspense>
    </div>
  );
}
