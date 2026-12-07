'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Camera, Check, ImagePlus, Loader2, RotateCcw, X } from 'lucide-react';
import { GUEST_MESSAGE_MAX, GUEST_PHOTO_MAX_SIDE, GUEST_THUMB_MAX_SIDE } from '@/domain/photos/guest-photo';
import type { GuestPhotoUploadResponse } from '@/app/[slug]/fotos/[code]/subir/route';
import { shrinkImage } from './shrink-image';

type Status = 'processing' | 'ready' | 'uploading' | 'done' | 'error';

interface Picked {
  readonly id: string;
  readonly file: File;
  status: Status;
  full?: Blob;
  thumb?: Blob;
  thumbUrl?: string;
  fullUrl?: string;
  error?: string;
}

/** El mensaje se recuerda por evento: si vuelve a subir más tarde, lo encuentra escrito. */
const messageKey = (uploadUrl: string) => `mev-photo-message:${uploadUrl}`;

/**
 * La página del QR de las mesas, del lado del teléfono: elegir, revisar y subir.
 *
 * ## Revisar antes de mandar
 *
 * Nada sale del teléfono hasta tocar «Subir». Primero se ven todas las elegidas en miniatura; se
 * puede abrir cualquiera en grande y quitar las que no deben ir —la captura de pantalla que se coló,
 * la foto repetida—. Es lo que evita que al álbum de los anfitriones llegue algo que no tocaba.
 *
 * ## Se achican aquí
 *
 * Una foto de teléfono pesa de 3 a 8 MB. Antes de subirla se redibuja a 2048 px de lado largo en
 * JPEG (≈ 400 KB) y se saca su miniatura de 480 px: sube en segundos con los datos del salón, cabe
 * en el límite de cada petición, y el álbum del panel carga miniaturas y no originales.
 *
 * Se suben de una en una: el tope por teléfono se cuenta en el servidor foto a foto, y así cada
 * miniatura enseña su propio avance.
 */
