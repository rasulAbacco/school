// Speaks to the driver: "Next stop, Clock Tower". The voice is BusSpeaker.java,
// which picks the best voice on the phone for the chosen language.
import { useSyncExternalStore } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { load, save } from "./store";
import { getLang, t } from "./strings";

const BusVoice = registerPlugin("BusVoice");
const ready = Capacitor.isPluginAvailable("BusVoice");
const LOCALE = { en: "en-IN", kn: "kn-IN", hi: "hi-IN", te: "te-IN" };

let on = true;
const listeners = new Set();
export const useVoiceOn = () =>
  useSyncExternalStore((fn) => (listeners.add(fn), () => listeners.delete(fn)), () => on);

export async function initVoice() {
  on = (await load("voice")) !== false;
}
export function setVoice(value) {
  on = value;
  listeners.forEach((fn) => fn());
  save("voice", value);
  if (on) say(t("say_test"));
  else if (ready) BusVoice.stop().catch(() => {});
  else window.speechSynthesis?.cancel();
}

/** The newest sentence is the right one: an older one is cut off. */
export function say(text) {
  if (!on || !text) return;
  const lang = getLang();
  if (ready) return void BusVoice.speak({ lines: [{ lang, text }], interrupt: true }).catch(() => {});
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LOCALE[lang];
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

/** Is the voice of this language missing on the phone? */
export const voiceMissing = async (lang) =>
  ready && (await BusVoice.status().catch(() => ({})))[lang] === false;
export const getVoices = () => BusVoice.installVoices().catch(() => {});
