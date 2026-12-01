'use client';

import clsx from 'clsx';
import { FilmMarquee, FilmOverlay, FilmPhoto, ReelHeading } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { ParallaxLayer, ParallaxScene } from '../../shared/Parallax';
import type { ProtagonistsVariantProps } from './protagonists-variant';

/**
 * `protagonists.reel` — **el reparto**. Un rótulo sobre negro con los nombres corriendo en una
 * marquesina de dos líneas (`FilmMarquee`) y, debajo, una escena a sangre por
 * persona, con el crédito como en los títulos de una película vieja: el papel en minúsculas
 * espaciadas («en el papel de la novia») y el nombre grande en la garalde fina.
 *
 * Las escenas alternan el crédito a izquierda y derecha, y cada una salta de cuadro a su propio
 * ritmo (`slipDelay`) para que dos fotos seguidas no tiemblen al unísono.
 */
export function ProtagonistsReel({ content }: ProtagonistsVariantProps) {
  const names = content.people.map((person) => person.name);

  return (
    <section data-block="protagonists" data-variant="reel" className="w-full font-inv-body">
      {/* El rótulo del reparto, sobre negro de sala, con los nombres corriendo en la marquesina:
          arriba en el orden de la invitación y abajo al revés, en sentido contrario y más lento. */}
      <div className="inv-on-photo relative isolate overflow-hidden bg-inv-ink pt-[calc(var(--inv-space-block)*0.7)] pb-[calc(var(--inv-space-block)*0.45)] text-inv-on-photo">
        <FilmOverlay />
        <ReelHeading
          eyebrow={content.eyebrow}
          title={content.title}
          subtitle={content.subtitle}
          tone="photo"
          className="relative z-10 px-6"
        />
        {names.length > 0 && (
          <FilmMarquee
            top={names.join(' · ')}
            bottom={[...names].reverse().join(' · ')}
            className="relative z-10 mt-12 text-inv-on-photo/90"
          />
        )}
      </div>

      {content.people.map((person, index) => {
        const right = index % 2 === 1;
        return (
          // El índice como clave es correcto: las personas se pintan una vez desde contenido guardado.
          <ParallaxScene
            key={index}
            as="div"
            className="inv-on-photo flex min-h-[calc(var(--inv-viewport,100svh)*0.85)] items-end bg-inv-ink"
          >
            <FilmPhoto image={person.image} slipDelay={4 + index * 5} />
            <FilmOverlay />

            <div
              className={clsx(
                'relative z-10 mx-auto w-full max-w-5xl px-6 pt-24 pb-16 sm:px-10 sm:pb-20',
                right ? 'text-right' : 'text-left',
              )}
            >
              <ParallaxLayer depth={-0.08}>
                {hasText(person.role) && (
                  <p className="m-0 text-[11px] tracking-[0.36em] uppercase opacity-85">
                    <span className="tracking-[0.12em] normal-case italic opacity-80">en el papel de </span>
                    {person.role}
                  </p>
                )}
                <h3 className="mt-4 mb-0 font-inv-display text-[clamp(3rem,14vw,6.5rem)] leading-[0.95] font-light">
                  {person.name}
                </h3>
                {hasText(person.bio) && (
                  <p className={clsx('mt-6 mb-0 max-w-sm text-[16px] leading-relaxed opacity-90', right && 'ml-auto')}>
                    {person.bio}
                  </p>
                )}
              </ParallaxLayer>
            </div>
          </ParallaxScene>
        );
      })}
    </section>
  );
}
