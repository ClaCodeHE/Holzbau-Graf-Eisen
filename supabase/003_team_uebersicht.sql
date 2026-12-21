-- =====================================================================
-- Baustellen-App · Nachtrag 3 · Team-Übersicht für den Chef
-- Einmal komplett im Supabase "SQL Editor" ausführen (nach 002).
-- =====================================================================

-- Liste aller Mitarbeiter mit Stand der Anmeldung (nur für den Chef):
--   has_account    – hat sich schon mit Code + Passwort angemeldet
--   invite_expires – bis wann der offene Einladungscode gilt (sonst leer)
create function public.staff_overview()
returns table (email text, name text, role text, active boolean,
               has_account boolean, invite_expires timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_chef() then
    raise exception 'Nur der Chef sieht die Team-Übersicht.';
  end if;
  return query
    select s.email, s.name, s.role, s.active,
           exists (select 1 from auth.users u where lower(u.email) = s.email),
           (select i.expires_at from public.staff_invites i
             where i.email = s.email and i.expires_at > now())
    from public.staff s
    order by s.role, s.name;
end $$;
revoke execute on function public.staff_overview() from public, anon;
grant execute on function public.staff_overview() to authenticated;

-- Schutz: niemand kann sich selbst sperren oder die eigene Rolle ändern
-- (sonst könnte sich der Chef aus Versehen aussperren)
create function public.staff_no_self_lockout() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.email = public.current_email()
     and (new.active is distinct from old.active or new.role is distinct from old.role) then
    raise exception 'Den eigenen Zugang kann man nicht sperren oder ändern.';
  end if;
  if new.email is distinct from old.email then
    raise exception 'Die E-Mail-Adresse eines Eintrags kann nicht geändert werden.';
  end if;
  return new;
end $$;

create trigger staff_no_self_lockout before update on public.staff
  for each row execute function public.staff_no_self_lockout();

-- Zugang zurücksetzen (Passwort vergessen, neues Handy, Handy verloren):
-- Der Mitarbeiter wird auf allen Geräten abgemeldet und bekommt einen neuen
-- Einladungscode. Seine Stunden und Fotos bleiben erhalten.
create function public.reset_access(p_email text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  e text := lower(trim(p_email));
begin
  if not public.is_chef() then
    raise exception 'Nur der Chef kann Zugänge zurücksetzen.';
  end if;
  if e = public.current_email() then
    raise exception 'Den eigenen Zugang kann man hier nicht zurücksetzen.';
  end if;
  if not exists (select 1 from public.staff where email = e) then
    raise exception 'Unbekannte E-Mail-Adresse.';
  end if;
  if not exists (select 1 from public.staff where email = e and active) then
    raise exception 'Der Zugang ist gesperrt. Bitte erst entsperren.';
  end if;
  delete from auth.users where lower(email) = e;
  return public.issue_invite(e);
end $$;
revoke execute on function public.reset_access(text) from public, anon;
grant execute on function public.reset_access(text) to authenticated;
