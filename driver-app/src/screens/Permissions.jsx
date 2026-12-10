import { useState } from "react";
import { Bell, MapPin, ShieldCheck } from "lucide-react";
import { askPermissions, locationState, openSettings } from "../lib/tracker";
import { t } from "../lib/strings";
import { Button, Note } from "../components/ui";

function Item({ icon: Icon, title, children }) {
  return (
    <li className="flex gap-4">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white text-ink">
        <Icon size={24} aria-hidden />
      </span>
      <div>
        <h2 className="m-0 text-lg font-bold">{title}</h2>
        <p className="mt-0.5 mb-0 text-base leading-snug text-mute">{children}</p>
      </div>
    </li>
  );
}

export default function Permissions({ initial, onDone }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setBusy(true);
    const next = await fn();
    setBusy(false);
    if (next === "granted" || next === "off") onDone();
    else setState(next === "ask" ? "denied" : next);
  };
  const blocked = state === "denied";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top bg-ink px-6 pb-6 text-white">
        <div className="mx-auto max-w-lg">
          <h1 className="mt-2 mb-0 text-3xl font-extrabold">{t("permTitle")}</h1>
          <p className="mt-2 mb-0 text-lg leading-snug text-white/80">{t("permIntro")}</p>
        </div>
      </header>
      <main className="safe-bottom mx-auto flex w-full max-w-lg flex-1 flex-col px-6 pt-6">
      <ul className="mt-0 mb-6 grid list-none gap-6 p-0">
        <Item icon={ShieldCheck} title={t("permWhenTitle")}>{t("permWhen")}</Item>
        <Item icon={MapPin} title={t("permLocTitle")}>{t("permLoc")}</Item>
        <Item icon={Bell} title={t("permNotiTitle")}>{t("permNoti")}</Item>
      </ul>
      <div className="mt-auto grid gap-3">
        {blocked ? <Note tone="bad">{t("permDenied")}</Note> : <Note tone="info">{t("permBattery")}</Note>}
        {blocked ? (
          <>
            <Button tone="bus" onClick={openSettings}>{t("permSettings")}</Button>
            <Button tone="plain" disabled={busy} onClick={() => run(locationState)}>{t("permCheck")}</Button>
          </>
        ) : (
          <Button tone="bus" disabled={busy} onClick={() => run(askPermissions)}>{t("permAllow")}</Button>
        )}
      </div>
      </main>
    </div>
  );
}
