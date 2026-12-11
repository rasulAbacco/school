import { useCallback, useEffect, useRef, useState } from "react";
import { App as NativeApp } from "@capacitor/app";
import { api, loadToken, setToken, whenLoggedOut } from "./lib/api";
import { load, save } from "./lib/store";
import { clearNotice, getTracker, initTracker, isNative, locationState, reconcile, stopForLogout, syncNow, useTracker } from "./lib/tracker";
import { clearSafety, initSafety } from "./lib/safety";
import { initLang, t, useLang } from "./lib/strings";
import { closeRecords, openRecords, refreshRecords } from "./lib/recordStore";
import { initVoice } from "./lib/voice";
import { Button, Note } from "./components/ui";
import Login from "./screens/Login";
import Permissions from "./screens/Permissions";
import Home from "./screens/Home";
import Trip from "./screens/Trip";
import Profile from "./screens/Profile";
import KmForm from "./screens/KmForm";
import MoneyForm from "./screens/MoneyForm";
import CheckForm from "./screens/CheckForm";
import History from "./screens/History";

export default function App() {
  useLang(); // draw everything again in the new language
  const { trip, online } = useTracker();
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [loginNotice, setLoginNotice] = useState("");
  const [data, setData] = useState(null); // answer of /my-bus, kept for offline use
  const [openTrip, setOpenTrip] = useState(null);
  const [loc, setLoc] = useState("granted");
  const [screen, setScreen] = useState("home"); // home | profile | permissions | form:FUEL | history:FUEL
  const [edit, setEdit] = useState(null); // the record being corrected
  const [saved, setSaved] = useState(""); // "Saved." on the home screen
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const go = useCallback((next, record = null) => {
    setEdit(record);
    setScreen(next);
    window.scrollTo(0, 0);
  }, []);
  // A form opened from the records goes back there
  const back = () => {
    const [kind, type] = screenRef.current.split(":");
    go(kind === "form" && editRef.current ? `history:${type}` : "home");
  };
  const editRef = useRef(edit);
  editRef.current = edit;
  const backRef = useRef(back);
  backRef.current = back;

  const leave = useCallback(async (notice = "") => {
    await setToken(null);
    await stopForLogout();
    clearSafety();
    closeRecords(); // what is not sent yet stays on the phone for this driver
    await save("myBus", null);
    setData(null);
    setOpenTrip(null);
    setScreen("home");
    setLoginNotice(notice);
    setLoggedIn(false);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoc(await locationState());
    try {
      const r = await api("GET", "/my-bus");
      if (r.token) await setToken(r.token);
      setData(r.data);
      await save("myBus", r.data);
      await openRecords(r.data.driver.id);
      refreshRecords().catch(() => {});
      setOpenTrip(await reconcile(r.data.trip));
      setError("");
    } catch (e) {
      // The home screen already shows "No internet" in its status list
      const shown = e.offline && (await load("myBus"));
      if (e.code !== "LOGIN_REQUIRED") setError(shown ? "" : e.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let off = [];
    whenLoggedOut(() => leave(t("sessionEnded")));
    (async () => {
      initLang(await load("lang"), (code) => save("lang", code));
      await initVoice();
      const token = await loadToken();
      const known = await load("myBus");
      setData(known);
      if (known && token) await openRecords(known.driver.id);
      await initSafety();
      await initTracker();
      setLoggedIn(!!token);
      setReady(true);
      if (token) {
        const p = await locationState();
        if (p === "ask" || p === "denied") setScreen("permissions");
        refresh();
      }
      if (!isNative) return;
      off = await Promise.all([
        NativeApp.addListener("resume", () => {
          if (!screenRef.current) return;
          locationState().then(setLoc);
          syncNow();
        }),
        NativeApp.addListener("backButton", () => {
          // An open sheet on the trip screen closes first (see Trip.jsx)
          if (!window.dispatchEvent(new Event("app:back", { cancelable: true }))) return;
          if (!["home", "permissions"].includes(screenRef.current)) backRef.current();
          else NativeApp.minimizeApp(); // never close the app during a trip
        }),
      ]);
    })();
    return () => off.forEach((l) => l.remove());
  }, [leave, refresh]);

  // Trip started or ended → reload the bus details
  const tripId = trip?.id || null;
  const lastTrip = useRef(null);
  useEffect(() => {
    if (lastTrip.current && !tripId && loggedIn) refresh();
    lastTrip.current = tripId;
  }, [tripId, loggedIn, refresh]);

  // Back online: get fresh data without the driver pressing anything
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current && loggedIn && !tripId) refresh();
    wasOnline.current = online;
  }, [online, loggedIn, tripId, refresh]);

  // Notices such as "Trip ended" disappear by themselves
  const { notice } = useTracker();
  useEffect(() => {
    if (!notice || getTracker().trip) return;
    const id = setTimeout(clearNotice, 8000);
    return () => clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    if (!saved) return;
    const id = setTimeout(() => setSaved(""), 8000);
    return () => clearTimeout(id);
  }, [saved]);

  // Follow the phone's location switch during a trip
  useEffect(() => {
    if (!tripId) return;
    const id = setInterval(() => locationState().then(setLoc), 10000);
    return () => clearInterval(id);
  }, [tripId]);

  if (!ready) return <div className="min-h-dvh bg-ink" />;
  if (!loggedIn)
    return (
      <Login
        notice={loginNotice}
        onDone={async () => {
          const p = await locationState();
          setLoc(p);
          setScreen(p === "ask" || p === "denied" ? "permissions" : "home");
          setLoggedIn(true);
          refresh();
        }}
      />
    );
  if (screen === "permissions")
    return (
      <Permissions
        initial={loc}
        onDone={async () => {
          setLoc(await locationState());
          setScreen("home");
        }}
      />
    );
  if (trip) return <Trip loc={loc} />;
  if (!data)
    return (
      <div className="safe-top grid min-h-dvh content-center gap-4 bg-ink px-5 pb-10">
        {error ? <Note tone="bad">{error}</Note> : <p className="text-center text-lg text-white">{t("loading")}</p>}
        {error && <Button onClick={refresh} disabled={loading}>{t("refresh")}</Button>}
        {error && <Button tone="plain" onClick={() => leave()}>{t("logout")}</Button>}
      </div>
    );
  if (screen === "profile")
    return <Profile data={data} onBack={() => setScreen("home")} onLoggedOut={() => leave()} />;
  const [kind, type] = screen.split(":");
  if (kind === "history") return <History key={type} type={type} onBack={back} onEdit={(record) => go(`form:${type}`, record)} />;
  if (kind === "form" && (data.bus || edit)) {
    const Form = { KM: KmForm, CHECK: CheckForm }[type] || MoneyForm;
    return (
      <Form
        key={edit?.record.id || type}
        type={type}
        bus={data.bus || { id: edit.record.vehicleId, regNo: edit.record.regNo }}
        edit={edit}
        onBack={back}
        onSaved={(text) => { go("home"); setSaved(text); }}
        onCorrect={(record) => go("form:KM", { record, sent: true })}
      />
    );
  }
  return (
    <Home
      key={openTrip?.id || "home"}
      data={data}
      loc={loc}
      error={error}
      loading={loading}
      openTrip={openTrip}
      onRefresh={refresh}
      onProfile={() => go("profile")}
      saved={saved}
      onOpen={(next) => { setSaved(""); go(next); }}
      onPermissions={() => setScreen("permissions")}
    />
  );
}
