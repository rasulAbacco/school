// Emergency: tell the school, call 112, call the school
import { useState } from "react";
import { Phone } from "lucide-react";
import { cancelSos, closeSos, sendSos, useSafety } from "../lib/safety";
import { t } from "../lib/strings";
import { Button, Note, Sheet } from "./ui";

const Call = ({ number, children }) => (
  <a href={`tel:${number}`} className="flex min-h-14 items-center justify-center gap-2.5 rounded-2xl border-2 border-line bg-white px-5 text-lg font-bold text-ink no-underline active:bg-paper">
    <Phone size={22} aria-hidden /> {children}
  </a>
);

export default function Sos({ tripId, schoolPhone, onClose }) {
  const { sos } = useSafety();
  const [error, setError] = useState("");
  const phone = String(schoolPhone || "").replace(/[^\d+]/g, "");
  const cancel = async () => {
    setError("");
    try {
      await cancelSos();
      onClose();
    } catch {
      setError(t("sosCancelFailed"));
    }
  };

  let status = null;
  if (sos?.resolvedAt) status = <Note tone="ok">{t("sosResolved")}</Note>;
  else if (sos?.seenAt) status = <Note tone="ok">{t("sosSeen")}</Note>;
  else if (sos?.sent) status = <Note tone="info">{t("sosSent")}</Note>;
  else if (sos) status = <Note tone="bad">{t(sos.failed ? "sosFailed" : "sosSending")}</Note>;

  return (
    <Sheet title={t(sos ? "sosTitle" : "sosQuestion")}>
      <div className="mt-3 grid gap-3">
        {status || <p className="m-0 text-lg text-mute">{t("sosExplain")}</p>}
        {error && <Note tone="bad">{error}</Note>}
        {!sos && <Button tone="bad" className="min-h-18 text-2xl font-extrabold" onClick={() => sendSos(tripId)}>{t("sosSend")}</Button>}
        <Call number="112">{t("call112")}</Call>
        {phone.length >= 5 && <Call number={phone}>{t("callSchool")}</Call>}
        {sos && !sos.resolvedAt && !sos.failed && <Button tone="plain" onClick={cancel}>{t("sosCancel")}</Button>}
        <Button tone="plain" onClick={() => { if (sos?.resolvedAt || sos?.failed) closeSos(); onClose(); }}>{t("close")}</Button>
      </div>
    </Sheet>
  );
}
