-- ============================================================================
-- El álbum compartido de las fotos de los invitados (2026-12-05)
-- ============================================================================
--
-- Una página para VER todas las fotos que subieron los invitados, animada como un video:
-- `/<slug>/album/<código>`. La activa el anfitrión desde su panel cuando quiere compartirla.
--
-- ## Por qué otro código más
--
-- Las fotos se suben con el QR de las mesas (`photo_code`) y, hasta que el anfitrión decide otra
-- cosa, solo las ve él. Ver el álbum es otra decisión y otro permiso: quien escaneó el QR para subir
-- no debe poder ver lo que subieron los demás solo por eso, y el anfitrión tiene que poder revisar
-- y quitar fotos antes de compartir. Así que el álbum tiene su propio código, `null` mientras no se
-- comparte, y se puede apagar o cambiar sin tocar el QR impreso.
--
-- Idempotente.
alter table public.events add column if not exists gallery_code text;

create unique index if not exists events_gallery_code_key
  on public.events (gallery_code) where gallery_code is not null;
