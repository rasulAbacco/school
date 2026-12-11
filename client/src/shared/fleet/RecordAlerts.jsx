// client/src/shared/fleet/RecordAlerts.jsx
// Amber bar on every page of Super Admin, Admin and Bus Head when a driver reports
// a problem in the weekly vehicle check. Goes away with OK, or once it is repaired.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Wrench } from "lucide-react";
import { fleetGet } from "./fleetApi";
import { CHECKS } from "./records";
import { Button } from "./ui";

const CHECK_MS = 60000;
const SEEN = "busProblemSeen";

export default function RecordAlerts({ to }) {
  const [problem, setProblem] = useState(null);
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN));
  useEffect(() => {
    const load = () =>
      document.visibilityState !== "hidden" &&
      fleetGet("/records/open").then((d) => setProblem(d.data?.newestProblem || null), () => {});
    load();
    const id = setInterval(load, CHECK_MS);
    window.addEventListener("bus-records-changed", load); // repaired on this page
    return () => {
      clearInterval(id);
      window.removeEventListener("bus-records-changed", load);
    };
  }, []);

  if (!problem || seen === problem.id) return null;
  const close = () => {
    localStorage.setItem(SEEN, problem.id);
    setSeen(problem.id);
  };
  return (
    <div role="status" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px 14px", padding: "10px 16px", background: "#FEF3C7", color: "#78350F", borderBottom: "1px solid #FCD34D", flexShrink: 0 }}>
      <Wrench size={20} aria-hidden style={{ flexShrink: 0 }} />
      <span style={{ flex: "1 1 200px", minWidth: 0, fontSize: 14 }}>
        <strong>Bus {problem.regNo}:</strong> {problem.driverName} reported a problem with {problem.items.map((k) => CHECKS[k][0].toLowerCase()).join(", ")}.
      </span>
      <span style={{ display: "flex", gap: 8 }}>
        <Link to={`${to}${to.includes("?") ? "&" : "?"}record=${problem.id}`} onClick={close} style={{ display: "inline-flex", alignItems: "center", minHeight: 38, padding: "0 16px", borderRadius: 8, background: "#4F46E5", color: "#fff", fontSize: 13, fontWeight: 700, textDecoration: "none" }}>Open</Link>
        <Button onClick={close}>OK</Button>
      </span>
    </div>
  );
}
