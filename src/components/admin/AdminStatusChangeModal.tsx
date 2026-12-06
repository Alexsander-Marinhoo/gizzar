"use client";

import { useState } from "react";
import {
  AdminOrder,
  OrderStatus,
  formatOrderNumber,
} from "@/lib/admin-store";
import { ArrowRightIcon, CheckIcon, CloseIcon } from "@/components/ui/Icons";
import { TruckIcon } from "./AdminIcons";

interface AdminStatusChangeModalProps {
  order: AdminOrder;
  targetStatus: OrderStatus;
  onCancel: () => void;
  onConfirm: (newStatus: OrderStatus, trackingCode?: string) => void;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Aguardando pagamento",
  paid: "Pago — Aguardando envio",
  shipped: "Em trânsito / Enviado",
  delivered: "Entregue",
  cancelled: "Cancelado",
};

function renderPill(status: OrderStatus) {
  switch (status) {
    case "pending":
      return (
        <span className="inline-block rounded-full bg-gold/15 border border-gold/30 px-3 py-1 text-xs font-semibold text-gold-dark">
          Aguardando pagamento
        </span>
      );
    case "paid":
      return (
        <span className="inline-block rounded-full bg-success/15 border border-success/30 px-3 py-1 text-xs font-semibold text-success">
          Pago
        </span>
      );
    case "shipped":
      return (
        <span className="inline-block rounded-full bg-ink px-3 py-1 text-xs font-semibold text-gold-light">
          Em trânsito
        </span>
      );
    case "delivered":
      return (
        <span className="inline-block rounded-full bg-sand border border-stone px-3 py-1 text-xs font-semibold text-ink">
          Entregue
        </span>
      );
    case "cancelled":
      return (
        <span className="inline-block rounded-full bg-danger/10 px-3 py-1 text-xs font-semibold text-danger line-through">
          Cancelado
        </span>
      );
  }
}

export default function AdminStatusChangeModal({
  order,
  targetStatus,
  onCancel,
  onConfirm,
}: AdminStatusChangeModalProps) {
  const [trackingCode, setTrackingCode] = useState(order.trackingCode || "");
  const orderCode = formatOrderNumber(order.id);
  const showTrackingField =
    targetStatus === "shipped" ||
    (targetStatus === "delivered" && Boolean(order.trackingCode));
  const isSameStatusEditingTracking = order.status === targetStatus;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (showTrackingField) {
      onConfirm(targetStatus, trackingCode.trim().toUpperCase());
    } else {
      onConfirm(targetStatus);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-ink/50 backdrop-blur-xs transition-opacity"
        onClick={onCancel}
      />

      {/* Modal Box */}
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-md rounded-3xl border border-stone/80 bg-ivory p-6 sm:p-8 shadow-2xl animate-fade-up"
      >
        <div className="flex items-start justify-between gap-4 border-b border-stone/50 pb-4">
          <div>
            <p className="eyebrow">Confirmação de Segurança</p>
            <h3 className="heading-display mt-1 text-2xl sm:text-3xl font-medium text-ink">
              {isSameStatusEditingTracking
                ? "Código de rastreio"
                : "Alterar status do pedido?"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full p-1.5 text-taupe hover:bg-sand transition cursor-pointer"
            aria-label="Fechar"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Resumo do Pedido */}
          <div className="rounded-2xl border border-stone/60 bg-white p-4 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-bold text-ink">
                Pedido #{orderCode}
              </span>
              <span className="text-taupe">{order.shippingMethod}</span>
            </div>
            <p className="font-semibold text-ink">{order.customer.name}</p>
            <p className="text-taupe">
              {order.shippingAddress.city} — {order.shippingAddress.state} (CEP{" "}
              {order.shippingAddress.cep})
            </p>
          </div>

          {/* De -> Para */}
          {!isSameStatusEditingTracking && (
            <div className="rounded-2xl bg-sand/50 border border-stone/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-taupe mb-2.5">
                 Mudança selecionada
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                {renderPill(order.status)}
                <ArrowRightIcon size={15} className="text-taupe shrink-0" />
                {renderPill(targetStatus)}
              </div>
            </div>
          )}

          {/* Campo de Código de Rastreamento quando mudar para Em trânsito */}
          {showTrackingField && (
            <div className="rounded-2xl border border-gold/40 bg-white p-4 space-y-2.5 shadow-2xs">
              <label
                htmlFor="modal-tracking-input"
                className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink"
              >
                <TruckIcon size={15} className="text-gold-dark" />
                Código de rastreamento Correios
              </label>
              <input
                id="modal-tracking-input"
                type="text"
                autoFocus
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value.toUpperCase())}
                placeholder="Ex: NL819283719BR"
                className="input py-3 text-sm font-mono uppercase tracking-wider"
              />
              <p className="text-[11px] leading-relaxed text-taupe">
                Digite o código impresso no comprovante dos Correios. Assim que
                confirmar, a cliente já poderá consultar o rastreio em{" "}
                <strong>Meus Pedidos</strong>.
              </p>
            </div>
          )}

          {targetStatus === "cancelled" && (
            <div className="rounded-xl border border-danger/30 bg-danger/10 p-3.5 text-xs font-medium text-danger leading-relaxed">
              Atenção: ao marcar como <strong>Cancelado</strong>, este pedido
              deixará de ser contabilizado nas vendas do painel.
            </div>
          )}
        </div>

        {/* Botões */}
        <div className="mt-7 flex items-center justify-end gap-2.5 pt-4 border-t border-stone/50">
          <button
            type="button"
            onClick={onCancel}
            className="btn-outline rounded-full py-2.5 px-5 text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn-primary rounded-full py-2.5 px-6 text-xs font-semibold cursor-pointer"
          >
            <CheckIcon size={15} />
            <span>
              {isSameStatusEditingTracking
                ? "Salvar rastreio"
                : "Confirmar alteração"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
