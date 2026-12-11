// client/src/shared/fleet/BusReport.jsx — monthly and yearly report of the buses
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import toast from "react-hot-toast";
import { API_URL, authHeaders } from "../liveTracking/liveTracking";
import { fleetGet } from "./fleetApi";
import { CATEGORIES, count, dayText, km, money, monthText, num, today } from "./records";
import { Button, Field, Notice, Tabs, card, input, muted } from "./ui";

const FUEL = "#2a78d6";
const OTHER = "#eb6834";
const FIRST_YEAR = 2026;
const th = { padding: "7px 10px", fontSize: 12.5, color: "#6B7280", textAlign: "right", whiteSpace: "nowrap" };
const td = { padding: "9px 10px", borderTop: "1px solid #F3F4F6", textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const left = { textAlign: "left" };
const COLUMNS = [
  ["KM", (r) => num(r.km)], ["Fuel (L)", (r) => num(r.litres)], ["Fuel", (r) => money(r.fuel)], ["Other", (r) => money(r.expense)],
  ["Total", (r) => <strong>{money(r.total)}</strong>], ["KM per L", (r) => num(r.kmPerLitre)], ["Cost per KM", (r) => money(r.costPerKm)],
];

function Table({ caption, first, rows, total, extra = [] }) {
  const columns = [...COLUMNS, ...extra];
  return (
    <div style={{ overflowX: "auto", marginTop: 22 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <caption style={{ textAlign: "left", fontWeight: 800, fontSize: 15, paddingBottom: 6 }}>{caption}</caption>
        <thead><tr><th scope="col" style={{ ...th, ...left }}>{first}</th>{columns.map(([h]) => <th key={h} scope="col" style={th}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}><th scope="row" style={{ ...td, ...left, fontWeight: 600 }}>{r.label}{r.sub && <span style={{ ...muted, display: "block", fontWeight: 400 }}>{r.sub}</span>}</th>{columns.map(([h, get]) => <td key={h} style={td}>{get(r)}</td>)}</tr>
          ))}
        </tbody>
        {total && <tfoot><tr><th scope="row" style={{ ...td, ...left, borderTop: "2px solid #D1D5DB" }}>Total</th>{columns.map(([h, get]) => <td key={h} style={{ ...td, borderTop: "2px solid #D1D5DB", fontWeight: 700 }}>{get(total)}</td>)}</tr></tfoot>}
      </table>
    </div>
  );
}

/** Money per day or month: fuel and other expenses on top of each other */
function Chart({ periods, label }) {
  const [at, setAt] = useState(null);
  const top = Math.max(...periods.map((p) => p.total));
  const step = 10 ** Math.floor(Math.log10(top));
  const max = [1, 2, 2.5, 5, 10].map((n) => n * step).find((n) => n >= top);
  const p = at === null ? null : periods[at];
  const show = (i) => ({ onMouseEnter: () => setAt(i), onFocus: () => setAt(i), onMouseLeave: () => setAt(null), onBlur: () => setAt(null), onClick: () => setAt(i) });
  return (
    <figure style={{ margin: "22px 0 0" }}>
      <figcaption style={{ display: "flex", flexWrap: "wrap", gap: "4px 18px", alignItems: "center", marginBottom: 10, minHeight: 24, fontSize: 14 }}>
        <strong style={{ fontSize: 15, fontWeight: 800 }}>Spending</strong>
        {[[FUEL, "Fuel", "fuel"], [OTHER, "Other expenses", "expense"]].map(([color, name, key]) => (
          <span key={name} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span aria-hidden style={{ width: 11, height: 11, borderRadius: 3, background: color }} />{name}{p && <strong>{money(p[key])}</strong>}
          </span>
        ))}
        {p && <span style={{ color: "#4B5563" }}>{label(p.key, true)}: <strong>{money(p.total)}</strong></span>}
      </figcaption>
      <div style={{ position: "relative", height: 190, marginLeft: 72 }}>
        {[1, 0.5, 0].map((f) => (
          <div key={f} aria-hidden style={{ position: "absolute", left: 0, right: 0, bottom: `${f * 100}%`, borderTop: `1px solid ${f ? "#EEF0F3" : "#9CA3AF"}` }}>
            <span style={{ position: "absolute", right: "100%", marginRight: 8, transform: "translateY(-55%)", fontSize: 12, color: "#6B7280", whiteSpace: "nowrap" }}>{money(max * f)}</span>
          </div>
        ))}
        <div style={{ position: "absolute", inset: 0, display: "flex" }}>
          {periods.map((x, i) => (
            <button key={x.key} type="button" aria-label={`${label(x.key, true)}: fuel ${money(x.fuel)}, other ${money(x.expense)}`} {...show(i)}
              style={{ flex: 1, minWidth: 0, height: "100%", padding: "0 1px", border: 0, background: at === i ? "#F3F4F6" : "none", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 2, cursor: "default" }}>
              {x.expense > 0 && <span style={{ width: "70%", maxWidth: 28, height: `${(100 * x.expense) / max}%`, minHeight: 2, background: OTHER, borderRadius: "4px 4px 0 0" }} />}
              {x.fuel > 0 && <span style={{ width: "70%", maxWidth: 28, height: `${(100 * x.fuel) / max}%`, minHeight: 2, background: FUEL, borderRadius: x.expense > 0 ? 0 : "4px 4px 0 0" }} />}
            </button>
          ))}
        </div>
      </div>
      <div aria-hidden style={{ display: "flex", marginLeft: 72, marginTop: 6, fontSize: 12, color: "#6B7280" }}>
        {periods.map((x, i) => <span key={x.key} style={{ flex: 1, minWidth: 0, textAlign: "center", whiteSpace: "nowrap" }}>{periods.length <= 12 || i % 5 === 0 ? label(x.key) : ""}</span>)}
      </div>
    </figure>
  );
}

export default function BusReport({ schoolId, showSchoolName, busSelect }) {
  const now = today();
  const [kind, setKind] = useState("month");
  const [month, setMonth] = useState(now.slice(0, 7));
  const [year, setYear] = useState(now.slice(0, 4));
  const [vehicleId, setVehicleId] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const period = kind === "year" ? year : month;
  const query = new URLSearchParams(Object.entries({ period, schoolId, vehicleId }).filter(([, v]) => v)).toString();

  useEffect(() => {
    let current = true;
    setData(null);
    setError("");
    fleetGet(`/records/report?${query}`).then((d) => current && setData(d.data), (e) => current && setError(e.message || "Could not load the report."));
    return () => void (current = false);
  }, [query]);

  const download = async () => {
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/fleet/records/report.xlsx?${query}`, { headers: authHeaders() });
      if (!res.ok) throw new Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await res.blob());
      link.download = `bus-report-${period}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch {
      toast.error("The Excel file could not be made. Try again.");
    }
    setSaving(false);
  };

  const t = data?.total;
  const label = (key, full) => (kind === "year" ? monthText(key, full ? "long" : "short") : full ? dayText(key) : String(Number(key.slice(8))));
  const tiles = t && [
    ["Total spent", money(t.total)], ["KM driven", km(t.km)], ["Fuel", money(t.fuel), `${num(t.litres)} litres`], ["Other expenses", money(t.expense), t.pending ? `${money(t.pending)} more to approve` : "approved"],
    ["KM per litre", num(t.kmPerLitre)], ["Cost per KM", money(t.costPerKm)], ["Weekly checks", num(t.checks), t.problems ? `${count(t.problems, "problem")}, ${t.openProblems ? `${count(t.openProblems, "check")} not repaired` : "all repaired"}` : "no problems"],
  ];
  const years = Array.from({ length: Number(now.slice(0, 4)) - FIRST_YEAR + 1 }, (_, i) => String(FIRST_YEAR + i)).reverse();
  const cats = t && Object.entries(t.categories).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const used = data?.periods.filter((p) => p.km || p.total || p.litres || p.pending || p.checks);
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", marginBottom: 18 }}>
        <Tabs label="Period" value={kind} onChange={setKind} options={[["month", "Month"], ["year", "Year"]]} />
        <div style={{ width: 170 }}>
          <Field label={kind === "year" ? "Year" : "Month"}>
            {kind === "year" ? (
              <select style={input} value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select>
            ) : (
              <input style={input} type="month" max={now.slice(0, 7)} value={month} onChange={(e) => /^\d{4}-\d{2}$/.test(e.target.value) && setMonth(e.target.value)} />
            )}
          </Field>
        </div>
        <div style={{ width: 200 }}><Field label="Bus">{busSelect(vehicleId, setVehicleId)}</Field></div>
        <Button tone="primary" disabled={saving || !data} onClick={download} style={{ minHeight: 42 }}><Download size={16} aria-hidden /> {saving ? "Making the file…" : "Download Excel"}</Button>
      </div>
      {error && <Notice>{error}</Notice>}
      {!data && !error && <p style={muted}>Loading the report…</p>}
      {data && (
        <>
          <dl style={{ margin: 0, display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
            {tiles.map(([name, value, hint]) => (
              <div key={name} style={card}>
                <dt style={muted}>{name}</dt>
                <dd style={{ margin: "2px 0 0", fontSize: 21, fontWeight: 800 }}>{value}{hint && <span style={{ ...muted, display: "block", fontWeight: 400 }}>{hint}</span>}</dd>
              </div>
            ))}
          </dl>
          {t.total > 0 && <Chart periods={data.periods} label={label} />}
          <Table caption="By bus" first="Bus" total={data.vehicles.length > 1 ? t : null} extra={[["Checks", (r) => num(r.checks)], ["Problems", (r) => num(r.problems)]]}
            rows={data.vehicles.map((v) => ({ ...v, id: v.vehicleId || v.regNo, label: v.regNo, sub: [v.name, showSchoolName && v.schoolName].filter(Boolean).join(" · ") }))} />
          {used.length > 0 && <Table caption={kind === "year" ? "By month" : "By day"} first={kind === "year" ? "Month" : "Date"} rows={used.map((p) => ({ ...p, id: p.key, label: label(p.key, true) }))} />}
          {cats.length > 0 && (
            <div style={{ marginTop: 22, maxWidth: 420 }}>
              <h3 style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 800 }}>Other expenses by type</h3>
              <dl style={{ margin: 0, fontSize: 14 }}>
                {cats.map(([k, v]) => (
                  <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderTop: "1px solid #F3F4F6" }}><dt>{CATEGORIES[k]}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{money(v)}</dd></div>
                ))}
              </dl>
            </div>
          )}
        </>
      )}
    </div>
  );
}
