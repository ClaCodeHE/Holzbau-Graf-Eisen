import { useState } from "react";
import { Eye, EyeOff, KeyRound, LogIn, TriangleAlert } from "lucide-react";
import { MIN_PASSWORD, normCode, team, type Me } from "../data/team";

/**
 * Anmeldung im Mitarbeiter-Bereich:
 * - "Anmelden": E-Mail + Passwort (das iPhone füllt beides per Face ID aus)
 * - "Erstes Mal": E-Mail + Einladungscode vom Chef + eigenes Passwort
 */
export function TeamLogin({ onDone, dark = false, firstTime = false }: { onDone: (me: Me) => void; dark?: boolean; firstTime?: boolean }) {
  const [mode, setMode] = useState<"login" | "register">(firstTime ? "register" : "login");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const register = mode === "register";
  const ready = email.includes("@") && password.length >= (register ? MIN_PASSWORD : 1) && (!register || normCode(code).length === 8);

  const field = dark
    ? "h-14 w-full rounded-2xl bg-white/10 px-4 text-lg text-white ring-1 ring-white/20 outline-none placeholder:text-wood-300 focus:ring-2 focus:ring-brand-400"
    : "h-14 w-full rounded-2xl bg-white px-4 text-lg shadow-sm ring-1 ring-stone-200 outline-none placeholder:text-stone-400 focus:ring-2 focus:ring-brand-500";
  const label = `mb-1 block px-1 text-sm font-bold ${dark ? "text-wood-200" : "text-stone-600"}`;
  const hint = `mt-1 px-1 text-sm ${dark ? "text-wood-300" : "text-stone-500"}`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const me = register ? await team.register(email, code, password) : await team.signIn(email, password);
      onDone(me);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className={`grid grid-cols-2 gap-1 rounded-2xl p-1 ${dark ? "bg-white/10" : "bg-stone-200/70"}`}>
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`press min-h-12 rounded-xl px-2 font-bold ${
              mode === m ? (dark ? "bg-white text-wood-950" : "bg-white text-wood-950 shadow-sm") : dark ? "text-wood-200" : "text-stone-600"
            }`}
          >
            {m === "login" ? "Anmelden" : "Erstes Mal"}
          </button>
        ))}
      </div>

      <div>
        <label className={label} htmlFor="team-email">
          E-Mail-Adresse
        </label>
        <input
          id="team-email"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@beispiel.de"
          className={field}
        />
      </div>

      {register && (
        <div>
          <label className={label} htmlFor="team-code">
            Einladungscode
          </label>
          <input
            id="team-code"
            name="invite-code"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="K7PM-3QXR"
            className={`${field} font-mono tracking-widest uppercase`}
          />
          <p className={hint}>Den Code bekommst du vom Chef. Er gilt nur einmal.</p>
        </div>
      )}

      <div>
        <label className={label} htmlFor="team-password">
          {register ? "Eigenes Passwort ausdenken" : "Passwort"}
        </label>
        <div className="relative">
          <input
            id="team-password"
            type={show ? "text" : "password"}
            name="password"
            autoComplete={register ? "new-password" : "current-password"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${field} pr-14`}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Passwort verbergen" : "Passwort anzeigen"}
            className={`absolute top-1/2 right-2 grid size-11 -translate-y-1/2 place-items-center rounded-xl ${dark ? "text-wood-200" : "text-stone-500"}`}
          >
            {show ? <EyeOff className="size-6" /> : <Eye className="size-6" />}
          </button>
        </div>
        {register && (
          <p className={hint}>
            Mindestens {MIN_PASSWORD} Zeichen. Fragt das iPhone danach „Passwort sichern?“, tippe auf <b>Sichern</b> – dann musst du es dir nicht merken.
          </p>
        )}
      </div>

      {error && (
        <div className={`flex items-start gap-2 rounded-2xl p-3 text-sm font-medium ${dark ? "bg-red-500/15 text-red-100" : "bg-red-50 text-red-800"}`}>
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={!ready || busy}
        className="press flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-brand-500 text-lg font-extrabold text-white shadow-lg shadow-brand-700/30 disabled:opacity-50"
      >
        {register ? <KeyRound className="size-6" /> : <LogIn className="size-6" />}
        {busy ? "Bitte warten …" : register ? "Zugang einrichten" : "Anmelden"}
      </button>

      {!register && <p className={`text-center ${hint}`}>Passwort vergessen oder neues Handy? Der Chef kann dir einen neuen Code geben.</p>}
    </form>
  );
}
