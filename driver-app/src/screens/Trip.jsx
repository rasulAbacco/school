import { Component, Suspense, lazy, useEffect, useState } from "react";
import { Device } from "@capacitor/device";
import { KeepAwake } from "@capacitor-community/keep-awake";
import { Clock, Info, Users } from "lucide-react";
import { endTrip, isNative, resumeService, useTracker } from "../lib/tracker";
import { distance, stopView } from "../lib/progress";
import { useTripRoute } from "../lib/useTripRoute";
import { useGuide } from "../lib/useGuide";
import { flushMarks, useSafety } from "../lib/safety";
import { ago, t } from "../lib/strings";
import { Button, Note, Row, Sheet } from "../components/ui";
import { VoiceSwitch } from "../components/Settings";
import Students, { isOpen } from "../components/Students";
import Late from "../components/Late";
import Sos from "../components/Sos";

const TripMap = lazy(() => import("../components/TripMap")); // large, so only when needed

const clock = (iso) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
const duration = (iso) => {
  const min = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000));
  return min < 60 ? t("min", { n: min }) : t("hourMin", { h: Math.floor(min / 60), n: min % 60 });
};
const away = (m) =>
  m < 1000 ? t("metresAway", { n: Math.round(m / 10) * 10 }) : t("kmAway", { n: (m / 1000).toFixed(1) });

// A map problem must never take the End trip button away
class MapGuard extends Component {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  render() {
    return this.state.broken ? <NoMap /> : this.props.children;
  }
}
const NoMap = () => <div className="p-5"><Note tone="info">{t("mapFailed")}</Note></div>;

