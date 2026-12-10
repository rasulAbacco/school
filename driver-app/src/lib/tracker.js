// Trip tracking. The real work is done by Android's foreground service: it
// reads the GPS and sends each location itself, also with the screen locked or
// the app swiped away. This file starts and stops it and uploads leftovers.
import { useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { Network } from "@capacitor/network";
import { Geolocation } from "@capacitor/geolocation";
import { BackgroundGeolocation } from "@capgo/background-geolocation";
import { API_URL, api, getToken } from "./api";
import { load, save } from "./store";
import { syncLog } from "./sync";
import { t } from "./strings";

export const isNative = Capacitor.isNativePlatform();
const INTERVAL_MS = 4000;
const SYNC_MS = 10000;

// ── State shown on the screens ───────────────────────────────────────────────
let state = {
  trip: null, // { id, session, startedAt, bus } while tracking
  fix: null, // { at, lat, lng, speed (m/s), bearing, accuracy, simulated }
  lastSentAt: null,
  pending: 0,
  online: navigator.onLine,
  notice: null,
};
const listeners = new Set();
const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};
export const useTracker = () =>
  useSyncExternalStore((fn) => (listeners.add(fn), () => listeners.delete(fn)), () => state);
export const getTracker = () => state;
export const clearNotice = () => set({ notice: null });

/** Position to send along, if it is recent */
export const whereNow = () =>
  state.fix && Date.now() - state.fix.at < 120000 ? { latitude: state.fix.lat, longitude: state.fix.lng } : {};

let lastFix = null; // newest location of this trip
let endedId = null; // ended here; an answer already on its way may still call it running

// ── Permissions ──────────────────────────────────────────────────────────────
/** "granted" | "denied" | "ask" | "off" (location switched off on the phone) */
export async function locationState() {
  if (!isNative) return "granted";
  try {
    const p = await Geolocation.checkPermissions();
    if (p.location === "granted") return "granted";
    // coarse granted + fine missing = "Approximate" was chosen; not enough
    return p.location === "denied" ? "denied" : "ask";
  } catch {
    return "off"; // the plugin throws when location services are disabled
  }
}
export async function askPermissions() {
  if (!isNative) return "granted";
  await BackgroundGeolocation.requestPermissions({
    permissions: ["location", "notification"],
  }).catch(() => {});
  return locationState();
}
export const openSettings = () => BackgroundGeolocation.openSettings().catch(() => {});

// ── Native service ───────────────────────────────────────────────────────────
const onLocation = (loc, error) => {
  if (error || !loc) return;
  lastFix = loc;
  set({
    fix: {
      at: Date.now(),
      lat: loc.latitude,
      lng: loc.longitude,
      speed: loc.speed,
      bearing: loc.bearing,
      accuracy: loc.accuracy,
      simulated: !!loc.simulated,
    },
  });
};

async function startService(trip) {
  if (!isNative) return;
  const options = {
    backgroundTitle: t("notiTitle"),
    backgroundMessage: t("notiText", { bus: trip.bus }),
    requestPermissions: false,
    stale: false,
    distanceFilter: 0, // keep reporting at stops, so the bus is not shown as offline
    minIntervalMs: INTERVAL_MS,
    networkFallback: true,
    url: `${API_URL}/api/driver/location`,
    headers: { Authorization: `Bearer ${getToken()}`, "X-Trip-Id": trip.id },
    locationLog: true,
    locationLogSqlite: true,
    locationLogMaxEntries: 20000, // more than 20 hours
  };
  try {
    await BackgroundGeolocation.start(options, onLocation);
  } catch (e) {
    if (e?.code !== "ALREADY_STARTED") throw e;
    await BackgroundGeolocation.stop();
    await BackgroundGeolocation.start(options, onLocation);
  }
}
const stopService = () => (isNative ? BackgroundGeolocation.stop().catch(() => {}) : null);

// ── Trips ────────────────────────────────────────────────────────────────────
const here = () =>
  lastFix ? { latitude: lastFix.latitude, longitude: lastFix.longitude } : {};

async function beginTracking(trip) {
  // Remember which trip the stored locations belong to
  const trips = ((await load("trips")) || []).filter((x) => x.id !== trip.id).slice(-9);
  trips.push({ id: trip.id, from: new Date(trip.startedAt).getTime() });
  await save("trips", trips);
  await save("trip", trip);
  try {
    await startService(trip);
  } catch (e) {
    await save("trip", null);
    throw e;
  }
  lastFix = null;
  set({ trip, fix: null, lastSentAt: null, notice: null });
}