export function GuestPhotoUploader({
  uploadUrl,
  title,
  celebrantName,
  eventTypeLabel,
  initialRemaining,
  perDevice,
  full: albumFull,
  maxBytes,
}: {
  readonly uploadUrl: string;
  readonly title: string;
  readonly celebrantName: string;
  readonly eventTypeLabel: string | null;
  readonly initialRemaining: number;
  readonly perDevice: number;
  readonly full: boolean;
  readonly maxBytes: number;
}) {
  const [remaining, setRemaining] = useState(initialRemaining);
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState<string | null>(albumFull ? 'El álbum del evento ya está lleno. ¡Gracias!' : null);
  const [uploading, setUploading] = useState(false);
  const [uploadedNow, setUploadedNow] = useState(0);
  const [viewing, setViewing] = useState<string | null>(null);
  const [closed, setClosed] = useState(albumFull);
  /* Si este teléfono ya subió fotos antes. El mensaje se deja una sola vez, con la primera subida:
     las que siguen son solo fotos, y el álbum conserva aquel mensaje junto a todas. */
  const [shared, setShared] = useState(initialRemaining < perDevice);
  /* El avance de la subida en curso: cuántas van de cuántas. */
  const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    setMessage(window.localStorage.getItem(messageKey(uploadUrl)) ?? '');
    const created = urls.current;

    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, [uploadUrl]);

  const pending = photos.filter((photo) => photo.status !== 'done');
  const ready = pending.filter((photo) => photo.status === 'ready' || photo.status === 'error');
  const processing = pending.some((photo) => photo.status === 'processing');
  const room = Math.max(0, remaining - pending.length);
  const done = photos.length > 0 && pending.length === 0;
  /* Mientras se suben se ven todas, también las que ya llegaron (con su palomita): ninguna
     desaparece hasta que terminó la última y se pasa al «¡Gracias!». */
  const shown = uploading ? photos : pending;

  const update = (id: string, patch: Partial<Picked>) =>
    setPhotos((current) => current.map((photo) => (photo.id === id ? { ...photo, ...patch } : photo)));

  const track = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.add(url);
    return url;
  };

  const forget = (photo: Picked) => {
    for (const url of [photo.thumbUrl, photo.fullUrl]) {
      if (url) {
        URL.revokeObjectURL(url);
        urls.current.delete(url);
      }
    }
  };

  const pick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const chosen = Array.from(files).filter((file) => file.type.startsWith('image/') || file.type === '');
    const taken = chosen.slice(0, room);

    setNotice(
      chosen.length > room
        ? room === 0
          ? `Ya elegiste tus ${remaining} fotos. Quita alguna para cambiarla.`
          : `Solo te quedan ${room} ${room === 1 ? 'lugar' : 'lugares'}: tomamos las primeras ${taken.length}.`
        : null,
    );

    const added: Picked[] = taken.map((file) => ({ id: crypto.randomUUID(), file, status: 'processing' }));
    setPhotos((current) => [...current.filter((photo) => photo.status !== 'done'), ...added]);
    setUploadedNow(0);

    /* De una en una: diez fotos de 12 MP decodificadas a la vez tumban la pestaña en teléfonos con
       poca memoria. */
    for (const photo of added) {
      try {
        const [full, thumb] = [
          await shrinkImage(photo.file, GUEST_PHOTO_MAX_SIDE, 0.82),
          await shrinkImage(photo.file, GUEST_THUMB_MAX_SIDE, 0.72),
        ];

        if (full.size > maxBytes) throw new Error('pesada');

        update(photo.id, { status: 'ready', full, thumb, thumbUrl: track(thumb), fullUrl: track(full) });
      } catch {
        update(photo.id, { status: 'error', error: 'No pudimos abrir esta foto. Quítala o elige otra.' });
      }
    }
  };

  const remove = (id: string) => {
    setPhotos((current) => {
      const photo = current.find((item) => item.id === id);
      if (photo) forget(photo);
      return current.filter((item) => item.id !== id);
    });
    setViewing(null);
    setNotice(null);
  };

  const upload = async () => {
    const queue = photos.filter((photo) => (photo.status === 'ready' || photo.status === 'error') && photo.full);

    if (queue.length === 0) return;

    /* El mensaje solo va en la primera subida de este teléfono. */
    const note = shared ? '' : message;
    if (!shared) window.localStorage.setItem(messageKey(uploadUrl), message.trim());
    setUploading(true);
    setNotice(null);
    setProgress({ sent: 0, total: queue.length });

    let sent = 0;
    for (const photo of queue) {
      update(photo.id, { status: 'uploading', error: undefined });

      const form = new FormData();
      form.set('full', photo.full as Blob, 'foto.jpg');
      form.set('thumb', photo.thumb as Blob, 'miniatura.jpg');
      form.set('message', note);

      let body: GuestPhotoUploadResponse;
      try {
        const response = await fetch(uploadUrl, { method: 'POST', body: form });
        body = (await response.json()) as GuestPhotoUploadResponse;
      } catch {
        body = { status: 'error', reason: 'retry', message: 'Sin conexión. Revisa tus datos y vuelve a intentarlo.' };
      }

      if (body.status === 'ok') {
        sent += 1;
        setProgress({ sent, total: queue.length });
        setRemaining(body.remaining);
        update(photo.id, { status: 'done' });
        continue;
      }

      update(photo.id, { status: 'error', error: body.message });

      /* El tope, el álbum lleno o el QR apagado valen para todas las que faltan: no tiene caso
         seguir intentando una por una. */
      if (body.reason === 'limit' || body.reason === 'full' || body.reason === 'closed') {
        if (body.reason === 'limit') setRemaining(0);
        if (body.reason !== 'limit') setClosed(true);
        setNotice(body.message);
        break;
      }
    }

    setUploadedNow((count) => count + sent);
    if (sent > 0) setShared(true);
    setUploading(false);
    setProgress(null);
  };

  const again = () => {
    setPhotos((current) => {
      current.forEach(forget);
      return [];
    });
    setUploadedNow(0);
    input.current?.click();
  };

  const viewed = photos.find((photo) => photo.id === viewing) ?? null;

  return (
    <main className="min-h-svh bg-inv-bg font-inv-body text-inv-ink">
      <div className="mx-auto flex w-full max-w-md flex-col gap-7 px-5 pt-12 pb-32">
        <header className="flex flex-col items-center gap-2 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-inv-primary text-inv-on-primary">
            <Camera size={22} strokeWidth={1.6} aria-hidden="true" />
          </span>
          <p className="m-0 mt-2 text-[11px] tracking-[0.28em] text-inv-ink-soft uppercase">Comparte tus fotos</p>
          <h1 className="m-0 font-inv-display text-[2.1rem] leading-tight text-inv-primary">{celebrantName}</h1>
          <p className="m-0 text-[14px] text-inv-ink-soft">{eventTypeLabel ?? title}</p>
        </header>

        {done ? (
          <section className="flex flex-col items-center gap-4 rounded-inv-lg border border-inv-line bg-inv-surface px-6 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-inv-accent text-inv-bg">
              <Check size={22} strokeWidth={2} aria-hidden="true" />
            </span>
            <h2 className="m-0 font-inv-display text-[1.7rem] leading-tight text-inv-primary">¡Gracias!</h2>
            <p className="m-0 text-[15px] text-inv-ink-soft">
              {uploadedNow === 1 ? 'Se subió tu foto.' : `Se subieron tus ${uploadedNow} fotos.`} Los anfitriones ya
              pueden verlas.
            </p>
            {remaining > 0 && !closed ? (
              <>
                <p className="m-0 text-[13px] text-inv-ink-soft">
                  Te {remaining === 1 ? 'queda' : 'quedan'} {remaining} de {perDevice}.
                </p>
                <button type="button" onClick={again} className={buttonClass('secondary')}>
                  <ImagePlus size={18} aria-hidden="true" /> Subir más fotos
                </button>
              </>
            ) : null}
          </section>
        ) : (
          <>
            <p className="m-0 text-center text-[15px] leading-relaxed text-inv-ink-soft">
              {closed
                ? 'Este álbum ya no recibe más fotos.'
                : remaining === 0
                  ? `Ya subiste tus ${perDevice} fotos desde este teléfono. ¡Gracias por compartirlas!`
                  : `Elige hasta ${remaining} ${remaining === 1 ? 'foto' : 'fotos'} de la celebración, revísalas y súbelas. Les llegan a los anfitriones, que las revisan y las publican en el álbum del evento.`}
            </p>

            {!closed && remaining > 0 && shared && (
              <p className="m-0 text-center text-[13px] text-inv-ink-soft">
                Tu mensaje ya quedó con tus primeras fotos. Ahora solo elige las que faltan.
              </p>
            )}

            {!closed && remaining > 0 && !shared && (
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] tracking-[0.14em] text-inv-ink-soft uppercase">
                  Un mensaje para {celebrantName} (opcional)
                </span>
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  maxLength={GUEST_MESSAGE_MAX}
                  rows={3}
                  placeholder="Unas palabras que acompañen tus fotos en el álbum"
                  className="resize-none rounded-inv-md border border-inv-line bg-inv-surface px-4 py-3 text-[16px] leading-snug text-inv-ink outline-none focus:border-inv-primary"
                />
                <span className="flex justify-between gap-3 text-[12px] text-inv-ink-soft">
                  <span>Sale en el álbum junto a tus fotos, sin tu nombre.</span>
                  <span className="tabular-nums">
                    {message.length}/{GUEST_MESSAGE_MAX}
                  </span>
                </span>
              </label>
            )}

            {shown.length > 0 && (
              <section aria-label="Fotos elegidas" className="flex flex-col gap-3">
                <p className="m-0 flex items-baseline justify-between text-[13px] text-inv-ink-soft" aria-live="polite">
                  {progress ? (
                    <span>
                      Subiendo {Math.min(progress.sent + 1, progress.total)} de {progress.total}…
                    </span>
                  ) : (
                    <>
                      <span>
                        {pending.length} de {remaining} elegidas
                      </span>
                      <span>Toca una para verla en grande</span>
                    </>
                  )}
                </p>
                <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
                  {shown.map((photo) => (
                    <li key={photo.id} className="relative aspect-square overflow-hidden rounded-inv-md bg-inv-surface">
                      {photo.thumbUrl ? (
                        <button
                          type="button"
                          onClick={() => setViewing(photo.id)}
                          className="block size-full p-0"
                          aria-label="Ver la foto en grande"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- una URL local del teléfono */}
                          <img src={photo.thumbUrl} alt="" className="size-full object-cover" />
                        </button>
                      ) : (
                        <span className="grid size-full place-items-center px-2 text-center text-[11px] text-inv-ink-soft">
                          {photo.status === 'error' ? 'No se pudo abrir' : ''}
                        </span>
                      )}

                      {(photo.status === 'processing' || photo.status === 'uploading') && (
                        <span className="absolute inset-0 grid place-items-center bg-black/35 text-white">
                          <Loader2 size={22} className="animate-spin" aria-label="Procesando" />
                        </span>
                      )}
                      {photo.status === 'done' && (
                        <span className="absolute inset-0 grid place-items-center bg-black/25 text-white">
                          <span className="grid size-8 place-items-center rounded-full bg-inv-accent text-inv-bg">
                            <Check size={17} strokeWidth={2.4} aria-label="Subida" />
                          </span>
                        </span>
                      )}
                      {photo.status === 'error' && photo.thumbUrl && (
                        <span className="absolute inset-x-0 bottom-0 bg-black/60 px-1.5 py-1 text-center text-[10.5px] leading-tight text-white">
                          {photo.error}
                        </span>
                      )}
                      {!uploading && (
                        <button
                          type="button"
                          onClick={() => remove(photo.id)}
                          aria-label="Quitar esta foto"
                          className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-black/55 text-white"
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {notice && (
              <p role="status" className="m-0 rounded-inv-md border border-inv-line bg-inv-surface px-4 py-3 text-center text-[14px] text-inv-ink">
                {notice}
              </p>
            )}

            {!closed && room > 0 && !uploading && (
              <button type="button" onClick={() => input.current?.click()} className={buttonClass(pending.length ? 'secondary' : 'primary')}>
                <ImagePlus size={18} aria-hidden="true" />
                {pending.length ? 'Agregar más' : 'Elegir fotos'}
              </button>
            )}
          </>
        )}

        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => {
            void pick(event.target.files);
            event.target.value = '';
          }}
        />
      </div>

      {/* La acción principal, fija abajo y al alcance del pulgar mientras se revisan las fotos. */}
      {!done && (ready.length > 0 || uploading) && !closed && (
        <div className="fixed inset-x-0 bottom-0 border-t border-inv-line bg-inv-bg/95 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto max-w-md">
            <button
              type="button"
              onClick={() => void upload()}
              disabled={uploading || processing}
              className={buttonClass('primary')}
            >
              {uploading ? (
                <>
                  <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Subiendo…
                </>
              ) : ready.some((photo) => photo.status === 'error' && photo.full) ? (
                <>
                  <RotateCcw size={18} aria-hidden="true" /> Reintentar {ready.length}{' '}
                  {ready.length === 1 ? 'foto' : 'fotos'}
                </>
              ) : (
                <>
                  <Check size={18} aria-hidden="true" /> Subir {ready.length} {ready.length === 1 ? 'foto' : 'fotos'}
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {viewed?.fullUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto elegida"
          className="fixed inset-0 z-50 flex flex-col bg-black/92"
          onClick={() => setViewing(null)}
        >
          <div className="flex justify-end p-3">
            <button
              type="button"
              aria-label="Cerrar"
              onClick={() => setViewing(null)}
              className="grid size-10 place-items-center rounded-full bg-white/15 text-white"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center px-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- una URL local del teléfono */}
            <img src={viewed.fullUrl} alt="" className="max-h-full max-w-full object-contain" />
          </div>
          <div className="flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {!uploading && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  remove(viewed.id);
                }}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-medium text-neutral-900"
              >
                <X size={18} aria-hidden="true" /> Quitar esta foto
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function buttonClass(kind: 'primary' | 'secondary'): string {
  return clsx(
    'inline-flex h-13 w-full items-center justify-center gap-2 rounded-full px-6 text-[16px] font-medium transition-opacity disabled:opacity-60',
    kind === 'primary'
      ? 'bg-inv-primary text-inv-on-primary'
      : 'border border-inv-primary bg-transparent text-inv-primary',
  );
}

/**
 * El código es bueno pero la página ya no recibe fotos: pasó la semana después del evento, o la
 * invitación venció o no está publicada.
 */
export function GuestPhotoClosed({
  title = 'Este álbum ya no recibe fotos',
  text = 'Gracias por querer compartirlas. Si tienes alguna que quieras mandar, pásasela directamente a los anfitriones.',
}: {
  readonly title?: string;
  readonly text?: string;
}) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-stone-50 px-5">
      <div className="w-full max-w-sm rounded-3xl bg-white px-6 py-12 text-center shadow-sm ring-1 ring-stone-200">
        <Camera size={28} strokeWidth={1.5} className="mx-auto text-stone-500" aria-hidden="true" />
        <h1 className="mt-4 mb-2 text-2xl font-semibold text-stone-800">{title}</h1>
        <p className="m-0 text-[15px] text-stone-600">{text}</p>
      </div>
    </main>
  );
}
