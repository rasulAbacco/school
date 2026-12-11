import { clearAuth, getAuth } from "../auth/storage";

function LogoutButton() {
  const handleLogout = async () => {
    // This phone must not get the family's bus alerts any more
    if (getAuth()?.accountType === "parent")
      await Promise.race([
        import("../shared/push/parentPush").then((p) => p.unregisterParentPush()).catch(() => {}),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
    clearAuth();
   window.location.href = "/";
  };

  return (
    <button
      onClick={handleLogout}
      style={{
        padding: "8px 75px",
        borderRadius: "6px",
        border: "none",
        background: "#ef4444",
        color: "white",
        cursor: "pointer",
      }}
    >
      Logout
    </button>
  );
}

export default LogoutButton;
