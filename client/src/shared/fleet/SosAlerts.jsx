// client/src/shared/fleet/SosAlerts.jsx
// Red bar on every page of Super Admin, Admin and Bus Head while a driver needs
// help. Rings until somebody presses "I have seen this".
import { useCallback, useEffect, useState } from "react";
import { MapPin, Phone, Siren } from "lucide-react";
import toast from "react-hot-toast";
import { formatWhen, fleetGet, fleetSend } from "./fleetApi";
import { Button } from "./ui";

const CHECK_MS = 10000;
const RING_MS = 4000;

let audio = null;
function ring() {
  try {
    audio ??= new AudioContext();
    audio.resume(); // browsers allow sound only after the first click on the page
    [0, 0.25, 0.5].forEach((at) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(audio.destination);
      osc.start(audio.currentTime + at);
      osc.stop(audio.currentTime + at + 0.15);
    });
  } catch {
    /* no sound on this device */
  }
}

const link = { display: "inline-flex", alignItems: "center", gap: 6, minHeight: 38, padding: "0 12px", borderRadius: 8, background: "#fff", color: "#991B1B", fontSize: 13, fontWeight: 700, textDecoration: "none" };

export default function SosAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      setAlerts((await fleetGet("/alerts")).data || []);
    } catch {
      /* keep what is shown, try again */
    }
  }, []);
  // Checks in the background too: an SOS must not wait until the tab is opened
  useEffect(() => {
    load();
    const id = setInterval(load, CHECK_MS);
    return () => clearInterval(id);
  }, [load]);

  const ringing = alerts.some((a) => !a.seenAt);
  useEffect(() => {
    if (!ringing) return;
    ring();
    const id = setInterval(ring, RING_MS);
    const title = document.title;
    document.title = `SOS! ${title}`;
    return () => {
      clearInterval(id);
      document.title = title;
    };
  }, [ringing]);

  const act = async (alert, what) => {
    if (what === "resolve" && !window.confirm(`Is bus ${alert.regNo} safe? This closes the SOS for everyone.`)) return;
    setBusy(alert.id);
    try {
      await fleetSend("POST", `/alerts/${alert.id}/${what}`);
      await load();
    } catch (e) {
      toast.error(e.message || "That did not work. Try again.");
    }
    setBusy("");
  };

  if (!alerts.length) return null;
  return (
    <div role="alert" style={{ background: "#B91C1C", color: "#fff", maxHeight: "50vh", overflowY: "auto", flexShrink: 0 }}>
      {alerts.map((a) => (
        <div key={a.id} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "10px 16px", padding: "12px 16px", borderBottom: "1px solid rgba(255,255,255,.25)" }}>
          <Siren size={26} style={{ flexShrink: 0 }} aria-hidden />
          <div style={{ flex: "1 1 220px", minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 16 }}>SOS: bus {a.regNo}</div>
            <div style={{ fontSize: 13.5 }}>
              {a.driverName} · {a.schoolName} · {formatWhen(a.createdAt)}
              {a.seenAt ? " · Seen" : ""}
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <a style={link} href={`tel:+91${a.driverPhone}`}><Phone size={15} aria-hidden /> {a.driverPhone}</a>
            {a.latitude != null && a.longitude != null && (
              <a style={link} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${a.latitude},${a.longitude}`}>
                <MapPin size={15} aria-hidden /> Show on map
              </a>
            )}
            {a.seenAt ? (
              <Button disabled={busy === a.id} onClick={() => act(a, "resolve")}>Bus is safe, close SOS</Button>
            ) : (
              <Button disabled={busy === a.id} onClick={() => act(a, "seen")}>I have seen this</Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
