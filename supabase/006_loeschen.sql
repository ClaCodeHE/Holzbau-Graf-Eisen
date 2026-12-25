-- =====================================================================
-- Baustellen-App · Nachtrag 6 · Mitarbeiter dürfen eigene Stunden-Einträge
-- jederzeit löschen (vorher nur bis 14 Tage zurück).
-- Ändern bleibt auf 14 Tage begrenzt. Jede Löschung steht im Protokoll
-- (time_entry_log), das nur der Chef sieht.
-- Einmal komplett im Supabase "SQL Editor" ausführen (nach 005).
-- =====================================================================

drop policy time_delete on public.time_entries;
create policy time_delete on public.time_entries for delete to authenticated
  using (public.is_chef() or (public.is_staff() and user_email = public.current_email()));
