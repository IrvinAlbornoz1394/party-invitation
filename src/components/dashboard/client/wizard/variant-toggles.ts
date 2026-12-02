'use client';

import { useRef } from 'react';
import type { BlockVariantChoices } from '@/domain/events/block-variants';
import type { EditableBlockTexts } from '@/domain/events/event-block-texts';

/**
 * Los sí/no de una sección que dependen de la variante —hoy, «Usar los efectos del diseño sobre
 * la foto» de la portada— y qué valor enseñan al cambiar de variante en el selector.
 *
 * ## La regla
 *
 * El valor guardado es **de la variante con que se guardó**:
 *
 * - Al abrir el editor se ve lo guardado, en la variante guardada.
 * - Al cambiar a otra variante se ve el valor por defecto de esa (marcado): lo que se decidió para
 *   un diseño no se arrastra a otro, que pone otros efectos sobre la foto.
 * - Al volver a una variante ya visitada se recupera lo que tenía, sea lo guardado o lo que se
 *   tocó en esta visita.
 *
 * Por eso se recuerda un valor por variante mientras dura la pantalla. La memoria vive aquí y no
 * en el estado de los textos: el formulario sigue enviando un solo valor por campo —el de la
 * variante elegida— y el servidor no tiene que saber nada de esto.
 */

/** El valor por defecto de un sí/no: en todos los esquemas es «sí». */
const TOGGLE_DEFAULT = 'true';

type Memory = Record<string, Record<string, Record<string, string>>>;

/** Los sí/no de una sección, con el valor que tienen ahora. */
function togglesOf(block: EditableBlockTexts | undefined, values: Readonly<Record<string, string>>) {
  const toggles: Record<string, string> = {};

  for (const field of block?.fields ?? []) {
    if (field.kind === 'toggle') toggles[field.name] = values[field.name] ?? TOGGLE_DEFAULT;
  }

  return toggles;
}

export function useVariantToggles(
  blockTexts: readonly EditableBlockTexts[],
  variants: readonly BlockVariantChoices[] | null,
) {
  /* Arranca con lo guardado, apuntado a la variante guardada de cada sección. */
  const memory = useRef<Memory | null>(null);

  if (memory.current === null) {
    const initial: Memory = {};

    for (const block of blockTexts) {
      const toggles = togglesOf(block, block.values);
      if (Object.keys(toggles).length === 0) continue;

      const saved = variants?.find((choice) => choice.blockKey === block.blockKey)?.current;
      initial[block.blockKey] = { [saved ?? block.registryId]: toggles };
    }

    memory.current = initial;
  }

  /**
   * Al cambiar la variante de una sección: guarda lo que tenía la que se deja y devuelve los
   * valores que tocan a la nueva, para escribirlos en los textos. `null` si la sección no tiene
   * ningún sí/no.
   */
  return (
    blockKey: string,
    from: string,
    to: string,
    values: Readonly<Record<string, string>>,
  ): Record<string, string> | null => {
    const block = blockTexts.find((candidate) => candidate.blockKey === blockKey);
    const current = togglesOf(block, values);

    if (Object.keys(current).length === 0 || !memory.current) return null;

    const byVariant = (memory.current[blockKey] ??= {});
    byVariant[from] = current;

    return (
      byVariant[to] ?? Object.fromEntries(Object.keys(current).map((name) => [name, TOGGLE_DEFAULT]))
    );
  };
}

/** El `registry_id` de una sección con la variante que tenga elegida ahora. */
export function currentRegistryId(
  blockKey: string,
  chosen: Readonly<Record<string, string>>,
  saved: string | undefined,
): string | undefined {
  const variantKey = chosen[blockKey];

  return variantKey ? `${blockKey}.${variantKey}` : saved;
}
