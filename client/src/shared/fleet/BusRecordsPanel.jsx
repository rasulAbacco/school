// client/src/shared/fleet/BusRecordsPanel.jsx
// KM readings, fuel, weekly checks and expenses that drivers enter in the driver app.
// For Super Admin, Admin and Bus Head; the server limits it to the user's schools.
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Camera } from "lucide-react";
import BusReport from "./BusReport";
import RecordDetails from "./RecordDetails";
import { fleetGet, schoolQuery } from "./fleetApi";
import { CATEGORIES, TYPES, count, dayText, monthBefore, monthEnd, statusOf, summary, today } from "./records";
import { Button, Field, Notice, Tabs, Tag, chosen, input, muted } from "./ui";

const REFRESH_MS = 30000;
const OPEN = { EXPENSES: ["expense to approve", "expenses to approve"], CORRECTIONS: ["correction asked", "corrections asked"], PROBLEMS: ["check with a problem to repair", "checks with problems to repair"] };
// A table on a computer; on a phone each record is a small block of two columns
const cell = "px-2.5 py-[11px] text-left align-top max-sm:p-0";

export default function BusRecordsPanel({ schoolId, showSchoolName }) {
  const thisMonth = today().slice(0, 7);
  const [view, setView] = useState("records");
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState({ type: "", vehicleId: "", driverId: "", category: "", open: "", from: `${thisMonth}-01`, to: today() });
  const [page, setPage] = useState(1);
  const [list, setList] = useState(null);
  const [open, setOpen] = useState({});
  const [buses, setBuses] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(() => params.get("record"));

  const set = (patch) => {
    setPage(1);
    setFilter((f) => ({ ...f, ...patch }));
  };
  const latest = useRef(0);
  const load = useCallback(async () => {
    const turn = ++latest.current;
    const { from, to, ...rest } = filter;
    // What waits for somebody is shown whatever its date is
    const q = new URLSearchParams(Object.entries({ schoolId, page, ...rest, ...(filter.open ? {} : { from, to }) }).filter(([, v]) => v));
    try {
      const [records, counts] = await Promise.all([fleetGet(`/records?${q}`), fleetGet(`/records/open${schoolQuery(schoolId)}`)]);
      if (turn !== latest.current) return;
      setList(records);
      setOpen(counts.data);
      setError("");
    } catch (e) {
      if (turn === latest.current) setError(e.message || "Could not load the records.");
    }
  }, [filter, page, schoolId]);
  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState !== "hidden" && load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);
  useEffect(() => {
    const q = schoolQuery(schoolId);
    fleetGet(`/vehicles${q}`).then((d) => setBuses(d.data || []), () => {});
    fleetGet(`/drivers${q}`).then((d) => setDrivers(d.data || []), () => {});
  }, [schoolId]);
  const linked = params.get("record");
  useEffect(() => {
    if (linked) setShown(linked);
  }, [linked]);

  const close = () => {
    setShown(null);
    if (linked) setParams((p) => { p.delete("record"); return p; }, { replace: true });
  };
  const month = (m) => ({ from: `${m}-01`, to: m === thisMonth ? today() : monthEnd(m) });
  const is = (range) => filter.from === range.from && filter.to === range.to;
  const last = month(monthBefore(thisMonth));
  const pages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;
  const busSelect = (value, onChange) => (
    <select style={input} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All buses</option>
      {buses.map((b) => <option key={b.id} value={b.id}>{b.regNo}{b.vehicleName ? ` (${b.vehicleName})` : ""}</option>)}
    </select>
  );

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Tabs label="View" value={view} onChange={setView} options={[["records", "Records"], ["report", "Monthly & yearly report"]]} />
      </div>
      {view === "report" ? (
        <BusReport schoolId={schoolId} showSchoolName={showSchoolName} busSelect={busSelect} />
      ) : (
        <>
          {Object.entries(OPEN).some(([k]) => open[k.toLowerCase()] > 0) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
              {Object.entries(OPEN).map(([key, label]) => open[key.toLowerCase()] > 0 && (
                <Button key={key} aria-pressed={filter.open === key} onClick={() => set({ open: filter.open === key ? "" : key, type: "", category: "" })}
                  style={{ background: filter.open === key ? "#92400E" : "#FEF3C7", color: filter.open === key ? "#fff" : "#78350F", borderColor: "#FCD34D" }}>
                  {count(open[key.toLowerCase()], ...label)}
                </Button>
              ))}
            </div>
          )}
          <div style={{ marginBottom: 14 }}>
            <Tabs label="Type" value={filter.type} onChange={(type) => set({ type, category: "", open: "" })} options={[["", "All"], ...Object.entries(TYPES)]} />
          </div>
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", marginBottom: 10 }}>
            <Field label="Bus">{busSelect(filter.vehicleId, (vehicleId) => set({ vehicleId }))}</Field>
            <Field label="Driver">
              <select style={input} value={filter.driverId} onChange={(e) => set({ driverId: e.target.value })}>
                <option value="">All drivers</option>
                {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </Field>
            {filter.type === "EXPENSE" && (
              <Field label="Expense type">
                <select style={input} value={filter.category} onChange={(e) => set({ category: e.target.value })}>
                  <option value="">All types</option>
                  {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
            )}
            {!filter.open && (
              <>
                <Field label="From"><input style={input} type="date" max={filter.to || today()} value={filter.from} onChange={(e) => set({ from: e.target.value })} /></Field>
                <Field label="To"><input style={input} type="date" min={filter.from} max={today()} value={filter.to} onChange={(e) => set({ to: e.target.value })} /></Field>
              </>
            )}
          </div>
          {!filter.open && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
              {[["Today", { from: today(), to: today() }], ["This month", month(thisMonth)], ["Last month", last]].map(([text, range]) => (
                <Button key={text} aria-pressed={is(range)} onClick={() => set(range)} style={chosen(is(range))}>{text}</Button>
              ))}
            </div>
          )}
          {error && <Notice>{error}</Notice>}
          {!list && !error && <p style={muted}>Loading records…</p>}
          {list?.total === 0 && <p style={muted}>{filter.open ? "Nothing is waiting here." : "No records for these filters. Drivers enter them in the driver app."}</p>}
          {list?.total > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table className="w-full sm:min-w-[640px] max-sm:block" style={{ borderCollapse: "collapse", fontSize: 14 }}>
                <thead className="max-sm:hidden">
                  <tr>{["Date", "Bus and driver", "Record", "", "Status"].map((h, i) => <th key={i} scope="col" style={{ padding: "6px 10px", textAlign: i === 3 ? "right" : "left", fontSize: 12.5, color: "#6B7280" }}>{h}</th>)}</tr>
                </thead>
                <tbody className="max-sm:block">
                  {list.data.map((r) => {
                    const [main, detail] = summary(r);
                    const [status, tone] = statusOf(r);
                    return (
                      <tr key={r.id} onClick={() => setShown(r.id)} className="cursor-pointer border-t border-gray-200 hover:bg-gray-50 max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:gap-y-1 max-sm:py-3">
                        <td className={cell} style={{ whiteSpace: "nowrap" }}>
                          <button type="button" style={{ padding: 0, border: 0, background: "none", font: "inherit", fontWeight: 700, color: "#3730A3", cursor: "pointer" }}>{dayText(r.date)}</button>
                        </td>
                        <td className={`${cell} max-sm:order-3`}><strong>{r.regNo}</strong><span style={{ ...muted, display: "block" }}>{[r.driverName, showSchoolName && r.schoolName].filter(Boolean).join(" · ")}</span></td>
                        <td className={`${cell} max-sm:order-5 max-sm:col-span-2`}>{TYPES[r.type]}<span style={{ ...muted, display: "block", overflowWrap: "anywhere" }}>{detail}</span></td>
                        <td className={`${cell} max-sm:order-4`} style={{ textAlign: "right", fontWeight: 800, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", textDecoration: r.status === "REJECTED" ? "line-through" : "none" }}>{main}</td>
                        <td className={`${cell} max-sm:order-2`} style={{ whiteSpace: "nowrap" }}>
                          <Tag tone={tone}>{status}</Tag>{" "}
                          {r.photos.length > 0 && <Camera size={16} color="#6B7280" role="img" aria-label="With photo" style={{ display: "inline-block", verticalAlign: "middle", marginLeft: 4 }} />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 14, fontSize: 14 }}>
              <Button disabled={page === 1} onClick={() => setPage(page - 1)}>Newer</Button>
              Page {page} of {pages}
              <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>Older</Button>
            </div>
          )}
        </>
      )}
      {shown && <RecordDetails key={shown} id={shown} onClose={close} onChanged={load} />}
    </div>
  );
}
