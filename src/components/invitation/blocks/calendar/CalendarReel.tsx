import { eventDateParts } from '@/domain/invitation/event-date';
import { Countdown } from '../../shared/Countdown';
import { FilmOverlay, Intertitle, Leader, MARQUEE_FONT, ReelHeading } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { Reveal } from '../../shared/Reveal';
import type { CalendarVariantProps } from './calendar-variant';

/**
 * `calendar.reel` — la fecha de `matine`, en un intertítulo: el cartón negro del cine mudo y, en
 * el centro, el **contador de proyector** con el día del mes donde iría el 3, 2, 1. La aguja barre
 * una vuelta por segundo: es la cuenta regresiva de la plantilla hecha objeto, y debajo va la de
 * verdad, en números.
 */
export function CalendarReel({ content }: CalendarVariantProps) {
  const parts = eventDateParts(content.startsAt);

  return (
    <section
      data-block="calendar"
      data-variant="reel"
      className="relative isolate overflow-hidden bg-inv-ink py-[var(--inv-space-block)] font-inv-body"
    >
      <FilmOverlay />

      <div className="relative z-10 mx-auto w-full max-w-xl px-5 sm:px-8">
        <Reveal>
          <Intertitle className="text-center">
            <ReelHeading eyebrow={content.eyebrow} title={content.title} tone="photo" />

            {parts ? (
              <>
                <Leader className="mx-auto mt-10 w-[min(62vw,15rem)]">
                  <span
                    aria-hidden="true"
                    className="block text-[clamp(5rem,26vw,8rem)] leading-none"
                    style={{ fontFamily: MARQUEE_FONT }}
                  >
                    {parts.day}
                  </span>
                </Leader>
                <p className="mt-8 mb-0 text-[12px] tracking-[0.4em] uppercase opacity-80">{parts.weekday}</p>
                <p className="mt-2 mb-0 font-inv-display text-[clamp(1.8rem,7vw,2.5rem)] leading-tight font-light">
                  {parts.day} de {parts.month} de {parts.year}
                </p>
                <span className="sr-only">{content.dateLabel}</span>
              </>
            ) : (
              <p className="mt-8 mb-0 font-inv-display text-[clamp(1.8rem,7vw,2.5rem)] leading-tight font-light">
                {content.dateLabel}
              </p>
            )}

            {hasText(content.timeLabel) && (
              <p className="mt-3 mb-0 text-[13px] tracking-[0.3em] uppercase tabular-nums opacity-85">
                {content.timeLabel}
              </p>
            )}

            <Countdown startsAt={content.startsAt} variant="rule" tone="onImage" className="mt-10" />

            {hasText(content.note) && (
              <p className="mx-auto mt-9 mb-0 max-w-sm text-[15px] leading-relaxed opacity-85">{content.note}</p>
            )}
          </Intertitle>
        </Reveal>
      </div>
    </section>
  );
}
