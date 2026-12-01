'use client';

import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { BlockNote } from '../../shared/BlockNote';
import { FilmFrame, FilmOverlay, ReelHeading } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { Lightbox } from '../../shared/Lightbox';
import { findScroller } from '../../shared/find-scroller';
import { Reveal } from '../../shared/Reveal';
import { useLightbox } from '../../shared/useLightbox';
import { PhotoButton, type GalleryVariantProps } from './gallery-parts';

/** Las proporciones se alternan para que la hoja no parezca una cuadrícula de catálogo. */
const ASPECTS = ['aspect-[4/5]', 'aspect-[3/2]', 'aspect-square', 'aspect-[4/5]', 'aspect-[3/2]'] as const;

/** Cada fotograma cae un poco torcido sobre la mesa, nunca dos iguales seguidos. */
const TILTS = ['-rotate-1', 'rotate-[1.5deg]', 'rotate-0', '-rotate-[1.5deg]', 'rotate-1'] as const;

/**
 * `gallery.reel` — la galería de `matine`, como una **hoja de contactos**: cada foto es un
 * fotograma recortado de la tira, con sus perforaciones y su número de cuadro, sobre la mesa
 * oscura de la sala de montaje.
 *
 * Las fotos están en blanco y negro como toda la película, y **recuperan el color al llegar a
 * ellas**: cuando un fotograma cruza el centro de la pantalla se le pone `data-lit` y el filtro
 * del tema se apaga; en cuanto deja de cruzarlo vuelve al blanco y negro. La película es en
 * blanco y negro, el recuerdo no. También se colorean al tocarlas o al pasar el cursor
 * (`inv-film-colorize`), y al pulsar se abren en el visor de siempre (`Lightbox`).
 *
 * El «centro» es una línea de un 2 % del alto en la mitad exacta de la pantalla, no una franja
 * ancha: así solo se colorea la foto que está en medio, nunca la de arriba o la de abajo a la vez.
 * Entre dos fotos, mientras la línea cae en el hueco, ninguna lleva color. Con dos columnas en
 * escritorio pueden encenderse dos, que es lo correcto: están a la misma altura.
 */

/** Enciende el color de cada fotograma mientras cruza la franja central de la pantalla. */
function useLitFrames(count: number) {
  const ref = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const frames = list.querySelectorAll<HTMLElement>('.inv-film-colorize');

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const frame = entry.target as HTMLElement;
          if (entry.isIntersecting) frame.dataset.lit = '';
          else delete frame.dataset.lit;
        }
      },
      /* La raíz es el contenedor que se desplaza: en la vista previa, el marco del teléfono. */
      { root: findScroller(list), rootMargin: '-49% 0px -49% 0px' },
    );
    frames.forEach((frame) => observer.observe(frame));

    return () => observer.disconnect();
  }, [count]);

  return ref;
}
export function GalleryReel({ content }: GalleryVariantProps) {
  const lightbox = useLightbox(content.items.length);
  const total = content.items.length;
  const listRef = useLitFrames(total);

  return (
    <section
      data-block="gallery"
      data-variant="reel"
      className="relative isolate overflow-hidden bg-inv-ink py-[var(--inv-space-block)] font-inv-body"
    >
      <FilmOverlay />

      <div className="relative z-30 mx-auto w-full max-w-5xl px-6 sm:px-10">
        <Reveal className="inv-on-photo">
          <ReelHeading eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} tone="photo" />
        </Reveal>

        <ul ref={listRef} className="m-0 mt-14 grid list-none grid-cols-1 gap-8 p-0 sm:grid-cols-2 sm:gap-10">
          {content.items.map((item, index) => (
            // El índice como clave es correcto: las fotos se pintan una vez desde contenido guardado.
            <li key={index}>
              <Reveal>
                <FilmFrame frame={index + 1} className={clsx('inv-film-colorize', TILTS[index % TILTS.length])}>
                  <div className={ASPECTS[index % ASPECTS.length]}>
                    <PhotoButton
                      item={item}
                      index={index}
                      total={total}
                      onOpen={lightbox.open}
                      className="h-full"
                      sizes="(min-width: 640px) 45vw, 88vw"
                    />
                  </div>
                </FilmFrame>
              </Reveal>
            </li>
          ))}
        </ul>

        {hasText(content.note) && (
          <BlockNote note={content.note} tone="inverse" className="inv-on-photo mx-auto mt-14 max-w-sm text-center" />
        )}
      </div>

      <Lightbox items={content.items} index={lightbox.index} onClose={lightbox.close} onMove={lightbox.move} />
    </section>
  );
}
