import { ActionLink } from '../../shared/ActionLink';
import { BlockNote } from '../../shared/BlockNote';
import { FilmFrame, FilmOverlay, Intertitle, ReelHeading } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { Reveal } from '../../shared/Reveal';
import { staggerDelay } from '../../shared/stagger';
import { Swatch } from './dresscode-parts';
import type { DresscodeVariantProps } from './dresscode-variant';

/**
 * `dresscode.reel` — la vestimenta de `matine`, en un intertítulo. Los tonos van en fotogramas
 * cuadrados, cada uno con sus perforaciones: son **lo único en color de toda la película**, y es
 * a propósito. En una invitación en blanco y negro, la paleta del código de vestimenta no se puede
 * quedar gris —es justo lo que el invitado viene a mirar—.
 */
export function DresscodeReel({ content }: DresscodeVariantProps) {
  return (
    <section
      data-block="dresscode"
      data-variant="reel"
      className="relative isolate overflow-hidden bg-inv-ink py-[var(--inv-space-block)] font-inv-body"
    >
      <FilmOverlay />

      <div className="relative z-10 mx-auto w-full max-w-3xl px-5 sm:px-8">
        <Reveal>
          <Intertitle className="text-center">
            <ReelHeading eyebrow={content.eyebrow} title={content.title} tone="photo" />

            {hasText(content.description) && (
              <p className="mx-auto mt-6 mb-0 max-w-md font-inv-display text-[clamp(1.2rem,5vw,1.45rem)] leading-snug italic opacity-90">
                {content.description}
              </p>
            )}

            {content.palette.length > 0 && (
              <ul className="m-0 mt-12 flex list-none flex-wrap justify-center gap-x-5 gap-y-8 p-0">
                {content.palette.map((swatch, index) => (
                  <li key={`${swatch.color}-${index}`} className="w-[5.5rem] sm:w-24">
                    <Reveal delay={staggerDelay(index, 0.06)}>
                      <FilmFrame className="px-1.5 shadow-none">
                        <span className="block aspect-square">
                          <Swatch swatch={swatch} shape="block" />
                        </span>
                      </FilmFrame>
                      {hasText(swatch.label) ? (
                        <span className="mt-3 block text-[11px] leading-tight tracking-[0.2em] uppercase opacity-85">
                          {swatch.label}
                        </span>
                      ) : (
                        <span className="sr-only">{swatch.color}</span>
                      )}
                    </Reveal>
                  </li>
                ))}
              </ul>
            )}

            {content.action && (
              <ActionLink label={content.action.label} href={content.action.href} tone="onImage" className="mt-12" />
            )}

            {hasText(content.note) && (
              <BlockNote note={content.note} tone="inverse" className="mx-auto mt-10 max-w-sm text-center" />
            )}
          </Intertitle>
        </Reveal>
      </div>
    </section>
  );
}
