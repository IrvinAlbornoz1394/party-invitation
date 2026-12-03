/**
 * Cómo se arma cada escena del álbum: qué fotos entran, dónde se acomodan y de qué manera llegan.
 *
 * Es aritmética pura, aparte del componente: dada la escena, las fotos y el tamaño de pantalla
 * devuelve siempre lo mismo (el azar va sembrado con el número de escena), así que una escena
 * se puede volver a calcular al girar el teléfono sin que cambie de carácter.
 *
 * ## Los huecos
 *
 * Cada escena es un collage sobre una «mesa» más grande que la pantalla (1.4 veces), vista en
 * perspectiva: las fotos de los bordes quedan cortadas, como en el video, y eso es lo que hace que
 * parezca un montón de fotos y no una cuadrícula. Los huecos están escritos a mano —uno para
 * pantallas apaisadas y otro para el teléfono en vertical—, ordenados por importancia: los dos
 * primeros son las fotos grandes del centro.
 */

export interface AlbumPhoto {
  readonly id: string;
  readonly by: string | null;
  readonly thumb: string;
  readonly full: string;
}

interface Slot {
  /** Centro, en fracción de la mesa (0–1). */
  readonly x: number;
  readonly y: number;
  /** Ancho, en fracción del ancho de la mesa. */
  readonly w: number;
  /** Proporción ancho / alto. */
  readonly ar: number;
  /** Giro en grados. */
  readonly r: number;
  /** Altura sobre la mesa, en px: las de encima tapan a las de abajo. */
  readonly z: number;
}

const WIDE: readonly Slot[] = [
  { x: 0.41, y: 0.53, w: 0.165, ar: 0.78, r: -2, z: 70 },
  { x: 0.61, y: 0.6, w: 0.19, ar: 1.08, r: 1.5, z: 95 },
  { x: 0.24, y: 0.27, w: 0.18, ar: 1.38, r: -3, z: 25 },
  { x: 0.46, y: 0.2, w: 0.11, ar: 0.8, r: 2, z: 12 },
  { x: 0.63, y: 0.24, w: 0.125, ar: 1.12, r: -1, z: 34 },
  { x: 0.8, y: 0.33, w: 0.12, ar: 0.76, r: 3, z: 18 },
  { x: 0.22, y: 0.58, w: 0.125, ar: 0.8, r: 2.5, z: 44 },
  { x: 0.28, y: 0.82, w: 0.155, ar: 1.32, r: -2, z: 55 },
  { x: 0.8, y: 0.71, w: 0.125, ar: 0.8, r: -3, z: 38 },
  { x: 0.5, y: 0.86, w: 0.14, ar: 1.3, r: 2, z: 28 },
  { x: 0.53, y: 0.39, w: 0.105, ar: 1.25, r: -1.5, z: 48 },
  { x: 0.08, y: 0.42, w: 0.12, ar: 0.8, r: 4, z: 6 },
  { x: 0.94, y: 0.56, w: 0.11, ar: 0.8, r: -4, z: 6 },
];

const TALL: readonly Slot[] = [
  { x: 0.38, y: 0.41, w: 0.4, ar: 0.78, r: -2, z: 70 },
  { x: 0.65, y: 0.62, w: 0.41, ar: 1, r: 2, z: 95 },
  { x: 0.3, y: 0.18, w: 0.34, ar: 1.3, r: -3, z: 25 },
  { x: 0.74, y: 0.24, w: 0.3, ar: 0.8, r: 3, z: 30 },
  { x: 0.24, y: 0.72, w: 0.31, ar: 0.8, r: 2.5, z: 45 },
  { x: 0.55, y: 0.87, w: 0.36, ar: 1.3, r: -2, z: 55 },
  { x: 0.86, y: 0.45, w: 0.26, ar: 0.8, r: -3, z: 15 },
  { x: 0.11, y: 0.46, w: 0.23, ar: 0.8, r: 4, z: 8 },
  { x: 0.52, y: 0.06, w: 0.26, ar: 1.2, r: 2, z: 5 },
  { x: 0.88, y: 0.8, w: 0.24, ar: 0.8, r: 3, z: 10 },
];

/** Las palabras que flotan sobre las fotos. Tres por escena, rotando. */
const WORDS = [
  'Recuerdos',
  'Familia',
  'Amor',
  'Juntos',
  'Inolvidable',
  'Alegría',
  'Celebrar',
  'Amistad',
  'Momentos',
  'Felicidad',
] as const;

export type Entrance = 'unroll' | 'fly' | 'drop';
export type UnrollFrom = 'left' | 'right' | 'top' | 'bottom';

