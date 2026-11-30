import { z } from 'zod';
import type { Palette, PaletteColors } from './palettes';

/**
 * La paleta **personalizada** de un evento: los colores que pidió el cliente y que no están en el
 * banco.
 *
 * ## Por qué no es una paleta más del banco
 *
 * El banco (`palettes.ts`) es catálogo: lo ve todo el que entra a la demo y vale para cualquier
 * evento. Un «quiero exactamente este verde de mis servilletas» es de **un** evento y de nadie más,
 * así que se guarda en la fila del evento (`events.custom_colors`) y no se publica en ningún lado.
 *
 * ## Por qué se piden cuatro colores y no nueve
 *
 * Una paleta del banco declara nueve papeles (`PaletteColors`) porque cada una está diseñada a
 * mano. A quien captura un evento le basta con los cuatro que se notan —el papel, la tinta, el
 * color principal y el de adorno—; los otros cinco (superficie, tinta suave, filetes, texto sobre
 * el principal y el velo de las fotos) se **derivan** de esos cuatro con las mismas proporciones
 * que usan las paletas del banco. Además, al guardarse solo los cuatro, una mejora en la
 * derivación llega sola a todos los eventos que ya existen.
 *
 * Al pintar pasa por `parseInvitationTheme` como cualquier paleta, así que si la combinación deja
 * un botón ilegible, el contraste se repara solo.
 */

/** Lo que se guarda: solo los cuatro colores que se eligen. */
export interface CustomPaletteBasics {
  readonly background: string;
  readonly ink: string;
  readonly primary: string;
  readonly accent: string;
}

/** El valor del selector de paleta que significa «la personalizada». No es una clave del banco. */
export const CUSTOM_PALETTE_KEY = 'personalizada';

const HEX6 = /^#[0-9a-f]{6}$/i;

const hexColor = z
  .string()
  .trim()
  .regex(HEX6, 'Usa un color en formato #rrggbb.')
  .transform((value) => value.toLowerCase());

export const customPaletteBasicsSchema = z.object({
  background: hexColor,
  ink: hexColor,
  primary: hexColor,
  accent: hexColor,
});

/**
 * El campo del formulario: llega como JSON en un `<input type="hidden">`. Vacío = sin paleta
 * personalizada (`null`).
 */
export const customColorsFieldSchema = z
  .string()
  .trim()
  .default('')
  .transform((value, ctx): CustomPaletteBasics | null => {
    if (!value) return null;

    let json: unknown;
    try {
      json = JSON.parse(value);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Los colores personalizados no se pudieron leer.' });
      return z.NEVER;
    }

    const parsed = customPaletteBasicsSchema.safeParse(json);
    if (!parsed.success) {
      ctx.addIssue({ code: 'custom', message: 'Revisa los colores personalizados: cada uno es un #rrggbb.' });
      return z.NEVER;
    }

    return parsed.data;
  });

/** Lee lo guardado en la base; lo que no tenga forma se ignora (quedan los colores del tema). */
export function readCustomPalette(value: unknown): CustomPaletteBasics | null {
  const parsed = customPaletteBasicsSchema.safeParse(value);

  return parsed.success ? parsed.data : null;
}

/* ── Derivación ─────────────────────────────────────────────────────────── */

type Rgb = readonly [number, number, number];

function toRgb(hex: string): Rgb {
  const int = Number.parseInt(hex.slice(1, 7), 16);

  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function toHex([red, green, blue]: Rgb): string {
  return `#${[red, green, blue].map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

/** `amount` de `to` sobre `from`: 0 = `from`, 1 = `to`. */
function mix(from: string, to: string, amount: number): string {
  const a = toRgb(from);
  const b = toRgb(to);

  return toHex([0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * amount) as unknown as Rgb);
}

/** Brillo aproximado de 0 a 1; suficiente para saber si un papel es claro u oscuro. */
function lightness(hex: string): number {
  const [red, green, blue] = toRgb(hex);

  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
}

/**
 * Los nueve colores a partir de los cuatro elegidos, con las proporciones de las paletas del
 * banco:
 *
 * - **superficie**: el papel un poco más claro (o, en un papel oscuro, un poco más claro también,
 *   que es como se ven las tarjetas sobre fondo de noche en «Esmeralda» o «Negro y oro»);
 * - **tinta suave**: la tinta a medio camino hacia el papel;
 * - **filetes**: un velo de tinta sobre el papel, apenas visible;
 * - **texto sobre el principal**: el papel si contrasta, y si no, blanco o casi negro (lo termina
 *   de asegurar `parseInvitationTheme`);
 * - **velo de las fotos**: la tinta oscurecida, con transparencia.
 */
export function expandCustomPalette(basics: CustomPaletteBasics): PaletteColors {
  const { background, ink, primary, accent } = basics;
  const darkPaper = lightness(background) < 0.4;
  const darkPrimary = lightness(primary) < 0.55;
  const veilBase = toRgb(mix(darkPaper ? background : ink, '#000000', 0.45));

  return {
    background,
    surface: darkPaper ? mix(background, '#ffffff', 0.05) : mix(background, '#ffffff', 0.6),
    ink,
    inkSoft: mix(ink, background, 0.42),
    primary,
    onPrimary: darkPrimary === darkPaper ? (darkPrimary ? '#ffffff' : '#111111') : background,
    accent,
    line: mix(background, ink, darkPaper ? 0.16 : 0.12),
    overlay: `rgba(${veilBase.join(', ')}, ${darkPaper ? 0.52 : 0.44})`,
  };
}

/** La personalizada vestida de paleta, para pasar por el mismo camino que las del banco. */
export function customPalette(basics: CustomPaletteBasics): Palette {
  return {
    key: CUSTOM_PALETTE_KEY,
    name: 'Personalizada',
    family: 'classic',
    mood: 'Los colores elegidos para este evento.',
    events: ['wedding', 'quince'],
    colors: expandCustomPalette(basics),
  };
}
