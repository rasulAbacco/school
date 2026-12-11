// KM, fuel, weekly check and expenses. Everything is saved on the phone first and sent when
// there is internet. What waits belongs to one driver and survives a logout.
import { useMemo, useSyncExternalStore } from "react";
import { api, getToken } from "./api";
import { dropPhoto, photoBytes } from "./photos";
import { addMonths, dayOf, mergeRecords, monthOf } from "./records";
import { load, save } from "./store";
import { getTracker } from "./tracker";

const TICK_MS = 3000;
const FIRST_WAIT_MS = 15000;
const LONGEST_WAIT_MS = 5 * 60 * 1000;
const DRAFT_MS = 30 * 60 * 1000;

// box: [{ id, kind: RECORD | CORRECTION, record, photos: [{ id, slot, file }], error, serverId }]
// months: { "2026-12": [records of the server] }
let state = { driverId: null, box: [], months: {}, loaded: false };
let drafts = {};
const listeners = new Set();
const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};
const useStore = () =>
  useSyncExternalStore((fn) => (listeners.add(fn), () => listeners.delete(fn)), () => state);
const setBox = (box) => {
  set({ box });
  return save(`recBox:${state.driverId}`, box.length ? box : null);
};
const setMonth = (month, list) => {
  set({ months: { ...state.months, [month]: list } });
  const now = monthOf(dayOf());
  const keep = [now, addMonths(now, -1)];
  save(`recMonths:${state.driverId}`, Object.fromEntries(Object.entries(state.months).filter(([m]) => keep.includes(m))));
};
const waitsFor = () => state.box.filter((i) => !i.error);

/** { all: every known record, waiting: how many are still on the phone } */
export function useRecords() {
  const { box, months, loaded } = useStore();
  return useMemo(
    () => ({ all: mergeRecords(Object.values(months).flat(), box), months, box, loaded, waiting: box.filter((i) => !i.error).length }),
    [box, months, loaded],
  );
}
export const unsentRecords = () => waitsFor().length;

// ── Saving ───────────────────────────────────────────────────────────────────
const part = (r) => (r.type === "KM" ? `${r.vehicleId}|${r.date}|${r.startKm == null ? "END" : "START"}` : null);

/** New record, or (with `id`) a record changed before it was sent. */
export async function saveRecord(record, photos, id) {
  const free = (i) => i.kind === "RECORD" && !i.serverId && i.id !== sendingId;
  const old = state.box.find((i) => free(i) && (i.id === id || (part(record) && part(i.record) === part(record))));
  // It was sent in the meantime: the school decides about the change
  if (id && !old) return saveCorrection(id, record);
  const item = {
    id: old?.id || crypto.randomUUID(),
    kind: "RECORD",
    record: { ...record, createdAt: old?.record.createdAt || new Date().toISOString() },
    photos,
  };
  old?.photos.filter((p) => !photos.some((n) => n.id === p.id)).forEach((p) => dropPhoto(p.file));
  await setBox(old ? state.box.map((i) => (i.id === old.id ? item : i)) : [...state.box, item]);
  hurry();
}
export async function saveCorrection(recordId, values, reason = "") {
  const item = { id: crypto.randomUUID(), kind: "CORRECTION", recordId, values, reason, at: new Date().toISOString(), photos: [] };
  await setBox([...state.box.filter((i) => i.kind !== "CORRECTION" || i.recordId !== recordId), item]);
  hurry();
}
/** A photo taken out of a form: a saved record may still need its file */
export const forgetPhoto = (p) => state.box.some((i) => i.photos.some((x) => x.id === p.id)) || dropPhoto(p.file);
export function removeUnsent(ids) {
  const gone = state.box.filter((i) => ids.includes(i.id) && i.id !== sendingId && !i.serverId);
  gone.flatMap((i) => i.photos).forEach((p) => dropPhoto(p.file));
  return setBox(state.box.filter((i) => !gone.includes(i)));
}

