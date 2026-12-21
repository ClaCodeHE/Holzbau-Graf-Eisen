import { useEffect, useState } from "react";
import { Ban, Check, Inbox, Loader2, TriangleAlert, ChevronRight, Copy, Crown, EyeOff, HardHat, KeyRound, LogOut, RotateCcw, Share2, UserPlus, Users } from "lucide-react";
import { team, teamSignOut, setTeamMe, useTeamMe, normEmail, type StaffMember } from "../data/team";
import { useAsync } from "../lib/useAsync";
import { useApp } from "../lib/appContext";
import { navigate } from "../lib/router";
import { Empty, ErrorBox, Header, Loading, PrimaryButton, SecondaryButton, Sheet } from "../components/ui";
import { TeamLogin } from "../components/TeamLogin";
import { importInbox, INBOX_EVENT } from "../lib/inboxImport";
import { getCategory } from "../config";
import { plural } from "../lib/format";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });

function status(s: StaffMember): { text: string; cls: string } {
  if (!s.active) return { text: "Gesperrt", cls: "bg-red-100 text-red-800" };
  if (s.hasAccount) return { text: "Angemeldet", cls: "bg-green-100 text-green-800" };
  if (s.inviteExpires) return { text: `Code offen bis ${fmtDate(s.inviteExpires)}`, cls: "bg-brand-100 text-brand-800" };
  return { text: "Code abgelaufen", cls: "bg-stone-200 text-stone-600" };
}

/** Team-Bereich für den Chef: Mitarbeiter einladen/sperren, Baustellen-Freigaben. */
export function TeamScreen() {
  const me = useTeamMe();
  const back = () => navigate({ name: "home" });

  if (!me)
    return (
      <div>
        <Header title="Team" subtitle="Mitarbeiter & Baustellen" onBack={back} />
        <div className="px-4 pt-4 pb-16">
          <div className="mb-5 rounded-3xl bg-white p-4 shadow-sm">
            <div className="font-extrabold">Einmalig: Chef-Zugang einrichten</div>
            <p className="mt-1 text-stone-600">
              Wähle <b>„Erstes Mal“</b> und gib deine E-Mail-Adresse und den Einladungscode aus dem Supabase SQL Editor ein. Danach bleibst du
              angemeldet.
            </p>
          </div>
          <TeamLogin firstTime onDone={(m) => setTeamMe(m)} />
        </div>
      </div>
    );

  if (me.role !== "chef")
    return (
      <div>
        <Header title="Team" onBack={back} />
        <ErrorBox message={`${me.email} ist als Mitarbeiter eingetragen, nicht als Chef.`} />
        <div className="px-4">
          <SecondaryButton className="w-full" onClick={() => void teamSignOut()}>
            <LogOut className="size-5" /> Abmelden
          </SecondaryButton>
        </div>
      </div>
    );

  return <ChefTeam email={me.email} />;
}

