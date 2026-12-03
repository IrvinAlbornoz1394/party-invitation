'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Drawer } from 'antd';
import { Check, ChevronLeft, ChevronRight, EyeOff, ListChecks } from 'lucide-react';

/**
 * La navegación del formulario del cliente: las tres etapas arriba y, dentro de «Contenido», las
 * secciones de la invitación.
 *
 * ## Por qué dos niveles y no una sola tira
 *
 * Con doce secciones, una tira plana mezcla «tus datos» con «la galería» y no dice dónde se
 * termina lo importante. Las etapas son tres decisiones distintas —lo básico, el contenido, los
 * textos— y se quedan como el nivel de arriba. Lo que fallaba era que las secciones parecían otra
 * fila de pasos sueltos, sin relación con la etapa: ahora viven **dentro** de una tarjeta que dice
 * «Contenido · sección 3 de 9», con una barra que enseña cuántas son y cuáles ya tienen algo, y
 * una lista completa a un toque («Ver todas»), que en el teléfono sube desde abajo.
 */

export type StageKey = 1 | 2 | 3 | 4;

export interface StageTab {
  readonly key: StageKey;
  readonly label: string;
  /** Una línea que dice qué se hace en la etapa. Se lee en pantallas anchas. */
  readonly hint: string;
  readonly enabled: boolean;
}

export function StageStepper({
  tabs,
  current,
  onSelect,
}: {
  readonly tabs: readonly StageTab[];
  readonly current: StageKey;
  readonly onSelect: (key: StageKey) => void;
}) {
  return (
    <nav className="stage-stepper" aria-label="Etapas">
      <ol className="stage-stepper__list">
        {tabs.map((tab) => {
          const state = tab.key === current ? 'current' : tab.key < current && tab.enabled ? 'done' : 'todo';

          return (
            <li key={tab.key} className="stage-stepper__item" data-state={state}>
              <button
                type="button"
                className="stage-stepper__button"
                aria-current={state === 'current' ? 'step' : undefined}
                disabled={!tab.enabled}
                title={tab.enabled ? undefined : 'Primero guarda los datos de tu evento'}
                onClick={() => onSelect(tab.key)}
              >
                <span className="stage-stepper__dot" aria-hidden="true">
                  {state === 'done' ? <Check size={14} strokeWidth={2.6} /> : tab.key}
                </span>
                <span className="stage-stepper__text">
                  <span className="stage-stepper__label">{tab.label}</span>
                  <span className="stage-stepper__hint">{tab.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** `filled`: ya se puede pintar (no le falta nada); `empty`: le falta algo; `hidden`: apagada. */
export type SectionState = 'filled' | 'empty' | 'hidden';

export interface SectionItem {
  readonly label: string;
  readonly state: SectionState;
}

const STATE_TEXT: Readonly<Record<SectionState, string>> = {
  filled: 'Lista',
  empty: 'Le falta información',
  hidden: 'Oculta',
};

/** Si la pantalla es de teléfono: la lista de secciones sube desde abajo en vez de salir de lado. */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)');
    const update = () => setNarrow(query.matches);

    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return narrow;
}

export function SectionNavigator({
  sections,
  current,
  onSelect,
}: {
  readonly sections: readonly SectionItem[];
  readonly current: number;
  readonly onSelect: (index: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const narrow = useNarrow();
  const rootRef = useRef<HTMLDivElement>(null);
  const filled = sections.filter((section) => section.state === 'filled').length;
  const go = (index: number) => {
    setOpen(false);
    onSelect(index);
  };

  return (
    <div className="section-nav" ref={rootRef}>
      <div className="section-nav__head">
        <div className="section-nav__where">
          <span className="section-nav__eyebrow">Contenido de tu invitación</span>
          <span className="section-nav__count">
            Sección <strong>{current + 1}</strong> de {sections.length}
          </span>
        </div>

        <div className="section-nav__actions">
          <Button
            type="text"
            size="small"
            aria-label="Sección anterior"
            icon={<ChevronLeft size={16} />}
            disabled={current === 0}
            onClick={() => onSelect(current - 1)}
          />
          <Button
            type="text"
            size="small"
            aria-label="Sección siguiente"
            icon={<ChevronRight size={16} />}
            disabled={current >= sections.length - 1}
            onClick={() => onSelect(current + 1)}
          />
          <Button size="small" icon={<ListChecks size={15} aria-hidden="true" />} onClick={() => setOpen(true)}>
            Ver todas
          </Button>
        </div>
      </div>

      {/* Un segmento por sección: se ve cuántas son, dónde se está y cuáles ya tienen algo. */}
      <ol className="section-nav__bar" aria-label="Secciones">
        {sections.map((section, index) => (
          <li key={section.label}>
            <button
              type="button"
              className="section-nav__segment"
              data-state={index === current ? 'current' : section.state}
              aria-current={index === current ? 'step' : undefined}
              aria-label={`${index + 1}. ${section.label}: ${STATE_TEXT[section.state]}`}
              title={section.label}
              onClick={() => onSelect(index)}
            />
          </li>
        ))}
      </ol>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        placement={narrow ? 'bottom' : 'right'}
        size={narrow ? 'large' : 'default'}
        title={
          <span className="section-nav__drawer-title">
            Secciones de tu invitación
            <span className="section-nav__drawer-sub">
              {filled} de {sections.length} listas · lo que falte lo completamos nosotros
            </span>
          </span>
        }
        className="section-nav__drawer"
        /* Dentro de la raíz del panel y no en `body`: ahí cuelgan las `--dash-*` de la paleta. */
        getContainer={() => rootRef.current?.closest<HTMLElement>('.dash') ?? document.body}
      >
        <ol className="section-nav__list">
          {sections.map((section, index) => (
            <li key={section.label}>
              <button
                type="button"
                className="section-nav__row"
                data-state={section.state}
                aria-current={index === current ? 'step' : undefined}
                onClick={() => go(index)}
              >
                <span className="section-nav__row-mark" aria-hidden="true">
                  {section.state === 'filled' ? (
                    <Check size={14} strokeWidth={2.6} />
                  ) : section.state === 'hidden' ? (
                    <EyeOff size={14} />
                  ) : (
                    index + 1
                  )}
                </span>
                <span className="section-nav__row-text">
                  <span className="section-nav__row-label">{section.label}</span>
                  <span className="section-nav__row-state">
                    {index === current ? 'Estás aquí' : STATE_TEXT[section.state]}
                  </span>
                </span>
                <ChevronRight size={16} className="section-nav__row-go" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
      </Drawer>
    </div>
  );
}
