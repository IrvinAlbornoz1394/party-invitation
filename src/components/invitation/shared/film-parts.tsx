import type { CSSProperties, ReactNode } from 'react';
import clsx from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { BlockImage as BlockImageContent } from '@/domain/invitation/blocks/shared';
import { BlockImage } from './BlockImage';
import { hasText } from './has-text';
import { ParallaxLayer } from './Parallax';

/**
 * Las piezas de `matine`, la boda contada como una **película antigua en blanco y negro**.
 *
 * La invitación alterna dos clases de sección, como un rollo de cine mudo:
 *
 * - **Escenas**: una fotografía a sangre, en blanco y negro por el tema, con grano, rayones,
 *   parpadeo y una viñeta encima (`FilmPhoto` + `FilmOverlay`). La foto tiembla en la ventanilla
 *   y de vez en cuando salta de cuadro.
 * - **Intertítulos**: el cartón negro con filete doble que interrumpía las películas mudas para
 *   decir lo que la imagen no podía (`Intertitle`). Fecha, historia, vestimenta, detalles.
 *
 * Y entre las dos, los objetos del cine: la tira con perforaciones (`Sprockets`, `FilmFrame`), el
 * boleto de papel (`Ticket`) para lo que el invitado tiene que guardar —dónde, cuándo, confirmar—
 * y el contador de proyector (`Leader`) para la fecha y la puerta.
 *
 * Los efectos viven en `globals.css` (sección «`matine`: la película antigua»), solo animan
 * `transform` y `opacity`, y con `prefers-reduced-motion` se quedan quietos o se quitan.
 */

/** La fuente de los números de proyector y los rótulos de marquesina. Se carga en `layout.tsx`. */
export const MARQUEE_FONT = "var(--font-bebas, 'Bebas Neue'), Impact, sans-serif";

/**
 * Lo que hace que una sección parezca proyectada: grano, rayones, polvo, el parpadeo del
 * obturador y la viñeta. Va **encima** de todo —en una película el grano también cae sobre los
 * rótulos— pero no recibe toques.
 *
 * `quiet` deja solo el grano y una viñeta suave: para las secciones de papel (boletos), donde un
 * rayón blanco sobre marfil no se leería como película sino como un fallo.
 */
export function FilmOverlay({ quiet = false, className }: { readonly quiet?: boolean; readonly className?: string }) {
  return (
    <div aria-hidden="true" className={clsx('inv-film pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <div className="inv-film__grain" />
      {!quiet && (
        <>
          <div className="inv-film__flicker" />
          <div className="inv-film__scratch" />
          <div className="inv-film__scratch" data-dark="" />
          <div className="inv-film__dust" />
        </>
      )}
      <div className="inv-film__vignette" data-soft={quiet ? '' : undefined} />
    </div>
  );
}

/**
 * Una fotografía a sangre proyectada: se queda un poco atrás al desplazar (el mismo parallax de
 * `mirador`), tiembla en la ventanilla y salta de cuadro cada tantos segundos. El velo va quieto
 * encima, como en `DepthPhoto`, para que su borde no asome al final del recorrido.
 *
 * `slipDelay` desfasa el salto entre secciones: si saltaran todas a la vez, se notaría el reloj.
 */
export function FilmPhoto({
  image,
  depth = 0.2,
  veil = 'deep',
  priority = false,
  sizes = '100vw',
  slipDelay = 0,
}: {
  readonly image: BlockImageContent | null;
  readonly depth?: number;
  /** `none`: sin velo, cuando la portada apaga sus efectos (`photoEffects`). */
  readonly veil?: 'soft' | 'deep' | 'none';
  readonly priority?: boolean;
  readonly sizes?: string;
  readonly slipDelay?: number;
}) {
  return (
    <>
      <ParallaxLayer depth={depth} fill className="-z-20 bg-inv-ink">
        <div
          className="inv-film-slip absolute inset-0"
          style={{ '--inv-film-slip-delay': `${-slipDelay}s` } as CSSProperties}
        >
          <div className="inv-film-weave absolute inset-0">
            {image ? (
              <BlockImage image={image} priority={priority} sizes={sizes} />
            ) : (
              /* Sin foto, una luz de proyector sobre la pantalla: la escena sigue siendo escena. */
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(70% 55% at 50% 45%, color-mix(in srgb, var(--inv-color-on-photo) 22%, transparent), transparent 70%), var(--inv-color-ink)',
                }}
              />
            )}
          </div>
        </div>
      </ParallaxLayer>
      {veil !== 'none' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            background:
              veil === 'deep'
                ? 'linear-gradient(180deg, color-mix(in srgb, var(--inv-color-overlay) 75%, transparent) 0%, var(--inv-color-overlay) 50%, color-mix(in srgb, var(--inv-color-overlay) 90%, #000) 100%)'
                : 'linear-gradient(180deg, color-mix(in srgb, var(--inv-color-overlay) 50%, transparent) 0%, transparent 38%, transparent 55%, var(--inv-veil-dense, var(--inv-color-overlay)) 100%)',
          }}
        />
      )}
    </>
  );
}

