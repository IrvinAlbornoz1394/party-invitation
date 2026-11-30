/**
 * Cambiar el **componente** (la variante) de una sección desde el editor de contenido.
 *
 * Lo permite el plan con la funcionalidad `variantes_intercambiables` (hoy Plus y Premium). Sin
 * ella el editor no enseña el selector y el servidor ignora lo que llegue: la comprobación de
 * verdad es la del repositorio, que además solo acepta variantes activas, de esa misma sección y
 * cuyo `min_plan_rank` alcance el plan del evento.
 *
 * Lo que guarda cada sección —sus textos, sus listas— vive en `event_blocks.config` y no depende
 * de la variante, así que cambiar de componente no pierde nada de lo escrito.
 */

export const VARIANT_SWAP_FEATURE = 'variantes_intercambiables';

export interface VariantOption {
  /** `variant_key`: 'classic', 'reel'… */
  readonly key: string;
  readonly name: string;
  readonly description: string | null;
}

/** Las variantes que se pueden elegir para una sección del evento, y cuál tiene ahora. */
export interface BlockVariantChoices {
  readonly blockKey: string;
  readonly current: string;
  readonly options: readonly VariantOption[];
}

/** Una sección y la variante elegida para ella. */
export interface BlockVariantPatch {
  readonly blockKey: string;
  readonly variantKey: string;
}

const KEY = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/**
 * Lee el campo oculto del formulario (`{ hero: 'reel', … }`). Lo que no tenga forma se descarta
 * sin error: una variante es apariencia, y un valor raro solo puede venir de una petición hecha a
 * mano.
 */
export function parseBlockVariants(value: unknown): readonly BlockVariantPatch[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];

  return Object.entries(value as Record<string, unknown>).flatMap(([blockKey, variantKey]) =>
    typeof variantKey === 'string' && KEY.test(blockKey) && KEY.test(variantKey) ? [{ blockKey, variantKey }] : [],
  );
}
