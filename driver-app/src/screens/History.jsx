// "My records": one kind, month by month
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, CloudUpload, ImageIcon } from "lucide-react";
import { CHECKS, addMonths, dayOf, monthOf, pricePerLitre, problemsOf, totalKm, totals } from "../lib/records";
import { fetchMonth, photoLink, removeUnsent, useRecords } from "../lib/recordStore";
import { photoUrl } from "../lib/photos";
import { dateText, monthText, num, t, timeText } from "../lib/strings";
import { useTracker } from "../lib/tracker";
import { Button, Card, Note, Page, Row, Sheet } from "../components/ui";

const money = (n) => `₹${num(n)}`;
const km = (n) => (n == null ? "—" : `${num(n)} km`);

function headline(r) {
  if (r.type === "KM") return totalKm(r) !== null ? km(totalKm(r)) : t(r.startKm == null ? "noStart" : "noEnd");
  if (r.type === "CHECK") return problemsOf(r.checks).length ? t("nProblems", { n: problemsOf(r.checks).length }) : t("allGood");
  return money(r.amount);
}
function second(r) {
  if (r.type === "KM") return `${km(r.startKm)} → ${km(r.endKm)}`;
  if (r.type === "CHECK") return problemsOf(r.checks).map((k) => t(`check_${k}`)).join(", ");
  if (r.type === "FUEL") return `${t(`fuel_${r.fuelType}`)} · ${num(r.litres)} ${t("litre")}`;
  return t(`cat_${r.category}`);
}
function Status({ r }) {
  const [tone, key] = r.error
    ? ["bad", "recFailed"]
    : r.waiting
      ? ["warn", "recWaiting"]
      : r.correction?.status === "PENDING"
        ? ["warn", "recFixPending"]
        : r.type === "EXPENSE"
          ? { PENDING: ["warn", "st_PENDING"], APPROVED: ["ok", "st_APPROVED"], REJECTED: ["bad", "st_REJECTED"] }[r.status]
          : r.status === "REJECTED" ? ["bad", "st_REJECTED"] : ["ok", "recSent"];
  const tones = { ok: "bg-[#DFF5E7] text-[#0B5A2C]", warn: "bg-[#FFF4D6] text-[#6B4000]", bad: "bg-[#FDE7E5] text-[#8C1D18]" };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-base font-bold ${tones[tone]}`}>
      {key === "recWaiting" && <CloudUpload size={18} aria-hidden />} {t(key)}
    </span>
  );
}

function Photo({ photo }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    (photo.file ? photoUrl(photo.file) : photoLink(photo.id)).then(setUrl, () => setFailed(true));
  };
  useEffect(load, [photo.id]);
  if (failed) return <Button tone="plain" onClick={load}>{t("photoShow")}</Button>;
  return url ? <img src={url} alt="" onError={() => setFailed(true)} className="max-h-80 w-full rounded-xl bg-paper object-contain" /> : <p className="m-0 text-mute">{t("loading")}</p>;
}

function Details({ r, photos, onClose, onEdit, onRemove }) {
  const [sure, setSure] = useState(false);
  const rows = [
    [t("recDate"), [dateText(r.date), r.time && timeText(r.time)].filter(Boolean).join(", ")],
    [t("bus"), r.regNo],
    ...(r.type === "KM" ? [[t("startKm"), km(r.startKm)], [t("endKm"), km(r.endKm)], [t("totalKm"), km(totalKm(r))]] : []),
    ...(r.type === "FUEL" ? [[t("fuelType"), t(`fuel_${r.fuelType}`)], [t("litres"), num(r.litres)], [t("price"), money(pricePerLitre(r))]] : []),
    ...(r.type === "EXPENSE" ? [[t("category"), t(`cat_${r.category}`)], [t("description"), r.description]] : []),
    ...(r.type === "CHECK" ? Object.keys(CHECKS).map((k) => [t(`check_${k}`), [t(`answer_${r.checks[k]?.value}`), r.checks[k]?.note].filter(Boolean).join(": "), problemsOf(r.checks).includes(k) ? "bad" : "ok"]) : []),
    ...(r.payment ? [[t("amount"), money(r.amount)], [t("payment"), t(`pay_${r.payment}`)]] : []),
    ...(r.place ? [[t(r.type === "FUEL" ? "pump" : "shop"), r.place]] : []),
    ...(r.odometer != null && r.odometer !== "" ? [[t("odometer"), km(r.odometer)]] : []),
    [t("remarks"), r.remarks],
  ].filter(([, value]) => value);
  const ownUnsent = r.waiting || r.error;
  return (
    <Sheet title={t(r.type === "KM" ? "km" : r.type === "FUEL" ? "fuelOne" : r.type === "CHECK" ? "check" : "expenseOne")}>
      <div className="-mx-1 mt-3 grid max-h-[58dvh] gap-4 overflow-y-auto px-1">
        <div><Status r={r} /></div>
        {r.error && <Note tone="bad">{t(`recErr_${r.error}`)}</Note>}
        {r.reviewNote && <Note tone={r.status === "REJECTED" ? "bad" : "info"}>{t("schoolSays", { text: r.reviewNote })}</Note>}
        {r.correction?.error && <Note tone="bad">{t(`recErr_${r.correction.error}`)}</Note>}
        {r.correction?.status === "REJECTED" && <Note tone="bad">{t("recFixRejected")}</Note>}
        <dl className="m-0">{rows.map(([label, value, tone]) => <Row key={label} label={label} tone={tone}>{value}</Row>)}</dl>
        {photos.map((p) => <Photo key={p.id} photo={p} />)}
      </div>
      <div className="mt-4 grid gap-3">
        {sure ? (
          <Button tone="bad" onClick={onRemove}>{t("recDeleteYes")}</Button>
        ) : (
          <>
            {(!ownUnsent || r.type !== "KM") && r.correction?.status !== "PENDING" && r.status !== "REJECTED" && (
              <Button onClick={onEdit}>{t(ownUnsent ? "recEdit" : "recWrong")}</Button>
            )}
            {ownUnsent && <Button tone="plain" onClick={() => setSure(true)}>{t("recDelete")}</Button>}
          </>
        )}
        <Button tone="plain" onClick={sure ? () => setSure(false) : onClose}>{t(sure ? "cancel" : "close")}</Button>
      </div>
    </Sheet>
  );
}

export default function History({ type, onBack, onEdit }) {
  const { all, months, box } = useRecords();
  const { online } = useTracker();
  const now = monthOf(dayOf());
  const [month, setMonth] = useState(now);
  const [failed, setFailed] = useState(false);
  const [shownId, setShownId] = useState(null);
  useEffect(() => {
    let current = true;
    setFailed(false);
    fetchMonth(month).catch(() => current && setFailed(true));
    return () => void (current = false);
  }, [month, online]);
  // The phone's back button closes the open record first
  useEffect(() => {
    if (!shownId) return;
    const close = (e) => {
      e.preventDefault();
      setShownId(null);
    };
    window.addEventListener("app:back", close);
    return () => window.removeEventListener("app:back", close);
  }, [shownId]);

  const list = all.filter((r) => r.type === type && monthOf(r.date) === month);
  const sum = totals(list);
  const shown = list.find((r) => r.id === shownId);
  const photosOf = (r) => {
    const ids = r.boxIds || [r.boxId || r.id];
    const local = box.filter((i) => ids.includes(i.id)).flatMap((i) => i.photos);
    return [...(r.photos || []).filter((p) => !local.some((l) => l.id === p.id)), ...local];
  };
  return (
    <Page title={t(`history_${type}`)} onBack={onBack}>
      <div className="flex items-center justify-between rounded-2xl bg-white p-1.5">
        <button type="button" aria-label={t("monthBefore")} onClick={() => setMonth(addMonths(month, -1))} className="flex size-14 items-center justify-center rounded-xl active:bg-paper"><ChevronLeft size={28} /></button>
        <strong className="text-xl">{monthText(month)}</strong>
        <button type="button" aria-label={t("monthAfter")} disabled={month === now} onClick={() => setMonth(addMonths(month, 1))} className="flex size-14 items-center justify-center rounded-xl active:bg-paper disabled:opacity-30"><ChevronRight size={28} /></button>
      </div>
      {type !== "CHECK" && (
        <p className="m-0 flex flex-wrap items-baseline justify-between gap-x-4 rounded-2xl bg-ink p-5 text-lg text-white">
          {t("total")}
          <strong className="text-3xl tabular-nums">{type === "KM" ? km(sum.km) : money(type === "FUEL" ? sum.fuel : sum.expense)}</strong>
          {type === "FUEL" && <span className="w-full text-right text-lg">{num(sum.litres)} {t("litre")}</span>}
        </p>
      )}
      {failed && <Note>{t(months[month] ? "historyOld" : "historyOffline")}</Note>}
      {!list.length && !failed && <p className="my-8 text-center text-lg text-mute">{t(months[month] ? "historyEmpty" : "loading")}</p>}
      <ul className="m-0 grid list-none gap-3 p-0">
        {list.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => setShownId(r.id)} className="block w-full rounded-2xl bg-white p-4 text-left active:bg-line">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-base text-mute">{dateText(r.date)}</span>
                <strong className={`text-xl tabular-nums ${r.type === "CHECK" ? (problemsOf(r.checks).length ? "text-bad" : "text-ok") : ""}`}>{headline(r)}</strong>
              </span>
              <span className="mt-1 block text-lg font-semibold wrap-anywhere">{second(r)}</span>
              <span className="mt-2 flex items-center justify-between gap-3">
                <Status r={r} />
                {photosOf(r).length > 0 && <ImageIcon size={22} aria-hidden className="text-mute" />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {shown && (
        <Details
          r={shown}
          photos={photosOf(shown)}
          onClose={() => setShownId(null)}
          onEdit={() => onEdit({ record: shown, sent: !(shown.waiting || shown.error), photos: photosOf(shown).filter((p) => p.file) })}
          onRemove={() => { removeUnsent(shown.boxIds || [shown.boxId || shown.id]); setShownId(null); }}
        />
      )}
    </Page>
  );
}
