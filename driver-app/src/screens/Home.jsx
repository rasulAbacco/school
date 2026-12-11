import { useState } from "react";
import { CircleAlert, CircleCheck, RefreshCw, UserRound } from "lucide-react";
import { continueTrip, isNative, startTrip, useTracker } from "../lib/tracker";
import { t } from "../lib/strings";
import { Button, Card, Note } from "../components/ui";

const defaultSession = () => (new Date().getHours() < 12 ? "PICKUP" : "DROP");

function Check({ ok, children, action }) {
  const Icon = ok ? CircleCheck : CircleAlert;
  return (
    <li className={`flex min-h-11 items-center gap-3 text-base font-semibold ${ok ? "text-ok" : "text-bad"}`}>
      <Icon size={22} aria-hidden className="shrink-0" />
      <span className="flex-1">{children}</span>
      {action}
    </li>
  );
}

/** [label, stop] for each line of the round: school, first and last stop, school */
function roundOf(route, session) {
  const all = route?.rounds?.[session] || [];
  if (!all.length) return [];
  const real = all.filter((s) => !s.isSchool);
  const rows = [];
  if (all[0].isSchool) rows.push([t("from"), all[0].name]);
  if (real.length === 1) rows.push([t(`only_${session}`), real[0].name]);
  if (real.length > 1) rows.push([t(`first_${session}`), real[0].name], [t(`last_${session}`), real.at(-1).name]);
  if (all.length > 1 && all.at(-1).isSchool) rows.push([t("to"), all.at(-1).name]);
  return rows;
}

export default function Home({ data, loc, error, loading, openTrip, onRefresh, onProfile, onPermissions }) {
  const { online, pending, notice } = useTracker();
  const [session, setSession] = useState(openTrip?.session || defaultSession());
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState("");
  const { driver, school, bus, route } = data;

  const go = async () => {
    if (loc === "denied" || loc === "ask") return onPermissions();
    setBusy(true);
    setStartError("");
    try {
      if (openTrip) await continueTrip(openTrip, bus.regNo);
      else await startTrip({ session, bus: bus.regNo });
    } catch (e) {
      setStartError(e.message || t("errStart"));
      onRefresh();
    }
    setBusy(false);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top bg-ink px-5 pb-6 text-white">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="m-0 text-2xl font-extrabold wrap-anywhere">{t("hello", { name: driver.name })}</h1>
            <p className="mt-1 mb-0 text-base text-white/80 wrap-anywhere">{school.name}</p>
          </div>
          <button type="button" aria-label={t("refresh")} disabled={loading} onClick={onRefresh} className="flex size-12 shrink-0 items-center justify-center rounded-full bg-ink-2">
            <RefreshCw size={22} className={loading ? "animate-spin" : ""} />
          </button>
          <button type="button" aria-label={t("profile")} onClick={onProfile} className="flex size-12 shrink-0 items-center justify-center rounded-full bg-ink-2">
            <UserRound size={24} />
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-lg content-start gap-4 px-5 py-5">
        {notice && <Note tone="ok">{notice}</Note>}
        {error && <Note tone="bad">{error}</Note>}
        {!bus ? (
          <Note>{t("noBus")}</Note>
        ) : (
          <Card>
            <p className="m-0 text-base text-mute">{t("yourBus")}</p>
            <p className="m-0 text-3xl font-extrabold tracking-wide wrap-anywhere">{bus.regNo}</p>
            <p className="mt-1 mb-0 text-base text-mute">{[bus.name, bus.type].filter(Boolean).join(" · ")}</p>
            <div className="mt-4 border-t border-line pt-4">
              {route ? (
                <>
                  <p className="m-0 text-base text-mute">{t("route")}</p>
                  <p className="m-0 text-lg font-bold wrap-anywhere">{route.name}</p>
                  <dl className="mt-2 mb-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-base">
                    {roundOf(route, openTrip?.session || session).map(([label, name]) => (
                      <div key={label} className="contents">
                        <dt className="text-mute">{label}</dt>
                        <dd className="m-0 font-semibold wrap-anywhere">{name}</dd>
                      </div>
                    ))}
                  </dl>
                  {route.notComing?.[openTrip?.session || session] > 0 && (
                    <p className="mt-3 mb-0 text-base font-bold text-warn">{t("nNotComing", { n: route.notComing[openTrip?.session || session] })}</p>
                  )}
                </>
              ) : (
                <p className="m-0 text-base text-mute">{t("noRoute")}</p>
              )}
            </div>
          </Card>
        )}
        {bus?.trackingSource === "HARDWARE" && <Note tone="info">{t("hardwareNote")}</Note>}

        <ul className="m-0 list-none p-0 px-1">
          <Check
            ok={loc === "granted"}
            action={loc !== "granted" && loc !== "off" && (
              <button type="button" onClick={onPermissions} className="min-h-11 rounded-xl bg-ink px-5 font-bold text-white">{t("fix")}</button>
            )}
          >
            {loc === "off" ? t("locationOff") : loc === "granted" ? t("gpsReady") : t("locationDenied")}
          </Check>
          <Check ok={online}>{online ? t("online") : t("offline")}</Check>
          {pending > 0 && <li className="min-h-11 text-base font-semibold text-warn">{t("waitingUpload", { n: pending })}</li>}
        </ul>
        {!isNative && <Note tone="info">{t("webOnly")}</Note>}
      </main>

      {bus && (
        <footer className="safe-bottom sticky bottom-0 mt-auto border-t border-line bg-white px-5 pt-4">
          <div className="mx-auto grid max-w-lg gap-3">
            {startError && <Note tone="bad">{startError}</Note>}
            {openTrip ? (
              <Note>{t("tripRunning")}</Note>
            ) : (
              <div role="radiogroup" aria-label={t("session")} className="grid grid-cols-2 gap-2 rounded-2xl bg-paper p-1.5">
                {["PICKUP", "DROP"].map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={session === s}
                    onClick={() => setSession(s)}
                    className={`min-h-12 rounded-xl px-2 text-base font-bold ${session === s ? "bg-ink text-white" : "text-mute"}`}
                  >
                    {t(s)}
                  </button>
                ))}
              </div>
            )}
            <Button tone="bus" disabled={busy} onClick={go} className="min-h-20 text-2xl font-extrabold">
              {busy ? t("starting") : openTrip ? t("continueTrip") : t("startTrip")}
            </Button>
          </div>
        </footer>
      )}
    </div>
  );
}
