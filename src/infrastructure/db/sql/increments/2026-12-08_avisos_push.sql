-- ============================================================================
-- Avisos push a quienes llevan el evento (2026-12-08)
-- ============================================================================
--
-- Cada vez que una familia responde desde su enlace, quienes tienen acceso al evento y aceptaron
-- avisos en su teléfono reciben uno: «Familia Montes confirmó: van 4 de 4». Cada semana, además,
-- un resumen con la cuenta.
--
-- Una fila por navegador suscrito. Que exista es el registro de que la persona aceptó; al
-- desactivarlos, o cuando el servicio de push dice que la suscripción ya no existe, se borra.
--
-- Sellada: el rol de la aplicación no tiene ningún permiso directo (ver `0001_security.sql`).
--
-- Idempotente.
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);
