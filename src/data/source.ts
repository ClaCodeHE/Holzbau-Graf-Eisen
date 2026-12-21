/**
 * Schnittstelle zu den Daten. In Schritt 1 kommen die Daten aus den
 * eingebauten Testdaten (mockSource). Ab Schritt 2 kommt eine zweite
 * Umsetzung dazu, die dasselbe mit Microsoft Graph (OneDrive) macht.
 * Die Oberfläche merkt davon nichts.
 *
 * Regeln:
 * - Verschieben gibt es nicht.
 * - Löschen nur einzelner Dateien und nur nach Rückfrage in der Oberfläche.
 *   OneDrive legt gelöschte Dateien in den Papierkorb (wiederherstellbar).
 * - Überschrieben wird nur, wenn der Nutzer ausdrücklich "Original ersetzen" wählt
 *   (nach dem Bearbeiten, bei "Neue Version" oder bei gleichem Dateinamen).
 *   OneDrive hebt die ältere Fassung im Versionsverlauf auf.
 * - Notizen der App werden beim Speichern aktualisiert (ebenfalls mit Versionsverlauf).
 */
import type { Customer, CustomerDetail, FileItem, JobDetail, UploadTarget } from "../lib/types";
import { mockSource } from "./mockSource";
import { graphSource } from "./graphSource";
import { DATA_SOURCE } from "../config";

export type Progress = (fraction: number) => void;
export type ConflictMode = "rename" | "replace";

export interface DataSource {
  /** Kurzer Hinweis für die Oberfläche, z. B. "Testdaten". */
  label: string;
  /**
   * Nur senden, nichts lesen (Mitarbeiter): keine Dateilisten, keine neuen Kunden/Aufträge,
   * Dateien gehen in den Briefkasten und der Chef sortiert sie ein.
   */
  writeOnly?: boolean;
  listCustomers(): Promise<Customer[]>;
  getCustomer(customer: string): Promise<CustomerDetail>;
  getJob(customer: string, job: string): Promise<JobDetail>;
  /** Dateien einer Kategorie. Für "Ohne Kategorie" bitte JobDetail nutzen. */
  listCategoryFiles(customer: string, job: string, categoryId: string): Promise<FileItem[]>;
  /** Legt einen leeren Kundenordner an. */
  createCustomer(name: string): Promise<void>;
  /** Legt einen Auftragsordner mit allen Kategorie-Ordnern an. */
  createJob(customer: string, job: string): Promise<void>;
  /**
   * Lädt eine Datei hoch. Existiert der Name schon:
   * - "rename" (Standard): OneDrive hängt eine Nummer an, nichts wird überschrieben.
   * - "replace": nur wenn der Nutzer ausdrücklich "Alte Datei ersetzen" gewählt hat.
   */
  uploadFile(target: UploadTarget, file: File, fileName: string, onProgress: Progress, conflict?: ConflictMode): Promise<FileItem>;
  /** Holt den Inhalt einer Datei (zum Bearbeiten). */
  getFileContent(file: FileItem): Promise<Blob>;
  /** Speichert eine neue Datei im selben Ordner wie `original`. Gleicher Name → wird umbenannt. */
  uploadNextTo(original: FileItem, content: Blob, fileName: string, onProgress: Progress): Promise<FileItem>;
  /** Ersetzt den Inhalt einer Datei (Name und Ort bleiben). Nur nach ausdrücklicher Wahl des Nutzers. */
  replaceFile(file: FileItem, content: Blob, onProgress: Progress): Promise<FileItem>;
  /** Löscht eine einzelne Datei (OneDrive: in den Papierkorb). */
  deleteFile(file: FileItem): Promise<void>;
}

/** Datenquelle des Chefs: "onedrive" = echtes OneDrive, sonst die eingebauten Testdaten. */
export const chefSource: DataSource = DATA_SOURCE === "onedrive" ? graphSource : mockSource;

/**
 * Die aktuell benutzte Datenquelle. Für Mitarbeiter wird auf den Briefkasten
 * umgeschaltet (setDataSource), dann sieht die ganze Oberfläche nur diesen.
 */
export let dataSource: DataSource = chefSource;
export function setDataSource(ds: DataSource) {
  dataSource = ds;
}
