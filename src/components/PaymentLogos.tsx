import type { PaymentMethodType } from "../types/business";

export function ApplePayLogo({ className = "h-8 sm:h-10 w-auto" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 124 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Apple Pay"
      role="img"
    >
      <rect
        x="0.75"
        y="0.75"
        width="122.5"
        height="38.5"
        rx="7"
        fill="#0A0A0A"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.5"
      />
      <path
        d="M34.2 14.2c-.95 1.15-2.45 2.02-3.9 1.9-.2-1.5.55-3.1 1.45-4.1.95-1.15 2.55-1.95 3.85-2.02.15 1.55-.45 3.1-1.4 4.22zm1.42 2.15c-2.15-.12-3.98 1.22-5 1.22-1.02 0-2.58-1.15-4.25-1.12-2.18.03-4.2 1.28-5.32 3.24-2.28 3.95-.58 9.8 1.62 13 .1.15 2.38 3.38 4.05 3.31 1.62-.07 2.25-1.05 4.22-1.05 1.97 0 2.52 1.05 4.24 1.02 1.75-.03 2.85-1.6 3.92-3.18 1.24-1.8 1.74-3.55 1.77-3.64-.04-.02-3.4-1.3-3.43-5.17-.03-3.24 2.64-4.8 2.76-4.88-1.52-2.22-3.88-2.47-4.58-2.75z"
        transform="translate(7, 2.5) scale(0.84)"
        fill="#FFFFFF"
      />
      <text
        x="48"
        y="26"
        fill="#FFFFFF"
        fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif"
        fontSize="18"
        fontWeight="600"
        letterSpacing="-0.4"
      >
        Pay
      </text>
    </svg>
  );
}

export function ZelleLogo({ className = "h-8 sm:h-10 w-auto" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 124 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Zelle"
      role="img"
    >
      <rect
        x="0.75"
        y="0.75"
        width="122.5"
        height="38.5"
        rx="7"
        fill="#0A0A0A"
        stroke="rgba(109,30,212,0.55)"
        strokeWidth="1.5"
      />
      <rect x="13" y="8" width="24" height="24" rx="5.5" fill="#6D1ED4" />
      <path
        d="M25.6 11.6v2.3h4.5l-6.8 9.2h6.8v2.3h-4.5v2.1h-2.1v-2.1H19v-2.2l6.8-9.3h-6.4v-2.3h4.1V9.5h2.1v2.1z"
        fill="#FFFFFF"
      />
      <text
        x="46"
        y="26"
        fill="#FFFFFF"
        fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
        fontSize="17.5"
        fontWeight="700"
        letterSpacing="0.2"
      >
        Zelle
      </text>
    </svg>
  );
}

export function CashAppLogo({ className = "h-8 sm:h-10 w-auto" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 136 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Cash App"
      role="img"
    >
      <rect
        x="0.75"
        y="0.75"
        width="134.5"
        height="38.5"
        rx="7"
        fill="#0A0A0A"
        stroke="rgba(0,214,50,0.45)"
        strokeWidth="1.5"
      />
      <rect x="12" y="8" width="24" height="24" rx="6" fill="#00D632" />
      <path
        d="M24.9 12.6l-.45 1.6c1.2.22 2.25.75 3 1.5l-1.4 1.5c-.65-.55-1.4-.95-2.35-.95-.95 0-1.6.42-1.6 1.08 0 .64.64.96 2.04 1.38 2.25.64 3.42 1.5 3.42 3.32 0 1.72-1.18 2.88-3.1 3.2l-.43 1.72h-1.72l.43-1.72c-1.4-.22-2.68-.86-3.54-1.72l1.5-1.6c.75.75 1.72 1.18 2.78 1.18 1.08 0 1.72-.43 1.72-1.18 0-.64-.54-1.08-2.04-1.5-2.14-.64-3.32-1.5-3.32-3.22 0-1.6 1.18-2.78 3-3.1l.43-1.5h1.62z"
        fill="#FFFFFF"
      />
      <text
        x="44"
        y="25.5"
        fill="#FFFFFF"
        fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
        fontSize="15.5"
        fontWeight="700"
        letterSpacing="-0.2"
      >
        Cash App
      </text>
    </svg>
  );
}

export function PaymentMethodLogo({
  method,
  className,
}: {
  method: PaymentMethodType;
  className?: string;
}) {
  if (method === "apple_pay") return <ApplePayLogo className={className} />;
  if (method === "zelle") return <ZelleLogo className={className} />;
  return <CashAppLogo className={className} />;
}

export function AcceptedPaymentsSection({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`bg-[#0B0B0B] border border-white/10 ${
        compact ? "p-5 sm:p-6" : "p-6 sm:p-10"
      }`}
    >
      <div className="text-center mb-5 sm:mb-6">
        <h3
          className={`${
            compact ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl"
          } font-anton text-white uppercase tracking-wider leading-none`}
        >
          ACCEPTED PAYMENTS
        </h3>
        <p className="text-[11px] sm:text-xs uppercase tracking-[0.2em] text-[#B11226] mt-1.5 font-medium">
          Métodos de pago aceptados
        </p>
      </div>

      {/* Horizontal, evenly spaced informational payment badges */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-6 items-center justify-items-center max-w-2xl mx-auto py-3 px-2 sm:px-4 bg-[#050505] border border-white/5">
        <div className="flex items-center justify-center w-full py-1.5">
          <ApplePayLogo className="h-8 sm:h-10 w-auto max-w-full" />
        </div>
        <div className="flex items-center justify-center w-full py-1.5">
          <ZelleLogo className="h-8 sm:h-10 w-auto max-w-full" />
        </div>
        <div className="flex items-center justify-center w-full py-1.5">
          <CashAppLogo className="h-8 sm:h-10 w-auto max-w-full" />
        </div>
      </div>

      <div className="text-center mt-5 space-y-1">
        <p className="text-xs sm:text-sm text-white font-medium">
          Payment is made directly to your barber at the time of service.
        </p>
        <p className="text-xs text-[#A1A1A1] font-light">
          El pago se realiza directamente con tu barbero al momento del servicio.
        </p>
      </div>
    </div>
  );
}
