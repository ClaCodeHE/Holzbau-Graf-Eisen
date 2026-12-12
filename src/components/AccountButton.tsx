import { useState } from "react";
import { FolderOpen, LogOut, UserRound } from "lucide-react";
import { getAccount, signOut } from "../lib/auth";
import { BASE_FOLDER } from "../data/graphSource";
import { BUILD_TIME } from "../config";
import { SecondaryButton, Sheet } from "./ui";

/** Rundes Symbol mit dem angemeldeten Konto; öffnet Abmelden. */
export function AccountButton() {
  const [open, setOpen] = useState(false);
  const account = getAccount();
  if (!account) return null;
  const name = account.name || account.username;
  const initials = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Konto"
        title={name}
        className="press grid size-12 place-items-center rounded-full bg-brand-500 text-base font-extrabold text-white ring-2 ring-white/20"
      >
        {initials || <UserRound className="size-6" />}
      </button>
      {open && (
        <Sheet title="Konto" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-3 pb-2">
            <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-500 font-extrabold text-white">{initials}</span>
              <span className="min-w-0">
                <span className="block truncate font-bold">{account.name}</span>
                <span className="block truncate text-sm text-stone-500">{account.username}</span>
              </span>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <FolderOpen className="size-6 shrink-0 text-brand-600" />
              <span className="min-w-0">
                <span className="block text-sm text-stone-500">Ordner in OneDrive</span>
                <span className="block truncate font-bold">{BASE_FOLDER}</span>
              </span>
            </div>
            <p className="px-1 text-center text-xs text-stone-400">App-Version vom {BUILD_TIME}</p>
            <SecondaryButton onClick={() => void signOut()}>
              <LogOut className="size-5" /> Abmelden
            </SecondaryButton>
          </div>
        </Sheet>
      )}
    </>
  );
}
