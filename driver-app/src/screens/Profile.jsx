import { useEffect, useState } from "react";
import { App as NativeApp } from "@capacitor/app";
import { api } from "../lib/api";
import { isNative, openSettings, syncNow, useTracker } from "../lib/tracker";
import { flushMarks } from "../lib/safety";
import { flushRecords, unsentRecords } from "../lib/recordStore";
import { t } from "../lib/strings";
import { Button, Card, Note, Page, Row, Sheet } from "../components/ui";
import { LanguageChoice, VoiceSwitch } from "../components/Settings";

export default function Profile({ data, onBack, onLoggedOut }) {
  const { pending } = useTracker();
  const [version, setVersion] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { driver, school, bus } = data;

  useEffect(() => {
    if (isNative) NativeApp.getInfo().then((i) => setVersion(`${i.version} (${i.build})`), () => {});
  }, []);

  const logout = async () => {
    setBusy(true);
    setError("");
    try {
      await Promise.all([syncNow(), flushMarks(true), flushRecords()]);
      await api("POST", "/logout");
      onLoggedOut();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Page title={t("profile")} onBack={onBack}>
        <Card className="py-2">
          <dl className="m-0">
            <Row label={t("name")}>{driver.name}</Row>
            <Row label={t("mobile")}>{driver.phone}</Row>
            <Row label={t("school")}>{school.name}</Row>
            <Row label={t("bus")}>{bus?.regNo || "—"}</Row>
            <Row label={t("phoneModel")}>{driver.deviceName || "—"}</Row>
            {version && <Row label={t("appVersion")}>{version}</Row>}
          </dl>
        </Card>
        <Card>
          <h2 className="m-0 mb-2 text-base font-bold">{t("language")}</h2>
          <LanguageChoice />
          <div className="mt-3 border-t border-line pt-3"><VoiceSwitch /></div>
        </Card>
        {isNative && (
          <>
            <Note tone="info">{t("permBattery")}</Note>
            <Button tone="plain" onClick={openSettings}>{t("permSettings")}</Button>
          </>
        )}
        <Button tone="plain" onClick={() => setAsking(true)}>{t("logout")}</Button>
      {asking && (
        <Sheet title={t("logoutQuestion")}>
          <div className="mt-4 grid gap-3">
            {pending > 0 && <Note>{t("logoutUnsent", { n: pending })}</Note>}
            {unsentRecords() > 0 && <Note>{t("logoutRecords", { n: unsentRecords() })}</Note>}
            {error && <Note tone="bad">{error}</Note>}
            <Button disabled={busy} onClick={logout}>{t("logout")}</Button>
            <Button tone="plain" disabled={busy} onClick={() => setAsking(false)}>{t("cancel")}</Button>
          </div>
        </Sheet>
      )}
    </Page>
  );
}
