import { useState } from "react";
import { Loader2 } from "lucide-react";
import { cleanName, validateFolderName } from "../lib/naming";
import { PrimaryButton, Sheet } from "./ui";

/** Fragt einen Namen ab (neuer Kunde / neuer Auftrag) und prüft ihn. */
export function NameDialog({
  title,
  label,
  hint,
  placeholder,
  existing,
  confirmText,
  onSubmit,
  onClose,
}: {
  title: string;
  label: string;
  hint?: string;
  placeholder?: string;
  existing: string[];
  confirmText: string;
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validateFolderName(value, existing);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await onSubmit(cleanName(value));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title={title} onClose={busy ? undefined : onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4 pt-2">
        <label className="flex flex-col gap-2">
          <span className="font-bold">{label}</span>
          <input
            autoFocus
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            placeholder={placeholder}
            className="h-14 rounded-2xl bg-white px-5 text-lg shadow-sm ring-1 ring-stone-200 outline-none focus:ring-2 focus:ring-brand-500"
          />
        </label>
        {error ? <p className="font-semibold text-red-700">{error}</p> : hint && <p className="text-sm text-stone-500">{hint}</p>}
        <PrimaryButton type="submit" disabled={busy}>
          {busy && <Loader2 className="size-5 animate-spin" />}
          {confirmText}
        </PrimaryButton>
      </form>
    </Sheet>
  );
}
