"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { OrderStatus } from "@/lib/admin-store";
import { formatCpf, formatPrice, onlyDigits } from "@/lib/format";
import { whatsappLink } from "@/config/site";
import {
  ArrowRightIcon,
  BagIcon,
  CheckIcon,
  LockIcon,
  MailIcon,
  PinIcon,
  ShieldIcon,
  TruckIcon,
  WhatsAppIcon,
} from "@/components/ui/Icons";

interface CustomerOrderItem {
  id: string;
  slug: string;
  name: string;
  price: number;
  quantity: number;
  image: string;
  color?: string;
}

interface CustomerOrder {
  id: string;
  orderCode: string;
  date: string;
  status: OrderStatus;
  paymentMethod: "pix" | "credit_card";
  installments?: number;
  subtotal: number;
  shippingCost: number;
  total: number;
  shippingMethod: string;
  trackingCode: string | null;
  shippingAddress: {
    recipientName: string;
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string;
    cep: string;
  };
  items: CustomerOrderItem[];
}

const TIMELINE_STEPS = [
  { key: "pending", label: "Pedido recebido", subtitle: "Registrado na loja" },
  { key: "paid", label: "Pago", subtitle: "Em separação no atelier" },
  { key: "shipped", label: "Enviado", subtitle: "Em trânsito nos Correios" },
  { key: "delivered", label: "Entregue", subtitle: "Recebido no destino" },
] as const;

function stepIndexForStatus(status: OrderStatus): number {
  switch (status) {
    case "pending":
      return 0;
    case "paid":
      return 1;
    case "shipped":
      return 2;
    case "delivered":
      return 3;
    case "cancelled":
      return -1;
    default:
      return 0;
  }
}

function renderStatusBadge(status: OrderStatus) {
  switch (status) {
    case "pending":
      return (
        <span className="rounded-full bg-gold/15 border border-gold/30 px-3.5 py-1 text-xs font-semibold text-gold-dark">
          Aguardando pagamento
        </span>
      );
    case "paid":
      return (
        <span className="rounded-full bg-success/15 border border-success/30 px-3.5 py-1 text-xs font-semibold text-success">
          Pago &bull; Em preparação
        </span>
      );
    case "shipped":
      return (
        <span className="rounded-full bg-ink px-3.5 py-1 text-xs font-semibold text-gold-light">
          Enviado &bull; Em trânsito
        </span>
      );
    case "delivered":
      return (
        <span className="rounded-full bg-sand border border-stone px-3.5 py-1 text-xs font-semibold text-ink">
          Entregue
        </span>
      );
    case "cancelled":
      return (
        <span className="rounded-full bg-danger/10 px-3.5 py-1 text-xs font-semibold text-danger line-through">
          Cancelado
        </span>
      );
  }
}

