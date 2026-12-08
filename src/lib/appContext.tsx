import { createContext, useContext } from "react";
import type { JobRef } from "./types";

export type UploadPreset = Partial<JobRef> & { categoryId?: string };

export type AppContextValue = {
  /** Zählt bei jeder Änderung hoch, damit Listen neu laden. */
  version: number;
  refresh: () => void;
  openUpload: (preset?: UploadPreset) => void;
  toast: (message: string) => void;
};

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("AppContext fehlt");
  return ctx;
}