const NONE = [];
export default function Trip({ loc }) {
  const { trip, fix, lastSentAt, pending, online, notice } = useTracker();
  const { route, failed, progress } = useTripRoute(trip, fix, online);
  const remind = useGuide(trip, route?.stops || NONE, progress);
  const safety = useSafety();
  const [battery, setBattery] = useState(null);
  const [sheet, setSheet] = useState(null); // null | "details" | "students" | "late" | "sos" | "end"
  const [ending, setEnding] = useState(false);
  const [noMap, setNoMap] = useState(false);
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

  // The map stays visible while it is open; the power button still locks the phone
  useEffect(() => {
    if (!isNative) return;
    KeepAwake.keepAwake().catch(() => {});
    return () => void KeepAwake.allowSleep().catch(() => {});
  }, []);

  useEffect(() => {
    if (!sheet || ending) return;
    const close = (e) => {
      e.preventDefault();
      setSheet(null);
    };
    window.addEventListener("app:back", close);
    return () => window.removeEventListener("app:back", close);
  }, [sheet, ending]);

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
  if (remind && !warning) warning = t("finishNote");

  const stops = route?.stops || [];
  const { stop, atStop, toSchool, number, total } = stopView(stops, progress);
  const here = atStop ? stop : null;
  let small = t(trip.session);
  let big;
  if (stop) {
    if (toSchool) small = t(here ? "atSchool" : `toSchool_${trip.session}`);
    else if (number) small = `${here ? t("atStop") : t("nextStop")} · ${t("stopOf", { n: number, total })}`;
    big = stop.name;
  } else if (stops.length) big = t("allStopsDone");
  else if (route) big = t("noStops");
  else big = failed ? t("stopsFailed") : t("stopsLoading");
  const facts = [stop && !here && !searching && away(distance(fix, stop)), stop?.time].filter(Boolean).join(" · ");
  const speed = !searching && fix.speed > 0.8 ? Math.round(fix.speed * 3.6) : 0;

  const students = route?.students || [];
  const open = students.filter((s) => isOpen(safety, s));
  const openHere = here ? open.filter((s) => s.stopId === here.stopId).length : 0;
  const { sos } = safety;
  const sosBar = sos && (sos.resolvedAt ? "sosBarResolved" : sos.seenAt ? "sosBarSeen" : sos.sent ? "sosBarSent" : "sosBarSending");

  return (
    <div className="fixed inset-0 flex flex-col">
      <header className="safe-top relative bg-ink pr-24 pb-4 pl-5 text-white">
        <button type="button" onClick={() => setSheet("sos")} className="absolute right-4 bottom-4 size-16 rounded-full border-3 border-white bg-bad text-lg font-extrabold text-white active:opacity-85">{t("sos")}</button>
        <p className="m-0 text-base font-bold text-bus">{small}</p>
        <h1 className={`mt-0.5 mb-0 line-clamp-2 font-extrabold wrap-anywhere ${stop ? "text-3xl" : "text-xl"}`}>{big}</h1>
        {facts && <p className="mt-1 mb-0 text-lg text-white/85">{facts}</p>}
      </header>
      {sosBar && (
        <button type="button" onClick={() => setSheet("sos")} className={`min-h-12 px-5 text-left text-base font-bold text-white ${sos.seenAt || sos.resolvedAt ? "bg-ok" : "bg-bad"}`}>{t(sosBar)}</button>
      )}
      <main className="relative min-h-0 flex-1 bg-[#EEF1F6]">
        {noMap ? <NoMap /> : (
          <MapGuard>
            <Suspense fallback={null}>
              <TripMap fix={fix} stale={searching} route={route} progress={progress} online={online} onFail={() => setNoMap(true)} />
            </Suspense>
          </MapGuard>
        )}
        {route && (
          <button type="button" onClick={() => setSheet("late")} className="absolute bottom-14 left-26 flex min-h-14 items-center gap-2 rounded-full bg-white px-4 text-base font-bold text-ink shadow-[0_2px_10px_rgba(20,33,61,.3)] active:bg-paper">
            <Clock size={22} aria-hidden /> {t("late")}
          </button>
        )}
        {warning && <div className="absolute inset-x-3 top-3 shadow-lg"><Note>{warning}</Note></div>}
        <div className="absolute bottom-12 left-4 grid size-18 content-center justify-items-center rounded-full bg-white shadow-[0_2px_10px_rgba(20,33,61,.3)]">
          <span className="text-2xl leading-none font-extrabold tabular-nums">{searching ? "–" : speed}</span>
          <span className="mt-0.5 text-xs font-bold text-mute">{t("kmh")}</span>
        </div>
      </main>
      <footer className="safe-bottom bg-white px-5 pt-3">
        <div className="mx-auto max-w-lg">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="m-0 flex min-w-0 items-center gap-2.5 text-base font-bold">
              <span className={`size-3 shrink-0 rounded-full ${live ? "bg-[#22A559]" : "bg-bus-dark"}`} aria-hidden />
              <span className="min-w-0 wrap-anywhere">{trip.bus} · {searching ? t("gpsSearching") : duration(trip.startedAt)}</span>
            </p>
            <button type="button" onClick={() => setSheet("details")} className="flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl px-2 text-base font-bold text-ink active:bg-paper">
              <Info size={20} aria-hidden /> {t("details")}
            </button>
          </div>
          <div className="flex gap-3">
            {students.length > 0 && (
              <Button tone={openHere ? "bus" : "plain"} onClick={() => setSheet("students")} className="flex min-h-16 items-center justify-center gap-2.5 px-2!">
                <Users size={24} aria-hidden className="shrink-0" />
                <span className="text-left leading-tight">
                  {t("students")}
                  <span className="block text-sm font-semibold">
                    {openHere ? t("studentsAtStop", { n: openHere }) : open.length ? t("studentsLeft", { n: open.length }) : t("studentsDone")}
                  </span>
                </span>
              </Button>
            )}
            <Button tone="bad" onClick={() => setSheet("end")} className="min-h-16 px-2! text-xl font-extrabold">{t("endTrip")}</Button>
          </div>
        </div>
      </footer>
      {sheet === "details" && (
        <Sheet title={trip.bus}>
          <p className="mt-1 mb-2 text-base text-mute">{[route?.name, t(trip.session)].filter(Boolean).join(" · ")}</p>
          <dl className="m-0 max-h-[42dvh] overflow-y-auto">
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
          </dl>
          <div className="mt-2 border-t border-line pt-2"><VoiceSwitch /></div>
          <p className="mt-3 mb-4 text-base text-mute">{t("lockNote")}</p>
          <Button tone="plain" onClick={() => setSheet(null)}>{t("close")}</Button>
        </Sheet>
      )}
      {sheet === "students" && <Students trip={trip} route={route} stopId={stop?.stopId} atStop={atStop} online={online} onClose={() => setSheet(null)} />}
      {sheet === "late" && <Late tripId={trip.id} onClose={() => setSheet(null)} />}
      {sheet === "sos" && <Sos tripId={trip.id} schoolPhone={route?.schoolPhone} onClose={() => setSheet(null)} />}
      {sheet === "end" && (
        <Sheet title={t("endQuestion")}>
          <p className="mt-2 mb-4 text-lg text-mute">{t("endExplain")}</p>
          {students.length > 0 && <div className="mb-4"><Note>{open.length ? t("unmarked", { n: open.length }) : t("noChild")}</Note></div>}
          <div className="grid gap-3">
            {open.length > 0 && <Button tone="bus" disabled={ending} onClick={() => setSheet("students")}>{t("checkStudents")}</Button>}
            <Button tone="bad" disabled={ending} onClick={() => { setEnding(true); flushMarks(true); endTrip(); }}>
              {ending ? t("ending") : t("endYes")}
            </Button>
            <Button tone="plain" disabled={ending} onClick={() => setSheet(null)}>{t("keepDriving")}</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
