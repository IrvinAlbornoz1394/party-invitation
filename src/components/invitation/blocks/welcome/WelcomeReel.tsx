import { BlockImage } from '../../shared/BlockImage';
import { photoWash } from '../../shared/photo-veil-style';
import { FilmOverlay, Intertitle, Leader, MARQUEE_FONT } from '../../shared/film-parts';
import { hasText } from '../../shared/has-text';
import { WelcomeOpenButton, WelcomeShell, type WelcomeVariantProps } from './welcome-parts';
import { couple } from './welcome-name';

/**
 * `welcome.reel` — la puerta de `matine`: el cartel de la función y, al pulsar, el contador de
 * proyector.
 *
 * ## Antes de entrar: un intertítulo
 *
 * La pantalla en negro con grano y, en el centro, el cartón del cine mudo con los nombres como
 * créditos de apertura —«presentan», los dos nombres, la fecha del estreno— y el botón para
 * empezar la función. Si hay foto va detrás, muy oscura: es la sala antes de apagar las luces.
 *
 * ## Al pulsar: 3, 2, 1
 *
 * El cartel se apaga y aparece el contador de proyector —la cruz, los anillos, la aguja que
 * barre una vuelta por número— contando del 3 al 1. Un destello blanco y se abre la invitación.
 * Son tres segundos y es lo que la hace una película y no una página; quien tiene activado
 * «reducir movimiento» se salta la cuenta y la puerta se desvanece como las demás.
 *
 * Toda la coreografía es CSS sobre `data-state="leaving"` (ver `globals.css`, «La puerta de
 * `matine`»). El cascarón la espera con `inv-gate-hold`, y `leaveTimeoutMs` queda por encima por
 * si una animación no llegara a terminar.
 */
export function WelcomeReel({ content }: WelcomeVariantProps) {
  const pair = couple(content.celebrantName);

  return (
    <WelcomeShell
      variant="reel"
      label={`Bienvenida a la invitación de ${content.celebrantName}`}
      leaveTimeoutMs={3800}
      className="bg-inv-ink text-inv-on-photo"
      contentClassName="items-center justify-center px-6 py-12 text-center"
      backdrop={
        <div className="inv-reel-stage absolute inset-0 -z-10">
          {content.image && (
            <div aria-hidden="true" className="absolute inset-0">
              <BlockImage image={content.image} priority />
              {/* La sala a oscuras encima de la foto. */}
              <div
                className="absolute inset-0"
                style={{ background: photoWash(content, { color: 'var(--inv-color-ink)', strength: 70 }) }}
              />
            </div>
          )}
          <FilmOverlay />

          {/* El contador: oculto hasta que se pulsa. Tres números apilados, uno por segundo. */}
          <div aria-hidden="true" className="inv-reel-leader absolute inset-0 grid place-items-center bg-[#0b0a09] text-[#ece6d8]">
            <Leader className="w-[min(78vw,26rem)]">
              <span
                className="inv-reel-count relative grid place-items-center text-[clamp(7rem,40vw,13rem)] leading-none"
                style={{ fontFamily: MARQUEE_FONT }}
              >
                <span className="col-start-1 row-start-1">3</span>
                <span className="col-start-1 row-start-1">2</span>
                <span className="col-start-1 row-start-1">1</span>
              </span>
            </Leader>
            <FilmOverlay />
          </div>

          <div aria-hidden="true" className="inv-reel-flash absolute inset-0 bg-[#fffdf6]" />
        </div>
      }
    >
      <Intertitle className="w-full max-w-sm">
        {hasText(content.eventTypeLabel) && (
          <p className="m-0 text-[11px] tracking-[0.42em] uppercase opacity-80">{content.eventTypeLabel}</p>
        )}

        <h2 className="mt-6 mb-0 font-inv-display text-[clamp(2.6rem,13vw,3.9rem)] leading-[0.98] font-light">
          {pair ? (
            <>
              <span className="block">{pair[0]}</span>
              <span className="my-2 block font-inv-script text-[0.62em] text-inv-on-photo/85">&amp;</span>
              <span className="block">{pair[1]}</span>
            </>
          ) : (
            content.celebrantName
          )}
        </h2>

        {hasText(content.celebrantLastName) && (
          <p className="mt-4 mb-0 text-[11px] tracking-[0.34em] uppercase opacity-80">{content.celebrantLastName}</p>
        )}

        {hasText(content.dateLabel) && (
          <p className="mt-7 mb-0 flex items-center justify-center gap-3 text-[12px] tracking-[0.28em] uppercase">
            <span aria-hidden="true" className="h-px w-6 bg-current opacity-50" />
            {content.dateLabel}
            <span aria-hidden="true" className="h-px w-6 bg-current opacity-50" />
          </p>
        )}

        {hasText(content.note) && (
          <p className="mx-auto mt-5 mb-0 max-w-[24ch] font-inv-display text-[1.15rem] leading-snug italic opacity-90">
            {content.note}
          </p>
        )}
      </Intertitle>

      <WelcomeOpenButton label={content.openLabel} tone="onImage" className="mt-10" />
    </WelcomeShell>
  );
}
