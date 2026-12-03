import type { Metadata } from "next";
import CustomerOrdersView from "@/components/orders/CustomerOrdersView";

export const metadata: Metadata = {
  title: "Meus Pedidos & Rastreio",
  description:
    "Consulte o status da sua compra na GIZZAR, acompanhe a preparação e veja o código de rastreamento dos Correios.",
};

export default function CustomerOrdersPage() {
  return (
    <div className="container-page pt-10 sm:pt-16 pb-24">
      <header className="mb-10 max-w-2xl">
        <p className="eyebrow">Acompanhamento de Compras</p>
        <h1 className="heading-display mt-3 text-4xl sm:text-6xl">
          Meus pedidos
        </h1>
        <p className="mt-4 text-sm sm:text-base text-taupe leading-relaxed">
          Informe o e-mail e o CPF utilizados na finalização da compra para
          visualizar seus pedidos, o status de pagamento e o código de
          rastreamento dos Correios.
        </p>
      </header>

      <CustomerOrdersView />
    </div>
  );
}
