import { API_URL, authHeaders, fetchJson } from "../liveTracking/liveTracking";

const BASE = `${API_URL}/api/fleet`;

export const fleetGet = (path) => fetchJson(`${BASE}${path}`);

export const fleetSend = (method, path, body) =>
  fetchJson(`${BASE}${path}`, {
    method,
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });

export const schoolQuery = (schoolId) =>
  schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : "";

export const formatWhen = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
    : "—";
