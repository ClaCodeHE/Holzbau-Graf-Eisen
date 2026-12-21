import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { DATA_SOURCE } from "./config";
import { initAuth } from "./lib/auth";
import { initTeam } from "./data/team";

async function start() {
  let authError: string | null = null;
  // Mit OneDrive: vor dem Anzeigen die Rückkehr von der Microsoft-Anmeldung verarbeiten
  if (DATA_SOURCE === "onedrive") {
    try {
      await initAuth();
    } catch (e) {
      authError = e instanceof Error ? e.message : String(e);
    }
  }
  // Mitarbeiter-Bereich: Ist auf diesem Gerät schon jemand angemeldet?
  const team = await initTeam();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App authError={authError} team={team} />
    </StrictMode>,
  );
}

void start();
