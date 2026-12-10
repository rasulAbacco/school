import { useState } from "react";
import { BusFront } from "lucide-react";
import { Device } from "@capacitor/device";
import { api, setToken } from "../lib/api";
import { t } from "../lib/strings";
import { Button, Note } from "../components/ui";

const field =
  "mt-2 block w-full min-h-14 rounded-2xl border-2 border-line bg-white px-4 text-lg font-semibold text-ink focus:border-ink focus:outline-none";

export default function Login({ notice, onDone }) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (phone.replace(/\D/g, "").length < 10) return setError(t("mobileInvalid"));
    if (!password) return setError(t("passwordMissing"));
    setBusy(true);
    setError("");
    try {
      const [id, info] = await Promise.all([Device.getId(), Device.getInfo()]).catch(() => [{}, {}]);
      const { token } = await api("POST", "/login", {
        phone,
        password,
        deviceId: id.identifier,
        deviceName: [info.manufacturer, info.model].filter(Boolean).join(" "),
      });
      await setToken(token);
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-ink">
      <header className="safe-top px-6 pb-8 text-white">
        <span className="mt-6 inline-flex size-16 items-center justify-center rounded-2xl bg-bus text-ink">
          <BusFront size={36} strokeWidth={2.2} aria-hidden />
        </span>
        <h1 className="mt-5 mb-0 text-3xl font-extrabold">{t("loginTitle")}</h1>
        <p className="mt-2 mb-0 text-base text-white/80">{t("loginHint")}</p>
      </header>
      <form onSubmit={submit} noValidate className="safe-bottom flex-1 rounded-t-3xl bg-paper px-6 pt-7">
        <div className="mx-auto grid max-w-lg gap-5">
          {notice && !error && <Note>{notice}</Note>}
          {error && <Note tone="bad">{error}</Note>}
          <label className="text-base font-bold">
            {t("mobile")}
            <input className={field} type="tel" inputMode="numeric" autoComplete="username" maxLength={15} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <div className="relative">
            <label className="text-base font-bold">
              {t("password")}
              <input className={`${field} pr-20`} type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <button type="button" onClick={() => setShow(!show)} className="absolute right-1 bottom-1 min-h-12 min-w-16 rounded-xl text-base font-bold text-ink-2">
              {show ? t("hide") : t("show")}
            </button>
          </div>
          <Button type="submit" tone="bus" disabled={busy} className="mt-2 min-h-16 text-xl">
            {busy ? t("loggingIn") : t("login")}
          </Button>
        </div>
      </form>
    </div>
  );
}
