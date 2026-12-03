-- ============================================================================
-- Fotos de los invitados: el QR de las mesas (2026-12-04)
-- ============================================================================
--
-- El organizador genera un QR desde su panel y lo pone en las mesas. Quien lo escanea llega a una
-- página dedicada —`/<slug>/fotos/<código>`— donde sube sus fotos del evento, sin ver la
-- invitación. Va con `album_colaborativo` en el plan.
--
-- ## El código es otro, no el de la invitación
--
-- `photo_code` es una credencial aparte, más larga que la de la invitación (10 caracteres contra
-- 6), porque va **impresa en las mesas**: cualquiera que pase la ve. Si fuera el de la invitación,
-- fotografiar el QR daría acceso a la invitación entera —con la dirección y los nombres—, y no se
-- podría cambiar sin romper todos los enlaces ya repartidos. Así se puede generar uno nuevo
-- (invalida el impreso) o apagarlo (`null`) sin tocar nada más.
--
-- Idempotente.
alter table public.events add column if not exists photo_code text;

create unique index if not exists events_photo_code_key
  on public.events (photo_code) where photo_code is not null;

-- Las fotos. La foto completa y su miniatura se guardan en el almacenamiento (privado: NO van por
-- `/media`, que es público); aquí queda el registro, para contarlas, listarlas y borrarlas.
--
-- `device_id` es el teléfono que la subió: un uuid aleatorio en una cookie de esa página. Es lo
-- que permite el tope por teléfono sin pedir cuenta ni número a nadie. Se puede esquivar borrando
-- la cookie —por eso hay además un tope por IP y uno por evento—, pero para lo que es (que nadie
-- suba el carrete entero por accidente) basta.
create table if not exists public.guest_photos (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null,
  event_id      uuid not null,
  storage_key   text not null unique,
  thumb_key     text not null unique,
  device_id     uuid not null,
  uploader_name text,
  byte_size     integer not null,
  client_ip     inet,
  created_at    timestamptz not null default now(),
  constraint guest_photos_event_fk
    foreign key (event_id, client_id) references public.events(id, client_id) on delete cascade,
  constraint guest_photos_uploader_name_length check (char_length(uploader_name) <= 60)
);

create index if not exists guest_photos_event_created_idx on public.guest_photos (event_id, created_at desc);
create index if not exists guest_photos_event_device_idx on public.guest_photos (event_id, device_id);
create index if not exists guest_photos_client_id_idx on public.guest_photos (client_id);
