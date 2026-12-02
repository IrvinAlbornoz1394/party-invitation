-- ============================================================================
-- Volumen de la música de fondo (2026-12-02)
-- ============================================================================
--
-- Qué tan fuerte suena la música de la invitación, de 0 a 100. `null` es el volumen de siempre
-- (45), así que los eventos que ya tienen música no cambian. Solo se escribe en los planes con
-- `musica`, igual que `music_url` (ver `saveContentDraft`).
--
-- Idempotente.
alter table public.events add column if not exists music_volume smallint;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_music_volume_range'
  ) then
    alter table public.events
      add constraint events_music_volume_range check (music_volume between 0 and 100);
  end if;
end $$;
