'use client';

import { ActionLink } from '../../shared/ActionLink';
import { FilmOverlay, FilmPhoto } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { ParallaxLayer, ParallaxScene } from '../../shared/Parallax';
import { Reveal } from '../../shared/Reveal';
import type { ClosingVariantProps } from './closing-parts';

/**
 * `closing.reel` — el cierre de `matine`: **«Fin»**. La última escena con el iris cerrándose
 * —una viñeta negra circular mucho más honda que la del resto— y, en el centro, la palabra que
 * cerraba las películas mudas en la caligrafía del tema. Debajo, el agradecimiento y la firma.
 */
export function ClosingReel({ content }: ClosingVariantProps) {
  return (
    <ParallaxScene
      block="closing"
      variant="reel"
      className="inv-on-photo flex min-h-[calc(var(--inv-viewport,100svh)*0.95)] items-center bg-inv-ink py-[var(--inv-space-block)] font-inv-body"
    >
      <FilmPhoto image={content.image} slipDelay={6} />
      {/* El iris: la cámara se despide cerrando el círculo. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: 'radial-gradient(circle at 50% 50%, transparent 30%, rgb(11 10 9 / 0.75) 52%, #0b0a09 72%)' }}
      />
      <FilmOverlay />

      <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center px-6 text-center sm:px-10">
        <ParallaxLayer depth={-0.06} className="flex flex-col items-center">
          <Reveal className="flex flex-col items-center">
            <p aria-hidden="true" className="m-0 font-inv-script text-[clamp(5rem,26vw,10rem)] leading-none">
              Fin
            </p>
            {hasText(content.eyebrow) && (
              <p className="mt-6 mb-0 flex items-center justify-center gap-3 text-[11px] tracking-[0.38em] uppercase opacity-85">
                <span aria-hidden="true" className="size-1.5 rotate-45 bg-current opacity-70" />
                {content.eyebrow}
                <span aria-hidden="true" className="size-1.5 rotate-45 bg-current opacity-70" />
              </p>
            )}
            <h2 className="mx-auto mt-4 mb-0 max-w-[18ch] font-inv-display text-[clamp(2rem,8vw,3.4rem)] leading-[1.05] font-light">
              {content.title}
            </h2>
            {hasText(content.message) && (
              <p className="mx-auto mt-6 mb-0 max-w-md text-[16px] leading-relaxed opacity-90">{content.message}</p>
            )}
          </Reveal>
        </ParallaxLayer>

        {hasText(content.signature) && (
          <p className="mt-9 mb-0 font-inv-display text-[1.4rem] italic opacity-90">{content.signature}</p>
        )}

        {content.action && (
          <ActionLink label={content.action.label} href={content.action.href} tone="onImage" className="mt-10" />
        )}
      </div>
    </ParallaxScene>
  );
}
