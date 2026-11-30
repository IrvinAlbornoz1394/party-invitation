'use client';

import { ColorPicker } from 'antd';
import {
  CUSTOM_PALETTE_KEY,
  type CustomPaletteBasics,
} from '@/domain/invitation/custom-palette';
import { findPalette, resolveInvitationTheme } from '@/domain/invitation/palettes';
import { PaletteSelect } from './PaletteSelect';

/**
 * La paleta del evento en los formularios de alta y edición: el desplegable del banco y, si se
 * elige «Personalizada», los cuatro colores propios del evento.
 *
 * Los colores propios se guardan **solo en el evento** (`events.custom_colors`): no se agregan al
 * banco ni los ve nadie más. Ver `domain/invitation/custom-palette.ts`.
 *
 * Manda dos campos ocultos: `paletteKey` (vacío si es personalizada) y `customColors` (JSON, vacío
 * si no lo es), así el servidor nunca recibe las dos cosas a la vez.
 */

/** Por dónde empiezan los colores propios cuando no había paleta elegida: «Marfil y oro». */
const STARTING_COLORS: CustomPaletteBasics = {
  background: '#faf6ee',
  ink: '#3b3227',
  primary: '#7d633b',
  accent: '#c2a265',
};

const FIELDS: readonly { key: keyof CustomPaletteBasics; label: string; hint: string }[] = [
  { key: 'background', label: 'Fondo', hint: 'El papel de la invitación' },
  { key: 'ink', label: 'Texto', hint: 'La tinta con la que se lee' },
  { key: 'primary', label: 'Principal', hint: 'Botones, franjas y paneles' },
  { key: 'accent', label: 'Acento', hint: 'Filetes, iconos y adornos' },
];

export function PaletteField({
  paletteKey,
  onPaletteKeyChange,
  customColors,
  onCustomColorsChange,
  eventTypeKey,
}: {
  /** `''` = colores del tema; `CUSTOM_PALETTE_KEY` = colores propios. */
  readonly paletteKey: string;
  readonly onPaletteKeyChange: (value: string) => void;
  readonly customColors: CustomPaletteBasics | null;
  readonly onCustomColorsChange: (value: CustomPaletteBasics | null) => void;
  readonly eventTypeKey: string;
}) {
  const isCustom = paletteKey === CUSTOM_PALETTE_KEY;
  const colors = customColors ?? STARTING_COLORS;

  function choose(value: string) {
    if (value === CUSTOM_PALETTE_KEY && !customColors) {
      /* Se arranca desde la paleta que estaba elegida: casi siempre se quiere «esta, pero…». */
      const from = findPalette(paletteKey)?.colors;
      onCustomColorsChange(
        from
          ? { background: from.background, ink: from.ink, primary: from.primary, accent: from.accent }
          : STARTING_COLORS,
      );
    }
    onPaletteKeyChange(value);
  }

  return (
    <>
      <PaletteSelect value={paletteKey} onChange={choose} eventTypeKey={eventTypeKey} />

      {isCustom && (
        <div className="dash-palette-custom">
          <div className="dash-palette-custom__grid">
            {FIELDS.map((field) => (
              <label key={field.key} className="dash-palette-custom__field">
                <ColorPicker
                  value={colors[field.key]}
                  format="hex"
                  disabledAlpha
                  disabledFormat
                  onChange={(color) => onCustomColorsChange({ ...colors, [field.key]: color.toHexString() })}
                />
                <span>
                  <strong>{field.label}</strong>
                  <small>{field.hint}</small>
                </span>
              </label>
            ))}
          </div>
          <CustomPreview colors={colors} />
        </div>
      )}

      <input type="hidden" name="paletteKey" value={isCustom ? '' : paletteKey} />
      <input type="hidden" name="customColors" value={isCustom ? JSON.stringify(colors) : ''} />
    </>
  );
}

/**
 * Una tarjeta mínima con los colores ya derivados y con el contraste reparado: pasa por el mismo
 * `resolveInvitationTheme` que la invitación, así que es lo que de verdad va a ver el invitado.
 */
function CustomPreview({ colors }: { readonly colors: CustomPaletteBasics }) {
  const full = resolveInvitationTheme({}, null, colors).colors;

  return (
    <div
      aria-hidden="true"
      className="dash-palette-custom__preview"
      style={{ background: full.background, color: full.ink, borderColor: full.line }}
    >
      <div style={{ background: full.surface, borderColor: full.line }} className="dash-palette-custom__card">
        <span style={{ color: full.accent }}>◆</span>
        <strong>Ana &amp; Luis</strong>
        <small style={{ color: full.inkSoft }}>Sábado 12 de junio</small>
        <span className="dash-palette-custom__button" style={{ background: full.primary, color: full.onPrimary }}>
          Confirmar asistencia
        </span>
      </div>
    </div>
  );
}
