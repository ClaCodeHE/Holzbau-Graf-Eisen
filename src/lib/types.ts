export type FileItem = {
  id: string;
  name: string;
  size: number;
  modified: string; // ISO-Datum
  isImage: boolean;
  /** Kleines Vorschaubild (nur bei Bildern). */
  thumbnailUrl?: string;
  /** Adresse zum Öffnen der Datei, falls verfügbar. */
  url?: string;
  /** Mitarbeiter ohne Internet: auf dem Handy gespeichert, wird später gesendet. */
  queued?: boolean;
};

export type Customer = {
  name: string;
  modified: string;
};

export type Job = {
  name: string;
  modified: string;
};

export type CustomerDetail = {
  name: string;
  jobs: Job[];
  /** Dateien, die ungegliedert direkt im Kundenordner liegen. */
  looseFiles: FileItem[];
};

export type JobDetail = {
  customer: string;
  name: string;
  /** Anzahl Dateien je Kategorie-ID. */
  counts: Record<string, number>;
  /** Dateien direkt im Auftragsordner (nicht in einem Kategorie-Ordner). */
  looseFiles: FileItem[];
  /** Dateien direkt im Kundenordner. */
  customerLooseFiles: FileItem[];
};

export type JobRef = { customer: string; job: string };

export type UploadTarget = JobRef & { categoryId: string };
