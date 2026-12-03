'use client';

import { Switch } from 'antd';
import type { ContentStep, EventFieldKey } from '@/domain/events/content-steps';
import type { EventContentDraft } from '@/domain/events/event-content-draft';
import { isStepHidden } from './hidden-sections';

/** Las piezas visibles del interruptor «Mostrar esta sección». La lógica está en `hidden-sections.ts`. */

/** El interruptor, a la derecha del título de la sección. */
export function SectionSwitch({
  shown,
  onChange,
  label,
}: {
  readonly shown: boolean;
  readonly onChange: (shown: boolean) => void;
  /** El nombre de la sección, para el lector de pantalla. */
  readonly label: string;
}) {
  return (
    <label className="section-switch">
      <span className="section-switch__text">{shown ? 'Se muestra' : 'Oculta'}</span>
      <Switch checked={shown} onChange={onChange} aria-label={`Mostrar la sección ${label} en la invitación`} />
    </label>
  );
}

/**
 * Los campos del evento de las secciones apagadas, con su valor original. Solo los que no pide
 * ninguna sección encendida: si otra los pide, el valor que vale es el de esa.
 */
export function HiddenOriginalFields({
  steps,
  hidden,
  draft,
  askedElsewhere = [],
}: {
  readonly steps: readonly ContentStep[];
  readonly hidden: ReadonlySet<string>;
  readonly draft: EventContentDraft;
  /** Campos que el formulario pide fuera de los pasos (las etapas del cliente). Esos no se tocan. */
  readonly askedElsewhere?: readonly EventFieldKey[];
}) {
  const eventKeys = (step: ContentStep) =>
    step.fields
      .filter((field) => field.from === 'event' && !field.mirror)
      .map((field) => field.key as EventFieldKey);
  const visible = new Set([
    ...askedElsewhere,
    ...steps.filter((step) => !isStepHidden(step, hidden)).flatMap(eventKeys),
  ]);
  const keep = [
    ...new Set(steps.filter((step) => isStepHidden(step, hidden)).flatMap(eventKeys)),
  ].filter((key) => !visible.has(key));

  return (
    <>
      {keep.map((key) => (
        <input key={key} type="hidden" name={key} value={String(draft[key] ?? '')} />
      ))}
    </>
  );
}

/** El aviso dentro de una sección apagada. */
export function HiddenSectionNote() {
  return (
    <p className="section-switch__note">
      Esta sección no se mostrará en la invitación y no hace falta llenarla. Lo que ya estaba guardado
      se conserva por si la vuelves a mostrar; lo que escribas aquí mientras esté oculta no se guarda.
    </p>
  );
}
