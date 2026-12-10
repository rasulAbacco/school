// server/src/vehicle/trackingSource.service.js
// Which GPS source is selected for a bus (HARDWARE | PHONE), and which one was
// selected in the past. Read by the live hub, so ETA, parent alerts and every
// dashboard follow the same choice.
import { prisma } from "../config/db.js";

const TTL_MS = 3000; // other server instances notice a switch within 3 s
const TIMELINE_TTL_MS = 10000;

const cache = new Map(); // vehicleId → { at, source }
const timelineCache = new Map(); // vehicleId → { at, logs }

const normalize = (s) => (s === "PHONE" ? "PHONE" : "HARDWARE");

/** Map vehicleId → "HARDWARE" | "PHONE" */
export async function getTrackingSources(vehicleIds) {
  const now = Date.now();
  const out = new Map();
  const missing = [];
  for (const id of new Set(vehicleIds)) {
    const hit = cache.get(id);
    if (hit && now - hit.at < TTL_MS) out.set(id, hit.source);
    else missing.push(id);
  }
  if (missing.length) {
    const rows = await prisma.schoolVehicle.findMany({
      where: { id: { in: missing } },
      select: { id: true, trackingSource: true },
    });
    for (const r of rows) {
      const source = normalize(r.trackingSource);
      cache.set(r.id, { at: now, source });
      out.set(r.id, source);
    }
  }
  return out;
}

export async function getTrackingSource(vehicleId) {
  return (await getTrackingSources([vehicleId])).get(vehicleId) || "HARDWARE";
}

export function forgetTrackingSource(vehicleId) {
  cache.delete(vehicleId);
  timelineCache.delete(vehicleId);
}

/**
 * Split [from, to] into parts by the source that was selected at that time, so
 * trip history shows what people saw and never mixes the two sources.
 * Returns [{ source, from, to }] (oldest first).
 */
export async function getSourceSegments(vehicleId, from, to) {
  const now = Date.now();
  let hit = timelineCache.get(vehicleId);
  if (!hit || now - hit.at > TIMELINE_TTL_MS) {
    const logs = await prisma.vehicleSourceLog.findMany({
      where: { vehicleId },
      orderBy: { createdAt: "asc" },
      select: { previousSource: true, newSource: true, createdAt: true },
    });
    hit = { at: now, logs };
    timelineCache.set(vehicleId, hit);
    if (timelineCache.size > 5000) timelineCache.clear();
  }
  const { logs } = hit;
  if (!logs.length)
    return [{ source: await getTrackingSource(vehicleId), from, to }];

  const segments = [];
  let source = normalize(logs[0].previousSource);
  let start = new Date(0);
  for (const l of [...logs, null]) {
    const end = l ? l.createdAt : new Date(8.64e15);
    const a = start > from ? start : from;
    const b = end < to ? end : to;
    if (a < b) segments.push({ source, from: a, to: b });
    if (l) {
      source = normalize(l.newSource);
      start = l.createdAt;
    }
  }
  return segments;
}
