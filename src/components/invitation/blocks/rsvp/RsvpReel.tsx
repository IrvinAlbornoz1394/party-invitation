'use client';

import { FilmOverlay, FilmPhoto, ReelHeading, Ticket } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { ParallaxLayer, ParallaxScene } from '../../shared/Parallax';
import { Reveal } from '../../shared/Reveal';
import { RsvpAction, RsvpDeadline, type RsvpVariantProps } from './rsvp-parts';

/**
 * `rsvp.reel` — la confirmación de `matine`: el **boleto de admisión**. Una escena proyectada al
 * fondo y, delante, el boleto con el talón «Admisión» y el botón para confirmar. Es el gesto de la
 * plantilla —comprar la entrada a la función— y por eso es el boleto más grande.
 */
export function RsvpReel({ content }: RsvpVariantProps) {
  return (
    <ParallaxScene
      block="rsvp"
      variant="reel"
      className="flex min-h-[var(--inv-viewport,100svh)] items-center bg-inv-ink py-[var(--inv-space-block)] font-inv-body"
    >
      <FilmPhoto image={content.image} slipDelay={10} />
      <FilmOverlay />

      <div className="relative z-30 mx-auto w-full max-w-lg px-4 sm:px-8">
        <ParallaxLayer depth={-0.08}>
          <Reveal>
            <Ticket stub="Admisión" className="text-center">
              <ReelHeading eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} />

              {hasText(content.deadlineLabel) && <RsvpDeadline deadlineLabel={content.deadlineLabel} className="mt-7" />}

              <RsvpAction content={content} className="mt-8" />

              {hasText(content.note) && (
                <p className="mx-auto mt-7 mb-0 max-w-xs text-[14px] leading-relaxed text-inv-ink-soft">{content.note}</p>
              )}
            </Ticket>
          </Reveal>
        </ParallaxLayer>
      </div>
    </ParallaxScene>
  );
}
