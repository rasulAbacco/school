// client/src/shared/fleet/GpsSourcePanel.jsx
// Choose per bus where its live position comes from. Used by Super Admin,
// Admin and Bus Head; the server limits the list to the user's schools.
import { useCallback, useEffect, useState } from "react";
import { Radio, RefreshCw, Smartphone } from "lucide-react";
import toast from "react-hot-toast";
import { formatAge } from "../liveTracking/liveTracking";
import { fleetGet, fleetSend, schoolQuery } from "./fleetApi";
import { Button, Notice, card, muted } from "./ui";

const REFRESH_MS = 10000;

function Health({ icon: Icon, label, data }) {
  const color = !data ? "#9CA3AF" : data.isStale ? "#B45309" : "#15803D";
  const text = !data
    ? "No signal yet"
    : `${data.isStale ? "Offline" : "Working"} · ${formatAge(data.ageSec)}`;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
      <Icon size={15} color={color} style={{ flexShrink: 0 }} />
      <span style={{ color: "#374151", minWidth: 92 }}>{label}</span>
      <span style={{ color, fontWeight: 600 }}>{text}</span>
    </div>
  );
}

const OPTIONS = [
  { value: "HARDWARE", label: "Bus GPS device", icon: Radio },
  { value: "PHONE", label: "Driver's phone", icon: Smartphone },
];

export default function GpsSourcePanel({ schoolId, showSchoolName }) {
  const [buses, setBuses] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const d = await fleetGet(`/vehicles${schoolQuery(schoolId)}`);
      setBuses(d.data || []);
      setError("");
    } catch (e) {
      setError(e.message || "Could not load buses.");
    }
  }, [schoolId]);

  useEffect(() => {
    setBuses(null);
    load();
    const id = setInterval(() => {
      if (document.visibilityState !== "hidden") load();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  const switchTo = async (bus, source) => {
    if (source === bus.trackingSource || busyId) return;
    const target = source === "PHONE" ? bus.phone : bus.hardware;
    const name = source === "PHONE" ? "the driver's phone" : "the bus GPS device";
    if (
      (!target || target.isStale) &&
      !window.confirm(
        `${name[0].toUpperCase()}${name.slice(1)} is not sending a location for ${bus.regNo} right now. Parents will see the bus as offline until it does.\n\nSwitch anyway?`,
      )
    )
      return;
    setBusyId(bus.id);
    try {
      await fleetSend("PATCH", `/vehicles/${bus.id}/source`, { source });
      toast.success(`${bus.regNo} now uses ${name}`);
      await load();
    } catch (e) {
      toast.error(e.message || "Could not switch.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <p style={{ ...muted, margin: 0, maxWidth: 560 }}>
          The selected source is what parents and staff see on the map. The other
          one keeps recording, so you can switch back at any time.
        </p>
        <Button onClick={load}>
          <RefreshCw size={14} /> Refresh
        </Button>
      </div>
      {error && <Notice>{error}</Notice>}
      {!buses && !error && <p style={muted}>Loading buses…</p>}
      {buses?.length === 0 && <p style={muted}>No active buses in this school yet.</p>}
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))" }}>
        {buses?.map((b) => (
          <section key={b.id} style={card} aria-label={b.regNo}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 16 }}>{b.regNo}</div>
                <div style={muted}>
                  {[b.vehicleName, showSchoolName && b.schoolName].filter(Boolean).join(" · ") || "—"}
                </div>
              </div>
              {b.trip && (
                <span style={{ alignSelf: "flex-start", fontSize: 11, fontWeight: 700, color: "#15803D", background: "#F0FDF4", padding: "3px 9px", borderRadius: 99, whiteSpace: "nowrap" }}>
                  Trip running
                </span>
              )}
            </div>
            <div role="radiogroup" aria-label={`GPS source for ${b.regNo}`} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, background: "#F3F4F6", padding: 4, borderRadius: 10, margin: "12px 0" }}>
              {OPTIONS.map(({ value, label, icon: Icon }) => {
                const on = b.trackingSource === value;
                return (
                  <button
                    key={value}
                    role="radio"
                    aria-checked={on}
                    disabled={busyId === b.id}
                    onClick={() => switchTo(b, value)}
                    style={{
                      display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                      minHeight: 40, border: "none", borderRadius: 8, fontSize: 13, fontWeight: 700,
                      cursor: on ? "default" : "pointer",
                      color: on ? "#fff" : "#4B5563",
                      background: on ? "#4F46E5" : "transparent",
                      opacity: busyId === b.id ? 0.6 : 1,
                    }}
                  >
                    <Icon size={14} /> {label}
                  </button>
                );
              })}
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              <Health icon={Radio} label="GPS device" data={b.hardware} />
              <Health icon={Smartphone} label="Phone" data={b.phone} />
              <div style={{ ...muted, marginTop: 2 }}>
                {b.trip
                  ? `Driving now: ${b.trip.driverName}`
                  : b.drivers.length
                    ? `Driver: ${b.drivers.map((d) => d.name).join(", ")}`
                    : "No driver assigned"}
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
