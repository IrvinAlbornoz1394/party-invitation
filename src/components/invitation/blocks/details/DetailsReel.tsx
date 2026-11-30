'use client';

import { BlockNote } from '../../shared/BlockNote';
import { FilmOverlay, FilmPhoto, ReelHeading } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { IconBadge } from '../../shared/IconBadge';
import { ParallaxScene } from '../../shared/Parallax';
import { Reveal } from '../../shared/Reveal';
import { staggerDelay } from '../../shared/stagger';
import { TextLink } from '../../shared/TextLink';
import type { DetailsVariantProps } from './details-variant';

/**
 * `details.reel` — los detalles de `matine`: una escena proyectada y, encima, cada aviso en su
 * propio cartón negro translúcido con filete, como los subtítulos que se sobreimprimían en la
 * copia. La foto se ve detrás de los cartones, más oscura.
 */
export function DetailsReel({ content }: DetailsVariantProps) {
  return (
    <ParallaxScene block="details" variant="reel" className="inv-on-photo bg-inv-ink py-[var(--inv-space-block)] font-inv-body">
      <FilmPhoto image={content.image} slipDelay={8} />
      <FilmOverlay />

      <div className="relative z-10 mx-auto w-full max-w-4xl px-6 sm:px-10">
        <Reveal>
          <ReelHeading eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} tone="photo" />
        </Reveal>

        <ul className="m-0 mt-14 grid list-none gap-5 p-0 sm:grid-cols-2 sm:gap-6">
          {content.items.map((item, index) => (
            <li key={`${item.title}-${index}`}>
              <Reveal delay={staggerDelay(index, 0.07)} className="h-full">
                <article className="relative flex h-full flex-col items-center bg-[#0b0a09]/70 px-7 py-9 text-center backdrop-blur-[2px]">
                  <span aria-hidden="true" className="absolute inset-[6px] border border-current opacity-30" />
                  <IconBadge icon={item.icon} tone="inverse" />
                  <h3 className="mt-5 mb-0 font-inv-display text-[1.5rem] leading-snug font-normal">{item.title}</h3>
                  {hasText(item.description) && (
                    <p className="mx-auto mt-3 mb-0 max-w-xs text-[15.5px] leading-relaxed opacity-85">
                      {item.description}
                    </p>
                  )}
                  {item.action && <TextLink action={item.action} tone="inverse" className="relative mt-4" />}
                </article>
              </Reveal>
            </li>
          ))}
        </ul>

        {hasText(content.note) && (
          <BlockNote note={content.note} tone="inverse" className="mx-auto mt-12 max-w-sm text-center" />
        )}
      </div>
    </ParallaxScene>
  );
}
