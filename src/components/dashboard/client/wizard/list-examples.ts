'use client';

import { useState } from 'react';
import type { ContentStep } from '@/domain/events/content-steps';
import type { DetailItem } from '@/domain/invitation/blocks/details';
import type { DresscodeSwatch } from '@/domain/invitation/blocks/dresscode';
import type { GiftRegistry } from '@/domain/invitation/blocks/gifts';
import type { Protagonist } from '@/domain/invitation/blocks/protagonists';
import type { EditableBlockLists } from '@/domain/events/event-block-lists';
import type { ScheduleRow, VenueRow } from '@/domain/events/event-collections';
import type { EditableCollections } from './fields';

/**
 * Los ejemplos de las listas del editor: una fila de muestra que se enseña cuando la lista está
 * vacía, para que quien la llena vea **qué** va ahí antes de escribir nada.
 *
 * ## Solo existen en la pantalla
 *
 * No salen de la base ni van a ella. No están en el estado de las listas —que es lo que se
 * serializa al guardar, a mano o solo—, sino en un conjunto aparte de «ejemplos pendientes». Por
 * eso ni el guardado automático ni la vista previa pueden llevárselos por error.
 *
 * ## Se quitan a mano
 *
 * La fila de ejemplo es de solo lectura y lleva su botón para quitarla. Guardar con un ejemplo
 * pendiente en el paso que se guarda se detiene y lo dice: un ejemplo que se queda puesto suele
 * ser alguien que no vio que tenía que poner lo suyo.
 */

export type ExampleKey = 'details' | 'dresscode' | 'protagonists' | 'gifts' | 'venues' | 'schedule';

export const LIST_EXAMPLES: {
  readonly details: DetailItem;
  readonly dresscode: DresscodeSwatch;
  readonly protagonists: Protagonist;
  readonly gifts: GiftRegistry;
  readonly venues: VenueRow;
  readonly schedule: ScheduleRow;
} = {
  details: {
    icon: 'parking',
    title: 'Estacionamiento',
    description: 'Hay lugar dentro de la hacienda, sin costo.',
    action: null,
  },
  dresscode: { color: '#7d8b6a', label: 'Verde oliva', finish: 'flat' },
  protagonists: {
    role: 'La novia',
    name: 'Ana Villanueva',
    bio: 'Nos conocimos en un concierto al que ninguno de los dos quería ir.',
    image: null,
  },
  gifts: { label: 'Liverpool', detail: 'Evento 51234567', action: null },
  venues: {
    id: null,
    kind: 'church',
    label: 'Ceremonia',
    name: 'Parroquia de San Juan',
    address: 'Calle 60 s/n, Centro',
    detail: null,
    mapUrl: null,
    time: '17:00',
    imageUrl: null,
    imageAlt: null,
  },
  schedule: { id: null, timeLabel: '7:00 pm', title: 'Cena', description: 'Menú de tres tiempos.', icon: null },
};

/** La lista con ejemplo que edita un paso, si tiene una. La galería no: sus filas son fotos. */
export function stepExampleKey(step: ContentStep): ExampleKey | null {
  const key = step.list ?? step.collection;

  return key !== null && key in LIST_EXAMPLES ? (key as ExampleKey) : null;
}

/** Cuántas filas tiene de verdad la lista que edita un paso con ejemplo. */
function rowsOf(key: ExampleKey, lists: EditableBlockLists, collections: EditableCollections): number {
  if (key === 'venues' || key === 'schedule') return collections[key].length;

  return lists[key]?.length ?? 0;
}

/**
 * Los ejemplos pendientes y cómo quitarlos. Arrancan puestos en las listas que llegan vacías y
 * nunca vuelven a aparecer solos: quitado uno, la lista vacía se enseña vacía.
 */
export function useListExamples(
  steps: readonly ContentStep[],
  lists: EditableBlockLists,
  collections: EditableCollections,
) {
  const [pending, setPending] = useState<ReadonlySet<ExampleKey>>(
    () =>
      new Set(
        steps
          .map(stepExampleKey)
          .filter((key): key is ExampleKey => key !== null && rowsOf(key, lists, collections) === 0),
      ),
  );

  const dismiss = (key: ExampleKey) =>
    setPending((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });

  return { pending, dismiss };
}
