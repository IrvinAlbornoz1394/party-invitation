import { BlockImage } from '../../shared/BlockImage';
import { FilmFrame, FilmOverlay, ReelHeading } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { Reveal } from '../../shared/Reveal';
import { StoryHighlight, StoryProse, StorySignature } from './story-parts';
import type { StoryVariantProps } from './story-variant';

/**
 * `story.reel` — la historia de `matine`, como el **programa de mano** que se entregaba en la
 * puerta del cine: papel claro, el título en la garalde fina y, si hay foto, un fotograma suelto
 * con sus perforaciones y su número de cuadro, ligeramente torcido sobre el papel.
 *
 * Es la primera sección de papel después de la portada proyectada: el respiro claro entre dos
 * escenas oscuras. Por eso lleva solo el grano y una viñeta suave (`FilmOverlay quiet`).
 */
export function StoryReel({ content }: StoryVariantProps) {
  return (
    <section
      data-block="story"
      data-variant="reel"
      className="relative isolate overflow-hidden bg-inv-bg py-[var(--inv-space-block)] font-inv-body text-inv-ink"
    >
      <FilmOverlay quiet />

      <div className="relative z-10 mx-auto w-full max-w-2xl px-6 sm:px-10">
        <Reveal>
          <ReelHeading eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} />
        </Reveal>

        {content.image && (
          <Reveal delay={0.06} className="mx-auto mt-12 w-[min(78vw,21rem)]">
            <FilmFrame frame={1} className="inv-film-colorize -rotate-2">
              <div className="relative aspect-[4/5]">
                <BlockImage image={content.image} sizes="(min-width: 640px) 336px, 78vw" />
              </div>
            </FilmFrame>
          </Reveal>
        )}

        <Reveal delay={0.08}>
          <StoryProse body={content.body} className="mx-auto mt-12 max-w-xl text-center" />
        </Reveal>

        {content.highlight && <StoryHighlight highlight={content.highlight} align="center" className="mt-12" />}

        {hasText(content.signature) && <StorySignature signature={content.signature} className="mt-10 text-center" />}
      </div>
    </section>
  );
}
