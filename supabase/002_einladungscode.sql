-- =====================================================================
-- Baustellen-App · Nachtrag 2 · Anmeldung mit Einladungscode + Passwort
-- Einmal komplett im Supabase "SQL Editor" ausführen (nach schema.sql).
--
-- Ablauf:
--   1. Der Chef lädt jemanden in der App ein → die App zeigt einen Code,
--      z. B. "K7PM-3QXR" (7 Tage gültig, nur einmal benutzbar).
--   2. Der Mitarbeiter gibt beim ersten Mal E-Mail, Code und ein eigenes
--      Passwort ein. Ohne passenden Code wird kein Zugang angelegt.
-- Es werden keine E-Mails verschickt.
-- =====================================================================

-- Offene Einladungscodes. Niemand kann diese Tabelle direkt lesen oder
-- ändern (Zugriffsschutz an, keine Regeln) – nur die Funktionen unten.
create table public.staff_invites (
  email      text primary key references public.staff (email) on delete cascade,
  code       text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.staff_invites enable row level security;
revoke all on public.staff_invites from public, anon, authenticated;

-- Code vereinheitlichen: Großbuchstaben, ohne Leerzeichen und Bindestriche
create function public.normalize_code(c text) returns text
language sql immutable set search_path = public as $$
  select upper(regexp_replace(coalesce(c, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- Neuen Code erzeugen (8 Zeichen, ohne verwechselbare Zeichen wie 0/O, 1/I)
-- Nur für interne Zwecke: von außen nicht aufrufbar.
create function public.issue_invite(p_email text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32 Zeichen
  rnd  bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  pos  int[] := array[0, 1, 2, 3, 4, 5, 10, 11];  -- rein zufällige Bytes der UUID
  code text := '';
  i    int;
begin
  foreach i in array pos loop
    code := code || substr(alphabet, get_byte(rnd, i) % 32 + 1, 1);
  end loop;
  insert into public.staff_invites (email, code, expires_at)
  values (lower(p_email), code, now() + interval '7 days')
  on conflict (email) do update
    set code = excluded.code, expires_at = excluded.expires_at, created_at = now();
  return substr(code, 1, 4) || '-' || substr(code, 5, 4);
end $$;
revoke execute on function public.issue_invite(text) from public, anon, authenticated;

-- Für die App des Chefs: Mitarbeiter einladen (oder Code neu ausstellen).
-- Gibt den Code zurück, den der Chef dem Mitarbeiter sagt.
create function public.create_invite(p_email text, p_name text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  e text := lower(trim(p_email));
begin
  if not public.is_chef() then
    raise exception 'Nur der Chef kann Mitarbeiter einladen.';
  end if;
  if exists (select 1 from auth.users where lower(email) = e) then
    raise exception 'Für diese E-Mail-Adresse gibt es schon einen Zugang.';
  end if;
  if not exists (select 1 from public.staff where email = e) then
    if coalesce(trim(p_name), '') = '' then
      raise exception 'Bitte einen Namen angeben.';
    end if;
    insert into public.staff (email, name) values (e, trim(p_name));
  end if;
  update public.staff set active = true where email = e;
  return public.issue_invite(e);
end $$;
revoke execute on function public.create_invite(text, text) from public, anon;
grant execute on function public.create_invite(text, text) to authenticated;

-- Anmeldung: nur eingeladene E-Mail-Adressen MIT gültigem Code
create or replace function public.only_invited() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e text := lower(new.email);
begin
  if not exists (select 1 from public.staff where email = e and active)
     or not exists (select 1 from public.staff_invites
                    where email = e and expires_at > now()
                      and code = public.normalize_code(new.raw_user_meta_data ->> 'invite_code')) then
    raise exception 'E-Mail-Adresse oder Einladungscode stimmt nicht.';
  end if;
  delete from public.staff_invites where email = e;        -- Code ist nur einmal gültig
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';  -- Code nicht aufheben
  return new;
end $$;

-- Für den ersten Start: Einladungscode für den Chef selbst ausstellen.
-- Das Ergebnis unten zeigt den Code – ihn braucht man bei der ersten Anmeldung.
select email, name, public.issue_invite(email) as einladungscode
from public.staff
where role = 'chef' and active
  and not exists (select 1 from auth.users u where lower(u.email) = staff.email);
