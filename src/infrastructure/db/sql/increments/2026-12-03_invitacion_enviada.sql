-- ============================================================================
-- Cuándo se le envió su invitación a cada familia (2026-12-03)
-- ============================================================================
--
-- La lista de invitados distingue a quién ya se le mandó su enlace y a quién no: es, junto con
-- las confirmaciones, lo que el organizador vigila. Se llena sola al tocar «Enviar por WhatsApp»
-- en el panel, y se puede marcar o desmarcar a mano (por si se mandó por otro lado, o el envío
-- no salió). `null` es «todavía no se envía»: las familias que ya existen empiezan así.
--
-- Idempotente.
alter table public.guest_groups add column if not exists invitation_sent_at timestamptz;

-- El mensaje con el que se manda cada invitación por WhatsApp, por evento. `null` es el sugerido,
-- que vive en el código (`DEFAULT_GUEST_INVITE_MESSAGE`) y no en la base: así se puede mejorar
-- sin tocar los eventos que nunca lo cambiaron.
alter table public.events add column if not exists guest_invite_message text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_guest_invite_message_length'
  ) then
    alter table public.events
      add constraint events_guest_invite_message_length check (char_length(guest_invite_message) <= 1000);
  end if;
end $$;
