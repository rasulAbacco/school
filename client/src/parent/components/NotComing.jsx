// client/src/parent/components/NotComing.jsx
// "Not coming today": tells the driver that the child does not take the bus.
import { useEffect, useState } from "react";
import { API_URL, authHeaders, fetchJson } from "../../shared/liveTracking/liveTracking";

const TRIPS = [
  { key: "PICKUP", label: "Morning" },
  { key: "DROP", label: "Evening" },
];

export default function NotComing({ studentId, studentName, pickupType }) {
  const [days, setDays] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const url = `${API_URL}/api/parent/vehicle-tracking/not-coming?studentId=${encodeURIComponent(studentId)}`;

  useEffect(() => {
    let current = true;
    setDays(null);
    fetchJson(url)
      .then((d) => current && setDays(d.data))
      .catch(() => {}); // server without this feature yet: no card
    return () => {
      current = false;
    };
  }, [url]);

  if (!days?.length) return null;
  const trips = TRIPS.filter((t) => !["PICKUP", "DROP"].includes(pickupType) || pickupType === t.key);

  const toggle = async (date, session, notComing) => {
    setBusy(date + session);
    setError("");
    try {
      const d = await fetchJson(url, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ date, session, notComing }),
      });
      setDays(d.data);
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  };

  return (
    <section style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 14, padding: "14px 16px" }}>
      <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: "#111827" }}>Not taking the bus?</h3>
      <p style={{ margin: "3px 0 12px", fontSize: 13, color: "#6B7280", lineHeight: 1.45 }}>
        Tap the trip {studentName || "your child"} will miss. The driver sees it at once.
      </p>
      {days.map((day, i) => (
        <div key={day.date} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: i ? 8 : 0 }}>
          <span style={{ width: 74, flexShrink: 0, fontSize: 13.5, fontWeight: 700, color: "#374151" }}>{i ? "Tomorrow" : "Today"}</span>
          {trips.map(({ key, label }) => {
            const off = day[key];
            return (
              <button
                key={key}
                type="button"
                aria-pressed={off}
                aria-label={`${i ? "Tomorrow" : "Today"} ${label}: ${off ? "not coming" : "coming"}`}
                disabled={!!busy}
                onClick={() => toggle(day.date, key, !off)}
                style={{
                  flex: 1,
                  minHeight: 46,
                  borderRadius: 10,
                  border: `1.5px solid ${off ? "#B91C1C" : "#D1D5DB"}`,
                  background: off ? "#FEF2F2" : "#fff",
                  color: off ? "#B91C1C" : "#111827",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                  opacity: busy === day.date + key ? 0.5 : 1,
                }}
              >
                {label}
                <span style={{ display: "block", fontSize: 11.5, fontWeight: 600 }}>{off ? "Not coming" : "Coming"}</span>
              </button>
            );
          })}
        </div>
      ))}
      {error && <p role="alert" style={{ margin: "10px 0 0", fontSize: 13, color: "#B91C1C" }}>{error}</p>}
    </section>
  );
}