function ChefTeam({ email }: { email: string }) {
  const { toast } = useApp();
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);
  const staff = useAsync(() => team.staff(), [version]);
  const jobs = useAsync(() => team.jobs(), [version]);
  const [inviting, setInviting] = useState(false);
  const [selected, setSelected] = useState<StaffMember | null>(null);
  const [code, setCode] = useState<{ code: string; member: { name: string; email: string } } | null>(null);

  const shared = (jobs.data ?? []).filter((j) => j.visible && !j.done);

  return (
    <div>
      <Header
        title="Team"
        subtitle="Mitarbeiter & Baustellen"
        onBack={() => navigate({ name: "home" })}
        right={
          <button
            onClick={() => setInviting(true)}
            aria-label="Mitarbeiter einladen"
            className="press grid size-12 place-items-center rounded-2xl bg-white/10 text-white ring-1 ring-white/15"
          >
            <UserPlus className="size-6" />
          </button>
        }
      />
      <div className="px-4 pb-16">
        <InboxSection staff={staff.data ?? []} />

        <section className="mt-8">
          <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">
            <Users className="size-4" /> Mitarbeiter
          </h2>
          {staff.loading && !staff.data && <Loading />}
          {staff.error && <ErrorBox message={staff.error} />}
          {staff.data && (
            <ul className="flex flex-col gap-2">
              {staff.data.map((s) => {
                const st = status(s);
                return (
                  <li key={s.email}>
                    <button onClick={() => setSelected(s)} className="press flex min-h-16 w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 font-bold">
                          <span className="truncate">{s.name}</span>
                          {s.role === "chef" && <Crown className="size-4 shrink-0 text-brand-600" aria-label="Chef" />}
                        </span>
                        <span className="block truncate text-sm text-stone-500">{s.email}</span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${st.cls}`}>{st.text}</span>
                      <ChevronRight className="size-5 shrink-0 text-stone-300" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <PrimaryButton className="mt-3 w-full" onClick={() => setInviting(true)}>
            <UserPlus className="size-6" /> Mitarbeiter einladen
          </PrimaryButton>
        </section>

        <section className="mt-8">
          <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">
            <HardHat className="size-4" /> Für Mitarbeiter freigegeben
          </h2>
          {jobs.error && <ErrorBox message={jobs.error} />}
          {jobs.data && shared.length === 0 && (
            <Empty
              icon={<HardHat className="size-9" />}
              title="Noch keine Baustelle freigegeben"
              text="Öffne einen Auftrag und schalte unten „Für Mitarbeiter sichtbar“ ein."
            />
          )}
          <ul className="flex flex-col gap-2">
            {shared.map((j) => (
              <li key={`${j.customer}/${j.job}`} className="flex min-h-16 items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
                <button
                  onClick={() => navigate({ name: "job", customer: j.customer, job: j.job })}
                  className="press flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <HardHat className="size-6 shrink-0 text-brand-600" />
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{j.job}</span>
                    <span className="block truncate text-sm text-stone-500">{j.customer}</span>
                  </span>
                </button>
                <button
                  onClick={async () => {
                    try {
                      await team.setJobVisible(j.customer, j.job, false);
                      toast(`„${j.job}" ist für Mitarbeiter ausgeblendet`);
                      reload();
                    } catch (e) {
                      toast(e instanceof Error ? e.message : String(e));
                    }
                  }}
                  className="press flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-stone-100 px-3 text-sm font-bold text-stone-600"
                >
                  <EyeOff className="size-4" /> Ausblenden
                </button>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-10 flex flex-col items-center gap-2 text-center text-sm text-stone-500">
          <span>
            Chef-Zugang: <b>{email}</b>
            {team.mock ? " (Testdaten)" : ""}
          </span>
          <button onClick={() => void teamSignOut()} className="press min-h-11 rounded-xl px-3 font-bold text-brand-700">
            Im Team-Bereich abmelden
          </button>
        </div>
      </div>

      {inviting && (
        <InviteSheet
          existing={(staff.data ?? []).map((s) => s.email)}
          onClose={() => setInviting(false)}
          onCode={(c, member) => {
            setInviting(false);
            setCode({ code: c, member });
            reload();
          }}
        />
      )}
      {selected && (
        <MemberSheet
          member={selected}
          isSelf={selected.email === email}
          onClose={() => setSelected(null)}
          onChanged={(msg) => {
            setSelected(null);
            toast(msg);
            reload();
          }}
          onCode={(c) => {
            setSelected(null);
            setCode({ code: c, member: selected });
            reload();
          }}
        />
      )}
      {code && <CodeSheet code={code.code} member={code.member} onClose={() => setCode(null)} />}
    </div>
  );
}

function InviteSheet({
  existing,
  onClose,
  onCode,
}: {
  existing: string[];
  onClose: () => void;
  onCode: (code: string, member: { name: string; email: string }) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dup = existing.includes(normEmail(email));
  const ok = name.trim().length > 0 && /^\S+@\S+\.\S+$/.test(email.trim()) && !dup;
  const field = "h-14 w-full rounded-2xl bg-white px-4 text-lg shadow-sm ring-1 ring-stone-200 outline-none focus:ring-2 focus:ring-brand-500";

  return (
    <Sheet title="Mitarbeiter einladen" onClose={onClose}>
      <form
        className="flex flex-col gap-4 pb-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok || busy) return;
          setBusy(true);
          setError(null);
          try {
            const c = await team.invite(email, name);
            onCode(c, { name: name.trim(), email: normEmail(email) });
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
            setBusy(false);
          }
        }}
      >
        <div>
          <label className="mb-1 block px-1 text-sm font-bold text-stone-600" htmlFor="inv-name">
            Name
          </label>
          <input id="inv-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Max Muster" className={field} />
        </div>
        <div>
          <label className="mb-1 block px-1 text-sm font-bold text-stone-600" htmlFor="inv-email">
            E-Mail-Adresse
          </label>
          <input
            id="inv-email"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@beispiel.de"
            className={field}
          />
          <p className="mt-1 px-1 text-sm text-stone-500">
            {dup ? "Diese Person ist schon im Team – tippe sie in der Liste an." : "Damit meldet sich der Mitarbeiter an. Es wird keine E-Mail verschickt."}
          </p>
        </div>
        {error && <div className="rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-800">{error}</div>}
        <PrimaryButton type="submit" disabled={!ok || busy}>
          <KeyRound className="size-6" /> {busy ? "Bitte warten …" : "Einladungscode erstellen"}
        </PrimaryButton>
      </form>
    </Sheet>
  );
}

function MemberSheet({
  member,
  isSelf,
  onClose,
  onChanged,
  onCode,
}: {
  member: StaffMember;
  isSelf: boolean;
  onClose: () => void;
  onChanged: (msg: string) => void;
  onCode: (code: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const st = status(member);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <Sheet title={member.name} onClose={onClose}>
      <div className="flex flex-col gap-3 pb-2">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="truncate text-stone-600">{member.email}</div>
          <div className="mt-2 flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${st.cls}`}>{st.text}</span>
            <span className="text-sm text-stone-500">{member.role === "chef" ? "Chef" : "Mitarbeiter"}</span>
          </div>
        </div>

        {isSelf ? (
          <p className="px-1 text-sm text-stone-500">Das bist du. Den eigenen Zugang kann man hier nicht sperren oder zurücksetzen.</p>
        ) : (
          <>
            {member.active && !member.hasAccount && (
              <PrimaryButton disabled={busy} onClick={() => run(async () => onCode(await team.invite(member.email)))}>
                <KeyRound className="size-6" /> {member.inviteExpires ? "Code nochmal neu erstellen" : "Neuen Code erstellen"}
              </PrimaryButton>
            )}
            {member.active && member.hasAccount && !confirmReset && (
              <SecondaryButton disabled={busy} onClick={() => setConfirmReset(true)}>
                <RotateCcw className="size-5" /> Zugang zurücksetzen
              </SecondaryButton>
            )}
            {confirmReset && (
              <div className="rounded-2xl bg-brand-100 p-4">
                <p className="font-bold">Zugang von {member.name} zurücksetzen?</p>
                <p className="mt-1 text-sm text-stone-700">
                  Für „Passwort vergessen“, ein neues Handy oder wenn das Handy verloren ist: {member.name} wird auf allen Geräten abgemeldet und bekommt einen
                  neuen Code. Stunden und Fotos bleiben erhalten.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <SecondaryButton disabled={busy} onClick={() => setConfirmReset(false)}>
                    Abbrechen
                  </SecondaryButton>
                  <PrimaryButton className="!min-h-12 !px-3 !text-base" disabled={busy} onClick={() => run(async () => onCode(await team.resetAccess(member.email)))}>
                    Zurücksetzen
                  </PrimaryButton>
                </div>
              </div>
            )}
            {member.active ? (
              <SecondaryButton
                disabled={busy}
                className="!text-red-700"
                onClick={() =>
                  run(async () => {
                    await team.setActive(member.email, false);
                    onChanged(`${member.name} ist gesperrt`);
                  })
                }
              >
                <Ban className="size-5" /> Sperren
              </SecondaryButton>
            ) : (
              <PrimaryButton
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await team.setActive(member.email, true);
                    onChanged(`${member.name} ist wieder freigeschaltet`);
                  })
                }
              >
                <Check className="size-6" /> Entsperren
              </PrimaryButton>
            )}
            <p className="px-1 text-sm text-stone-500">
              Gesperrte Mitarbeiter haben sofort keinen Zugriff mehr. Ihre Stunden und Fotos bleiben erhalten.
            </p>
          </>
        )}
        {error && <div className="rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-800">{error}</div>}
      </div>
    </Sheet>
  );
}

