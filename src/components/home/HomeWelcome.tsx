'use client';

import Image from 'next/image';
import { useEffect, useId, useRef } from 'react';
import clsx from 'clsx';
import { EXAMPLE_NAMES, useCouple, type CelebrationKind } from './couple';
import type { HomeImage } from './types';

const KINDS: readonly { key: CelebrationKind; label: string }[] = [
  { key: 'boda', label: 'Boda' },
  { key: 'xv', label: 'XV años' },
];

/**
 * La bienvenida: antes de la portada pregunta quién celebra, qué y cuándo, para que toda la página
 * le hable de *su* fiesta desde el primer momento.
 *
 * Nada es obligatorio: «Continuar sin datos» (o Escape) entra con los nombres y la fecha de
 * ejemplo. Sale una vez por sesión y la portada la puede volver a abrir para cambiar los datos.
 */
export function HomeWelcome({ photos }: { readonly photos: { readonly boda: HomeImage; readonly xv: HomeImage } }) {
  const { kind, names, date, setKind, setNames, setDate, welcomeOpen, closeWelcome } = useCouple();
  const id = useId();
  const namesRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!welcomeOpen) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    namesRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeWelcome();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [welcomeOpen, closeWelcome]);

  if (!welcomeOpen) return null;

  const enter = () => {
    closeWelcome();
    window.scrollTo({ top: 0 });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      className="hw-screen fixed inset-0 z-[60] isolate overflow-y-auto bg-(--h-wine) text-white"
    >
      <div aria-hidden className="absolute inset-0 -z-20">
        {KINDS.map(({ key }) => (
          <Image
            key={key}
            src={photos[key].url}
            alt=""
            fill
            priority={key === 'boda'}
            sizes="100vw"
            className={clsx(
              'hw-photo object-cover transition-opacity duration-1000 ease-(--h-ease)',
              kind === key ? 'opacity-100' : 'opacity-0',
            )}
          />
        ))}
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgb(74_26_44/0.72)_0%,rgb(43_14_25/0.92)_75%)]"
      />

      <div className="mx-auto flex min-h-svh max-w-lg flex-col items-center justify-center px-5 py-12 text-center sm:px-8">
        <div className="hw-rise flex flex-col items-center gap-3">
          <Image
            src="/brand/isologo.png"
            alt=""
            width={851}
            height={693}
            sizes="64px"
            className="h-mark-light h-auto w-14 opacity-95"
          />
          <span className="text-[11px] tracking-[0.34em] text-white/80 uppercase">MiEvento</span>
        </div>

        <h2 id={`${id}-title`} className="h-display hw-rise hw-d1 mt-6 mb-0 text-[clamp(2.1rem,8.5vw,3.6rem)] text-balance">
          Bienvenidos a su gran día
        </h2>
        <p className="hw-rise hw-d2 mx-auto mt-4 mb-0 max-w-[34ch] text-[15px] leading-relaxed text-white/80 sm:text-[16px]">
          Cuéntanos quién celebra y te enseñamos la invitación con sus nombres. Si prefieres, sigue
          sin datos.
        </p>

        <form
          aria-label="Tus datos"
          onSubmit={(event) => {
            event.preventDefault();
            enter();
          }}
          className="hw-rise hw-d3 mt-8 w-full rounded-3xl bg-white/10 p-4 text-left ring-1 ring-white/20 backdrop-blur-md sm:p-5"
        >
          <div role="group" aria-label="Celebración" className="grid grid-cols-2 gap-1 rounded-full bg-black/25 p-1">
            {KINDS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={kind === key}
                onClick={() => setKind(key)}
                className={clsx(
                  'min-h-10 rounded-full text-center text-[12px] tracking-[0.16em] uppercase transition-colors duration-300',
                  kind === key ? 'bg-(--h-gold) text-(--h-wine)' : 'text-white/85 hover:text-white',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <label htmlFor={`${id}-names`} className="mt-4 block">
            <span className="text-[11px] tracking-[0.2em] text-white/75 uppercase">
              {kind === 'boda' ? 'Nombres de los novios' : 'Nombre de la festejada'}
            </span>
            <input
              ref={namesRef}
              id={`${id}-names`}
              type="text"
              value={names}
              onChange={(event) => setNames(event.target.value)}
              placeholder={EXAMPLE_NAMES[kind]}
              autoComplete="off"
              maxLength={32}
              className="hl-input mt-1 h-12 w-full rounded-xl border-0 bg-white/95 px-4 text-[16px] text-(--h-ink) placeholder:text-(--h-muted)/70"
            />
          </label>
          <label htmlFor={`${id}-date`} className="mt-3 block">
            <span className="text-[11px] tracking-[0.2em] text-white/75 uppercase">Fecha del evento</span>
            <input
              id={`${id}-date`}
              type="date"
              value={date}
              onChange={(event) => event.target.value && setDate(event.target.value)}
              className="hl-input mt-1 h-12 w-full rounded-xl border-0 bg-white/95 px-4 text-[16px] text-(--h-ink)"
            />
          </label>

          <button type="submit" className="h-button h-button--gold mt-5 w-full">
            Ver mi invitación
          </button>
        </form>

        <button
          type="button"
          onClick={enter}
          className="hw-rise hw-d4 mt-5 min-h-11 px-4 text-[13px] tracking-[0.16em] text-white/75 uppercase underline-offset-4 transition-colors hover:text-white hover:underline"
        >
          Continuar sin datos
        </button>
      </div>
    </div>
  );
}
