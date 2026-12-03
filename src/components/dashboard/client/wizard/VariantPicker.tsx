'use client';

import { Select } from 'antd';
import { LayoutTemplate } from 'lucide-react';
import type { BlockVariantChoices } from '@/domain/events/block-variants';

/**
 * El selector del **componente** de una sección, encima del teléfono de la vista previa.
 *
 * Solo aparece si el plan del evento incluye `variantes_intercambiables` y la sección tiene más de
 * una variante a su alcance (ver `domain/events/block-variants.ts`). Lo escrito no se pierde al
 * cambiar: los textos viven en la sección, no en el componente.
 */
export function VariantPicker({
  choices,
  value,
  onChange,
  saving,
  idSuffix = '',
}: {
  readonly choices: BlockVariantChoices;
  readonly value: string;
  readonly onChange: (variantKey: string) => void;
  readonly saving: boolean;
  /** Para cuando hay dos en la página (el de la vista previa y el del final de la sección). */
  readonly idSuffix?: string;
}) {
  const id = `variant-${choices.blockKey}${idSuffix}`;

  return (
    <div className="variant-picker">
      <label htmlFor={id} className="variant-picker__label">
        <LayoutTemplate size={14} aria-hidden="true" />
        Diseño de esta sección
      </label>
      <Select
        id={id}
        size="large"
        value={value}
        onChange={onChange}
        loading={saving}
        showSearch={{ optionFilterProp: 'title' }}
        style={{ width: '100%' }}
        optionLabelProp="title"
        options={choices.options.map((option) => ({
          value: option.key,
          title: option.name,
          label: (
            <span className="variant-picker__option">
              <strong>{option.name}</strong>
              {option.description && <small>{option.description}</small>}
            </span>
          ),
        }))}
      />
      <p className="variant-picker__hint">Lo que escribiste se conserva; solo cambia cómo se ve.</p>
    </div>
  );
}
