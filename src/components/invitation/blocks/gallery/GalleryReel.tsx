'use client';

import clsx from 'clsx';
import { BlockNote } from '../../shared/BlockNote';
import { FilmFrame, FilmOverlay, ReelHeading } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { Lightbox } from '../../shared/Lightbox';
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
 * Las fotos están en blanco y negro como toda la película, y **recuperan el color al tocarlas** o
 * al pasar el cursor (`inv-film-colorize`): la película es en blanco y negro, el recuerdo no. Al
 * pulsar se abren en el visor de siempre (`Lightbox`).
 */
export function GalleryReel({ content }: GalleryVariantProps) {
  const lightbox = useLightbox(content.items.length);
  const total = content.items.length;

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

        <ul className="m-0 mt-14 grid list-none grid-cols-1 gap-8 p-0 sm:grid-cols-2 sm:gap-10">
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
