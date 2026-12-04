-- ============================================================================
-- Fotos descartadas (2026-12-06)
-- ============================================================================
--
-- El anfitrión revisa las fotos que llegan deslizándolas: a la derecha van al álbum, a la
-- izquierda se descartan. Descartar NO borra: es una preconfirmación. La foto pasa al montón
-- «Descartadas», que nadie más ve, donde puede rescatarla o borrarla para siempre. Así un dedazo
-- al deslizar no cuesta una foto.
--
-- Cada foto está en uno de tres montones:
--   - por revisar: `published_at` y `discarded_at` en null (lo que llega cae aquí);
--   - en el álbum: `published_at` puesto;
--   - descartada: `discarded_at` puesto.
-- Nunca en dos a la vez (`guest_photos_one_pile`).
--
-- Idempotente.
alter table public.guest_photos add column if not exists discarded_at timestamptz;

do $$
begin
  alter table public.guest_photos
    add constraint guest_photos_one_pile check (published_at is null or discarded_at is null);
exception
  when duplicate_object then null;
end
$$;
