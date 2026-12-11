// "Bus is late": the driver taps a reason, the waiting parents get a message
import { useState } from "react";
import { closeLate, reportLate, useSafety } from "../lib/safety";
import { ago, t } from "../lib/strings";
import { Button, Note, Sheet } from "./ui";

const REASONS = ["TRAFFIC", "BREAKDOWN", "ROAD", "WEATHER", "OTHER"];
const MINUTES = [10, 20, 30, null];

function Choices({ label, options, value, onPick, className }) {
  return (
    <div role="radiogroup" aria-label={label} className={`grid gap-2.5 ${className}`}>
      {options.map(([key, text]) => (
        <button
          key={String(key)}
          type="button"
          role="radio"
          aria-checked={value === key}
          onClick={() => onPick(key)}
          className={`min-h-14 rounded-xl border-2 px-2 text-base font-bold ${value === key ? "border-ink bg-ink text-white" : "border-line bg-white text-ink active:bg-paper"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export default function Late({ tripId, onClose }) {
  const { late } = useSafety();
  const [reason, setReason] = useState(null);
  const [minutes, setMinutes] = useState(null);
  const last = late?.tripId === tripId ? late : null;
  const waiting = last && !last.sent && !last.failed;

  return (
    <Sheet title={t("lateQuestion")}>
      <p className="mt-1 mb-4 text-base text-mute">{t("lateExplain")}</p>
      {last && (
        <div className="mb-4">
          <Note tone={last.sent ? "ok" : last.failed ? "bad" : "warn"}>
            {last.sent ? t("lateSent", { reason: t(`late_${last.reason}`), when: ago(last.at) }) : t(last.failed ? "lateFailed" : "lateWaiting")}
          </Note>
        </div>
      )}
      {!waiting && (
        <>
          <Choices label={t("lateQuestion")} className="grid-cols-2" options={REASONS.map((r) => [r, t(`late_${r}`)])} value={reason} onPick={setReason} />
          <p className="mt-4 mb-2 text-base font-bold">{t("lateHow")}</p>
          <Choices label={t("lateHow")} className="grid-cols-4" options={MINUTES.map((n) => [n, n ? t("min", { n }) : t("lateUnknown")])} value={minutes} onPick={setMinutes} />
        </>
      )}
      <div className="mt-5 grid gap-3">
        {!waiting && (
          <Button tone="bus" disabled={!reason} onClick={() => { reportLate(tripId, reason, minutes); setReason(null); }}>{t("lateSend")}</Button>
        )}
        <Button tone="plain" onClick={() => { if (last?.failed) closeLate(); onClose(); }}>{t("close")}</Button>
      </div>
    </Sheet>
  );
}
