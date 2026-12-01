'use client';

import { type CSSProperties, useEffect, useRef } from 'react';
import { BlockImage } from '../../shared/BlockImage';
import { FilmOverlay, ReelHeading, Sprockets } from '../../shared/film-parts';
import { findScroller } from '../../shared/find-scroller';
import { hasText } from '../../shared/has-text';
import { visibleHighlight } from '@/domain/invitation/blocks/story';
import { StoryHighlight, StoryProse, StorySignature } from './story-parts';
import type { StoryVariantProps } from './story-variant';

/**
 * `story.reel` — la historia de `matine`: un plano a pantalla completa que se cierra **en iris**,
 * el recurso con que el cine mudo terminaba una escena.
 *
 * ## La secuencia
 *
 * 1. La foto entra a sangre y, al llenar la pantalla, **se queda anclada**: el invitado sigue
 *    desplazándose y la imagen no se mueve, para que dé tiempo a verla entera.
 * 2. Tras ese respiro, la foto se recorta en un círculo que se cierra hacia el centro y debajo
 *    aparece el título.
 * 3. El ancla se suelta: círculo y título suben con la página y entra el texto.
 *
 * Mientras tanto, las perforaciones de los costados **nunca dejan de correr**. No las mueve ningún
 * script: viven en la sección, que se desplaza con normalidad, mientras la foto está anclada por
 * encima. Esa diferencia de movimiento es lo que hace que se lea como la cinta pasando por el
 * proyector.
 *
 * ## Dónde va
 *
 * A mitad de la invitación, entre la cartelera y los fotogramas, que son las dos secciones de
 * `matine` que no ocupan la pantalla. Justo detrás de la portada serían dos planos a sangre
 * seguidos, y eso cansa.
 *
 * ## Cómo se mide
 *
 * Igual que `ParallaxScene`: se busca el contenedor que de verdad se desplaza —la ventana o el
 * marco del teléfono en la vista previa— y se deja el avance en `--reel-*`. Solo cambian el
 * `clip-path` de una foto, una escala y la opacidad del título.
 *
 * ## Sin foto o con movimiento reducido
 *
 * Los valores por defecto de las variables son el **estado final** —el círculo con su título—,
 * así que sin script, con `prefers-reduced-motion` o antes de hidratar se ve la composición
 * terminada y quieta. Sin foto no hay iris que cerrar: queda el título sobre la cinta.
 *
 * Las alturas usan `--inv-viewport` (el alto del marco del teléfono en la vista previa) y caen a
 * `100svh`. Van escritas enteras en cada clase y no armadas con una plantilla de texto: Tailwind
 * solo genera las clases que encuentra literalmente en el código.
 */

/** Hasta dónde del recorrido se sostiene la foto completa antes de empezar a cerrarse. */
const HOLD_UNTIL = 0.28;
/** Dónde termina de cerrarse el iris. Lo que queda es para leer el título quieto. */
const CLOSE_UNTIL = 0.78;

/**
 * El radio final del círculo, en unidades del escenario (`cq*`) y no de la ventana: en la vista
 * previa del panel la pantalla es el marco del teléfono, no el monitor.
 */
