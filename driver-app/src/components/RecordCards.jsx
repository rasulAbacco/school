// Home screen: the four big buttons, today's numbers and "My records"
import { ChevronRight, ClipboardCheck, Fuel, Gauge, ReceiptText } from "lucide-react";
import { counts, dayOf, totals, weekOf } from "../lib/records";
import { useRecords } from "../lib/recordStore";
import { num, t } from "../lib/strings";
import { Note } from "./ui";

const KINDS = [
  ["KM", "km", Gauge, "bg-[#E4ECFB] text-[#1F3A6E]"],
  ["FUEL", "fuel", Fuel, "bg-[#FFF0C2] text-[#6B4000]"],
  ["CHECK", "check", ClipboardCheck, "bg-[#DFF5E7] text-[#0B5A2C]"],
  ["EXPENSE", "expense", ReceiptText, "bg-[#F9E3EC] text-[#7A1B44]"],
];

export function RecordCards({ bus, onOpen }) {
  const { all } = useRecords();
  const today = dayOf();
  const ok = all.filter((r) => r.vehicleId === bus.id && counts(r));
  const km = ok.find((r) => r.type === "KM" && r.date === today);
  const checked = ok.some((r) => r.type === "CHECK" && weekOf(r.date) === weekOf(today));
  const hint = {
    KM: km?.startKm == null ? ["doStart"] : km.endKm == null ? ["doEnd"] : ["doneToday", true],
    CHECK: checked ? ["doneWeek", true] : ["dueWeek"],
  };
  return (
    <section aria-label={t("busWork")}>
      <h2 className="mt-2 mb-3 text-xl font-extrabold">{t("busWork")}</h2>
      <div className="grid grid-cols-2 gap-3">
        {KINDS.map(([type, text, Icon, color]) => (
          <button key={type} type="button" onClick={() => onOpen(`form:${type}`)} className="flex min-h-40 flex-col items-start gap-2 rounded-2xl bg-white p-4 text-left active:bg-line">
            <span className={`grid size-14 place-items-center rounded-2xl ${color}`}><Icon size={32} aria-hidden /></span>
            <span className="mt-1 text-xl leading-tight font-extrabold">{t(text)}</span>
            {hint[type] && <span className={`text-base leading-tight font-semibold ${hint[type][1] ? "text-ok" : "text-warn"}`}>{hint[type][1] ? "✓ " : ""}{t(hint[type][0])}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

export function MyRecords({ onOpen }) {
  const { all, waiting, box } = useRecords();
  const sum = totals(all.filter((r) => r.date === dayOf()));
  const failed = box.filter((i) => i.error).length;
  const numbers = [
    ["todayKm", num(sum.km)],
    ["todayFuel", `₹${num(sum.fuel)}`],
    ["todayExpense", `₹${num(sum.expense)}`],
    ["pendingRecords", totals(all).pending],
  ];
  return (
    <>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-ink p-5 text-white">
        {numbers.map(([key, value]) => (
          <div key={key}>
            <dt className="text-base text-white/80">{t(key)}</dt>
            <dd className="m-0 text-2xl font-extrabold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {failed > 0 && <Note tone="bad">{t("recsFailed", { n: failed })}</Note>}
      {waiting > 0 && <Note>{t("recsWaiting", { n: waiting })}</Note>}
      <section aria-label={t("myRecords")}>
        <h2 className="mt-2 mb-3 text-xl font-extrabold">{t("myRecords")}</h2>
        <ul className="m-0 list-none overflow-hidden rounded-2xl bg-white p-0">
          {KINDS.map(([type, , Icon]) => (
            <li key={type} className="border-b border-line last:border-0">
              <button type="button" onClick={() => onOpen(`history:${type}`)} className="flex min-h-16 w-full items-center gap-4 px-4 text-left text-lg font-bold active:bg-paper">
                <Icon size={24} aria-hidden className="shrink-0 text-mute" />
                <span className="flex-1">{t(`history_${type}`)}</span>
                {box.some((i) => i.error && (i.record?.type || i.values?.type) === type) && <span className="size-3 rounded-full bg-bad" />}
                <ChevronRight size={22} aria-hidden className="text-mute" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