export interface PlacedPrint {
  readonly key: string;
  readonly photoIndex: number;
  readonly photo: AlbumPhoto;
  /** La imagen que conviene para su tamaño: la miniatura alcanza para las pequeñas. */
  readonly src: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly rotation: number;
  readonly z: number;
  readonly entrance: Entrance;
  readonly from: UnrollFrom;
  /** En qué orden entra (0 = la primera). */
  readonly order: number;
}

export interface PlacedWord {
  readonly key: string;
  readonly text: string;
  readonly left: number;
  readonly top: number;
  readonly size: number;
  readonly rotation: number;
}

export interface Scene {
  readonly plane: { readonly width: number; readonly height: number; readonly left: number; readonly top: number };
  /** El ángulo de la cámara sobre la mesa en esta escena. */
  readonly tilt: { readonly rx: number; readonly rz: number };
  /** Hacia dónde se desliza la cámara mientras se mira. */
  readonly drift: { readonly x: number; readonly y: number };
  readonly prints: readonly PlacedPrint[];
  readonly words: readonly PlacedWord[];
}

export interface Viewport {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
}

/** Cuántas fotos entran por escena con esta pantalla. */
export function sceneSize(viewport: Viewport, photoCount: number): number {
  return Math.min(slotsFor(viewport).length, photoCount);
}

export function planScene(scene: number, photos: readonly AlbumPhoto[], viewport: Viewport): Scene {
  const random = seeded(scene * 7919 + 17);
  const slots = slotsFor(viewport);
  const count = Math.min(slots.length, photos.length);
  const start = (scene * count) % Math.max(1, photos.length);

  const plane = {
    width: viewport.width * 1.4,
    height: viewport.height * 1.4,
    left: viewport.width * -0.2,
    top: viewport.height * -0.2,
  };

  /* La grande del centro entra primero y abre la escena desenrollándose; la otra grande, hacia el
     final, que es cuando el collage se completa. El resto, en un orden que cambia cada escena. */
  const middle = shuffle(
    Array.from({ length: Math.max(0, count - 2) }, (_, index) => index + 2),
    random,
  );
  const sequence = count >= 2 ? [0, ...middle.slice(0, Math.ceil(middle.length * 0.6)), 1, ...middle.slice(Math.ceil(middle.length * 0.6))] : [0];
  const orderOf = new Map(sequence.map((slotIndex, order) => [slotIndex, order]));

  const prints: PlacedPrint[] = [];

  for (let index = 0; index < count; index += 1) {
    const slot = slots[index];
    const photoIndex = (start + index) % photos.length;
    const photo = photos[photoIndex];
    const width = slot.w * plane.width;
    const height = width / slot.ar;
    const roll = random();
    const entrance: Entrance = index === 0 ? 'unroll' : roll < 0.42 ? 'unroll' : roll < 0.78 ? 'fly' : 'drop';
    const from = (['left', 'right', 'top', 'bottom'] as const)[Math.floor(random() * 4)];

    prints.push({
      key: `${scene}-${index}`,
      photoIndex,
      photo,
      src: width * viewport.dpr > 560 ? photo.full : photo.thumb,
      left: slot.x * plane.width - width / 2,
      top: slot.y * plane.height - height / 2,
      width,
      height,
      rotation: slot.r + (random() - 0.5) * 2,
      z: slot.z,
      entrance,
      from,
      order: orderOf.get(index) ?? index,
    });
  }

  /* Las palabras van encima de fotos al azar, un poco desplazadas, como rótulos sueltos. */
  const words: PlacedWord[] = [];
  const wordCount = Math.min(3, prints.length);
  for (let index = 0; index < wordCount; index += 1) {
    const print = prints[Math.floor(random() * prints.length)];
    const base = Math.min(viewport.width, viewport.height);

    words.push({
      key: `${scene}-w${index}`,
      text: WORDS[(scene * 3 + index) % WORDS.length],
      left: print.left + print.width * (0.15 + random() * 0.5),
      top: print.top + print.height * (0.2 + random() * 0.6),
      size: base * (0.022 + random() * 0.018),
      rotation: print.rotation,
    });
  }

  const side = scene % 2 === 0 ? -1 : 1;

  return {
    plane,
    tilt: { rx: 9 + random() * 6, rz: side * (3 + random() * 4) },
    drift: { x: (random() - 0.5) * viewport.width * 0.08, y: (random() - 0.5) * viewport.height * 0.06 },
    prints,
    words,
  };
}

function slotsFor(viewport: Viewport): readonly Slot[] {
  return viewport.width / viewport.height < 0.9 ? TALL : WIDE;
}

/** Un generador con semilla (LCG): la misma escena da siempre el mismo collage. */
function seeded(seed: number): () => number {
  let state = seed >>> 0 || 1;

  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}
