-- =====================================================================
-- Baustellen-App · Nachtrag 5 · Zeiterfassung: Urlaub und Krank
-- Einmal komplett im Supabase "SQL Editor" ausführen (nach 004).
--
-- Arten von Einträgen:
--   arbeit – Beginn, Ende, Pause und Baustelle (oder "andere Baustelle")
--   urlaub – ganzer Tag, ohne Zeiten
--   krank  – ganzer Tag, ohne Zeiten
-- Halbe Tage: einfach die halben Stunden als Arbeitszeit eintragen.
-- =====================================================================

alter table public.time_entries
  add column kind text not null default 'arbeit';

-- Zeiten sind bei Urlaub/Krank leer
alter table public.time_entries alter column start_time drop not null;
alter table public.time_entries alter column end_time drop not null;

-- Alte Prüfungen ersetzen durch eine, die alle Arten kennt
alter table public.time_entries drop constraint if exists time_entries_check;
alter table public.time_entries drop constraint if exists time_entries_check1;
alter table public.time_entries add constraint time_entries_kind_check check (
  (kind = 'arbeit'
     and start_time is not null and end_time is not null and end_time > start_time
     and (job_id is not null or coalesce(other_job, '') <> '')
     and pause_minutes < extract(epoch from (end_time - start_time)) / 60)
  or
  (kind in ('urlaub', 'krank')
     and start_time is null and end_time is null and job_id is null and pause_minutes = 0)
);

-- Urlaub/Krank höchstens einmal pro Mitarbeiter und Tag
create unique index time_entries_one_absence_per_day
  on public.time_entries (user_email, work_date) where kind in ('urlaub', 'krank');

create index if not exists time_entries_work_date on public.time_entries (work_date);

-- Mitarbeiter dürfen eigene Einträge der letzten 14 Tage löschen (z. B. doppelt
-- eingetragen). Jede Löschung steht im Protokoll, das nur der Chef sieht.
drop policy time_delete on public.time_entries;
create policy time_delete on public.time_entries for delete to authenticated
  using (public.is_chef() or (public.is_staff() and user_email = public.current_email()
                              and work_date >= current_date - 14));
