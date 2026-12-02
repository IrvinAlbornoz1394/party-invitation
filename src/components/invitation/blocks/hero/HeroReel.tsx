'use client';

import { Countdown } from '../../shared/Countdown';
import { FilmOverlay, FilmPhoto, MARQUEE_FONT, Sprockets } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { ParallaxFade, ParallaxLayer, ParallaxScene } from '../../shared/Parallax';
import type { HeroVariantProps } from './hero-variant';
import { photoVeilStyle } from '../../shared/photo-veil-style';

/** Parte «Ana & Diego» en sus dos nombres; con un solo festejado devuelve uno. */
function splitNames(name: string): readonly string[] {
  const match = /\s+(?:&|y)\s+/.exec(name);
  if (!match) return [name];
  return [name.slice(0, match.index), name.slice(match.index + match[0].length)];
}

/**
 * `hero.reel` — la portada de `matine`: el primer plano de la película.
 *
 * La foto a sangre en blanco y negro, proyectada —grano, rayones, parpadeo, el temblor de la
 * ventanilla—, con dos franjas negras arriba y abajo como en una pantalla panorámica y la tira de
 * perforaciones corriendo por los dos bordes. Encima, los nombres como el título de la película:
 * «una historia protagonizada por», los dos nombres en la garalde fina y, debajo, el estreno.
 *
 * Los nombres van en su propio plano y se desvanecen al bajar (`ParallaxFade`), como en
 * `mirador`; la foto se queda atrás.
 */
export function HeroReel({ content }: HeroVariantProps) {
  const names = splitNames(content.celebrantName);
  const couple = names.length === 2;

  return (
    <ParallaxScene
      block="hero"
      variant="reel"
      style={photoVeilStyle(content)}
      className="inv-on-photo flex min-h-[var(--inv-viewport,100svh)] flex-col bg-inv-ink font-inv-body"
    >
      <FilmPhoto image={content.image} veil={content.photoEffects ? 'soft' : 'none'} priority depth={0.25} />
      <FilmOverlay />

      {/* La pantalla panorámica: dos franjas negras y la tira de película en los bordes. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 h-12 sm:h-16 bg-[#0b0a09]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-12 sm:h-16 bg-[#0b0a09]" />
      <Sprockets className="left-0 z-10 hidden sm:block" />
      <Sprockets className="right-0 z-10 hidden sm:block" />

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <ParallaxFade rate={1.6} className="flex flex-col items-center">
          <ParallaxLayer depth={-0.1} className="flex flex-col items-center">
            <p className="inv-rise m-0 max-w-xs text-[11px] tracking-[0.42em] uppercase opacity-90">
              {hasText(content.intro) ? content.intro : (content.eventTypeLabel ?? 'Una historia protagonizada por')}
            </p>

            <h1 className="mt-7 mb-0 flex flex-col items-center font-inv-display leading-[0.92] font-light">
              <span className="inv-rise text-[clamp(3.6rem,17vw,8rem)]">{names[0]}</span>
              {couple && (
                <>
                  <span className="sr-only"> y </span>
                  <span
                    aria-hidden="true"
                    className="my-3 flex items-center gap-4 text-[12px] tracking-[0.5em] uppercase opacity-85"
                  >
                    <span className="h-px w-10 bg-current opacity-60" />y
                    <span className="h-px w-10 bg-current opacity-60" />
                  </span>
                  <span className="inv-rise text-[clamp(3.6rem,17vw,8rem)]">{names[1]}</span>
                </>
              )}
            </h1>

            {hasText(content.celebrantLastName) && (
              <p className="mt-5 mb-0 text-[11px] tracking-[0.36em] uppercase opacity-85">
                {content.celebrantLastName}
              </p>
            )}
          </ParallaxLayer>

          <ParallaxLayer depth={-0.04} className="mt-10 flex flex-col items-center">
            {/* El estreno, en letra de marquesina. */}
            <p className="m-0 text-[13px] tracking-[0.5em] uppercase opacity-75" style={{ fontFamily: MARQUEE_FONT }}>
              Estreno
            </p>
            <p className="mt-2 mb-0 text-[13px] tracking-[0.28em] uppercase">
              {content.dateLabel}
              {hasText(content.city) && (
                <>
                  <span aria-hidden="true" className="mx-3 opacity-60">
                    ·
                  </span>
                  {content.city}
                </>
              )}
            </p>
            {hasText(content.tagline) && (
              <p className="mx-auto mt-6 mb-0 max-w-sm font-inv-display text-[1.25rem] leading-snug italic opacity-90">
                {content.tagline}
              </p>
            )}
            {content.showCountdown && (
              <Countdown startsAt={content.startsAt} variant="rule" tone="onImage" className="mt-9" />
            )}
          </ParallaxLayer>
        </ParallaxFade>
      </div>

      {/* La invitación a bajar, dentro de la franja negra inferior. */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-10 flex h-12 sm:h-16 items-center justify-center">
        <span className="inv-drop h-7 w-px bg-current opacity-60" />
      </div>
    </ParallaxScene>
  );
}