/**
 * Una tira de perforaciones, vertical u horizontal. Es una banda del color de la película con
 * los huecos recortados por máscara, así que por los huecos se ve lo que haya detrás.
 */
export function Sprockets({
  axis = 'y',
  className,
}: {
  readonly axis?: 'x' | 'y';
  readonly className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'pointer-events-none absolute',
        axis === 'y' ? 'inset-y-0 w-[14px]' : 'inset-x-0 h-[14px]',
        className,
      )}
    >
      {/* La banda es la película (negra); los huecos, el papel de la sala (claro). */}
      <div className="absolute inset-0 bg-[#0b0a09]" />
      <div className="inv-sprockets absolute inset-0 bg-inv-bg/85" data-axis={axis} />
    </div>
  );
}

/**
 * Un fotograma suelto: la foto con una banda de perforaciones arriba y abajo y el número del
 * cuadro en el borde, como en una tira de contactos. `colorize` le devuelve el color al tocarla.
 */
export function FilmFrame({
  children,
  frame,
  className,
}: {
  readonly children: ReactNode;
  /** El número de cuadro que se imprime en el borde. */
  readonly frame?: number;
  readonly className?: string;
}) {
  return (
    <figure className={twMerge('relative m-0 bg-[#0b0a09] px-2.5 py-[22px] shadow-inv-soft', className)}>
      <Sprockets axis="x" className="top-1" />
      <div className="relative h-full overflow-hidden">{children}</div>
      <Sprockets axis="x" className="bottom-1" />
      {frame !== undefined && (
        <span
          aria-hidden="true"
          className="absolute right-3 bottom-[3px] text-[9px] tracking-[0.2em] text-[#d8d2c4]/70 tabular-nums"
          style={{ fontFamily: MARQUEE_FONT }}
        >
          {String(frame).padStart(2, '0')}A
        </span>
      )}
    </figure>
  );
}

/**
 * El intertítulo: el cartón negro del cine mudo, con filete doble y esquinas recortadas en
 * escuadra. Es la caja de las secciones de texto, y su letra va clara.
 */
export function Intertitle({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div className={clsx('inv-on-photo relative text-inv-on-photo', className)}>
      {/* El filete exterior y el interior, con las esquinas recortadas. */}
      <span aria-hidden="true" className="absolute inset-0 border border-current opacity-55" />
      <span aria-hidden="true" className="absolute inset-[7px] border border-current opacity-30" />
      {(['top-0 left-0', 'top-0 right-0 rotate-90', 'bottom-0 right-0 rotate-180', 'bottom-0 left-0 -rotate-90'] as const).map(
        (corner) => (
          <svg
            key={corner}
            aria-hidden="true"
            viewBox="0 0 28 28"
            className={clsx('absolute size-7 opacity-70', corner)}
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          >
            <path d="M0 14 H8 A6 6 0 0 0 14 8 V0" />
            <path d="M4 22 H10 A12 12 0 0 0 22 10 V4" opacity="0.6" />
            <circle cx="14" cy="14" r="1.6" fill="currentColor" stroke="none" />
          </svg>
        ),
      )}
      <div className="relative px-7 py-12 sm:px-12 sm:py-14">{children}</div>
    </div>
  );
}

/**
 * El encabezado de cada sección: rótulo espaciado entre dos rombos, título en la garalde del
 * tema y subtítulo. `tone="photo"` lo pone en claro, para escenas e intertítulos.
 */
export function ReelHeading({
  eyebrow,
  title,
  subtitle,
  tone = 'paper',
  className,
}: {
  readonly eyebrow?: string | null;
  readonly title?: string | null;
  readonly subtitle?: string | null;
  readonly tone?: 'paper' | 'photo';
  readonly className?: string;
}) {
  const onPhoto = tone === 'photo';
  return (
    <header className={clsx('text-center', className)}>
      {hasText(eyebrow) && (
        <p
          className={clsx(
            'm-0 flex items-center justify-center gap-3 text-[11px] tracking-[0.38em] uppercase',
            onPhoto ? 'text-inv-on-photo/80' : 'text-inv-accent',
          )}
        >
          <span aria-hidden="true" className="size-1.5 rotate-45 bg-current opacity-70" />
          {eyebrow}
          <span aria-hidden="true" className="size-1.5 rotate-45 bg-current opacity-70" />
        </p>
      )}
      {hasText(title) && (
        <h2
          className={clsx(
            'mx-auto mt-4 mb-0 max-w-[18ch] font-inv-display text-[clamp(2.4rem,9.5vw,4.4rem)] leading-[1.02] font-light',
            onPhoto ? 'text-inv-on-photo' : 'text-inv-ink',
          )}
        >
          {title}
        </h2>
      )}
      {hasText(subtitle) && (
        <p
          className={clsx(
            'mx-auto mt-5 mb-0 max-w-md text-[16px] leading-relaxed',
            onPhoto ? 'text-inv-on-photo/85' : 'text-inv-ink-soft',
          )}
        >
          {subtitle}
        </p>
      )}
    </header>
  );
}

