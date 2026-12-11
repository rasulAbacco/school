// client/src/busHead/pages/BusRecords.jsx
// Bus Head: KM, fuel, weekly checks and expenses of the buses, with reports.
import { useEffect, useState } from "react";
import BusRecordsPanel from "../../shared/fleet/BusRecordsPanel";
import { fleetGet } from "../../shared/fleet/fleetApi";
import { Notice, card, input } from "../../shared/fleet/ui";

export default function BusRecords() {
  const [schools, setSchools] = useState([]);
  const [schoolId, setSchoolId] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    fleetGet("/schools").then((d) => setSchools(d.data || []), (e) => setError(e.message));
  }, []);
  const many = schools.length > 1;
  return (
    <div style={{ color: "#111827" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>KM, Fuel & Expenses</h1>
        {many && (
          <select aria-label="School" style={{ ...input, width: "auto", maxWidth: "100%" }} value={schoolId} onChange={(e) => setSchoolId(e.target.value)}>
            <option value="">All schools ({schools.length})</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </div>
      {error && <Notice>{error}</Notice>}
      <section style={card}>
        <BusRecordsPanel key={schoolId} schoolId={schoolId} showSchoolName={many && !schoolId} />
      </section>
    </div>
  );
}
