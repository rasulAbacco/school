// client/src/superAdmin/pages/VehicleTracking/SchoolLocationCard.jsx
// Where the school is. Every bus trip starts and ends there.
import { useEffect, useState } from "react";
import { School } from "lucide-react";
import MapPicker from "../../../shared/liveTracking/MapPicker";
import { API_URL, authHeaders, fetchJson } from "../../../shared/liveTracking/liveTracking";

const URL_ = `${API_URL}/api/vehicles/school-location`;
const button = (main) => ({
  padding: "9px 16px",
  borderRadius: 9,
  border: `1.5px solid ${main ? "#4F46E5" : "#D1D5DB"}`,
  background: main ? "#4F46E5" : "#fff",
  color: main ? "#fff" : "#111827",
  fontWeight: 700,
  fontSize: 13.5,
  cursor: "pointer",
});

export default function SchoolLocationCard({ schoolId, stops = [], onSaved }) {
  const [saved, setSaved] = useState(undefined); // { latitude, longitude, isDefault } | null
  const [place, setPlace] = useState(null); // open editor: { lat, lng } | false = none yet
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setSaved(undefined);
    setPlace(null);
    setError("");
    fetchJson(`${URL_}?schoolId=${encodeURIComponent(schoolId)}`)
      .then((d) => current && setSaved(d.data))
      .catch((e) => current && setError(e.message));
    return () => {
      current = false;
    };
  }, [schoolId]);

  if (saved === undefined && !error) return null;
  const own = saved && !saved.isDefault;
  const editing = place !== null;
  const center = saved ? { lat: saved.latitude, lng: saved.longitude } : stops[0] || null;

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const d = await fetchJson(URL_, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ schoolId, latitude: place.lat, longitude: place.lng }),
      });
      setSaved(d.data);
      setPlace(null);
      onSaved?.();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  return (
    <section
      style={{
        border: `1px solid ${own ? "#E5E7EB" : "#FDE68A"}`,
        background: own ? "#fff" : "#FFFBEB",
        borderRadius: 12,
        padding: "14px 16px",
        marginBottom: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <School size={20} color={own ? "#4F46E5" : "#B45309"} style={{ flexShrink: 0 }} />
        <div style={{ flex: "1 1 240px", minWidth: 0 }}>
          <strong style={{ fontSize: 14.5 }}>School location</strong>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: own ? "#6B7280" : "#92400E" }}>
            {own
              ? `Set: ${saved.latitude}, ${saved.longitude}. Every bus trip starts and ends here.`
              : saved
                ? "This school uses the shared default place. Set its own place, so that trips start and end at the right school."
                : "Not set. Buses start and end at the school, so set it first."}
          </p>
        </div>
        {!editing && (
          <button type="button" style={button(!own)} onClick={() => setPlace(own ? center : false)}>
            {own ? "Change" : "Set on map"}
          </button>
        )}
      </div>
      {error && <p role="alert" style={{ margin: "10px 0 0", fontSize: 13, color: "#B91C1C" }}>{error}</p>}
      {editing && (
        <div style={{ marginTop: 12 }}>
          <MapPicker value={place || null} onPick={setPlace} center={center} others={stops} height={340} />
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button type="button" disabled={!place || busy} onClick={save} style={{ ...button(true), opacity: !place || busy ? 0.5 : 1 }}>
              {busy ? "Saving…" : "Save school location"}
            </button>
            <button type="button" disabled={busy} onClick={() => setPlace(null)} style={button(false)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}