function CodeSheet({ code, member, onClose }: { code: string; member: { name: string; email: string }; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const appUrl = location.origin + location.pathname;
  const first = member.name.split(/\s+/)[0] || member.name;
  const text =
    `Hallo ${first}, hier ist dein Zugang zur Baustellen-App von Holzbau Graf-Eisen:\n${appUrl}\n\n` +
    `1. Link in Safari öffnen\n2. „Ich bin Mitarbeiter“ → „Erstes Mal“\n` +
    `3. E-Mail: ${member.email}\n   Code: ${code}\n4. Eigenes Passwort ausdenken\n\nDer Code gilt 7 Tage und nur einmal.`;
  const canShare = typeof navigator.share === "function";

  return (
    <Sheet title="Einladungscode" onClose={onClose}>
      <div className="flex flex-col gap-3 pb-2">
        <div className="rounded-3xl bg-wood-950 p-5 text-center text-white">
          <div className="text-sm font-semibold text-wood-300">für {member.name}</div>
          <div className="mt-2 font-mono text-4xl font-extrabold tracking-widest text-brand-400 select-all">{code}</div>
          <div className="mt-2 text-sm text-wood-300">7 Tage gültig · nur einmal · nur für {member.email}</div>
        </div>
        <p className="px-1 text-stone-600">
          Schick {first} den Code zusammen mit dem Link zur App, z. B. per WhatsApp. Er meldet sich dann mit „Ich bin Mitarbeiter“ → „Erstes Mal“ an.
        </p>
        {canShare && (
          <PrimaryButton onClick={() => void navigator.share({ text }).catch(() => {})}>
            <Share2 className="size-6" /> Teilen (WhatsApp, SMS …)
          </PrimaryButton>
        )}
        <SecondaryButton
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check className="size-5" /> : <Copy className="size-5" />} {copied ? "Kopiert" : "Text kopieren"}
        </SecondaryButton>
        <p className="px-1 text-center text-xs text-stone-400">Der Code wird nur jetzt angezeigt. Bei Bedarf einfach einen neuen erstellen.</p>
      </div>
    </Sheet>
  );
}

