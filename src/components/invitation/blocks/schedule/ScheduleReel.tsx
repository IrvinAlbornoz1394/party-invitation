import { BlockNote } from '../../shared/BlockNote';
import { FilmOverlay, MARQUEE_FONT, ReelHeading, Sprockets } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { Reveal } from '../../shared/Reveal';
import { staggerDelay } from '../../shared/stagger';
import type { ScheduleVariantProps } from './schedule-variant';

/**
 * `schedule.reel` — el itinerario de `matine`, como **la cartelera del día**: sobre papel, una
 * tira de película vertical hace de línea de tiempo y cada momento es un rollo —«Rollo 1»,
 * «Rollo 2»— con la hora en letra de marquesina.
 *
 * La tira va siempre a la izquierda, también en pantallas anchas: una cartelera se lee de arriba
 * abajo, y partir los momentos en dos columnas la convertía en un calendario.
 */
export function ScheduleReel({ content }: ScheduleVariantProps) {
  return (
    <section
      data-block="schedule"
      data-variant="reel"
      className="relative isolate overflow-hidden bg-inv-bg py-[var(--inv-space-block)] font-inv-body text-inv-ink"
    >
      <FilmOverlay quiet />

      <div className="relative z-10 mx-auto w-full max-w-2xl px-6 sm:px-10">
        <Reveal>
          <ReelHeading eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} />
        </Reveal>

        <ol className="relative m-0 mt-16 list-none p-0 pl-12 sm:pl-16">
          <Sprockets className="left-0 sm:left-1" />

          {content.items.map((item, index) => (
            // El índice como clave es correcto: los momentos se pintan una vez desde contenido guardado.
            <li key={index} className="relative pb-14 last:pb-0">
              <Reveal delay={staggerDelay(index, 0.06)}>
                {/* El cuadro: un filete que une el momento con la tira. */}
                <span aria-hidden="true" className="absolute top-[1.1rem] -left-8 h-px w-6 bg-inv-ink/40 sm:-left-11 sm:w-8" />
                <p className="m-0 text-[11px] tracking-[0.38em] text-inv-accent uppercase">Rollo {index + 1}</p>
                <p
                  className="mt-1 mb-0 text-[clamp(2.4rem,10vw,3.4rem)] leading-none tabular-nums text-inv-ink"
                  style={{ fontFamily: MARQUEE_FONT }}
                >
                  {item.timeLabel}
                </p>
                <h3 className="mt-2 mb-0 font-inv-display text-[1.6rem] leading-snug font-normal text-inv-ink">
                  {item.title}
                </h3>
                {hasText(item.description) && (
                  <p className="mt-2 mb-0 max-w-md text-[15.5px] leading-relaxed text-inv-ink-soft">
                    {item.description}
                  </p>
                )}
              </Reveal>
            </li>
          ))}
        </ol>

        {hasText(content.note) && <BlockNote note={content.note} className="mx-auto mt-14 max-w-sm text-center" />}
      </div>
    </section>
  );
}