const FINAL_RADIUS = 'min(36cqw, 24cqh, 11rem)';
/** Dónde queda el centro del círculo (en % del alto): por encima del medio, para el título. */
const FINAL_CENTER = 38;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
/** Arranca y frena suave: el iris de una cámara no se cierra a velocidad constante. */
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function StoryReel({ content }: StoryVariantProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const highlight = visibleHighlight(content);
  const image = content.image;

  useEffect(() => {
    const track = trackRef.current;
    const stageNode = track?.firstElementChild;
    if (!track || !image || !(stageNode instanceof HTMLElement)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const scroller = findScroller(track);
    const target: HTMLElement | Window = scroller ?? window;
    let frame = 0;
    let visible = false;

    const update = () => {
      frame = 0;
      const rect = track.getBoundingClientRect();
      /* El escenario anclado mide lo que mide la pantalla, así que se le pregunta a él. */
      const stage = stageNode.getBoundingClientRect();
      const viewportTop = scroller ? scroller.getBoundingClientRect().top : 0;

      /* 0 cuando el tope de la pista toca el de la pantalla —la foto acaba de llenarla— y 1
         cuando se suelta el ancla. Antes de 0 la foto entra a sangre; después de 1 se va. */
      const travel = rect.height - stage.height || 1;
      const progress = clamp01((viewportTop - rect.top) / travel);
      const close = easeInOut(clamp01((progress - HOLD_UNTIL) / (CLOSE_UNTIL - HOLD_UNTIL)));

      /* El círculo que circunscribe el escenario entero: con él, el recorte no se nota y la foto
         se ve a sangre. Desde ahí se cierra hasta el radio final, que lo resuelve el CSS. */
      const cover = Math.hypot(stage.width, stage.height) / 2 + 2;
      track.style.setProperty('--reel-cover', `${cover.toFixed(1)}px`);
      track.style.setProperty('--reel-close', close.toFixed(4));
      track.style.setProperty('--reel-title', clamp01((close - 0.55) / 0.45).toFixed(4));
    };

    const schedule = () => {
      if (!visible || frame) return;
      frame = requestAnimationFrame(update);
    };

    /* Solo se mide mientras la sección está cerca de la pantalla. */
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        if (visible) schedule();
      },
      { root: scroller, rootMargin: '25% 0px' },
    );
    observer.observe(track);

    update();
    target.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);

    return () => {
      observer.disconnect();
      target.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [image]);

  const heading = <ReelHeading eyebrow={content.eyebrow} title={content.title} className="px-10" />;

  return (
    <section
      data-block="story"
      data-variant="reel"
      className="relative isolate w-full overflow-x-clip bg-inv-bg pb-[var(--inv-space-block)] font-inv-body text-inv-ink"
    >
      <FilmOverlay quiet />
      {/* La cinta: corre con la página mientras la foto se queda anclada encima. */}
      <Sprockets className="left-0 z-20" />
      <Sprockets className="right-0 z-20" />

      {image ? (
        <div
          ref={trackRef}
          /* La pista: 3,2 pantallas para que el ancla dure (2,2 de recorrido anclado), y una sola
             con movimiento reducido, que entonces no hay nada que esperar. */
          className="relative z-10 h-[calc(var(--inv-viewport,100svh)*3.2)] motion-reduce:h-[var(--inv-viewport,100svh)]"
          style={
            {
              '--reel-close': 1,
              '--reel-title': 1,
              '--reel-cover': '75cqh',
            } as CSSProperties
          }
        >
          <div className="sticky top-0 h-[var(--inv-viewport,100svh)] w-full overflow-hidden [container-type:size]">
            <div
              className="absolute inset-0"
              style={{
                clipPath: `circle(calc(var(--reel-cover) + (${FINAL_RADIUS} - var(--reel-cover)) * var(--reel-close)) at 50% calc(50% + ${FINAL_CENTER - 50}% * var(--reel-close)))`,
              }}
            >
              {/* Un pequeño acercamiento que se deshace al cerrar: la foto «se asienta» en el
                  círculo en lugar de recortarse sin más. */}
              <div className="absolute inset-0" style={{ transform: 'scale(calc(1.12 - 0.12 * var(--reel-close)))' }}>
                <BlockImage image={image} sizes="100vw" />
              </div>
            </div>

            <div
              className="absolute inset-x-0"
              style={{
                top: `calc(${FINAL_CENTER}% + ${FINAL_RADIUS} + 1.75rem)`,
                opacity: 'var(--reel-title)',
                transform: 'translateY(calc((1 - var(--reel-title)) * 1.25rem))',
              }}
            >
              {heading}
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 pt-[var(--inv-space-block)]">{heading}</div>
      )}

      {/* Con foto, el texto se acerca por debajo del escenario: el título queda hacia el 70 % de
          la pantalla y, sin esto, entre él y el primer párrafo habría un tercio de vacío. */}
      <div
        className={
          image
            ? 'relative z-10 mx-auto -mt-[calc(var(--inv-viewport,100svh)*0.28)] w-full max-w-xl px-10 sm:px-14 motion-reduce:mt-12'
            : 'relative z-10 mx-auto mt-12 w-full max-w-xl px-10 sm:px-14'
        }
      >
        {hasText(content.subtitle) && (
          <p className="mx-auto mb-10 max-w-md text-center text-[16px] leading-relaxed text-inv-ink-soft">
            {content.subtitle}
          </p>
        )}
        {/* `flex` + `gap` y no el `space-y` de `StoryProse`: el `m-0` de cada párrafo le gana y
            quedan pegados. */}
        <StoryProse body={content.body} className="flex flex-col gap-5 text-center" />
        {highlight && <StoryHighlight highlight={highlight} align="center" className="mt-12" />}
        {hasText(content.signature) && (
          <StorySignature signature={content.signature} className="mt-10 text-center" />
        )}
      </div>
    </section>
  );
}