// ── Sending ──────────────────────────────────────────────────────────────────
let sendingId = null;
let running = null;
let nextTry = 0;
let wait = FIRST_WAIT_MS;
export function hurry() {
  nextTry = 0;
  wait = FIRST_WAIT_MS;
  return flushRecords();
}
export function flushRecords() {
  if (!getToken() || !state.driverId) return Promise.resolve();
  running ??= sendAll()
    .catch(() => {
      nextTry = Date.now() + wait;
      wait = Math.min(wait * 2, LONGEST_WAIT_MS);
    })
    .finally(() => {
      running = null;
      sendingId = null;
    });
  return running;
}
const update = (id, patch) => setBox(state.box.map((i) => (i.id === id ? { ...i, ...patch } : i)));

async function sendAll() {
  const owner = state.driverId;
  for (;;) {
    // Photos come last: slow ones must not hold up the next record
    const item = waitsFor().find((i) => !i.serverId) || waitsFor()[0];
    if (!item || state.driverId !== owner) return;
    sendingId = item.id;
    try {
      let { serverId } = item;
      if (!serverId) {
        const { data } =
          item.kind === "CORRECTION"
            ? await api("POST", `/records/${item.recordId}/corrections`, { id: item.id, values: item.values, reason: item.reason })
            : await api("POST", "/records", { ...item.record, id: item.id });
        if (state.driverId !== owner) return;
        putServer(data);
        await update(item.id, { serverId: data.id });
        if (item.photos.length) continue;
        serverId = data.id;
      }
      for (const p of item.photos) {
        const bytes = await photoBytes(p.file);
        if (bytes) {
          try {
            const { data } = await api("POST", `/records/${serverId}/photos?id=${p.id}&slot=${p.slot}`, new Blob([bytes], { type: "image/jpeg" }));
            if (state.driverId === owner) putServer(data);
          } catch (e) {
            if (!refused(e)) throw e; // a refused photo must not hold up the rest
          }
        }
        dropPhoto(p.file);
      }
      if (state.driverId !== owner) return;
      await setBox(state.box.filter((i) => i.id !== item.id));
    } catch (e) {
      if (!refused(e)) throw e;
      await update(item.id, { error: e.code });
    }
  }
}
/** Our server always says why with a code. Without one (old server, proxy) try again later. */
const refused = (e) => e.code && e.code !== "LOGIN_REQUIRED" && e.status >= 400 && e.status < 500 && e.status !== 429;

function putServer(record) {
  const months = Object.fromEntries(Object.entries(state.months).map(([m, list]) => [m, list.filter((r) => r.id !== record.id)]));
  const month = monthOf(record.date);
  set({ months });
  setMonth(month, [...(months[month] || []), record]);
}

// ── Reading ──────────────────────────────────────────────────────────────────
export async function fetchMonth(month) {
  const owner = state.driverId;
  const { data } = await api("GET", `/records?month=${month}`);
  if (state.driverId === owner) setMonth(month, data);
}
export async function refreshRecords() {
  await hurry();
  const now = monthOf(dayOf());
  await Promise.all([fetchMonth(now), fetchMonth(addMonths(now, -1))]).catch(() => {});
}
export const photoLink = async (id) => (await api("GET", `/records/photos/${id}`)).data.url;

// ── Half-filled forms: kept for a while, because some phones close the app behind the camera ──
export const getDraft = (key) => {
  const d = drafts[key];
  return d && Date.now() - d.at < DRAFT_MS ? d.value : null;
};
export function setDraft(key, value) {
  if (value) drafts = { ...drafts, [key]: { at: Date.now(), value } };
  else {
    const { [key]: _gone, ...rest } = drafts;
    drafts = rest;
  }
  save(`recDrafts:${state.driverId}`, drafts);
}

// ── Start-up / end ───────────────────────────────────────────────────────────
export async function openRecords(driverId) {
  if (state.driverId === driverId) return;
  const [box, months, kept] = await Promise.all(["recBox", "recMonths", "recDrafts"].map((k) => load(`${k}:${driverId}`)));
  drafts = kept || {};
  set({ driverId, box: box || [], months: months || {}, loaded: true });
}
export const closeRecords = () => {
  if (state.driverId) save(`recMonths:${state.driverId}`, null);
  drafts = {};
  set({ driverId: null, box: [], months: {}, loaded: false });
};
let wasOnline = false;
setInterval(() => {
  const { online } = getTracker();
  if (online && !wasOnline) hurry();
  else if (online && Date.now() > nextTry && waitsFor().length) flushRecords();
  wasOnline = online;
}, TICK_MS);
