import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { HoursScreen } from "./screens/HoursScreen";
import { TeamScreen } from "./screens/TeamScreen";
import { EmployeeApp } from "./screens/EmployeeApp";
import { setTeamMe, type Me } from "./data/team";
import { chefSource, setDataSource } from "./data/source";
import { inboxSource } from "./data/inboxSource";
import { AppContext, useApp, type UploadPreset } from "./lib/appContext";
import { useRoute } from "./lib/router";
import { UNCATEGORIZED_ID } from "./config";
import { Home } from "./screens/Home";
import { CustomerScreen } from "./screens/CustomerScreen";
import { JobScreen } from "./screens/JobScreen";
import { CategoryScreen } from "./screens/CategoryScreen";
import { UploadFlow } from "./components/UploadFlow";
import { InboxAutoImport } from "./components/InboxAutoImport";
import { EditorHost, type EditRequest } from "./editor/EditorHost";
import type { FileItem, JobRef } from "./lib/types";
import { DATA_SOURCE } from "./config";
import { getAccount } from "./lib/auth";
import { LoginScreen } from "./screens/LoginScreen";

export default function App({ authError, team }: { authError?: string | null; team: { me: Me | null; error: string | null } }) {
  const [employee, setEmployee] = useState<Me | null>(team.me?.role === "mitarbeiter" ? team.me : null);
  const [teamError, setTeamError] = useState(team.error);
  // Chef mit Microsoft angemeldet (oder Testdaten): die volle App
  if (DATA_SOURCE !== "onedrive" || getAccount()) {
    setDataSource(chefSource);
    return (
      <AppShell>
        <ChefApp />
        <InboxAutoImport />
      </AppShell>
    );
  }
  // Mitarbeiter: gleicher Ablauf, aber nur senden (Briefkasten), nie OneDrive lesen
  if (employee) {
    setDataSource(inboxSource);
    return (
      <AppShell>
        <EmployeeApp me={employee} onSignOut={() => setEmployee(null)} />
      </AppShell>
    );
  }
  return (
    <LoginScreen
      error={authError}
      teamError={teamError}
      onTeam={(me) => {
        setTeamMe(me);
        setTeamError(null);
        setEmployee(me);
      }}
    />
  );
}

/** Gemeinsamer Rahmen: Hochladen, Editor und Hinweise für Chef und Mitarbeiter. */
function AppShell({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [upload, setUpload] = useState<{ preset?: UploadPreset } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [edit, setEdit] = useState<(EditRequest & { n: number }) | null>(null);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const toast = useCallback((m: string) => setToastMsg(m), []);
  const openUpload = useCallback((preset?: UploadPreset) => setUpload({ preset }), []);
  const editFile = useCallback((file: FileItem) => setEdit({ kind: "file", file, n: Date.now() }), []);
  // Kein automatischer Vorschlag: ohne Auftrag wird er beim Speichern gewählt
  const newNote = useCallback((target?: JobRef | null) => setEdit({ kind: "newNote", target: target ?? null, n: Date.now() }), []);

  const editLocal = useCallback((file: File, onResult: (f: File) => void) => setEdit({ kind: "local", file, onResult, n: Date.now() }), []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3500);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const ctx = useMemo(
    () => ({ version, refresh, toast, openUpload, editFile, newNote, editLocal }),
    [version, refresh, toast, openUpload, editFile, newNote, editLocal],
  );

  return (
    <AppContext.Provider value={ctx}>
      {children}

      {upload && <UploadFlow preset={upload.preset} onClose={() => setUpload(null)} />}

      {edit && <EditorHost key={edit.n} request={edit} onDone={() => setEdit(null)} />}

      {toastMsg && (
        <div className="animate-fade-in fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-[60] flex justify-center px-4">
          <div className="max-w-md rounded-2xl bg-wood-900 px-5 py-3 font-semibold text-white shadow-xl">{toastMsg}</div>
        </div>
      )}
    </AppContext.Provider>
  );
}

/** Die App des Chefs: Kunden, Aufträge, Dateien (OneDrive). */
function ChefApp() {
  const route = useRoute();
  const { openUpload } = useApp();

  // Der Plus-Knopf schlägt den Auftrag vor, in dem man gerade ist
  const fabPreset: UploadPreset | undefined =
    route.name === "customer"
      ? { customer: route.customer }
      : route.name === "job"
      ? { customer: route.customer, job: route.job }
      : route.name === "category"
        ? { customer: route.customer, job: route.job, categoryId: route.category === UNCATEGORIZED_ID ? undefined : route.category }
        : undefined;

  return (
    <>
      <div className="mx-auto min-h-dvh max-w-2xl">
        {route.name === "home" && <Home />}
        {route.name === "team" && <TeamScreen />}
        {route.name === "stunden" && <HoursScreen />}
        {route.name === "customer" && <CustomerScreen key={route.customer} customer={route.customer} showList={route.showList} />}
        {route.name === "job" && <JobScreen customer={route.customer} job={route.job} />}
        {route.name === "category" && <CategoryScreen customer={route.customer} job={route.job} category={route.category} />}
      </div>

      {route.name !== "team" && route.name !== "stunden" && (
        <button
          onClick={() => openUpload(fabPreset)}
          aria-label="Foto oder Datei hinzufügen"
          className="press fixed right-5 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-30 grid size-24 place-items-center rounded-[2rem] ring-4 ring-white/70 bg-brand-600 text-white shadow-2xl shadow-brand-700/40 hover:bg-brand-700 sm:right-[max(1.5rem,calc(50vw-21rem))]"
        >
          <Plus className="size-14" strokeWidth={2.75} />
        </button>
      )}
    </>
  );
}
