-- ============================================================================
-- Mensaje del invitado (2026-12-07)
-- ============================================================================
--
-- Al subir sus fotos, el invitado ya no pone su nombre: deja, si quiere, un mensaje para los
-- festejados. El álbum compartido agrupa las fotos por invitado (por teléfono, `device_id`) y pone
-- su mensaje debajo, escrito a mano. Va en cada foto de esa subida; el álbum toma el más reciente
-- de las fotos publicadas de ese teléfono.
--
-- `uploader_name` se queda: las fotos que ya llegaron con nombre lo conservan en el panel.
--
-- Idempotente.
alter table public.guest_photos add column if not exists guest_message text;

do $$
begin
  alter table public.guest_photos
    add constraint guest_photos_message_length check (char_length(guest_message) <= 280);
exception
  when duplicate_object then null;
end
$$;