export default function CustomerOrdersView() {
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [copiedTracking, setCopiedTracking] = useState<string | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim().includes("@")) {
      setError("Digite o e-mail utilizado na compra.");
      return;
    }
    if (onlyDigits(cpf).length !== 11) {
      setError("Digite os 11 números do CPF utilizado na compra.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), cpf }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao buscar pedidos.");
      }
      setOrders(data.orders || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro inesperado ao consultar."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleCopyTracking(code: string) {
    navigator.clipboard.writeText(code);
    setCopiedTracking(code);
    setTimeout(() => setCopiedTracking(null), 2500);
  }

  return (
    <div className="space-y-10">
      {/* Formulário de Consulta por E-mail + CPF */}
      <form
        onSubmit={handleLookup}
        className="card p-6 sm:p-8 max-w-3xl shadow-[0_8px_30px_rgba(22,20,18,0.04)]"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="lookup-email">
              E-mail da compra
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-taupe/60">
                <MailIcon size={16} />
              </span>
              <input
                id="lookup-email"
                type="email"
                required
                autoComplete="email"
                placeholder="seuemail@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input pl-11"
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="lookup-cpf">
              CPF informado no pedido
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-taupe/60">
                <LockIcon size={16} />
              </span>
              <input
                id="lookup-cpf"
                type="text"
                required
                inputMode="numeric"
                placeholder="000.000.000-00"
                value={cpf}
                onChange={(e) => setCpf(formatCpf(e.target.value))}
                className="input pl-11"
              />
            </div>
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-xl bg-danger/10 px-4 py-3 text-xs sm:text-sm font-medium text-danger">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="flex items-center gap-2 text-xs text-taupe">
            <ShieldIcon size={15} className="shrink-0 text-success" />
            Consulta protegida: seus pedidos só são exibidos mediante confirmação de E-mail e CPF.
          </p>
          <button
            id="lookup-orders-submit"
            type="submit"
            disabled={loading}
            className="btn-primary shrink-0 px-8 py-3.5 cursor-pointer"
          >
            {loading ? "Consultando..." : "Consultar pedidos"}
          </button>
        </div>
      </form>

      {/* Resultados da Consulta */}
      {orders !== null && (
        <div className="space-y-6 animate-fade-up">
          {orders.length === 0 ? (
            <div className="rounded-3xl border border-stone/70 bg-white/80 p-10 sm:p-14 text-center max-w-3xl">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sand text-gold-dark">
                <BagIcon size={28} />
              </span>
              <h2 className="heading-display mt-5 text-3xl text-ink">
                Nenhum pedido encontrado
              </h2>
              <p className="mt-2 text-sm text-taupe max-w-md mx-auto leading-relaxed">
                Não localizamos compras vinculadas a este E-mail e CPF. Confira se os dados digitados são os mesmos usados na finalização da compra ou fale com nosso atendimento.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <a
                  href={whatsappLink(
                    "Olá! Gostaria de ajuda para consultar o status do meu pedido na GIZZAR."
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn bg-[#25D366] text-white hover:brightness-105 text-xs py-3 px-6"
                >
                  <WhatsAppIcon size={17} /> Falar com suporte no WhatsApp
                </a>
                <Link href="/catalogo" className="btn-outline text-xs py-3 px-6">
                  Explorar coleção <ArrowRightIcon size={15} />
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              <div className="flex items-center justify-between border-b border-stone/50 pb-3">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-taupe">
                  {orders.length}{" "}
                  {orders.length === 1
                    ? "pedido localizado"
                    : "pedidos localizados"}
                </p>
              </div>

              {orders.map((order) => {
                const currentStep = stepIndexForStatus(order.status);

                return (
                  <article
                    key={order.id}
                    className="rounded-3xl border border-stone/70 bg-white p-6 sm:p-8 shadow-xs space-y-6"
                  >
                    {/* Topo: Número do Pedido, Data e Status */}
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone/40 pb-5">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-taupe">
                          Pedido realizado em{" "}
                          {new Date(order.date).toLocaleDateString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                        <h3 className="mt-1 font-sans text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                          Pedido #{order.orderCode}
                        </h3>
                      </div>

                      <div>{renderStatusBadge(order.status)}</div>
                    </div>

                    {/* Linha do Tempo de Progresso */}
                    {order.status !== "cancelled" ? (
                      <div className="rounded-2xl bg-ivory/80 border border-stone/50 p-5 sm:p-6">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                          {TIMELINE_STEPS.map((step, idx) => {
                            const completed = idx <= currentStep;
                            const isCurrent = idx === currentStep;
                            return (
                              <div
                                key={step.key}
                                className="flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2 relative"
                              >
                                <div className="flex items-center gap-2 w-full">
                                  <span
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                                      completed
                                        ? isCurrent && order.status === "pending"
                                          ? "bg-gold text-ink ring-4 ring-gold/20"
                                          : "bg-ink text-ivory"
                                        : "bg-sand text-taupe border border-stone"
                                    }`}
                                  >
                                    {completed &&
                                    !(
                                      isCurrent && order.status === "pending"
                                    ) ? (
                                      <CheckIcon size={14} />
                                    ) : (
                                      idx + 1
                                    )}
                                  </span>
                                  {idx < TIMELINE_STEPS.length - 1 && (
                                    <div
                                      className={`hidden sm:block h-0.5 flex-1 rounded-full ${
                                        idx < currentStep
                                          ? "bg-ink"
                                          : "bg-stone/70"
                                      }`}
                                    />
                                  )}
                                </div>
                                <div>
                                  <p
                                    className={`text-xs font-semibold ${
                                      completed ? "text-ink" : "text-taupe/70"
                                    }`}
                                  >
                                    {step.label}
                                  </p>
                                  <p className="text-[11px] text-taupe">
                                    {step.key === "pending" &&
                                    order.status === "pending"
                                      ? "Aguardando pagamento"
                                      : step.subtitle}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-danger/5 border border-danger/20 p-4 text-xs text-danger font-medium">
                        Este pedido foi cancelado. Caso tenha dúvidas, entre em contato com nosso atendimento pelo WhatsApp abaixo.
                      </div>
                    )}

                    {/* Código de Rastreamento dos Correios (se já postado) */}
                    {order.trackingCode && (
                      <div className="rounded-2xl border border-gold/40 bg-sand/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ivory text-gold-dark border border-stone">
                            <TruckIcon size={18} />
                          </span>
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-taupe">
                              Código de Rastreamento Correios
                            </p>
                            <p className="font-mono text-base sm:text-lg font-bold text-ink mt-0.5">
                              {order.trackingCode}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyTracking(order.trackingCode!)
                            }
                            className="btn-outline py-2 px-4 text-xs cursor-pointer bg-white"
                          >
                            {copiedTracking === order.trackingCode
                              ? "✓ Código copiado!"
                              : "Copiar código"}
                          </button>
                          <a
                            href={`https://rastreamento.correios.com.br/app/index.php`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-primary py-2 px-5 text-xs"
                          >
                            Rastrear nos Correios
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Itens Comprados e Endereço */}
                    <div className="grid gap-6 lg:grid-cols-12">
                      {/* Lista de Bolsas */}
                      <div className="lg:col-span-7 space-y-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-taupe">
                          Peças do pedido
                        </p>
                        <ul className="divide-y divide-stone/40 rounded-2xl border border-stone/60 bg-ivory/40 overflow-hidden">
                          {order.items.map((item, i) => (
                            <li
                              key={`${item.id}-${i}`}
                              className="flex items-center gap-4 p-4"
                            >
                              <Link
                                href={`/produto/${item.slug}`}
                                className="relative aspect-[3/4] w-14 shrink-0 overflow-hidden rounded-xl bg-sand border border-stone/50"
                              >
                                <Image
                                  src={item.image || "/brand/hero.jpg"}
                                  alt={item.name}
                                  fill
                                  unoptimized={
                                    item.image?.startsWith("data:") ||
                                    item.image?.startsWith("blob:")
                                  }
                                  sizes="56px"
                                  className="object-cover"
                                />
                              </Link>
                              <div className="min-w-0 flex-1">
                                <Link
                                  href={`/produto/${item.slug}`}
                                  className="font-display text-lg font-medium text-ink hover:text-gold-dark transition block truncate"
                                >
                                  {item.name}
                                </Link>
                                <p className="text-xs text-taupe">
                                  {item.quantity} un
                                  {item.color ? ` · Cor: ${item.color}` : ""}
                                </p>
                              </div>
                              <p className="text-sm font-semibold text-ink">
                                {formatPrice(item.price * item.quantity)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Resumo de Entrega & Pagamento */}
                      <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-stone/60 bg-sand/30 p-5 space-y-4 text-xs">
                        <div className="space-y-2">
                          <p className="font-semibold uppercase tracking-wider text-taupe flex items-center gap-1.5">
                            <PinIcon size={14} className="text-gold-dark" />{" "}
                            Endereço de Entrega
                          </p>
                          <p className="font-semibold text-ink text-sm">
                            {order.shippingAddress.recipientName}
                          </p>
                          <p className="text-taupe leading-relaxed">
                            {order.shippingAddress.street},{" "}
                            {order.shippingAddress.number}
                            {order.shippingAddress.complement
                              ? ` (${order.shippingAddress.complement})`
                              : ""}
                            <br />
                            {order.shippingAddress.neighborhood
                              ? `${order.shippingAddress.neighborhood} · `
                              : ""}
                            {order.shippingAddress.city} —{" "}
                            {order.shippingAddress.state}
                            <br />
                            CEP: {order.shippingAddress.cep}
                          </p>
                        </div>

                        <div className="border-t border-stone/50 pt-3 space-y-1.5">
                          <div className="flex justify-between text-taupe">
                            <span>Modalidade de envio:</span>
                            <span className="font-medium text-ink">
                              {order.shippingMethod} (
                              {order.shippingCost === 0
                                ? "Grátis"
                                : formatPrice(order.shippingCost)}
                              )
                            </span>
                          </div>
                          <div className="flex justify-between text-taupe">
                            <span>Pagamento:</span>
                            <span className="font-medium text-ink">
                              {order.paymentMethod === "pix"
                                ? "Pix"
                                : `Cartão de Crédito${
                                    order.installments
                                      ? ` (${order.installments}x)`
                                      : ""
                                  }`}
                            </span>
                          </div>
                          <div className="flex justify-between pt-2 border-t border-stone/40 text-sm font-bold text-ink">
                            <span>Total do pedido</span>
                            <span className="text-lg">
                              {formatPrice(order.total)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Rodapé do Card: Suporte WhatsApp */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone/40">
                      <p className="text-xs text-taupe">
                        Precisa de ajuda ou informações sobre este pedido?
                      </p>
                      <a
                        href={whatsappLink(
                          `Olá! Gostaria de informações sobre o meu Pedido #${order.orderCode} na GIZZAR.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-full border border-[#25D366] px-4 py-2 text-xs font-semibold text-[#128C7E] hover:bg-[#25D366] hover:text-white transition"
                      >
                        <WhatsAppIcon size={15} /> Falar sobre o pedido #
                        {order.orderCode}
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
