// Big form controls for the record screens
import { useEffect, useRef, useState } from "react";
import { CalendarDays, Camera, ChevronDown, Clock3, Images, Trash2 } from "lucide-react";
import { cleanNumber, dayOf } from "../lib/records";
import { keepPhoto, photoUrl } from "../lib/photos";
import { forgetPhoto } from "../lib/recordStore";
import { dateText, t, timeText } from "../lib/strings";
import { Note } from "./ui";

const box = "min-h-16 w-full rounded-2xl border-2 border-line bg-white px-4 text-ink focus-within:border-ink focus:border-ink focus:outline-none";

function Label({ text, optional, children }) {
  return (
    <span className="mb-2 flex items-baseline gap-2 text-lg font-bold">
      {text} {optional && <span className="text-base font-medium text-mute">{t("optional")}</span>}
      {children}
    </span>
  );
}

const open = (e) => {
  try {
    e.currentTarget.showPicker?.();
  } catch {
    // the phone opens it by itself
  }
};
function Picker({ type, label, text, icon: Icon, strong, ...input }) {
  return (
    <label className="relative block">
      <Label text={label} />
      <span className={`flex items-center gap-2 text-lg leading-tight font-bold ${box} !px-3 ${strong ? "!border-bus-dark !bg-[#FFF4D6]" : ""}`}>
        <Icon size={24} aria-hidden className="shrink-0 text-mute" />
        <span className="min-w-0 flex-1">{text}</span>
      </span>
      <input type={type} {...input} onClick={open} className="absolute inset-x-0 bottom-0 h-16 w-full cursor-pointer opacity-0" />
    </label>
  );
}
/** Starts with today; another day stays chosen and is shown in yellow */
export function DateField({ value, onChange }) {
  const today = dayOf();
  return (
    <Picker
      type="date" label={t("recDate")} text={dateText(value)} icon={CalendarDays} strong={value !== today}
      value={value} max={today} onChange={(e) => e.target.value && onChange(e.target.value > today ? today : e.target.value)}
    />
  );
}
export function TimeField({ value, onChange }) {
  return (
    <Picker type="time" label={t("recTime")} text={timeText(value)} icon={Clock3} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />
  );
}

export function NumberField({ label, unit, value, onChange, decimals = 0, optional, hint, big }) {
  return (
    <label className="block">
      <Label text={label} optional={optional} />
      <span className={`flex items-center gap-2 ${box}`}>
        {unit === "₹" && <span className="text-2xl font-bold text-mute">₹</span>}
        <input
          inputMode={decimals ? "decimal" : "numeric"} autoComplete="off" maxLength={decimals ? 10 : 7}
          value={value ?? ""} onChange={(e) => onChange(cleanNumber(e.target.value, decimals))}
          className={`w-full min-w-0 flex-1 bg-transparent py-3 font-extrabold tabular-nums !outline-none ${big ? "text-4xl" : "text-2xl"}`}
        />
        {unit && unit !== "₹" && <span className="text-lg font-bold text-mute">{unit}</span>}
      </span>
      {hint && <span className="mt-2 block text-base text-mute">{hint}</span>}
    </label>
  );
}

export function TextField({ label, value, onChange, optional = true, max = 200 }) {
  return (
    <label className="block">
      <Label text={label} optional={optional} />
      <input value={value ?? ""} maxLength={max} autoComplete="off" onChange={(e) => onChange(e.target.value)} className={`text-lg font-semibold ${box}`} />
    </label>
  );
}

export function SelectField({ label, value, options, onChange, empty }) {
  return (
    <label className="block">
      <Label text={label} />
      <span className={`relative flex items-center ${box} !px-0`}>
        <select value={value || ""} onChange={(e) => onChange(e.target.value)} className={`min-h-15 w-full appearance-none rounded-2xl bg-transparent pr-12 pl-4 text-xl font-bold !outline-none ${value ? "" : "text-mute"}`}>
          {!value && <option value="" disabled>{empty}</option>}
          {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
        <ChevronDown size={22} aria-hidden className="pointer-events-none absolute right-4 text-mute" />
      </span>
    </label>
  );
}

/** options: [key, text, tone?]: the chosen one is dark, green (ok) or red (bad) */
export function Choice({ label, value, options, onChange, hideLabel, columns = options.length }) {
  const on = { ok: "border-ok bg-ok text-white", bad: "border-bad bg-bad text-white" };
  return (
    <div role="radiogroup" aria-label={label}>
      {!hideLabel && <Label text={label} />}
      <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {options.map(([key, text, tone]) => (
          <button
            key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}
            className={`min-h-15 rounded-2xl border-2 px-1.5 py-2 text-lg leading-tight font-bold ${value === key ? on[tone] || "border-ink bg-ink text-white" : "border-line bg-white text-ink active:bg-paper"}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** One photo: { id, slot, file } or null */
export function PhotoField({ label, slot, value, onChange, optional = true }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  const file = value?.file;
  useEffect(() => {
    let current = true;
    setUrl("");
    if (file) photoUrl(file).then((u) => current && setUrl(u), () => {});
    return () => void (current = false);
  }, [file]);

  const pick = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = ""; // the same picture can be chosen again
    if (!picked) return;
    setBusy(true);
    setFailed(false);
    try {
      const id = crypto.randomUUID();
      const next = { id, slot, file: await keepPhoto(picked, id) };
      if (value) forgetPhoto(value);
      onChange(next);
    } catch {
      if (alive.current) setFailed(true);
    }
    if (alive.current) setBusy(false);
  };
  const button = "relative flex min-h-16 flex-1 cursor-pointer items-center justify-center gap-2.5 overflow-hidden rounded-2xl border-2 border-dashed border-mute bg-white px-2 text-lg font-bold active:bg-paper focus-within:outline-3 focus-within:outline-[#3b6fe0]";
  return (
    <div>
      <Label text={label} optional={optional} />
      {value ? (
        <div className="flex items-center gap-4 rounded-2xl bg-white p-3">
          {url ? <img src={url} alt={label} className="size-24 rounded-xl object-cover" /> : <span className="size-24 rounded-xl bg-paper" />}
          <span className="flex-1 text-lg font-bold text-ok">{t("photoAdded")}</span>
          <button type="button" aria-label={t("photoRemove")} onClick={() => { forgetPhoto(value); onChange(null); }} className="flex size-14 items-center justify-center rounded-full text-bad active:bg-paper">
            <Trash2 size={26} />
          </button>
        </div>
      ) : (
        <div className="flex gap-2.5" aria-busy={busy}>
          {[["environment", Camera, "photoTake"], [undefined, Images, "photoGallery"]].map(([capture, Icon, key]) => (
            <label key={key} className={`${button} ${busy ? "opacity-50" : ""}`}>
              <Icon size={26} aria-hidden /> {busy ? t("loading") : t(key)}
              <input type="file" accept="image/*" capture={capture} disabled={busy} onChange={pick} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            </label>
          ))}
        </div>
      )}
      {failed && <div className="mt-2"><Note tone="bad">{t("photoFailed")}</Note></div>}
    </div>
  );
}

export function More({ children }) {
  return (
    <details className="group rounded-2xl border-2 border-line">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-4 text-lg font-bold [&::-webkit-details-marker]:hidden">
        {t("moreDetails")} <ChevronDown size={24} aria-hidden className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-5 px-4 pt-1 pb-4">{children}</div>
    </details>
  );
}
