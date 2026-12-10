// client/src/busHead/pages/GpsDrivers.jsx
// Bus Head: switch the GPS source of each bus and see the drivers.
import { useEffect, useState } from "react";
import BoardingPanel from "../../shared/fleet/BoardingPanel";
import GpsSourcePanel from "../../shared/fleet/GpsSourcePanel";
import DriversPanel from "../../shared/fleet/DriversPanel";
import { fleetGet } from "../../shared/fleet/fleetApi";
import { Notice, card, input } from "../../shared/fleet/ui";

const heading = { fontSize: 16, fontWeight: 800, margin: "0 0 12px" };

export default function GpsDrivers() {
  const [schools, setSchools] = useState([]);
  const [schoolId, setSchoolId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fleetGet("/schools")
      .then((d) => setSchools(d.data || []))
      .catch((e) => setError(e.message));
  }, []);

  const many = schools.length > 1;
  const showSchoolName = many && !schoolId;
  return (
    <div style={{ color: "#111827" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>GPS & Drivers</h1>
        {many && (
          <select aria-label="School" style={{ ...input, width: "auto", maxWidth: "100%" }} value={schoolId} onChange={(e) => setSchoolId(e.target.value)}>
            <option value="">All schools ({schools.length})</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
      </div>
      {error && <Notice>{error}</Notice>}
      <section style={{ ...card, marginBottom: 16 }}>
        <h2 style={heading}>Students on bus</h2>
        <BoardingPanel schoolId={schoolId} showSchoolName={showSchoolName} />
      </section>
      <section style={{ ...card, marginBottom: 16 }}>
        <h2 style={heading}>GPS source</h2>
        <GpsSourcePanel schoolId={schoolId} showSchoolName={showSchoolName} />
      </section>
      <section style={card}>
        <h2 style={heading}>Drivers</h2>
        <DriversPanel schoolId={schoolId} showSchoolName={showSchoolName} />
      </section>
    </div>
  );
}
