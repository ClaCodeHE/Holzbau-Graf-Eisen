import { ChevronLeft, Loader2, TriangleAlert, X } from "lucide-react";
import type { ReactNode } from "react";
import { dataSource } from "../data/source";

export function Header({
  title,
  subtitle,
  onBack,
  right,
  logo = false,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onBack?: () => void;
  right?: ReactNode;
  /** Firmenlogo links anzeigen (Startseite). */
  logo?: boolean;
}) {
  return (
    <header className="pt-safe sticky top-0 z-20 border-b-2 border-brand-500 bg-wood-950/95 text-white backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-2xl items-center gap-3 px-3 py-2">
        {logo && <img src="logo-192.png" alt="Holzbau Graf-Eisen" className="size-12 shrink-0 rounded-xl shadow-md" />}
        {onBack && (
          <button
            onClick={onBack}
            aria-label="Zurück"
            className="press -ml-1 grid size-12 shrink-0 place-items-center rounded-2xl text-brand-400 hover:bg-white/10"
          >
            <ChevronLeft className="size-8" strokeWidth={2.5} />
          </button>
        )}
        <div className={`min-w-0 flex-1 ${onBack || logo ? "" : "pl-2"}`}>
          {subtitle && <div className="truncate text-xs font-semibold tracking-wide text-brand-400 uppercase">{subtitle}</div>}
          <h1 className="truncate text-2xl font-extrabold tracking-tight text-white">{title}</h1>
        </div>
        {right}
      </div>
    </header>
  );
}

export function TestBadge() {
  return (
    <span className="rounded-full border border-brand-400/60 px-3 py-1 text-xs font-bold text-brand-300" title="Es werden nur Testdaten angezeigt">
      {dataSource.label}
    </span>
  );
}

export function Loading({ text = "Lädt …" }: { text?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-stone-500">
      <Loader2 className="size-6 animate-spin" />
      <span className="font-medium">{text}</span>
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="m-4 flex items-start gap-3 rounded-2xl bg-red-50 p-4 text-red-800">
      <TriangleAlert className="mt-0.5 size-5 shrink-0" />
      <span className="font-medium">{message}</span>
    </div>
  );
}

export function Empty({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid size-20 place-items-center rounded-3xl bg-white text-brand-600 shadow-sm">{icon}</div>
      <div className="text-lg font-bold">{title}</div>
      {text && <p className="mt-1 max-w-xs text-stone-500">{text}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function PrimaryButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white shadow-lg shadow-brand-600/25 hover:bg-brand-700 disabled:bg-stone-300 disabled:shadow-none ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white px-5 font-bold text-brand-700 shadow-sm ring-1 ring-brand-100 hover:bg-brand-100 disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

/** Fenster, das am Handy von unten hereinfährt und am PC mittig erscheint. */
export function Sheet({
  title,
  onClose,
  children,
  full = false,
}: {
  title?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  full?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="animate-fade-in absolute inset-0 bg-wood-900/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={`animate-slide-up pb-safe relative flex w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] bg-brand-50 shadow-2xl sm:rounded-[2rem] ${
          full ? "h-[92dvh] sm:h-[85dvh]" : "max-h-[92dvh]"
        }`}
      >
        <div className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-stone-300 sm:hidden" />
        {(title || onClose) && (
          <div className="flex shrink-0 items-center gap-2 px-5 pt-3 pb-2">
            <div className="flex-1 text-xl font-extrabold">{title}</div>
            {onClose && (
              <button onClick={onClose} aria-label="Schließen" className="press grid size-11 place-items-center rounded-full bg-white text-stone-600 shadow-sm">
                <X className="size-6" />
              </button>
            )}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
      </div>
    </div>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-14 w-full rounded-2xl bg-white pr-12 pl-5 text-lg shadow-sm ring-1 ring-stone-200 outline-none placeholder:text-stone-400 focus:ring-2 focus:ring-brand-500"
      />
      {value && (
        <button onClick={() => onChange("")} aria-label="Suche leeren" className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-stone-400">
          <X className="size-5" />
        </button>
      )}
    </div>
  );
}

/** Einfache Suche: alle Wörter müssen vorkommen, Groß-/Kleinschreibung egal. */
export function matchesSearch(text: string, query: string): boolean {
  const t = text.toLocaleLowerCase("de");
  return query
    .toLocaleLowerCase("de")
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => t.includes(w));
}
