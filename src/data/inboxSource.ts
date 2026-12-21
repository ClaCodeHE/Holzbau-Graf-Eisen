/**
 * Datenquelle für Mitarbeiter: nur SENDEN, nichts lesen.
 * Kunden und Aufträge = die vom Chef freigegebenen Baustellen.
 * Hochladen legt die Datei in den Briefkasten (Supabase); die App des Chefs
 * sortiert sie beim nächsten Öffnen in OneDrive ein.
 */
import type { DataSource } from "./source";
import type { FileItem } from "../lib/types";
import { isImageName } from "../lib/naming";
import { team } from "./team";

const ONLY_CHEF = "Das kann nur der Chef.";

async function sharedJobs() {
  return (await team.jobs()).filter((j) => j.visible && !j.done);
}

export const inboxSource: DataSource = {
  label: "Mitarbeiter",
  writeOnly: true,

  async listCustomers() {
    const names = [...new Set((await sharedJobs()).map((j) => j.customer))];
    return names.map((name) => ({ name, modified: "" }));
  },
  async getCustomer(customer) {
    const jobs = (await sharedJobs()).filter((j) => j.customer === customer).map((j) => ({ name: j.job, modified: "" }));
    return { name: customer, jobs, looseFiles: [] };
  },
  async getJob(customer, job) {
    return { customer, name: job, counts: {}, looseFiles: [], customerLooseFiles: [] };
  },
  async listCategoryFiles() {
    return []; // Mitarbeiter sehen keine Dateien
  },
  async createCustomer() {
    throw new Error(ONLY_CHEF);
  },
  async createJob() {
    throw new Error(ONLY_CHEF);
  },
  async uploadFile(target, file, fileName, onProgress): Promise<FileItem> {
    const item = await team.send({ customer: target.customer, job: target.job, categoryId: target.categoryId, file, fileName, onProgress });
    onProgress(1);
    return { id: item.id, name: fileName, size: file.size, modified: item.createdAt, isImage: isImageName(fileName) };
  },
  async getFileContent() {
    throw new Error(ONLY_CHEF);
  },
  async uploadNextTo() {
    throw new Error(ONLY_CHEF);
  },
  async replaceFile() {
    throw new Error(ONLY_CHEF);
  },
  async deleteFile() {
    throw new Error(ONLY_CHEF);
  },
};
