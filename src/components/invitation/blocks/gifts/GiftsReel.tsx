import { ActionLink } from '../../shared/ActionLink';
import { BlockImage } from '../../shared/BlockImage';
import { FilmFrame, FilmOverlay, ReelHeading, Ticket } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { Reveal } from '../../shared/Reveal';
import type { GiftsVariantProps } from './gifts-variant';

/**
 * `gifts.reel` — la mesa de regalos de `matine`, sobre papel. Cada mesa es un boleto con su talón
 * («Mesa 1», «Mesa 2»): lo que el invitado guarda para después, igual que la sede.
 */
export function GiftsReel({ content }: GiftsVariantProps) {
  return (
    <section
      data-block="gifts"
      data-variant="reel"
      className="relative isolate overflow-hidden bg-inv-bg py-[var(--inv-space-block)] font-inv-body text-inv-ink"
    >
      <FilmOverlay quiet />

      <div className="relative z-30 mx-auto w-full max-w-3xl px-6 sm:px-10">
        <Reveal>
          <ReelHeading eyebrow={content.eyebrow} title={content.title} />
        </Reveal>

        {content.image && (
          <Reveal delay={0.05} className="mx-auto mt-12 w-[min(78vw,22rem)]">
            <FilmFrame frame={7} className="inv-film-colorize rotate-1">
              <div className="relative aspect-[4/5]">
                <BlockImage image={content.image} sizes="(min-width: 640px) 352px, 78vw" />
              </div>
            </FilmFrame>
          </Reveal>
        )}

        {hasText(content.message) && (
          <Reveal delay={0.08}>
            <p className="mx-auto mt-10 mb-0 max-w-md text-center font-inv-display text-[1.3rem] leading-snug italic text-inv-ink-soft">
              {content.message}
            </p>
          </Reveal>
        )}

        {content.registries.length > 0 && (
          <ul className="m-0 mt-12 grid list-none gap-6 p-0">
            {content.registries.map((registry, index) => (
              // El índice es estable: las mesas se pintan una vez desde contenido guardado.
              <li key={`${registry.label}-${index}`}>
                <Reveal delay={0.06 * index}>
                  <Ticket stub={`Mesa ${index + 1}`}>
                    <p className="m-0 font-inv-display text-[1.7rem] leading-tight text-inv-ink">{registry.label}</p>
                    {hasText(registry.detail) && (
                      <p className="mt-2 mb-0 text-[15px] leading-relaxed break-words text-inv-ink-soft">
                        {registry.detail}
                      </p>
                    )}
                    {registry.action && (
                      <ActionLink label={registry.action.label} href={registry.action.href} className="mt-5" />
                    )}
                  </Ticket>
                </Reveal>
              </li>
            ))}
          </ul>
        )}

        {hasText(content.note) && (
          <p className="mx-auto mt-10 mb-0 max-w-sm text-center text-[14px] leading-relaxed text-inv-ink-soft">
            {content.note}
          </p>
        )}
      </div>
    </section>
  );
}
