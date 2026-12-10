// Small shared pieces for the fleet screens
export const card = {
  background: "#fff",
  border: "1px solid #E5E7EB",
  borderRadius: 12,
  padding: "14px 16px",
};
export const muted = { color: "#6B7280", fontSize: 13 };
export const input = {
  width: "100%",
  minHeight: 42,
  padding: "8px 12px",
  border: "1.5px solid #E5E7EB",
  borderRadius: 8,
  fontSize: 14,
  color: "#111827",
  background: "#fff",
  boxSizing: "border-box",
};

const TONES = {
  plain: { color: "#374151", background: "#fff", border: "1px solid #D1D5DB" },
  primary: { color: "#fff", background: "#4F46E5", border: "1px solid #4F46E5" },
  danger: { color: "#B91C1C", background: "#fff", border: "1px solid #FECACA" },
};

export function Button({ tone = "plain", style, disabled, ...props }) {
  return (
    <button
      type="button"
      disabled={disabled}
      {...props}
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
        minHeight: 38, padding: "7px 14px", borderRadius: 8, fontSize: 13, fontWeight: 700,
        cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.6 : 1,
        ...TONES[tone], ...style,
      }}
    />
  );
}

export function Notice({ children }) {
  return (
    <div role="alert" style={{ padding: "10px 14px", background: "#FEF2F2", border: "1px solid #FECACA", color: "#991B1B", borderRadius: 8, marginBottom: 14, fontSize: 13 }}>
      {children}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label style={{ display: "block" }}>
      <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#374151", marginBottom: 5 }}>{label}</span>
      {children}
      {hint && <span style={{ ...muted, fontSize: 12, display: "block", marginTop: 4 }}>{hint}</span>}
    </label>
  );
}
