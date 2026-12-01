'use client';

import { useState } from 'react';
import type { ContentStep } from '@/domain/events/content-steps';
import type { EditableBlockLists } from '@/domain/events/event-block-lists';
import type { EditableBlockTexts } from '@/domain/events/event-block-texts';
import type { EditableCollections } from './fields';

/**
 * El interruptor «Mostrar esta sección» de cada paso del editor, y lo que implica al guardar.
 *
 * ## Qué hace apagar una sección
 *
 * - **No se pinta** en la invitación ni en la vista previa, y **no se pide** para publicar
 *   (`event_blocks.is_hidden`, ver `canHideSection`).
 * - **No se guarda lo que tenga el formulario de esa sección.** Lo guardado se queda como estaba,
 *   por si se vuelve a encender; lo que se tecleó y no se guardó se pierde al guardar, porque solo
 *   existía en el formulario.
 *
 * ## Cómo se consigue lo segundo
 *
 * Los pasos son un solo `<form>` que se envía entero —a mano y solo—, y el servidor guarda lo que
 * recibe. Así que, para una sección apagada, se envía **lo que llegó de la base** en lugar de lo
 * que hay en pantalla: sus campos van dentro de un `fieldset` deshabilitado (que el navegador no
 * envía) y en su lugar se mandan los valores originales en campos ocultos; los textos, las listas
 * y las colecciones de la sección se sustituyen por los originales al serializar. Para el
 * servidor es un guardado más: no hay que enseñarle a ignorar nada.
 */

/** Las secciones apagadas y cómo cambiarlas. Arranca con lo que dice la base. */
export function useHiddenSections(steps: readonly ContentStep[], onChange: () => void) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(
    () => new Set(steps.filter((step) => step.hidden && step.blockKey).map((step) => step.blockKey as string)),
  );

  const toggle = (blockKey: string, shown: boolean) => {
    setHidden((current) => {
      const next = new Set(current);
      if (shown) next.delete(blockKey);
      else next.add(blockKey);
      return next;
    });
    onChange();
  };

  return { hidden, toggle };
}

/** Si el paso está apagado. */
export function isStepHidden(step: ContentStep | undefined, hidden: ReadonlySet<string>): boolean {
  return Boolean(step?.blockKey && step.hideable && hidden.has(step.blockKey));
}

/**
 * Lo que se envía de las listas, los textos y las colecciones: lo de pantalla para las secciones
 * encendidas y lo original para las apagadas.
 */
export function submittedPayload({
  steps,
  hidden,
  texts,
  lists,
  collections,
  originalTexts,
  originalLists,
  originalCollections,
}: {
  readonly steps: readonly ContentStep[];
  readonly hidden: ReadonlySet<string>;
  readonly texts: Readonly<Record<string, Record<string, string>>>;
  readonly lists: EditableBlockLists;
  readonly collections: EditableCollections;
  readonly originalTexts: readonly EditableBlockTexts[];
  readonly originalLists: EditableBlockLists;
  readonly originalCollections: EditableCollections;
}) {
  const nextTexts: Record<string, Record<string, string>> = { ...texts };
  const nextLists: Record<string, unknown> = { ...lists };
  const nextCollections: Record<string, unknown> = { ...collections };

  for (const step of steps) {
    if (!isStepHidden(step, hidden) || !step.blockKey) continue;

    const original = originalTexts.find((block) => block.blockKey === step.blockKey);
    if (original) nextTexts[step.blockKey] = { ...original.values };
    else delete nextTexts[step.blockKey];

    if (step.list) nextLists[step.list] = originalLists[step.list];
    if (step.collection) nextCollections[step.collection] = originalCollections[step.collection];
  }

  return {
    texts: nextTexts,
    lists: nextLists as EditableBlockLists,
    collections: nextCollections as unknown as EditableCollections,
    hidden: [...hidden],
  };
}
