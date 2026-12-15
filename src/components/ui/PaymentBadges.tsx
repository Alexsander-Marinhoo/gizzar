import Image from "next/image";

function BadgeImage({ src, alt }: { src: string; alt: string }) {
  return (
    <span
      title={alt}
      className="inline-flex h-7 items-center justify-center rounded overflow-hidden shadow-xs hover:scale-105 transition-transform"
    >
      <Image
        src={src}
        alt={alt}
        width={44}
        height={28}
        className="h-7 w-auto object-contain rounded"
      />
    </span>
  );
}

export function PixBadge() {
  return <BadgeImage src="/payments/pix.svg" alt="Pix" />;
}

export function VisaBadge() {
  return <BadgeImage src="/payments/visa.svg" alt="Visa" />;
}

export function MastercardBadge() {
  return <BadgeImage src="/payments/mastercard.svg" alt="Mastercard" />;
}

export function EloBadge() {
  return <BadgeImage src="/payments/elo.svg" alt="Elo" />;
}

export function AmexBadge() {
  return <BadgeImage src="/payments/amex.svg" alt="American Express" />;
}

export function HipercardBadge() {
  return <BadgeImage src="/payments/hipercard.svg" alt="Hipercard" />;
}

export function PaymentBadgesGroup({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <PixBadge />
      <VisaBadge />
      <MastercardBadge />
      <EloBadge />
      <AmexBadge />
      <HipercardBadge />
    </div>
  );
}
