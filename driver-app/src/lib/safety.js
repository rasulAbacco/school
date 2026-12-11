// Students on the bus, "bus is late" and SOS. Everything is stored on the phone first and sent
// again until the server has it, also when the internet is away.
import { useSyncExternalStore } from "react";
import { api, getToken } from "./api";
import { load, save } from "./store";
import { addMark, dropMark, dueMarks, withoutSent } from "./marks";
import { getTracker, whereNow } from "./tracker";

const TICK_MS = 2000;
const CHECK_SOS_MS = 8000;
const LATE_OLD_MS = 20 * 60 * 1000; // news this old would only confuse parents

// marks: shown status per student; queue: not yet on the server; sos: see sendSos;
// late: { id, tripId, reason, minutes, at, sent, failed }
let state = { tripId: null, marks: {}, queue: [], sos: null, late: null };
const listeners = new Set();
const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
  if (patch.queue) save("markQueue", patch.queue.length ? patch.queue : null);
  if ("sos" in patch) save("sos", patch.sos);
  if ("late" in patch) save("late", patch.late);
};
export const useSafety = () =>
  useSyncExternalStore((fn) => (listeners.add(fn), () => listeners.delete(fn)), () => state);

/** Status to show: the driver's own newest tap, else what the server has. */
export const statusOf = (safety, student) =>
  safety.marks[student.id] !== undefined ? safety.marks[student.id] : student.status;
export const isWaiting = (safety, id) => safety.queue.some((m) => m.tripId === safety.tripId && m.studentId === id);

/** Called for the running trip with the server's answer (may be from before). */
export function openTripSafety(tripId, serverAlert) {
  if (state.tripId !== tripId) {
    const marks = Object.fromEntries(state.queue.filter((m) => m.tripId === tripId).map((m) => [m.studentId, m.status]));
    set({ tripId, marks });
    if (state.sos && state.sos.tripId !== tripId) set({ sos: null });
  }
  // SOS sent before the app was reinstalled or its data cleared
  if (serverAlert && !state.sos) set({ sos: { ...serverAlert, tripId, sent: true } });
}

export function markStudent(tripId, student, status) {
  const key = { tripId, studentId: student.id };
  const now = statusOf(state, student);
  const marks = { ...state.marks };
  if (now === status) {
    // The same button again takes back a tap that was not sent yet
    if (!isWaiting(state, student.id)) return;
    delete marks[student.id];
    return set({ marks, queue: dropMark(state.queue, key) });
  }
  marks[student.id] = status;
  set({ marks, queue: addMark(state.queue, { ...key, status, at: Date.now() }) });
}

let sending = null;
export function flushMarks(hurry = false) {
  sending ??= send(hurry).catch(() => {}).finally(() => (sending = null));
  return sending;
}
async function send(hurry) {
  if (!getToken()) return;
  for (;;) {
    const batch = dueMarks(state.queue, Date.now(), { hurry });
    if (!batch.length) return;
    try {
      await api("POST", "/trip/students", {
        tripId: batch[0].tripId,
        marks: batch.map(({ studentId, status, at }) => ({ studentId, status, ago: Date.now() - at })),
      });
    } catch (e) {
      // 400/404/410: this trip will never accept them. Anything else: try again later.
      if (![400, 404, 410].includes(e.status)) throw e;
    }
    set({ queue: withoutSent(state.queue, batch) });
  }
}

// ── Bus is late ──────────────────────────────────────────────────────────────
export function reportLate(tripId, reason, minutes) {
  set({ late: { id: crypto.randomUUID(), tripId, reason, minutes, at: Date.now() } });
  pushLate();
}
let telling = false;
async function pushLate() {
  const { late } = state;
  if (telling || !late || late.sent || late.failed || !getToken()) return;
  if (Date.now() - late.at > LATE_OLD_MS) return set({ late: null });
  telling = true;
  const result = (patch) => state.late?.id === late.id && set({ late: { ...late, ...patch } });
  try {
    const { id, tripId, reason, minutes } = late;
    await api("POST", "/trip/delay", { id, tripId, reason, ...(minutes ? { minutes } : {}) });
    result({ sent: true });
  } catch (e) {
    if ([400, 404, 410, 429].includes(e.status)) result({ failed: true });
  }
  telling = false;
}
export const closeLate = () => set({ late: null });

// ── SOS ──────────────────────────────────────────────────────────────────────
/** sos: { id, tripId, at, sent, seenAt, resolvedAt } */
export function sendSos(tripId) {
  if (state.sos && !state.sos.resolvedAt) return;
  set({ sos: { id: crypto.randomUUID(), tripId, at: Date.now(), sent: false, ...whereNow() } });
  pushSos();
}
let pushing = false;
async function pushSos() {
  const { sos } = state;
  if (pushing || !sos || sos.sent || !getToken()) return;
  pushing = true;
  try {
    const { data } = await api("POST", "/sos", { ...sos, ...whereNow() });
    if (state.sos?.id === sos.id) set({ sos: { ...state.sos, ...data, sent: true } });
    else cancelOnServer(data.id); // cancelled while it was being sent
  } catch (e) {
    if ([404, 410].includes(e.status) && state.sos?.id === sos.id) set({ sos: { ...sos, failed: true } });
  }
  pushing = false;
}
const cancelOnServer = (id) => api("POST", `/sos/${id}/cancel`);

export async function cancelSos() {
  const { sos } = state;
  if (!sos) return;
  if (sos.sent) await cancelOnServer(sos.id); // throws without internet: the school would still react
  set({ sos: null });
}
export const closeSos = () => set({ sos: null });

async function checkSos() {
  const { sos } = state;
  if (!sos?.sent || sos.resolvedAt) return;
  const { data } = await api("GET", `/sos/${sos.id}`);
  if (state.sos?.id === sos.id && (data.seenAt !== sos.seenAt || data.resolvedAt !== sos.resolvedAt))
    set({ sos: { ...state.sos, ...data } });
}

// ── Start-up / end ───────────────────────────────────────────────────────────
export async function initSafety() {
  state = { ...state, queue: (await load("markQueue")) || [], sos: await load("sos"), late: await load("late") };
  listeners.forEach((fn) => fn());
  let checked = 0;
  setInterval(() => {
    const { trip, online } = getTracker();
    if (state.sos && !state.sos.sent) pushSos(); // also when the phone only thinks it is offline
    if (online && state.late) pushLate();
    if (online && state.queue.length) flushMarks(!trip);
    if (state.sos?.sent && Date.now() - checked > CHECK_SOS_MS) {
      checked = Date.now();
      checkSos().catch(() => {});
    }
  }, TICK_MS);
}
export const clearSafety = () => set({ tripId: null, marks: {}, queue: [], sos: null, late: null });
