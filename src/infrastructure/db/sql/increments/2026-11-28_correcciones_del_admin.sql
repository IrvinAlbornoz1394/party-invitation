-- ============================================================================
-- Correcciones que la plataforma le pide al cliente (2026-11-28)
-- ============================================================================
--
-- Al revisar lo que envió el cliente, el admin puede pedirle correcciones con observaciones. Se
-- guardan en el evento: el cliente las ve arriba de su formulario al entrar con el enlace nuevo, y
-- el admin las ve en la ficha al revisar el reenvío. Se limpian al publicar.
alter table public.events add column if not exists review_notes    text;
alter table public.events add column if not exists review_notes_at timestamptz;