/**
 * El boleto de cine: papel del tema con dos muescas a los lados y una línea troquelada que separa
 * el talón. Es la caja de lo que el invitado tiene que guardar —sede, confirmación, regalos—.
 *
 * `stub` es el texto del talón, en vertical y en letra de marquesina («Admisión», «Escena 1»).
 */
export function Ticket({
  children,
  stub,
  className,
}: {
  readonly children: ReactNode;
  readonly stub?: string | null;
  readonly className?: string;
}) {
  const notch = 'radial-gradient(circle 11px at 0 50%, #0000 98%, #000) left / 51% 100% no-repeat, radial-gradient(circle 11px at 100% 50%, #0000 98%, #000) right / 51% 100% no-repeat';
  return (
    /* La sombra va en un envoltorio con `drop-shadow`: dentro, la máscara de las muescas la
       recortaría junto con el papel. */
    <div className={clsx('drop-shadow-[0_18px_30px_rgb(0_0_0/0.35)]', className)}>
    <div
      className="inv-on-surface relative flex h-full bg-inv-surface text-inv-ink"
      style={{ WebkitMask: notch, mask: notch }}
    >
      {hasText(stub) && (
        <div className="relative flex w-12 shrink-0 items-center justify-center border-r border-dashed border-inv-ink/35 sm:w-14">
          <span
            className="block -rotate-90 text-[15px] tracking-[0.32em] whitespace-nowrap text-inv-ink-soft uppercase"
            style={{ fontFamily: MARQUEE_FONT }}
          >
            {stub}
          </span>
        </div>
      )}
      <div className="min-w-0 flex-1 px-7 py-9 sm:px-9">{children}</div>
    </div>
    </div>
  );
}

/**
 * El contador de proyector: el círculo con la cruz, los dos anillos y la aguja que barre una
 * vuelta por segundo. En el centro va lo que se cuente —el día del mes, un 3—.
 */
export function Leader({
  children,
  className,
  animate = true,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly animate?: boolean;
}) {
  return (
    <div className={clsx('relative grid aspect-square place-items-center', className)}>
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-full">
        {animate && <div className="inv-leader__sweep absolute inset-0" />}
        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-current opacity-35" />
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-current opacity-35" />
        {animate && (
          <span className="inv-leader__hand absolute inset-0">
            <span className="absolute top-0 left-1/2 h-1/2 w-px -translate-x-1/2 bg-current opacity-70" />
          </span>
        )}
      </div>
      <span aria-hidden="true" className="absolute inset-0 rounded-full border border-current opacity-60" />
      <span aria-hidden="true" className="absolute inset-[9%] rounded-full border border-current opacity-40" />
      <div className="relative">{children}</div>
    </div>
  );
}

/**
 * La marquesina: dos líneas de letra grande y fina que cruzan la pantalla en sentidos opuestos,
 * la de abajo más despacio. Es decoración —el texto ya está escrito en la sección—, así que no se
 * lee en voz alta.
 *
 * Cada línea repite su texto hasta llenar de sobra un ancho de escritorio, y la pista lo lleva dos
 * veces para que la vuelta empalme sin salto (ver `.inv-marquee__track` en `globals.css`).
 */
export function FilmMarquee({
  top,
  bottom,
  className,
}: {
  readonly top: string;
  readonly bottom: string;
  readonly className?: string;
}) {
  return (
    <div aria-hidden="true" className={clsx('pointer-events-none overflow-hidden select-none', className)}>
      <MarqueeLine text={top} direction="left" seconds={38} />
      <MarqueeLine text={bottom} direction="right" seconds={56} />
    </div>
  );
}

function MarqueeLine({
  text,
  direction,
  seconds,
}: {
  readonly text: string;
  readonly direction: 'left' | 'right';
  readonly seconds: number;
}) {
  /* Cuatro repeticiones por copia: con un nombre corto, dos no llenaban una pantalla ancha. */
  const run = Array.from({ length: 4 }, () => `${text} · `).join('');
  return (
    <div
      className="inv-marquee__track font-inv-display text-[clamp(3.6rem,17vw,8.5rem)] leading-[1.05] font-light whitespace-nowrap"
      data-direction={direction}
      style={{ '--inv-marquee-duration': `${seconds}s` } as CSSProperties}
    >
      <span className="pr-[0.25em]">{run}</span>
      <span className="pr-[0.25em]">{run}</span>
    </div>
  );
}
