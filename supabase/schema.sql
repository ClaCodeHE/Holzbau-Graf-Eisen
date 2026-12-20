-- =====================================================================
-- Baustellen-App · Mitarbeiter-Bereich · Datenbank und Zugriffsregeln
-- Einmal komplett im Supabase "SQL Editor" ausführen.
--
-- Rollen:
--   chef        – sieht und verwaltet alles (Mitarbeiter, Baustellen, Stunden, Foto-Eingang)
--   mitarbeiter – sieht nur eigene Stunden/Fotos und freigegebene Baustellen
-- Wer nicht in "staff" eingetragen (eingeladen) ist, kann sich gar nicht anmelden.
-- Gesperrte Mitarbeiter (active = false) haben sofort keinerlei Zugriff mehr.
-- =====================================================================

-- ---------- Mitarbeiter / Einladungen ----------
create table public.staff (
  email      text primary key check (email = lower(email) and email like '%@%'),
  name       text not null,
  role       text not null default 'mitarbeiter' check (role in ('chef', 'mitarbeiter')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- E-Mail des angemeldeten Benutzers (aus dem Anmelde-Token)
create function public.current_email() returns text
language sql stable set search_path = public as $$ select lower(auth.jwt() ->> 'email') $$;

-- Rolle des angemeldeten Benutzers; null = kein Zugriff
create function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.staff where email = public.current_email() and active
$$;

create function public.is_chef() returns boolean
language sql stable set search_path = public as $$ select coalesce(public.my_role() = 'chef', false) $$;

create function public.is_staff() returns boolean
language sql stable set search_path = public as $$ select public.my_role() is not null $$;

-- Anmeldung nur für eingeladene E-Mail-Adressen
create function public.only_invited() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.staff where email = lower(new.email) and active) then
    raise exception 'Diese E-Mail-Adresse ist nicht eingeladen.';
  end if;
  return new;
end $$;

create trigger only_invited before insert on auth.users
  for each row execute function public.only_invited();

-- ---------- Baustellen (vom Chef freigegebene Aufträge) ----------
create table public.jobs (
  id         uuid primary key default gen_random_uuid(),
  customer   text not null,                 -- Kundenordner in OneDrive
  job        text not null,                 -- Auftragsordner in OneDrive
  visible    boolean not null default true, -- für Mitarbeiter auswählbar
  done       boolean not null default false,-- abgeschlossen: nicht mehr auswählbar
  created_at timestamptz not null default now(),
  unique (customer, job)
);

-- ---------- Stunden ----------
create table public.time_entries (
  id            uuid primary key default gen_random_uuid(),
  user_email    text not null default public.current_email(),
  work_date     date not null,
  job_id        uuid references public.jobs (id) on delete set null,
  other_job     text,                       -- "Andere Baustelle": kurze Beschreibung
  start_time    time not null,
  end_time      time not null,
  pause_minutes int  not null default 0 check (pause_minutes between 0 and 600),
  note          text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (end_time > start_time),
  check (job_id is not null or coalesce(other_job, '') <> '')
);
create index on public.time_entries (user_email, work_date);
create index on public.time_entries (job_id);

-- Protokoll jeder Änderung (wer, wann, vorher, nachher) – nur für den Chef lesbar
create table public.time_entry_log (
  id         bigint generated always as identity primary key,
  entry_id   uuid not null,
  action     text not null,
  old_row    jsonb,
  new_row    jsonb,
  changed_by text,
  changed_at timestamptz not null default now()
);

create function public.time_entry_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_email <> old.user_email then
      raise exception 'Der Mitarbeiter eines Eintrags kann nicht geändert werden.';
    end if;
    new.updated_at := now();
  end if;
  insert into public.time_entry_log (entry_id, action, old_row, new_row, changed_by)
  values (coalesce(new.id, old.id), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          public.current_email());
  return coalesce(new, old);
end $$;

create trigger time_entry_audit_ins after insert on public.time_entries
  for each row execute function public.time_entry_audit();
create trigger time_entry_audit_upd before update on public.time_entries
  for each row execute function public.time_entry_audit();
create trigger time_entry_audit_del after delete on public.time_entries
  for each row execute function public.time_entry_audit();

-- ---------- Foto-Eingang ----------
create table public.inbox_photos (
  id            uuid primary key default gen_random_uuid(),
  user_email    text not null default public.current_email(),
  job_id        uuid references public.jobs (id) on delete set null,
  other_job     text,
  storage_path  text not null unique,      -- Datei im Speicher "eingang"
  file_name     text not null,
  note          text not null default '',
  taken_at      timestamptz not null default now(),
  status        text not null default 'neu' check (status in ('neu', 'in_arbeit', 'erledigt')),
  claimed_at    timestamptz,
  onedrive_name text,
  done_at       timestamptz,
  created_at    timestamptz not null default now(),
  check (job_id is not null or coalesce(other_job, '') <> '')
);
create index on public.inbox_photos (status);

-- =====================================================================
-- Zugriffsregeln (Row Level Security)
-- =====================================================================
alter table public.staff          enable row level security;
alter table public.jobs           enable row level security;
alter table public.time_entries   enable row level security;
alter table public.time_entry_log enable row level security;
alter table public.inbox_photos   enable row level security;

-- Mitarbeiter: jeder sieht sich selbst, der Chef alle und verwaltet sie
create policy staff_select on public.staff for select to authenticated
  using (public.is_chef() or (email = public.current_email() and active));
create policy staff_insert on public.staff for insert to authenticated
  with check (public.is_chef());
create policy staff_update on public.staff for update to authenticated
  using (public.is_chef()) with check (public.is_chef());

-- Baustellen: Mitarbeiter sehen nur freigegebene, offene; nur der Chef ändert
create policy jobs_select on public.jobs for select to authenticated
  using (public.is_chef() or (public.is_staff() and visible and not done));
create policy jobs_insert on public.jobs for insert to authenticated
  with check (public.is_chef());
create policy jobs_update on public.jobs for update to authenticated
  using (public.is_chef()) with check (public.is_chef());

-- Stunden: eigene sehen/anlegen; eigene der letzten 14 Tage korrigieren; Chef alles
create policy time_select on public.time_entries for select to authenticated
  using (public.is_chef() or (public.is_staff() and user_email = public.current_email()));
create policy time_insert on public.time_entries for insert to authenticated
  with check (public.is_staff() and user_email = public.current_email()
              and work_date between current_date - 14 and current_date + 1);
create policy time_update on public.time_entries for update to authenticated
  using (public.is_chef() or (public.is_staff() and user_email = public.current_email()
                              and work_date >= current_date - 14))
  with check (public.is_chef() or (public.is_staff() and user_email = public.current_email()
                                   and work_date between current_date - 14 and current_date + 1));
create policy time_delete on public.time_entries for delete to authenticated
  using (public.is_chef());

create policy log_select on public.time_entry_log for select to authenticated
  using (public.is_chef());

-- Foto-Eingang: Mitarbeiter legen ab und sehen ihre eigenen; der Chef sortiert ein
create policy inbox_select on public.inbox_photos for select to authenticated
  using (public.is_chef() or (public.is_staff() and user_email = public.current_email()));
create policy inbox_insert on public.inbox_photos for insert to authenticated
  with check (public.is_staff() and user_email = public.current_email() and status = 'neu'
              and storage_path like auth.uid()::text || '/%');
create policy inbox_update on public.inbox_photos for update to authenticated
  using (public.is_chef()) with check (public.is_chef());

-- =====================================================================
-- Speicher für den Foto-Eingang (privat, max. 50 MB je Datei)
-- Ablage: eingang/<Benutzer-ID>/<Datei>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('eingang', 'eingang', false, 52428800,
        array['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp']);

create policy eingang_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'eingang' and public.is_staff()
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy eingang_select on storage.objects for select to authenticated
  using (bucket_id = 'eingang' and (public.is_chef()
         or (public.is_staff() and (storage.foldername(name))[1] = auth.uid()::text)));
create policy eingang_delete on storage.objects for delete to authenticated
  using (bucket_id = 'eingang' and public.is_chef());
