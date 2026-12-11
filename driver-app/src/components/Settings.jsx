// Language and voice, on the login, profile and trip screens
import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { LANG_NAMES, setLang, t, useLang } from "../lib/strings";
import { getVoices, setVoice, useVoiceOn, voiceMissing } from "../lib/voice";
import { Button, Note } from "./ui";

export function LanguageChoice({ dark = false }) {
  const lang = useLang();
  return (
    <div role="radiogroup" aria-label={t("language")} className={`grid grid-cols-2 gap-1.5 min-[400px]:grid-cols-4 rounded-2xl p-1.5 ${dark ? "bg-ink-2" : "bg-paper"}`}>
      {Object.entries(LANG_NAMES).map(([code, name]) => (
        <button
          key={code}
          type="button"
          role="radio"
          aria-checked={lang === code}
          onClick={() => setLang(code)}
          className={`min-h-12 rounded-xl px-1 text-base font-bold ${lang === code ? (dark ? "bg-bus text-ink" : "bg-ink text-white") : dark ? "text-white" : "text-mute"}`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

export function VoiceSwitch() {
  const on = useVoiceOn();
  const lang = useLang();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let current = true;
    const check = () => document.hidden || voiceMissing(lang).then((x) => current && setMissing(x));
    check();
    document.addEventListener("visibilitychange", check); // back from the download page
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", check);
    };
  }, [lang]);
  const Icon = on ? Volume2 : VolumeX;
  return (
    <div className="grid gap-2.5">
      <button type="button" role="switch" aria-checked={on} onClick={() => setVoice(!on)} className="flex min-h-14 w-full items-center gap-3 text-left">
        <Icon size={24} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1 text-base font-bold">
          {t("voice")}
          <span className="block text-sm font-medium text-mute">{t("voiceHint")}</span>
        </span>
        <span className={`shrink-0 rounded-full px-4 py-2 text-base font-bold ${on ? "bg-ok text-white" : "bg-line text-ink"}`}>{t(on ? "on" : "off")}</span>
      </button>
      {on && missing && (
        <>
          <Note>{t("voiceMissing")}</Note>
          <Button tone="plain" onClick={getVoices}>{t("voiceGet")}</Button>
        </>
      )}
    </div>
  );
}
