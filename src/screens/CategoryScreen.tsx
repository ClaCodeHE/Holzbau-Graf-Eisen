import { FolderOpen, NotebookPen, Plus } from "lucide-react";
import { dataSource } from "../data/source";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { navigate } from "../lib/router";
import { NOTES_CATEGORY_ID, UNCATEGORIZED_ID, UNCATEGORIZED_LABEL, getCategory } from "../config";
import { FileBrowser } from "../components/FileViews";
import { Empty, ErrorBox, Header, Loading, PrimaryButton } from "../components/ui";
import { openFile } from "./openFile";
import type { FileItem } from "../lib/types";

type Content = { kind: "category"; files: FileItem[] } | { kind: "loose"; job: FileItem[]; customer: FileItem[] };

export function CategoryScreen({ customer, job, category }: { customer: string; job: string; category: string }) {
  const { version, toast, openUpload, editFile, newNote } = useApp();
  const isLoose = category === UNCATEGORIZED_ID;
  const isNotes = category === NOTES_CATEGORY_ID;
  const cat = getCategory(category);

  const { data, error, loading } = useAsync<Content>(async () => {
    if (isLoose) {
      const d = await dataSource.getJob(customer, job);
      return { kind: "loose", job: d.looseFiles, customer: d.customerLooseFiles };
    }
    if (!cat) throw new Error("Diese Kategorie gibt es nicht.");
    return { kind: "category", files: await dataSource.listCategoryFiles(customer, job, category) };
  }, [customer, job, category, version]);

  const Icon = cat?.icon ?? FolderOpen;
  const open = (f: FileItem) => openFile(f, toast);
  // Im Notizen-Ordner öffnet Antippen die Notiz im Editor
  const openNote = (f: FileItem) => (/\.pdf$/i.test(f.name) ? editFile(f) : open(f));
  const newNoteButton = (
    <PrimaryButton className="w-full" onClick={() => newNote({ customer, job })}>
      <Plus className="size-6" /> Neue Notiz
    </PrimaryButton>
  );

  return (
    <div>
      <Header
        title={cat?.label ?? UNCATEGORIZED_LABEL}
        subtitle={`${customer} · ${job}`}
        onBack={() => navigate({ name: "job", customer, job })}
      />
      <div className="px-4 pb-36">
        {loading && !data && <Loading />}
        {error && <ErrorBox message={error} />}

        {data?.kind === "category" && isNotes && (
          <>
            <div className="mb-5">{newNoteButton}</div>
            {data.files.length > 0 ? (
              <FileBrowser files={data.files} onOpenOther={openNote} isNote />
            ) : (
              <Empty
                icon={<NotebookPen className={`size-9 ${cat?.iconColor ?? ""}`} />}
                title="Noch keine Notizen"
                text="Schreiben, zeichnen, Fotos einfügen und Maße eintragen. Gespeichert wird als PDF, die sich am PC normal öffnen lässt."
              />
            )}
          </>
        )}

        {data?.kind === "category" &&
          !isNotes &&
          (data.files.length > 0 ? (
            <FileBrowser files={data.files} onOpenOther={open} />
          ) : (
            <Empty icon={<Icon className={`size-9 ${cat?.iconColor ?? ""}`} />} title="Noch leer" text={`Hier liegen noch keine ${cat?.label}.`}>
              <PrimaryButton onClick={() => openUpload({ customer, job, categoryId: category })}>Jetzt hinzufügen</PrimaryButton>
            </Empty>
          ))}

        {data?.kind === "loose" && (
          <>
            <p className="mb-4 rounded-2xl bg-white p-4 text-stone-600 shadow-sm">
              Ältere Dateien, die keiner Kategorie zugeordnet sind. Sie bleiben, wo sie sind. Neue Dateien landen immer in einer Kategorie.
            </p>
            {data.job.length === 0 && data.customer.length === 0 && <Empty icon={<FolderOpen className="size-9" />} title="Keine Dateien" />}
            {data.job.length > 0 && (
              <section className="mb-8">
                <h2 className="mb-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">Im Auftragsordner</h2>
                <FileBrowser files={data.job} onOpenOther={open} />
              </section>
            )}
            {data.customer.length > 0 && (
              <section>
                <h2 className="mb-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">Im Kundenordner (alle Aufträge)</h2>
                <FileBrowser files={data.customer} onOpenOther={open} />
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

