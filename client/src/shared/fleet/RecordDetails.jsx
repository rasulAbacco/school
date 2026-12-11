// client/src/shared/fleet/RecordDetails.jsx
// One record with its photos and changes: approve, reject, correct, mark as repaired.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import toast from "react-hot-toast";
import { fleetGet, fleetSend, formatWhen } from "./fleetApi";
import { ANSWERS, CATEGORIES, CHECKS, FUELS, PAYMENTS, ROLES, TYPES, dayText, km, money, num, problemsOf, statusOf, today, totalKm } from "./records";
import { Button, Field, Notice, Tag, card, input, muted } from "./ui";

const LABELS = {
  date: "Date", time: "Time", startKm: "Starting KM", endKm: "Ending KM", fuelType: "Fuel type", litres: "Litres", amount: "Amount",
  category: "Type", payment: "Paid by", place: "Shop or pump", description: "Description", odometer: "Meter KM", remarks: "Remarks",
};
const NAMES = { fuelType: FUELS, category: CATEGORIES, payment: PAYMENTS };
const FORMS = {
  KM: ["startKm", "endKm", "remarks"],
  FUEL: ["date", "time", "fuelType", "litres", "amount", "payment", "odometer", "place", "remarks"],
  EXPENSE: ["date", "time", "category", "amount", "payment", "description", "place", "odometer", "remarks"],
  CHECK: ["odometer", "remarks"],
};
const show = (key, v) =>
  v === null || v === undefined || v === ""
    ? "—"
    : NAMES[key]?.[v] || (key === "date" ? dayText(v, true) : key === "amount" ? money(v) : ["startKm", "endKm", "odometer"].includes(key) ? km(v) : key === "litres" ? num(v) : String(v));

const who = (name, role, at) => `${[name, `(${ROLES[role] || role})`].filter(Boolean).join(" ")}, ${formatWhen(at)}`;

/** "Amount: ₹28,000 → ₹2,800" for everything that differs */
function differences({ before, after }) {
  const list = Object.keys(LABELS).filter((k) => k in after && (before[k] ?? null) !== (after[k] ?? null)).map((k) => [LABELS[k], show(k, before[k]), show(k, after[k])]);
  if (after.checks)
    for (const k of Object.keys(CHECKS)) {
      const text = (c) => [ANSWERS[c?.value], c?.note].filter(Boolean).join(": ") || "—";
      if (text(before.checks?.[k]) !== text(after.checks[k])) list.push([CHECKS[k][0], text(before.checks?.[k]), text(after.checks[k])]);
    }
  return list;
}
const Differences = ({ change }) => (
  <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 14 }}>
    {differences(change).map(([label, from, to]) => (
      <li key={label}>{label}: <span style={{ color: "#6B7280" }}>{from}</span> → <strong>{to}</strong></li>
    ))}
  </ul>
);

