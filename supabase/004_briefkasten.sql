-- =====================================================================
-- Baustellen-App · Nachtrag 4 · Briefkasten für alle Dateien
-- Einmal komplett im Supabase "SQL Editor" ausführen (nach 003).
--
-- Mitarbeiter können für freigegebene Baustellen Fotos, Notizen und
-- Dateien senden – in jede Kategorie, wie der Chef. Lesen können sie
-- nichts aus OneDrive. Die App des Chefs sortiert alles beim Öffnen
-- in OneDrive ein und löscht es danach aus dem Briefkasten.
-- =====================================================================

alter table public.inbox_photos
  add column category     text   not null default 'bilder',
  add column content_type text   not null default '',
  add column size         bigint not null default 0,
  add column error        text;   -- letzter Fehler beim Einsortieren (für den Chef)

-- Kategorie muss eine der App-Kategorien sein
alter table public.inbox_photos
  add constraint inbox_category_check
  check (category in ('bilder', 'notizen', 'emails', 'rechnungen', 'angebote', 'plaene', 'sonstiges'));

-- Senden nur an Baustellen, die der Mitarbeiter sehen darf (freigegeben, offen)
drop policy inbox_insert on public.inbox_photos;
create policy inbox_insert on public.inbox_photos for insert to authenticated
  with check (public.is_staff() and user_email = public.current_email() and status = 'neu'
              and storage_path like auth.uid()::text || '/%'
              and (job_id is null
                   or public.is_chef()
                   or exists (select 1 from public.jobs j where j.id = job_id and j.visible and not j.done)));

-- Speicher: alle Dateiarten erlauben (PDF, Word, …), weiterhin max. 50 MB
update storage.buckets set allowed_mime_types = null where id = 'eingang';
