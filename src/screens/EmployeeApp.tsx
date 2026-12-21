import { useState } from "react";
import { CalendarDays, Camera, Check, Clock, CloudOff, FileUp, HardHat, LogOut, NotebookPen, Plus, RefreshCw, Send, Share, SquarePlus } from "lucide-react";
import { team, teamSignOut, type Me } from "../data/team";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { BUILD_TIME, getCategory } from "../config";
import { FilePick } from "../components/FilePick";
import { OutboxBar } from "../components/OutboxBar";
import { MyTimesSheet, useQueuedTimes } from "../components/MyTimesSheet";
import { TimeEntrySheet } from "../components/TimeEntrySheet";
import { useOutbox } from "../lib/outbox";
import { useOfflineReady } from "../lib/offlineReady";
import { addDays, fmtHours, isoDate, summarize, weekStart } from "../lib/time";
import { Empty, ErrorBox, Header, Loading, SecondaryButton, Sheet } from "../components/ui";

function initials(name: string) {
  const w = name.split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** Läuft die App als Symbol vom Home-Bildschirm (dann bleibt die Anmeldung sicher erhalten)? */
function isStandalone() {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
}

const fmtWhen = (iso: string) => new Date(iso).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Startseite für Mitarbeiter.
 * Wichtigstes zuerst: Stunden. Darunter senden wie der Chef (Foto, Notiz, Datei) –
 * aber nur an freigegebene Baustellen und ohne Dateien lesen zu können.
 */
export function EmployeeApp({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const { version, refresh, newNote, openUpload, toast } = useApp();
  const [account, setAccount] = useState(false);
  const [entry, setEntry] = useState(false);
  const [myTimes, setMyTimes] = useState(false);
  const offlineReady = useOfflineReady();
  const [hideTip, setHideTip] = useState(() => isStandalone() || localStorage.getItem("bga.hideHomeTip") === "1");
  const jobs = useAsync(() => team.jobs(), [version]);
  const sent = useAsync(() => team.mySent(), [version]);
  const first = me.name.split(/\s+/)[0] || me.name;
  const shared = (jobs.data ?? []).filter((j) => j.visible && !j.done);
  // Stunden dieser Woche (für die Anzeige in der großen Kachel)
  const today = isoDate(new Date());
  const monday = isoDate(weekStart(new Date()));
  const week = useAsync(() => team.times(monday, isoDate(addDays(weekStart(new Date()), 6))), [monday, version]);
  const queuedTimes = useQueuedTimes(me);
  const weekAll = [...(week.data ?? []), ...queuedTimes.filter((q) => q.workDate >= monday)];
  const todayList = weekAll.filter((e) => e.workDate === today);
  const todaySum = summarize(todayList);
  const weekSum = summarize(weekAll);
  const queuedFiles = useOutbox(me.email).filter((i) => i.kind === "file");

  return (
    <div className="mx-auto min-h-dvh max-w-2xl">
      <Header
        title={`Hallo ${first}`}
        subtitle="Holzbau Graf-Eisen"
        logo
        right={
          <button
            onClick={() => setAccount(true)}
            aria-label="Konto"
            className="press grid size-12 place-items-center rounded-full bg-brand-500 text-base font-extrabold text-white ring-2 ring-white/20"
          >
            {initials(me.name)}
          </button>
        }
      />

      <div className="px-4 pb-16">
        {/* Stunden: das Wichtigste, deshalb groß */}
        <div className="mt-4 overflow-hidden rounded-3xl bg-wood-900 text-white shadow-lg shadow-wood-900/25">
          <button onClick={() => setEntry(true)} className="press flex min-h-36 w-full items-center gap-4 p-5 text-left">
            <span className="grid size-20 shrink-0 place-items-center rounded-3xl bg-brand-500 shadow-md shadow-black/30">
              <Clock className="size-11" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-2xl leading-tight font-extrabold">Stunden eintragen</span>
              <span className="mt-1 block font-semibold text-brand-300">
                {todaySum.urlaub ? "Heute: Urlaub" : todaySum.krank ? "Heute: krank" : todayList.length ? `Heute: ${fmtHours(todaySum.minutes)}` : "Heute noch nichts eingetragen"}
              </span>
            </span>
            <Plus className="size-8 shrink-0 text-brand-400" />
          </button>
          <button onClick={() => setMyTimes(true)} className="press flex min-h-14 w-full items-center gap-3 border-t border-white/10 px-5 text-left">
            <CalendarDays className="size-5 shrink-0 text-brand-400" />
            <span className="flex-1 font-bold">Meine Stunden</span>
            <span className="font-semibold text-wood-300">Diese Woche: {week.data || queuedTimes.length ? fmtHours(weekSum.minutes) : "…"}</span>
          </button>
        </div>

        <OutboxBar />

        {/* Senden wie beim Chef: Notiz, Foto, Datei */}
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={() => newNote(null)}
            className="press flex min-h-20 min-w-0 flex-1 items-center gap-3 rounded-3xl bg-white p-3 pr-4 text-left shadow-sm ring-1 ring-wood-200"
          >
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-wood-900 text-brand-400">
              <NotebookPen className="size-8" />
            </span>
            <span className="min-w-0 flex-1 text-lg leading-tight font-extrabold">Notiz</span>
          </button>
          <button
            onClick={() => openUpload()}
            className="press flex min-h-20 min-w-0 flex-1 items-center gap-3 rounded-3xl bg-white p-3 pr-4 text-left shadow-sm ring-1 ring-wood-200"
          >
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-wood-900 text-brand-400">
              <FileUp className="size-8" />
            </span>
            <span className="min-w-0 flex-1 text-lg leading-tight font-extrabold">Datei</span>
          </button>
          <FilePick
            accept="image/*"
            capture="environment"
            label="Foto aufnehmen"
            onFiles={(files) => openUpload({ files })}
            className="press grid size-20 shrink-0 place-items-center rounded-full bg-brand-500 text-white shadow-lg shadow-brand-600/30 ring-4 ring-white"
          >
            <span className="flex flex-col items-center leading-none">
              <Camera className="size-8" />
              <span className="mt-1 text-xs font-bold">Foto</span>
            </span>
          </FilePick>
        </div>

        {!hideTip && (
          <div className="mt-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-brand-200">
            <div className="flex items-center gap-2 font-extrabold">
              <SquarePlus className="size-5 text-brand-600" /> Tipp: App auf den Home-Bildschirm
            </div>
            <p className="mt-1 text-stone-600">
              Dann öffnest du sie wie eine normale App und bleibst angemeldet. In Safari unten auf <Share className="inline size-4 -translate-y-0.5" /> <b>Teilen</b>{" "}
              tippen, dann <b>„Zum Home-Bildschirm“</b>.
            </p>
            <button
              onClick={() => {
                localStorage.setItem("bga.hideHomeTip", "1");
                setHideTip(true);
              }}
              className="press mt-2 min-h-11 rounded-xl px-1 font-bold text-brand-700"
            >
              Erledigt, ausblenden
            </button>
          </div>
        )}

        <section className="mt-6">
          <div className="mb-2 flex items-center gap-2 px-1">
            <h2 className="flex flex-1 items-center gap-2 text-sm font-bold tracking-wide text-stone-500 uppercase">
              <HardHat className="size-4" /> Deine Baustellen
            </h2>
            <button onClick={refresh} aria-label="Neu laden" className="press grid size-11 place-items-center rounded-full text-stone-500">
              <RefreshCw className={`size-5 ${jobs.loading ? "animate-spin" : ""}`} />
            </button>
          </div>
          {jobs.loading && !jobs.data && <Loading text="Baustellen werden geladen …" />}
          {jobs.error && <ErrorBox message={jobs.error} />}
          {jobs.data && shared.length === 0 && (
            <Empty icon={<HardHat className="size-9" />} title="Noch keine Baustellen" text="Sobald der Chef Baustellen freigibt, erscheinen sie hier." />
          )}
          <ul className="flex flex-col gap-2">
            {shared.map((j) => (
              <li key={`${j.customer}/${j.job}`}>
                <button
                  onClick={() => openUpload({ customer: j.customer, job: j.job })}
                  className="press flex min-h-16 w-full items-center gap-3 rounded-2xl border-l-4 border-brand-500 bg-white p-3 text-left shadow-sm"
                >
                  <HardHat className="size-6 shrink-0 text-brand-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{j.job}</span>
                    <span className="block truncate text-sm text-stone-500">{j.customer}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-brand-700">
                    <Send className="size-4" /> Senden
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {(queuedFiles.length > 0 || (sent.data && sent.data.length > 0)) && (
          <section className="mt-6">
            <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">
              <Send className="size-4" /> Zuletzt gesendet
            </h2>
            <ul className="flex flex-col gap-2">
              {queuedFiles.map((i) =>
                i.kind === "file" ? (
                  <li key={i.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-stone-100 text-stone-500">
                      <CloudOff className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{i.fileName}</span>
                      <span className="block truncate text-sm text-stone-500">
                        {i.job} › {getCategory(i.categoryId)?.label ?? i.categoryId} · {fmtWhen(i.createdAt)}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-bold text-stone-500">wartet auf Internet</span>
                  </li>
                ) : null,
              )}
              {(sent.data ?? []).map((i) => (
                <li key={i.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
                  {i.status === "erledigt" ? (
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-green-100 text-green-700">
                      <Check className="size-5" />
                    </span>
                  ) : (
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700">
                      <Clock className="size-5" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{i.fileName}</span>
                    <span className="block truncate text-sm text-stone-500">
                      {i.job ?? "Baustelle"} › {getCategory(i.category)?.label ?? i.category} · {fmtWhen(i.createdAt)}
                    </span>
                  </span>
                  <span className={`shrink-0 text-xs font-bold ${i.status === "erledigt" ? "text-green-700" : "text-brand-700"}`}>
                    {i.status === "erledigt" ? "angekommen" : "unterwegs"}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 px-1 text-sm text-stone-500">„Unterwegs“: liegt im Briefkasten, bis der Chef die App öffnet.</p>
          </section>
        )}
      </div>

      {entry && (
        <TimeEntrySheet
          jobs={jobs.data ?? []}
          others={weekAll}
          onClose={() => setEntry(false)}
          onSaved={(msg) => {
            setEntry(false);
            toast(msg);
            refresh();
          }}
        />
      )}
      {myTimes && <MyTimesSheet me={me} jobs={jobs.data ?? []} onClose={() => setMyTimes(false)} />}

      {account && (
        <Sheet title="Konto" onClose={() => setAccount(false)}>
          <div className="flex flex-col gap-3 pb-2">
            <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-500 font-extrabold text-white">{initials(me.name)}</span>
              <span className="min-w-0">
                <span className="block truncate font-bold">{me.name}</span>
                <span className="block truncate text-sm text-stone-500">{me.email}</span>
              </span>
            </div>
            <div className={`rounded-2xl p-3 text-sm font-semibold ${offlineReady ? "bg-green-50 text-green-800" : "bg-brand-100 text-brand-800"}`}>
              {offlineReady === null
                ? "Offline-Modus wird geprüft …"
                : offlineReady
                  ? "✓ Ohne Internet nutzbar: Die App ist auf dem Handy gespeichert."
                  : "Ohne Internet noch nicht bereit. Bitte die App einmal mit Internet öffnen, kurz warten, schließen und neu öffnen."}
            </div>
            <p className="px-1 text-center text-xs text-stone-400">
              {team.mock ? "Testdaten · " : ""}App-Version vom {BUILD_TIME}
            </p>
            <SecondaryButton
              onClick={async () => {
                await teamSignOut();
                onSignOut();
              }}
            >
              <LogOut className="size-5" /> Abmelden
            </SecondaryButton>
          </div>
        </Sheet>
      )}
    </div>
  );
}
