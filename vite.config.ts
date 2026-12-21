import { readdirSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const BUILD_TIME = new Date().toISOString();

/**
 * Liste aller Dateien der App (precache.json). Der Service Worker (public/sw.js)
 * speichert sie beim ersten Öffnen auf dem Handy – dann startet die App auch
 * auf der Baustelle ohne Empfang.
 */
function precacheList(): Plugin {
  return {
    name: "precache-list",
    apply: "build",
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      const pub = readdirSync("public").filter((f) => !f.startsWith(".") && f !== "sw.js" && !/\.(jpe?g|heic)$/i.test(f));
      this.emitFile({
        type: "asset",
        fileName: "precache.json",
        source: JSON.stringify({ build: BUILD_TIME, files: ["./", ...built, ...pub] }),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), precacheList()],
  base: "./",
  // Zeitpunkt des Baus, damit man in der App sieht, welche Version läuft
  define: { __BUILD_TIME__: JSON.stringify(BUILD_TIME) },
  server: { host: true },
});
