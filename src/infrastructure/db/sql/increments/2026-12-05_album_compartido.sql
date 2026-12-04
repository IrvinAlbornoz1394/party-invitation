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

-- Revisión antes de publicar: cada foto entra sin publicar (`published_at` null) y el anfitrión la
-- publica desde su panel. El álbum compartido enseña solo las publicadas, así que lo que llega
-- después de revisar no aparece hasta que alguien lo vuelve a revisar.
alter table public.guest_photos add column if not exists published_at timestamptz;

create index if not exists guest_photos_event_published_idx on public.guest_photos (event_id, published_at);

-- Cuándo se ve el álbum. `null`: automático, se abre a las 00:00 de dos días después del día del
-- evento (fiesta el 15, termina de madrugada el 16, todo el 16 para subir; el 17 se abre).
-- `true`: abierto ya por el anfitrión. `false`: cerrado por el anfitrión.
alter table public.events add column if not exists gallery_open boolean;
