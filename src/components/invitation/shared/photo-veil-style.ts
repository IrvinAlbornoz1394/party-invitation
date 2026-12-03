import type { CSSProperties } from 'react';
import { contrastRatio } from '@/domain/invitation/theme';

/**
 * Los ajustes del velo sobre la foto —color e intensidad del velo, color del texto— convertidos en
 * variables CSS para la raíz de la variante. Los usan la portada (`hero`) y la bienvenida
 * (`welcome`), que pintan su velo con los mismos tokens.
 *
 * ## Por qué variables y no clases
 *
 * Todo lo que se pinta sobre la foto ya sale de dos tokens: `--inv-color-overlay` (el velo, sus
 * degradados y el halo del texto) y `--inv-color-on-photo` (la tinta). Redefinirlos en la raíz de
 * la portada reapunta de golpe los `inv-scrim`, el velo de `DepthPhoto` / `FilmPhoto` y el texto
 * `inv-on-photo` sin tocar un solo degradado de las seis variantes.
 *
 * - `--inv-color-overlay` es el punto **medio** del velo: el 70% del más denso, la misma
 *   proporción que tiene el tema (alfa ~0.44 frente a ~0.62).
 * - `--inv-veil-dense` es el punto **más sólido**, el que pide «intensidad». `.inv-scrim` lo usa
 *   si existe y si no mezcla el del tema con negro, como siempre.
 *
 * Sin nada ajustado devuelve `undefined` y la portada queda exactamente como la dejó el tema.
 */

/** Lo que pone el diseño en su punto más denso (ver `.inv-scrim` en `globals.css`), en %. */
export const DEFAULT_VEIL_STRENGTH = 62;

const MID_RATIO = 0.7;
const LIGHT_TEXT = '#ffffff';
const DARK_TEXT = '#161616';

/** La tinta que se lee sobre un velo de ese color: blanco o casi negro. */
export function autoTextOn(veil: string): string {
  const light = contrastRatio(LIGHT_TEXT, veil) ?? 21;
  const dark = contrastRatio(DARK_TEXT, veil) ?? 0;

  return light >= dark ? LIGHT_TEXT : DARK_TEXT;
}

function isLight(color: string): boolean {
  return autoTextOn(color) === DARK_TEXT;
}

/** Lo que lee de un bloque. Sin `photoEffects` el velo cuenta siempre (la bienvenida no lo apaga). */
export interface PhotoVeilSettings {
  readonly photoEffects?: boolean;
  readonly photoVeilColor: string | null;
  readonly photoVeilStrength: number | null;
  readonly photoTextColor: string | null;
}

/**
 * La capa de color **lisa** que algunas variantes ponen sobre la foto —el forro del sobre, el
 * papel de `botanical`—, como `background` para esa capa.
 *
 * Antes eran la foto con `opacity` sobre un fondo de color; ahora son la foto entera y encima el
 * color con alfa, que es lo mismo a la vista (foto × 0.2 + color × 0.8) y deja cambiar el color y
 * la intensidad sin tocar la foto. `theme` es lo que pone el diseño: su color y su intensidad.
 */
export function photoWash(
  content: PhotoVeilSettings,
  theme: { readonly color: string; readonly strength: number },
): string {
  const base = content.photoVeilColor ?? theme.color;
  const alpha = (content.photoVeilStrength ?? theme.strength) / 100;

  return `rgb(from ${base} r g b / ${alpha})`;
}

export function photoVeilStyle(content: PhotoVeilSettings): CSSProperties | undefined {
  const variables: Record<string, string> = {};
  const { photoVeilColor: veil, photoVeilStrength: strength, photoTextColor: text } = content;
  const effects = content.photoEffects ?? true;

  if (effects && (veil !== null || strength !== null)) {
    /* Sin color propio, el del tema: `--inv-veil-base` es su `overlay` tal cual, publicado aparte
       porque redefinir `--inv-color-overlay` a partir de sí mismo sería un ciclo. */
    const base = veil ?? 'var(--inv-veil-base)';
    const dense = (strength ?? DEFAULT_VEIL_STRENGTH) / 100;

    variables['--inv-veil-dense'] = `rgb(from ${base} r g b / ${dense})`;
    variables['--inv-color-overlay'] = `rgb(from ${base} r g b / ${(dense * MID_RATIO).toFixed(3)})`;
  }

  /* El texto: el elegido, o el que contraste con el velo si el velo tiene color propio. */
  const ink = text ?? (effects && veil !== null ? autoTextOn(veil) : null);

  if (ink !== null) {
    variables['--inv-color-on-photo'] = ink;
    /* El halo, del lado contrario a la letra: una letra oscura con sombra oscura se emborrona. */
    variables['--inv-on-photo-ink'] = isLight(ink)
      ? 'var(--inv-veil-dense, color-mix(in srgb, var(--inv-color-overlay) 70%, #000))'
      : 'rgb(255 255 255 / 0.7)';
  } else if (variables['--inv-veil-dense']) {
    variables['--inv-on-photo-ink'] = 'var(--inv-veil-dense)';
  }

  return Object.keys(variables).length > 0 ? (variables as CSSProperties) : undefined;
}