function EditForm({ r, busy, onSave, onCancel }) {
  const [v, setV] = useState(() => ({ ...Object.fromEntries(FORMS[r.type].map((k) => [k, r[k] ?? ""])), ...(r.checks ? { checks: r.checks } : {}) }));
  const [reason, setReason] = useState("");
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const setCheck = (k, patch) => setV({ ...v, checks: { ...v.checks, [k]: { ...v.checks[k], ...patch } } });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(v, reason); }}>
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))" }}>
        {v.checks && Object.entries(CHECKS).map(([k, [name, good, ...bad]]) => (
          <Field key={k} label={name}>
            <select style={input} value={v.checks[k]?.value} onChange={(e) => setCheck(k, { value: e.target.value })}>
              {[good, ...bad].map((a) => <option key={a} value={a}>{ANSWERS[a]}</option>)}
            </select>
          </Field>
        ))}
        {FORMS[r.type].map((k) => (
          <Field key={k} label={LABELS[k]}>
            {NAMES[k] ? (
              <select style={input} value={v[k]} onChange={set(k)}>{Object.entries(NAMES[k]).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
            ) : (
              <input
                style={input} value={v[k]} onChange={set(k)} max={k === "date" ? today() : undefined}
                type={k === "date" ? "date" : k === "time" ? "time" : ["remarks", "place", "description"].includes(k) ? "text" : "number"}
                min={["date", "time"].includes(k) ? undefined : 0} step={k === "time" ? 60 : ["litres", "amount"].includes(k) ? "0.01" : 1}
              />
            )}
          </Field>
        ))}
        <Field label="Why is it changed?"><input style={input} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <Button type="submit" tone="primary" disabled={busy}>Save changes</Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export default function RecordDetails({ id, onClose, onChanged }) {
  const dialog = useRef(null);
  const [r, setR] = useState(null);
  const [canReview, setCanReview] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(""); // "" | edit | reject | solve
  const [note, setNote] = useState("");

  useEffect(() => {
    let current = true;
    fleetGet(`/records/${id}`).then(
      (d) => {
        if (!current) return;
        setR(d.data);
        setCanReview(d.canReview);
      },
      (e) => current && setError(e.message || "Could not open the record."),
    );
    return () => void (current = false);
  }, [id]);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);

  const send = async (done, method, path, body) => {
    setBusy(true);
    setError("");
    try {
      const d = await fleetSend(method, `/records/${id}${path}`, body);
      setR(d.data);
      setMode("");
      setNote("");
      toast.success(done);
      window.dispatchEvent(new Event("bus-records-changed"));
      onChanged();
    } catch (e) {
      setError(e.message || "That did not work.");
    }
    setBusy(false);
  };
  const review = (status) => send(status === "APPROVED" ? "Approved" : "Rejected", "POST", "/review", { status, note });

  const asked = r?.changes.find((c) => c.status === "PENDING");
  const past = r?.changes.filter((c) => c.status !== "PENDING") || [];
  const [status, tone] = r ? statusOf(r) : [];
  const bad = r ? problemsOf(r.checks) : [];
  const rows = r && [
    ["School", r.schoolName], ["Driver", r.driverName],
    ...(r.type === "KM" ? [["Starting KM", `${km(r.startKm)}${r.startAt ? ` (${formatWhen(r.startAt)})` : ""}`], ["Ending KM", `${km(r.endKm)}${r.endAt ? ` (${formatWhen(r.endAt)})` : ""}`], ["Total", km(totalKm(r))]] : []),
    ...(r.type === "FUEL" ? [["Price per litre", money(r.amount / r.litres)]] : []),
    ...FORMS[r.type].filter((k) => !["date", "startKm", "endKm"].includes(k) && r[k] !== null).map((k) => [LABELS[k], show(k, r[k])]),
    ["Saved on the phone", formatWhen(r.phoneAt)], ["Reached the school", formatWhen(r.createdAt)],
    ...(r.reviewedAt ? [[r.status === "REJECTED" ? "Rejected by" : "Approved by", who(r.reviewedBy, r.reviewedByRole, r.reviewedAt)]] : []),
    ...(r.reviewNote ? [["School's note", r.reviewNote]] : []),
    ...(r.solvedAt ? [["Repaired", [who(r.solvedBy, r.solvedByRole, r.solvedAt), r.solvedNote].filter(Boolean).join(": ")]] : []),
  ];
  const photoName = (slot) => ({ START: "Starting KM", END: "Ending KM", BILL: "Bill" })[slot] || CHECKS[slot]?.[0];

  return (
    <dialog
      ref={dialog} aria-label="Bus record" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === dialog.current && onClose()}
      style={{ width: "min(680px, calc(100vw - 24px))", maxHeight: "calc(100dvh - 24px)", margin: "auto", padding: 0, border: 0, borderRadius: 14, color: "#111827" }}
    >
      <div style={{ padding: 20 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{r ? `${r.regNo} · ${TYPES[r.type]}` : "Bus record"}</h2>
            {r && <p style={{ margin: "4px 0 0", display: "flex", gap: 10, alignItems: "center", fontSize: 14 }}>{dayText(r.date, true)} <Tag tone={tone}>{status}</Tag></p>}
          </div>
          <Button aria-label="Close" onClick={onClose} style={{ padding: 8 }}><X size={18} /></Button>
        </div>
        {error && <Notice>{error}</Notice>}
        {!r && !error && <p style={muted}>Loading…</p>}
        {r && mode === "edit" && <EditForm r={r} busy={busy} onCancel={() => setMode("")} onSave={(values, reason) => send("Record corrected", "PATCH", "", { values, reason })} />}
        {r && mode !== "edit" && (
          <>
            {asked && (
              <div style={{ ...card, background: "#FFFBEB", borderColor: "#FCD34D", marginBottom: 14 }}>
                <strong style={{ fontSize: 14 }}>{asked.byName} asks for a correction</strong>
                {asked.reason && <span style={{ fontSize: 14 }}>: “{asked.reason}”</span>}
                <Differences change={asked} />
                {canReview && (
                  <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                    <Button tone="primary" disabled={busy} onClick={() => send("Correction accepted", "POST", `/corrections/${asked.id}`, { status: "APPROVED" })}>Accept correction</Button>
                    <Button disabled={busy} onClick={() => send("Correction refused", "POST", `/corrections/${asked.id}`, { status: "REJECTED" })}>Refuse</Button>
                  </div>
                )}
              </div>
            )}
            {r.type === "CHECK" && (
              <ul style={{ listStyle: "none", margin: "0 0 14px", padding: 0, display: "grid", gap: 6, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))" }}>
                {Object.keys(CHECKS).map((k) => (
                  <li key={k} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 12px", borderRadius: 8, fontSize: 14, background: bad.includes(k) ? "#FEF2F2" : "#F9FAFB" }}>
                    {CHECKS[k][0]}
                    <strong style={{ color: bad.includes(k) ? "#B91C1C" : "#15803D", textAlign: "right" }}>
                      {ANSWERS[r.checks[k]?.value]}
                      {r.checks[k]?.note && <span style={{ display: "block", fontWeight: 500 }}>{r.checks[k].note}</span>}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
            <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "minmax(110px, auto) 1fr", gap: "8px 16px", fontSize: 14 }}>
              {rows.map(([label, value]) => (
                <div key={label} style={{ display: "contents" }}>
                  <dt style={{ color: "#6B7280" }}>{label}</dt>
                  <dd style={{ margin: 0, fontWeight: 600, overflowWrap: "anywhere" }}>{value}</dd>
                </div>
              ))}
            </dl>
            <h3 style={{ margin: "18px 0 8px", fontSize: 14, fontWeight: 800 }}>Photos</h3>
            {r.photos.length ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                {r.photos.map((p) => (
                  <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" style={{ color: "#374151", fontSize: 13, textDecoration: "none" }}>
                    <img src={p.url} alt={`${photoName(p.slot)} photo`} style={{ display: "block", width: 150, height: 150, objectFit: "cover", borderRadius: 10, background: "#F3F4F6", marginBottom: 4 }} />
                    {photoName(p.slot)}
                  </a>
                ))}
              </div>
            ) : <p style={{ ...muted, margin: 0 }}>The driver added no photo.</p>}
            {past.length > 0 && (
              <>
                <h3 style={{ margin: "18px 0 8px", fontSize: 14, fontWeight: 800 }}>Changes</h3>
                {past.map((c) => (
                  <div key={c.id} style={{ fontSize: 13.5, padding: "8px 0", borderTop: "1px solid #F3F4F6" }}>
                    {formatWhen(c.createdAt)} · {ROLES[c.byRole]}{c.byName ? ` ${c.byName}` : ""}{c.status === "REJECTED" ? " (refused)" : ""}{c.reason ? `: “${c.reason}”` : ""}
                    <Differences change={c} />
                  </div>
                ))}
              </>
            )}
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid #E5E7EB" }}>
              {mode ? (
                <form onSubmit={(e) => { e.preventDefault(); if (mode === "reject") review("REJECTED"); else send("Marked as repaired", "POST", "/solved", { note }); }}>
                  <Field label={mode === "reject" ? "Why is it rejected? The driver sees this." : "What was done? (optional)"}>
                    <input style={input} autoFocus maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
                  </Field>
                  <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                    <Button type="submit" tone={mode === "reject" ? "danger" : "primary"} disabled={busy}>{mode === "reject" ? "Reject record" : "Mark as repaired"}</Button>
                    <Button onClick={() => setMode("")}>Cancel</Button>
                  </div>
                </form>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {canReview && (r.status === "PENDING" || r.status === "REJECTED") && <Button tone="primary" disabled={busy} onClick={() => review("APPROVED")}>{r.status === "REJECTED" ? "Accept after all" : "Approve"}</Button>}
                  {r.type === "CHECK" && r.problems > 0 && !r.solvedAt && <Button tone="primary" onClick={() => setMode("solve")}>Mark as repaired</Button>}
                  {canReview && r.status !== "REJECTED" && <Button tone="danger" onClick={() => setMode("reject")}>Reject</Button>}
                  {canReview && r.status !== "REJECTED" && <Button onClick={() => setMode("edit")}>Correct</Button>}
                  <Button onClick={onClose}>Close</Button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
