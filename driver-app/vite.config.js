import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command, mode }) => {
  const url = process.env.VITE_API_URL || loadEnv(mode, process.cwd()).VITE_API_URL || "";
  // A wrong address would only be noticed on the road, so stop the build
  if (command === "build" && !/^https:\/\/[^/]+$/.test(url) && process.env.ALLOW_HTTP !== "1")
    throw new Error("Set VITE_API_URL in driver-app/.env to the https address of the ERP server");
  return { plugins: [react(), tailwindcss()], build: { target: "chrome99" } };
});
