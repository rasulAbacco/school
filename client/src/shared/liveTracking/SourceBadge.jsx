// Small label: where does this bus's position come from?
import { Radio, Smartphone } from "lucide-react";

export const SOURCE_LABEL = { HARDWARE: "Bus GPS device", PHONE: "Driver's phone" };

export default function SourceBadge({ source }) {
  if (!source) return null;
  const phone = source === "PHONE";
  const Icon = phone ? Smartphone : Radio;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 9px",
        borderRadius: 99,
        fontSize: 11,
        fontWeight: 700,
        whiteSpace: "nowrap",
        color: phone ? "#6D28D9" : "#0E7490",
        background: phone ? "#F5F3FF" : "#ECFEFF",
      }}
    >
      <Icon size={11} /> {SOURCE_LABEL[source] || source}
    </span>
  );
}
