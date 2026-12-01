import { FilmOverlay, MARQUEE_FONT, Sprockets } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { FooterCredits, FooterLinks, FooterMonogram, FooterTopLink, type FooterVariantProps } from './footer-parts';

/**
 * `footer.reel` — el pie de `matine`: **los créditos finales**. Fondo negro con la tira de
 * película corriendo por los dos bordes, los nombres como título y la fecha y la ciudad en letra
 * de marquesina, como la última tarjeta antes de que se acabe el rollo.
 */
export function FooterReel({ content }: FooterVariantProps) {
  return (
    <footer
      data-block="footer"
      data-variant="reel"
      className="relative isolate overflow-hidden bg-[#0b0a09] py-20 text-center font-inv-body text-[#ece6d8] sm:py-24"
    >
      <FilmOverlay />
      <Sprockets className="left-0 z-10" />
      <Sprockets className="right-0 z-10" />

      <div className="relative z-30 mx-auto flex w-full max-w-xl flex-col items-center px-10">
        {hasText(content.monogram) && <FooterMonogram monogram={content.monogram} tone="inverse" />}

        <p className="mt-6 mb-0 font-inv-display text-[clamp(2.2rem,10vw,3.4rem)] leading-[1.05] font-light">
          {content.names}
        </p>

        {(hasText(content.dateLabel) || hasText(content.city)) && (
          <p className="mt-5 mb-0 text-[16px] tracking-[0.34em] uppercase opacity-80" style={{ fontFamily: MARQUEE_FONT }}>
            {content.dateLabel}
            {hasText(content.dateLabel) && hasText(content.city) && (
              <span aria-hidden="true" className="mx-3 opacity-60">
                ·
              </span>
            )}
            {content.city}
          </p>
        )}

        {hasText(content.message) && (
          <p className="mt-7 mb-0 max-w-sm text-[15px] leading-relaxed opacity-80">{content.message}</p>
        )}

        <FooterLinks links={content.links} tone="inverse" className="mt-9 justify-center" />

        {(hasText(content.credits) || content.topAction) && (
          <div className="mt-12 flex w-full flex-col items-center gap-4 border-t border-current/15 pt-7">
            {hasText(content.credits) && <FooterCredits credits={content.credits} tone="inverse" />}
            {content.topAction && (
              <FooterTopLink label={content.topAction.label} href={content.topAction.href} tone="inverse" />
            )}
          </div>
        )}
      </div>
    </footer>
  );
}
