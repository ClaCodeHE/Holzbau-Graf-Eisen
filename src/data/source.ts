/**
 * Schnittstelle zu den Daten. In Schritt 1 kommen die Daten aus den
 * eingebauten Testdaten (mockSource). Ab Schritt 2 kommt eine zweite
 * Umsetzung dazu, die dasselbe mit Microsoft Graph (OneDrive) macht.
 * Die Oberfläche merkt davon nichts.
 *
 * Wichtig: Es gibt bewusst KEINE Funktion zum Löschen oder Verschieben.
 */
import type { Customer, CustomerDetail, FileItem, JobDetail, UploadTarget } from "../lib/types";
import { mockSource } from "./mockSource";

export interface DataSource {
  /** Kurzer Hinweis für die Oberfläche, z. B. "Testdaten". */
  label: string;
  listCustomers(): Promise<Customer[]>;
  getCustomer(customer: string): Promise<CustomerDetail>;
  getJob(customer: string, job: string): Promise<JobDetail>;
  /** Dateien einer Kategorie. Für "Ohne Kategorie" bitte JobDetail nutzen. */
  listCategoryFiles(customer: string, job: string, categoryId: string): Promise<FileItem[]>;
  /** Legt einen leeren Kundenordner an. */
  createCustomer(name: string): Promise<void>;
  /** Legt einen Auftragsordner mit allen Kategorie-Ordnern an. */
  createJob(customer: string, job: string): Promise<void>;
  /** Lädt eine Datei hoch. Existiert der Name schon, wird umbenannt, nie überschrieben. */
  uploadFile(
    target: UploadTarget,
    file: File,
    fileName: string,
    onProgress: (fraction: number) => void,
  ): Promise<FileItem>;
}

export const dataSource: DataSource = mockSource;
