'use client';

import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Camera, Heart, Images, Wine } from 'lucide-react';
import type { AlbumPhase } from '@/domain/invitation/blocks/album';
import { ActionLink } from '../../shared/ActionLink';
import { BlockSection } from '../../shared/BlockSection';
import { hasText } from '../../shared/has-text';
import { PolaroidFrame } from '../../shared/PolaroidFrame';
import { Reveal } from '../../shared/Reveal';
import type { AlbumVariantProps } from './album-variant';

/**
 * `album.polaroids` — el anuncio del álbum de los invitados: tres instantáneas que caen sobre la
 * sección una tras otra, como fotos que alguien suelta en la mesa —un código QR, una cámara, unas
 * copas brindando—, con su pie escrito a mano, y debajo el título y el mensaje.
 *
 * Es la misma idea que el álbum compartido (las fotos que entran volando), en pequeño: lo que el
 * invitado ve aquí es lo que se va a armar con sus fotos. No lleva fotos reales porque antes de la
 * fiesta no las hay; las ilustraciones toman el color del tema, así que sirve a todas las
 * plantillas sin desentonar.
 *
 * Después de la fiesta cambia de voz (`phase`): agradece las fotos y, si el anfitrión lo decidió,
 * lleva el botón al álbum ya abierto. Ver `domain/invitation/blocks/album.ts`.
 */
export function AlbumPolaroids({ content }: AlbumVariantProps) {
  const copy = copyFor(content.phase, content);

  return (
    <BlockSection block="album" variant="polaroids" className="relative isolate bg-inv-surface">
      <div className="mx-auto flex max-w-3xl flex-col items-center px-5 text-center">
        <PolaroidPile ready={content.phase !== 'before'} />

        <Reveal className="mt-10 flex flex-col items-center">
          {hasText(copy.eyebrow) && (
            <p className="m-0 text-[12px] font-semibold tracking-[0.24em] text-inv-primary uppercase">{copy.eyebrow}</p>
          )}
          <h2 className="mt-3 mb-0 max-w-xl font-inv-display text-[clamp(1.9rem,7.5vw,2.9rem)] leading-[1.12] font-normal text-balance text-inv-ink">
            {copy.title}
          </h2>
          {hasText(copy.message) && (
            <p className="mx-auto mt-5 mb-0 max-w-md text-[15.5px] leading-[1.75] text-pretty text-inv-ink-soft">
              {copy.message}
            </p>
          )}

          {content.phase === 'before' && (
            <ul className="m-0 mt-8 flex list-none flex-wrap justify-center gap-x-6 gap-y-3 p-0 text-[13px] text-inv-ink">
              <Step icon={<Camera size={16} />} text="Toma tus fotos" />
              <Step icon={<QrMark className="h-4 w-4" />} text="Escanea el QR de tu mesa" />
              <Step icon={<Heart size={16} />} text="Súbelas en segundos" />
            </ul>
          )}

          {content.phase === 'ready' && content.albumUrl && (
            <ActionLink label="Ver el álbum" href={content.albumUrl} tone="onSurface" className="mt-8" />
          )}
        </Reveal>
      </div>
    </BlockSection>
  );
}

function copyFor(phase: AlbumPhase, content: AlbumVariantProps['content']) {
  if (phase === 'ready') {
    return {
      eyebrow: content.eyebrow,
      title: '¡El álbum ya está listo!',
      message: 'Gracias por cada foto que compartiste. Aquí están todas juntas: la fiesta vista con los ojos de todos.',
    };
  }
  if (phase === 'after') {
    return {
      eyebrow: content.eyebrow,
      title: 'Gracias por compartir tus fotos',
      message: content.opensOnLabel
        ? `Estamos reuniendo las fotos de todos. El álbum se abre el ${content.opensOnLabel}.`
        : 'Estamos reuniendo las fotos de todos para armar el álbum.',
    };
  }
  return { eyebrow: content.eyebrow, title: content.title, message: content.message };
}

function Step({ icon, text }: { readonly icon: ReactNode; readonly text: string }) {
  return (
    <li className="inline-flex items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-full bg-inv-primary/12 text-inv-primary" aria-hidden="true">
        {icon}
      </span>
      {text}
    </li>
  );
}

/** Dónde cae cada instantánea: su lugar (en % del ancho del montón), su giro y desde qué lado llega. */
const PILE = [
  { left: '20%', rotate: -9, fromX: -90, caption: 'tu mesa', art: 'qr' },
  { left: '50%', rotate: 3, fromX: 0, caption: 'el brindis', art: 'cheers' },
  { left: '80%', rotate: 10, fromX: 90, caption: 'la pista', art: 'camera' },
] as const;

