'use client';

import { hasText } from '../../shared/has-text';
import { FilmOverlay, FilmPhoto, ReelHeading, Ticket } from '../../shared/film-parts';
import { ParallaxLayer, ParallaxScene } from '../../shared/Parallax';
import { VenueFacts, type LocationVariantProps } from './location-parts';

/**
 * `location.reel` — las sedes de `matine`, cada una como **una escena**: la foto del lugar
 * proyectada a sangre y, flotando delante, el boleto de papel con el talón «Escena 1», «Escena 2»
 * y los datos que el invitado tiene que guardar.
 *
 * El boleto es claro sobre la escena oscura a propósito: es lo único de la sección que se lee de
 * cerca —dirección, hora, cómo llegar— y el papel lo separa de la película.
 */
export function LocationReel({ content }: LocationVariantProps) {
  return (
    <section data-block="location" data-variant="reel" className="w-full font-inv-body">
      <div className="relative isolate overflow-hidden bg-inv-bg py-[calc(var(--inv-space-block)*0.7)] text-inv-ink">
        <FilmOverlay quiet />
        <ReelHeading
          eyebrow={content.eyebrow}
          title={content.title}
          subtitle={content.subtitle}
          className="relative z-10 px-6"
        />
      </div>

      {content.venues.map((venue, index) => (
        // El índice como clave es correcto: las sedes se pintan una vez desde contenido guardado.
        <ParallaxScene
          key={index}
          as="div"
          className="flex min-h-[calc(var(--inv-viewport,100svh)*0.9)] items-center bg-inv-ink"
        >
          <FilmPhoto image={venue.image} slipDelay={2 + index * 6} />
          <FilmOverlay />
          <div className="relative z-30 mx-auto w-full max-w-5xl px-5 py-20 sm:px-10">
            <ParallaxLayer depth={-0.1} className={index % 2 === 1 ? 'ml-auto max-w-md' : 'max-w-md'}>
              <Ticket stub={`Escena ${index + 1}`}>
                <VenueFacts venue={venue} emphasis="hero" />
              </Ticket>
            </ParallaxLayer>
          </div>
        </ParallaxScene>
      ))}

      {hasText(content.note) && (
        <div className="relative isolate overflow-hidden bg-inv-bg py-12 text-inv-ink">
          <FilmOverlay quiet />
          <p className="relative z-10 mx-auto m-0 max-w-md px-6 text-center text-[15px] leading-relaxed text-inv-ink-soft">
            {content.note}
          </p>
        </div>
      )}
    </section>
  );
}
