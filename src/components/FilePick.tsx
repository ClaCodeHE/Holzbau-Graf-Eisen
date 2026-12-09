import { useEffect, useRef, type ReactNode } from "react";

/**
 * Knopf, der die Foto- oder Dateiauswahl öffnet.
 *
 * Das unsichtbare Eingabefeld liegt direkt über dem Knopf, damit der Fingertipp das Feld selbst trifft.
 * Das ist in Webansichten auf dem iPhone (z. B. in Apps) zuverlässiger als ein per Skript ausgelöster Klick
 * auf ein verstecktes Feld. Falls die Meldung "Dateien gewählt" verloren geht, wird nach der Rückkehr
 * aus der Auswahl zusätzlich nachgesehen, ob Dateien angekommen sind.
 */
export function FilePick({
  accept,
  multiple,
  capture,
  onFiles,
  label,
  className = "",
  children,
}: {
  accept?: string;
  multiple?: boolean;
  capture?: "environment" | "user";
  onFiles: (files: File[]) => void;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const cb = useRef(onFiles);
  cb.current = onFiles;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let waiting = false;
    const timers: number[] = [];
    const take = () => {
      const list = el.files;
      if (!list || list.length === 0) return;
      const files = Array.from(list);
      el.value = "";
      waiting = false;
      cb.current(files);
    };
    const arm = () => {
      waiting = true;
    };
    const check = () => {
      if (!waiting) return;
      for (const ms of [0, 400, 1200, 2500]) timers.push(window.setTimeout(take, ms));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    el.addEventListener("change", take);
    el.addEventListener("input", take);
    el.addEventListener("click", arm);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      timers.forEach((t) => clearTimeout(t));
      el.removeEventListener("change", take);
      el.removeEventListener("input", take);
      el.removeEventListener("click", arm);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return (
    <label className={`relative cursor-pointer overflow-hidden ${className}`}>
      {children}
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        capture={capture}
        aria-label={label}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </label>
  );
}
