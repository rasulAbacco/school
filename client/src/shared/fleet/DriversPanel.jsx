// client/src/shared/fleet/DriversPanel.jsx
// Driver accounts for the driver app. canManage=false → read only (Bus Head).
import { useCallback, useEffect, useState } from "react";
import { KeyRound, Pencil, Plus, Smartphone, Square } from "lucide-react";
import toast from "react-hot-toast";
import { fleetGet, fleetSend, formatWhen, schoolQuery } from "./fleetApi";
import { Button, Field, Notice, card, input, muted } from "./ui";

const EMPTY = { name: "", phone: "", password: "", vehicleId: "", schoolId: "" };

function DriverForm({ initial, buses, schools, onDone, onCancel }) {
  const editing = !!initial.id;
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));
  const options = buses.filter((b) => b.schoolId === form.schoolId);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const body = { name: form.name, phone: form.phone, vehicleId: form.vehicleId || null };
    try {
      if (editing) await fleetSend("PATCH", `/drivers/${initial.id}`, body);
      else
        await fleetSend("POST", "/drivers", {
          ...body,
          schoolId: form.schoolId,
          password: form.password,
        });
      toast.success(editing ? "Driver updated" : "Driver added");
      onDone();
    } catch (err) {
      setError(err.message || "Could not save the driver.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} style={{ ...card, marginBottom: 16, borderColor: "#C7D2FE" }}>
      <h3 style={{ margin: "0 0 14px", fontSize: 15, fontWeight: 800 }}>
        {editing ? `Edit ${initial.name}` : "Add driver"}
      </h3>
      {error && <Notice>{error}</Notice>}
      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))" }}>
        {!editing && schools.length > 1 && (
          <Field label="School">
            <select style={input} required value={form.schoolId} onChange={(e) => setForm((p) => ({ ...p, schoolId: e.target.value, vehicleId: "" }))}>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Driver name">
          <input style={input} required maxLength={100} value={form.name} onChange={set("name")} />
        </Field>
        <Field label="Mobile number" hint="The driver logs in with this number">
          <input style={input} required inputMode="numeric" value={form.phone} onChange={set("phone")} />
        </Field>
        {!editing && (
          <Field label="Password" hint="At least 8 characters. Give it to the driver.">
            <input style={input} required minLength={8} maxLength={72} autoComplete="new-password" value={form.password} onChange={set("password")} />
          </Field>
        )}
        <Field label="Bus">
          <select style={input} value={form.vehicleId || ""} onChange={set("vehicleId")}>
            <option value="">No bus yet</option>
            {options.map((b) => (
              <option key={b.id} value={b.id}>
                {b.regNo}{b.vehicleName ? ` (${b.vehicleName})` : ""}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <Button type="submit" tone="primary" disabled={saving}>{saving ? "Saving…" : "Save driver"}</Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function PasswordForm({ driver, onDone, onCancel }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await fleetSend("POST", `/drivers/${driver.id}/reset-password`, { password });
      toast.success(`New password saved. ${driver.name} must log in again.`);
      onDone();
    } catch (err) {
      setError(err.message || "Could not reset the password.");
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} style={{ marginTop: 12 }}>
      {error && <Notice>{error}</Notice>}
      <Field label="New password" hint="This also logs the driver out of the phone.">
        <input style={input} autoFocus required minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <Button type="submit" tone="primary" disabled={saving}>{saving ? "Saving…" : "Save password"}</Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

const sessionName = (s) => (s === "DROP" ? "Evening drop" : "Morning pickup");

export default function DriversPanel({ schoolId, schools = [], canManage = false, showSchoolName }) {
  const [drivers, setDrivers] = useState(null);
  const [buses, setBuses] = useState([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null); // form values, or null
  const [passwordFor, setPasswordFor] = useState(null);

  const load = useCallback(async () => {
    try {
      const q = schoolQuery(schoolId);
      const [d, b] = await Promise.all([fleetGet(`/drivers${q}`), fleetGet(`/vehicles${q}`)]);
      setDrivers(d.data || []);
      setBuses(b.data || []);
      setError("");
    } catch (e) {
      setError(e.message || "Could not load drivers.");
    }
  }, [schoolId]);

  useEffect(() => {
    setDrivers(null);
    setEditing(null);
    setPasswordFor(null);
    load();
  }, [load]);

  const act = async (question, done, fn) => {
    if (!window.confirm(question)) return;
    try {
      await fn();
      toast.success(done);
    } catch (e) {
      toast.error(e.message || "That did not work.");
    }
    load();
  };
  const finish = () => {
    setEditing(null);
    setPasswordFor(null);
    load();
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <p style={{ ...muted, margin: 0 }}>
          Drivers use the driver app to share the bus location during a trip.
        </p>
        {canManage && !editing && (
          <Button tone="primary" onClick={() => setEditing({ ...EMPTY, schoolId: schoolId || schools[0]?.id || "" })}>
            <Plus size={15} /> Add driver
          </Button>
        )}
      </div>
      {error && <Notice>{error}</Notice>}
      {editing && (
        <DriverForm key={editing.id || "new"} initial={editing} buses={buses} schools={schools} onDone={finish} onCancel={() => setEditing(null)} />
      )}
      {!drivers && !error && <p style={muted}>Loading drivers…</p>}
      {drivers?.length === 0 && !editing && (
        <p style={muted}>No drivers yet.{canManage ? " Add the first one to use phone GPS." : ""}</p>
      )}
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))" }}>
        {drivers?.map((d) => {
          const trip = d.lastTrip;
          const running = trip?.status === "ACTIVE";
          return (
            <section key={d.id} style={{ ...card, background: d.isActive ? "#fff" : "#F9FAFB" }} aria-label={d.name}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: 15.5, overflowWrap: "anywhere" }}>{d.name}</div>
                  <div style={muted}>{d.phone}{showSchoolName ? ` · ${d.schoolName}` : ""}</div>
                </div>
                <span style={{ alignSelf: "flex-start", fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 99, whiteSpace: "nowrap", color: !d.isActive ? "#6B7280" : running ? "#15803D" : "#4338CA", background: !d.isActive ? "#E5E7EB" : running ? "#F0FDF4" : "#EEF2FF" }}>
                  {!d.isActive ? "Inactive" : running ? "Trip running" : "Active"}
                </span>
              </div>
              <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "5px 12px", margin: "12px 0", fontSize: 13 }}>
                <dt style={muted}>Bus</dt>
                <dd style={{ margin: 0, fontWeight: 700, color: d.busRegNo ? "#111827" : "#B45309" }}>{d.busRegNo || "Not assigned"}</dd>
                <dt style={muted}>Last login</dt>
                <dd style={{ margin: 0 }}>{formatWhen(d.lastLoginAt)}</dd>
                <dt style={muted}>{running ? "Trip" : "Last trip"}</dt>
                <dd style={{ margin: 0 }}>{trip ? `${sessionName(trip.session)}, ${formatWhen(trip.startedAt)}` : "—"}</dd>
                <dt style={muted}>Last GPS</dt>
                <dd style={{ margin: 0 }}>{formatWhen(trip?.lastPointAt)}</dd>
                {d.deviceName && (
                  <>
                    <dt style={muted}>Phone</dt>
                    <dd style={{ margin: 0, display: "flex", gap: 5, alignItems: "center" }}><Smartphone size={13} /> {d.deviceName}</dd>
                  </>
                )}
              </dl>
              {passwordFor === d.id ? (
                <PasswordForm driver={d} onDone={finish} onCancel={() => setPasswordFor(null)} />
              ) : (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {running && (
                    <Button tone="danger" onClick={() => act(`End ${d.name}'s running trip? Their phone stops sharing the location.`, "Trip ended", () => fleetSend("POST", `/drivers/${d.id}/end-trip`))}>
                      <Square size={13} /> End trip
                    </Button>
                  )}
                  {canManage && (
                    <>
                      <Button onClick={() => { setPasswordFor(null); setEditing({ id: d.id, name: d.name, phone: d.phone, vehicleId: d.vehicleId || "", schoolId: d.schoolId }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                        <Pencil size={13} /> Edit
                      </Button>
                      <Button onClick={() => setPasswordFor(d.id)}>
                        <KeyRound size={13} /> Reset password
                      </Button>
                      <Button
                        tone={d.isActive ? "danger" : "plain"}
                        onClick={() =>
                          act(
                            d.isActive
                              ? `Deactivate ${d.name}? They are logged out immediately${running ? " and the running trip ends" : ""}.`
                              : `Activate ${d.name} again?`,
                            d.isActive ? "Driver deactivated" : "Driver activated",
                            () => fleetSend("PATCH", `/drivers/${d.id}`, { isActive: !d.isActive }),
                          )
                        }
                      >
                        {d.isActive ? "Deactivate" : "Activate"}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
