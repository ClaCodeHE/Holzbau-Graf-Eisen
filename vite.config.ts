import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  // Zeitpunkt des Baus, damit man in der App sieht, welche Version läuft
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  server: { host: true },
});
