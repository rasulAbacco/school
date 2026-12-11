import { ArrowLeft } from "lucide-react";
import { t } from "../lib/strings";

export function Button({ tone = "ink", className = "", ...props }) {
  const tones = {
    ink: "bg-ink text-white active:bg-ink-2",
    bus: "bg-bus text-ink active:bg-bus-dark",
    plain: "bg-white text-ink border-2 border-line active:bg-paper",
    bad: "bg-bad text-white active:opacity-90",
  };
  return (
    <button
      type="button"
      {...props}
      className={`w-full min-h-14 rounded-2xl px-5 py-3 text-lg font-bold disabled:opacity-55 ${tones[tone]} ${className}`}
    />
  );
}

export function Card({ className = "", ...props }) {
  return <section {...props} className={`rounded-2xl bg-white p-5 ${className}`} />;
}

export function Note({ tone = "warn", children }) {
  const tones = {
    warn: "bg-[#FFF4D6] text-[#6B4000]",
    bad: "bg-[#FDE7E5] text-[#8C1D18]",
    ok: "bg-[#DFF5E7] text-[#0B5A2C]",
    info: "bg-[#E4ECFB] text-[#1F3A6E]",
  };
  return (
    <p role={tone === "bad" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-base leading-snug font-medium ${tones[tone]}`}>
      {children}
    </p>
  );
}

export function Row({ label, children, tone }) {
  const color = { ok: "text-ok", warn: "text-warn", bad: "text-bad" }[tone] || "text-ink";
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-3 last:border-0">
      <dt className="text-base text-mute">{label}</dt>
      <dd className={`m-0 min-w-0 text-right text-base font-bold wrap-anywhere ${color}`}>{children}</dd>
    </div>
  );
}

export function Sheet({ title, children }) {
  return (
    <div className="fixed inset-0 z-10 flex items-end bg-ink/60" role="dialog" aria-modal="true" aria-label={title}>
      <div className="safe-bottom mx-auto w-full max-w-lg rounded-t-3xl bg-white px-5 pt-6">
        <h2 className="m-0 text-2xl font-extrabold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** A screen with a title and a way back */
export function Page({ title, onBack, children, footer }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top sticky top-0 z-[5] bg-ink px-3 pb-3 text-white">
        <div className="mx-auto flex max-w-lg items-center gap-2">
          <button type="button" aria-label={t("back")} onClick={onBack} className="flex size-12 shrink-0 items-center justify-center rounded-full active:bg-ink-2">
            <ArrowLeft size={26} />
          </button>
          <h1 className="m-0 text-2xl font-extrabold">{title}</h1>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-lg content-start gap-5 px-5 py-5">{children}</main>
      {footer && (
        <footer className="safe-bottom sticky bottom-0 mt-auto border-t border-line bg-white px-5 pt-3 [@media(max-height:520px)]:static">
          <div className="mx-auto grid max-w-lg gap-3">{footer}</div>
        </footer>
      )}
    </div>
  );
}