export async function startTrip({ session, bus }) {
  await flushEnd();
  const { data } = await api("POST", "/trip/start", { session });
  const trip = { id: data.id, session: data.session, startedAt: data.startedAt, bus };
  try {
    await beginTracking(trip);
  } catch (e) {
    // Never leave a trip running that sends no location
    await api("POST", "/trip/end", { tripId: trip.id }).catch(() => save("pendingEnd", { tripId: trip.id }));
    const off = (await locationState()) === "off";
    throw { message: off ? t("locationOff") : t("errStart"), cause: e };
  }
}

async function stopTracking(notice) {
  await stopService();
  await save("trip", null);
  await save("tripRoute", null); // has the names of students: not kept after the trip
  set({ trip: null, fix: null, notice });
}

export async function endTrip() {
  const { trip } = state;
  if (!trip) return;
  endedId = trip.id;
  await save("pendingEnd", { tripId: trip.id, ...here() });
  await stopTracking(null);
  const sent = await flushEnd().then(() => true, () => false);
  set({ notice: sent ? t("tripEnded") : t("tripEndedOffline") });
  syncNow();
}

/** Report an ended trip. Keeps it for later when there is no internet. */
async function flushEnd() {
  const end = await load("pendingEnd");
  if (!end) return;
  try {
    await api("POST", "/trip/end", end);
  } catch (e) {
    if (e.status !== 404) throw e;
  }
  await save("pendingEnd", null);
}

/**
 * Compare with the server's answer. Returns the trip that may be continued
 * (for example after a login on a new phone), or null.
 */
export async function reconcile(serverTrip) {
  const end = await load("pendingEnd");
  if (end && end.tripId === serverTrip?.id) {
    flushEnd().catch(() => {});
    return null;
  }
  if (state.trip && state.trip.id !== serverTrip?.id) await stopTracking(t("tripClosedBySchool"));
  return serverTrip && !state.trip && serverTrip.id !== endedId ? serverTrip : null;
}
export const continueTrip = (trip, bus) =>
  beginTracking({ id: trip.id, session: trip.session, startedAt: trip.startedAt, bus });

/** The session is gone (other phone, password reset, deactivated). */
export async function stopForLogout() {
  await stopTracking(null);
  if (isNative) await BackgroundGeolocation.clearLocationLog().catch(() => {});
  await Promise.all(["trips", "pendingEnd", "tripRoute", "tripProgress"].map((k) => save(k, null)));
  lastFix = null;
  set({ pending: 0, lastSentAt: null });
}

// ── Offline upload ───────────────────────────────────────────────────────────
let newestSent = 0; // GPS time of the newest location the server has
let syncing = null;
export function syncNow() {
  if (!getToken()) return Promise.resolve();
  syncing ??= runSync().catch(() => {}).finally(() => (syncing = null));
  return syncing;
}

async function runSync() {
  if (state.online) await flushEnd().catch(() => {});
  if (!isNative) return;
  const result = await syncLog({
    online: state.online,
    trips: (await load("trips")) || [],
    log: {
      read: async (o) => (await BackgroundGeolocation.getLocationLog(o)).entries,
      clear: (upToId) => BackgroundGeolocation.clearLocationLog({ upToId }),
    },
    post: (tripId, points) => api("POST", "/location/batch", { tripId, points }),
  });
  // GPS time and the phone's clock can differ, so only ask "is there a newer
  // one?" and show the time on this phone.
  const newer = (result.lastSentAt || 0) > newestSent;
  if (newer) newestSent = result.lastSentAt;
  set({ pending: result.pending, ...(newer ? { lastSentAt: Date.now() } : {}) });
  if (state.trip && result.closed.includes(state.trip.id))
    await stopTracking(t("tripClosedBySchool"));
}

// ── Start-up ─────────────────────────────────────────────────────────────────
export async function initTracker() {
  set({ online: (await Network.getStatus()).connected });
  Network.addListener("networkStatusChange", ({ connected }) => {
    set({ online: connected });
    if (connected) syncNow();
  });
  // The app was closed during a trip: connect to the running service again
  const trip = await load("trip");
  if (trip && getToken()) {
    try {
      await startService(trip);
      set({ trip });
    } catch {
      set({ trip, notice: t("errStart") });
    }
  }
  syncNow();
  setInterval(() => {
    if (state.trip || state.pending) syncNow();
  }, SYNC_MS);
}
/** After "turn on location": try again to run the service for this trip. */
export const resumeService = () => state.trip && startService(state.trip);