const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Briefkasten: was Mitarbeiter gesendet haben und wohin es einsortiert wurde. */
function InboxSection({ staff }: { staff: StaffMember[] }) {
  const { toast, refresh } = useApp();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const waitingQ = useAsync(() => team.waiting(), [version]);
  const recent = useAsync(() => team.recent(), [version]);
  const nameOf = (email: string) => staff.find((s) => s.email === email)?.name ?? email;

  // Nach automatischem Einsortieren neu laden
  useEffect(() => {
    const on = () => setVersion((v) => v + 1);
    window.addEventListener(INBOX_EVENT, on);
    return () => window.removeEventListener(INBOX_EVENT, on);
  }, []);

  const waiting = waitingQ.data ?? [];

  async function importNow() {
    setBusy(true);
    try {
      const r = await importInbox();
      if (r.done) toast(`${plural(r.done, "Datei", "Dateien")} einsortiert`);
      else if (r.lastError) toast(`Nicht einsortiert: ${r.lastError}`);
      else toast("Nichts zum Einsortieren gefunden");
      refresh();
    } catch (e) {
      toast(`Fehler: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
      setVersion((v) => v + 1);
    }
  }

  return (
    <section className="mt-4">
      <div className="mb-2 flex items-center gap-2 px-1">
        <h2 className="flex flex-1 items-center gap-2 text-sm font-bold tracking-wide text-stone-500 uppercase">
          <Inbox className="size-4" /> Briefkasten
        </h2>
        <button onClick={() => setVersion((v) => v + 1)} aria-label="Neu laden" className="press grid size-11 place-items-center rounded-full text-stone-500">
          <RotateCcw className={`size-5 ${waitingQ.loading ? "animate-spin" : ""}`} />
        </button>
      </div>
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        {waitingQ.error ? (
          <p className="flex items-start gap-2 font-medium text-red-800">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" /> {waitingQ.error}
          </p>
        ) : !waitingQ.data ? (
          <p className="text-stone-500">Lädt …</p>
        ) : waiting.length === 0 ? (
          <p className="text-stone-600">Alles einsortiert. Neue Dateien von Mitarbeitern landen automatisch in deinen Ordnern, sobald du die App öffnest.</p>
        ) : (
          <>
            <p className="font-bold">{plural(waiting.length, "Datei wartet", "Dateien warten")} aufs Einsortieren:</p>
            <ul className="mt-2 flex flex-col divide-y divide-stone-100">
              {waiting.map((i) => (
                <li key={i.id} className="py-2">
                  <div className="truncate font-semibold">{i.fileName}</div>
                  <div className="truncate text-sm text-stone-500">
                    {nameOf(i.userEmail)} · {i.job ?? "ohne Baustelle"} › {getCategory(i.category)?.label ?? i.category} · {fmtWhen(i.createdAt)}
                  </div>
                  {i.status === "in_arbeit" && (
                    <div className="text-sm font-medium text-brand-700">Wird gerade einsortiert{i.claimedAt ? ` (seit ${fmtWhen(i.claimedAt)})` : ""}</div>
                  )}
                  {!i.job && <div className="text-sm font-medium text-red-800">Baustelle nicht mehr freigegeben – bitte im Auftrag wieder freigeben.</div>}
                  {i.error && (
                    <div className="flex items-start gap-1.5 text-sm font-medium text-red-800">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {i.error}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <PrimaryButton className="mt-3 w-full" disabled={busy} onClick={importNow}>
              {busy ? <Loader2 className="size-6 animate-spin" /> : <Inbox className="size-6" />} Jetzt einsortieren
            </PrimaryButton>
          </>
        )}
      </div>

      {recent.data && recent.data.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 px-1 text-sm font-bold text-stone-500">Zuletzt eingegangen</h3>
          <ul className="flex flex-col gap-2">
            {recent.data.map((i) => (
              <li key={i.id}>
                <button
                  onClick={() => i.customer && i.job && navigate({ name: "category", customer: i.customer, job: i.job, category: i.category })}
                  className="press flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm"
                >
                  <Check className="size-5 shrink-0 text-green-700" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{i.onedriveName ?? i.fileName}</span>
                    <span className="block truncate text-sm text-stone-500">
                      {nameOf(i.userEmail)} · {i.job ?? "?"} › {getCategory(i.category)?.label ?? i.category} · {fmtWhen(i.doneAt ?? i.createdAt)}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-stone-300" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