/**
 * Las tres instantáneas. Caen al entrar en pantalla, una tras otra y con un rebote corto, y ya
 * en su sitio se mecen apenas. Con «reducir movimiento» se quedan quietas en su lugar.
 */
function PolaroidPile({ ready }: { readonly ready: boolean }) {
  const reduced = useReducedMotion();

  /*
   * Se vigila el montón y no cada instantánea: cada una arranca 260 px más arriba, fuera de la
   * pantalla, y si se vigilara a sí misma nunca «entraría» y se quedaría invisible. El montón no se
   * mueve, y al entrar reparte la orden a las tres (`variants`).
   */
  return (
    <motion.div
      className="relative h-[200px] w-full max-w-[420px] sm:h-[240px]"
      aria-hidden="true"
      initial={reduced ? false : 'away'}
      whileInView="landed"
      viewport={{ once: true, amount: 0.5 }}
    >
      {PILE.map((item, index) => (
        <div
          key={item.caption}
          className="absolute top-1/2 w-[clamp(112px,31vw,148px)] -translate-x-1/2 -translate-y-1/2"
          style={{ left: item.left, zIndex: index === 1 ? 3 : 1 }}
        >
          <motion.div
            variants={{
              away: { opacity: 0, y: -260, x: item.fromX, rotate: item.rotate * 3 },
              landed: {
                opacity: 1,
                y: 0,
                x: 0,
                rotate: item.rotate,
                transition: { type: 'spring', stiffness: 110, damping: 12, mass: 0.9, delay: 0.1 + index * 0.22 },
              },
            }}
          >
            <motion.div
              animate={reduced ? undefined : { rotate: [0, index % 2 ? 1.6 : -1.6, 0] }}
              transition={{ duration: 5 + index, repeat: Infinity, ease: 'easeInOut', delay: 1.6 + index * 0.4 }}
            >
              <PolaroidFrame caption={item.caption} className="pb-9 sm:pb-10" photoClassName="aspect-[4/5]">
                <PolaroidArt art={ready && item.art === 'qr' ? 'album' : item.art} />
              </PolaroidFrame>
            </motion.div>
          </motion.div>
        </div>
      ))}
    </motion.div>
  );
}

function PolaroidArt({ art }: { readonly art: 'qr' | 'cheers' | 'camera' | 'album' }) {
  return (
    <span className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_30%_20%,color-mix(in_oklab,var(--inv-color-primary)_22%,transparent),transparent_65%),color-mix(in_oklab,var(--inv-color-primary)_9%,white)] text-inv-primary">
      {art === 'qr' && <QrMark className="h-[58%] w-[58%]" />}
      {art === 'cheers' && <Wine className="h-[46%] w-[46%]" strokeWidth={1.3} />}
      {art === 'camera' && <Camera className="h-[46%] w-[46%]" strokeWidth={1.3} />}
      {art === 'album' && <Images className="h-[46%] w-[46%]" strokeWidth={1.3} />}
    </span>
  );
}

/**
 * Un QR dibujado: los tres ojos de las esquinas y un patrón fijo de módulos. No es un código que
 * se pueda escanear —no debe serlo: el de verdad está en la mesa—, solo se reconoce como uno.
 */
function QrMark({ className }: { readonly className?: string }) {
  /* Fuera de los tres ojos: arriba a la izquierda, arriba a la derecha y abajo a la izquierda. */
  const modules = [
    [6, 1], [7, 3], [6, 5], [1, 6], [3, 7], [5, 6], [7, 7], [9, 7], [11, 6], [13, 7], [6, 9], [8, 10],
    [7, 12], [6, 13], [9, 9], [11, 10], [13, 9], [10, 12], [12, 12], [9, 13], [13, 13], [11, 8], [8, 6],
  ];
  const eye = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x + 0.5} y={y + 0.5} width="4" height="4" rx="0.9" fill="none" stroke="currentColor" strokeWidth="1" />
      <rect x={x + 1.75} y={y + 1.75} width="1.5" height="1.5" rx="0.3" />
    </g>
  );
  return (
    <svg viewBox="0 0 15 15" className={className} fill="currentColor" aria-hidden="true">
      {eye(0, 0)}
      {eye(10, 0)}
      {eye(0, 10)}
      {modules.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1.2" height="1.2" rx="0.25" />
      ))}
    </svg>
  );
}
