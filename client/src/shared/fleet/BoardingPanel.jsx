// client/src/shared/fleet/BoardingPanel.jsx
// Trips of one day and what the driver marked for each student. Used by Super
// Admin, Admin and Bus Head; the server limits it to the user's schools.
import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { fleetGet } from "./fleetApi";
import { Button, Notice, card, input, muted } from "./ui";

const REFRESH_MS = 15000;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const time = (iso) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }) : "";

const STATUS = {
  BOARDED: { label: "Boarded", color: "#15803D" },
  DROPPED: { label: "Got off", color: "#15803D" },
  ABSENT: { label: "Not on bus", color: "#B91C1C" },
  notComing: { label: "Not coming (parent)", color: "#6B7280" },
  none: { label: "Not marked", color: "#92400E" },
};

const REASON = { TRAFFIC: "traffic", BREAKDOWN: "breakdown", ROAD: "road closed", WEATHER: "rain" };

function Trip({ trip, showSchoolName }) {
  const [open, setOpen] = useState(trip.status === "ACTIVE");
  const count = (s) => trip.students.filter((x) => x.status === s).length;
  const notComing = trip.students.filter((x) => !x.status && x.notComing).length;
  const facts = [
    trip.session === "DROP" ? `${count("DROPPED")} got off` : `${count("BOARDED")} boarded`,
    `${count("ABSENT")} not on bus`,
    notComing ? `${notComing} not coming` : "",
    count(null) - notComing > 0 ? `${count(null) - notComing} not marked` : "",
  ].filter(Boolean);
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <div style={{ ...card, padding: 0 }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", background: "none", border: 0, textAlign: "left", cursor: "pointer", color: "#111827" }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontWeight: 800, fontSize: 15 }}>
            {trip.regNo} · {trip.session === "DROP" ? "Evening drop" : "Morning pickup"}
            {trip.status === "ACTIVE" && <span style={{ color: "#15803D", fontSize: 12.5, marginLeft: 8 }}>Running</span>}
          </span>
          <span style={{ ...muted, display: "block", marginTop: 2 }}>
            {[showSchoolName && trip.schoolName, trip.driverName, `${time(trip.startedAt)}${trip.endedAt ? ` – ${time(trip.endedAt)}` : ""}`].filter(Boolean).join(" · ")}
          </span>
          {trip.delay && (
            <span style={{ display: "block", fontSize: 13, fontWeight: 700, marginTop: 4, color: "#B45309" }}>
              Late{REASON[trip.delay.reason] ? `: ${REASON[trip.delay.reason]}` : ""}
              {trip.delay.minutes ? `, about ${trip.delay.minutes} min` : ""} (reported {time(trip.delay.createdAt)})
            </span>
          )}
          <span style={{ display: "block", fontSize: 13, fontWeight: 600, marginTop: 4 }}>
            {trip.students.length ? facts.join(" · ") : "No students on this route"}
          </span>
        </span>
        <Icon size={18} color="#6B7280" style={{ flexShrink: 0 }} />
      </button>
      {open && trip.students.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: "0 16px 8px" }}>
          {trip.students.map((s) => {
            const st = STATUS[s.status || (s.notComing ? "notComing" : "none")];
            return (
              <li key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", borderTop: "1px solid #F3F4F6", fontSize: 14 }}>
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                  <strong>{s.name}</strong>
                  <span style={{ ...muted, display: "block" }}>{s.stopName || "—"}</span>
                </span>
                <span style={{ textAlign: "right", flexShrink: 0, color: st.color, fontWeight: 700 }}>
                  {st.label}
                  <span style={{ ...muted, display: "block", fontWeight: 400 }}>{time(s.markedAt)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function BoardingPanel({ schoolId, showSchoolName }) {
  const [date, setDate] = useState(today);
  const [trips, setTrips] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(
    async (isCurrent = () => true) => {
      const q = new URLSearchParams({ date, ...(schoolId ? { schoolId } : {}) });
      try {
        const d = await fleetGet(`/boarding?${q}`);
        if (!isCurrent()) return;
        setTrips(d.data || []);
        setError("");
      } catch (e) {
        if (isCurrent()) setError(e.message || "Could not load the trips.");
      }
    },
    [date, schoolId],
  );

  useEffect(() => {
    let current = true;
    const isCurrent = () => current;
    setTrips(null);
    load(isCurrent);
    const id = setInterval(() => {
      if (document.visibilityState !== "hidden") load(isCurrent);
    }, REFRESH_MS);
    return () => {
      current = false;
      clearInterval(id);
    };
  }, [load]);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        <input aria-label="Date" type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ ...input, width: "auto" }} />
        {date !== today() && <Button onClick={() => setDate(today())}>Today</Button>}
      </div>
      {error && <Notice>{error}</Notice>}
      {!trips && !error && <p style={muted}>Loading trips…</p>}
      {trips?.length === 0 && (
        <p style={muted}>No trips on this day. Trips appear here when a driver presses Start trip in the driver app.</p>
      )}
      <div style={{ display: "grid", gap: 10 }}>
        {trips?.map((trip) => <Trip key={trip.id} trip={trip} showSchoolName={showSchoolName} />)}
      </div>
    </div>
  );
}
