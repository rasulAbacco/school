import { useEffect, useState } from "react";
import { Device } from "@capacitor/device";
import { endTrip, isNative, resumeService, useTracker } from "../lib/tracker";
import { ago, t } from "../lib/strings";
import { Button, Card, Note, Row, Sheet } from "../components/ui";

const clock = (iso) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
const duration = (iso) => {
  const min = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
};

export default function Trip({ data, loc }) {
  const { trip, fix, lastSentAt, pending, online, notice } = useTracker();
  const [battery, setBattery] = useState(null);
  const [asking, setAsking] = useState(false);
  const [ending, setEnding] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    const read = () => Device.getBatteryInfo().then(setBattery, () => {});
    read();
    const a = setInterval(() => tick((n) => n + 1), 1000);
    const b = setInterval(read, 60000);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, []);

  // Location was switched on again (or allowed again): restart the service
  useEffect(() => {
    if (loc === "granted" && notice) Promise.resolve(resumeService()).catch(() => {});
  }, [loc, notice]);

  if (!trip) return null;
  const quiet = fix ? (Date.now() - fix.at) / 1000 : (Date.now() - new Date(trip.startedAt)) / 1000;
  const searching = !fix || quiet > 20;
  const good = !searching && fix.accuracy <= 50;
  const unsentFor = (Date.now() - (lastSentAt || new Date(trip.startedAt))) / 1000;
  const level = Number.isFinite(battery?.batteryLevel) ? Math.round(battery.batteryLevel * 100) : null;
  const live = isNative && online && !searching && unsentFor < 45;

  let warning = null;
  if (!isNative) warning = t("webOnly");
  else if (loc === "off") warning = t("locationOff");
  else if (loc !== "granted") warning = t("locationDenied");
  else if (fix?.simulated) warning = t("mockNote");
  else if (!online) warning = t("offlineNote");
  else if (searching && quiet > 45) warning = t("gpsNote");
  else if (!searching && unsentFor > 60) warning = t("stuckNote");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top bg-ink px-5 pb-6 text-white">
        <div className="mx-auto max-w-lg">
          <p className="m-0 flex items-center gap-2 text-base font-bold text-bus">
            <span className={`size-3 rounded-full ${live ? "bg-[#4ADE80]" : "bg-bus"}`} aria-hidden />
            {t("tripOn")} · {t(trip.session)}
          </p>
          <h1 className="mt-1 mb-0 text-4xl font-extrabold tracking-wide wrap-anywhere">{trip.bus}</h1>
          {data?.route && <p className="mt-1 mb-0 text-base text-white/80 wrap-anywhere">{data.route.name}</p>}
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-lg content-start gap-4 px-5 py-5">
        {warning ? <Note>{warning}</Note> : <Note tone="ok">{t("lockNote")}</Note>}
        <Card className="py-2">
          <dl className="m-0">
            <Row label={t("gps")} tone={searching ? "bad" : good ? "ok" : "warn"}>
              {searching ? t("gpsSearching") : good ? t("gpsGood") : t("gpsWeak")}
            </Row>
            <Row label={t("accuracy")}>{searching ? "—" : `${Math.round(fix.accuracy)} m`}</Row>
            <Row label={t("internet")} tone={online ? "ok" : "bad"}>{online ? t("connected") : t("notConnected")}</Row>
            <Row label={t("lastSent")}>{ago(lastSentAt)}</Row>
            <Row label={t("savedOffline")} tone={pending ? "warn" : undefined}>
              {pending ? t("nWaiting", { n: pending }) : t("allSent")}
            </Row>
            <Row label={t("battery")} tone={level !== null && level <= 15 && !battery.isCharging ? "bad" : undefined}>
              {level === null ? "—" : `${level}%${battery.isCharging ? `, ${t("charging")}` : ""}`}
            </Row>
            <Row label={t("started")}>{clock(trip.startedAt)}</Row>
            <Row label={t("duration")}>{duration(trip.startedAt)}</Row>
          </dl>
        </Card>
      </main>
      <footer className="safe-bottom sticky bottom-0 mt-auto border-t border-line bg-white px-5 pt-4">
        <div className="mx-auto max-w-lg">
          <Button tone="bad" onClick={() => setAsking(true)} className="min-h-18 text-2xl font-extrabold">{t("endTrip")}</Button>
        </div>
      </footer>
      {asking && (
        <Sheet title={t("endQuestion")}>
          <p className="mt-2 mb-5 text-lg text-mute">{t("endExplain")}</p>
          <div className="grid gap-3">
            <Button tone="bad" disabled={ending} onClick={() => { setEnding(true); endTrip(); }}>
              {ending ? t("ending") : t("endYes")}
            </Button>
            <Button tone="plain" disabled={ending} onClick={() => setAsking(false)}>{t("keepDriving")}</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
