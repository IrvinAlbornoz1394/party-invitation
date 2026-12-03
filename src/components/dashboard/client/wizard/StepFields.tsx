'use client';

import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { Select } from 'antd';
import type { GalleryRow, ScheduleRow, VenueRow } from '@/domain/events/event-collections';
import type { EventFieldExamples } from '@/domain/events/content-hints';
import type { ContentStep, EventFieldKey } from '@/domain/events/content-steps';
import { BLOCK_LIST_MAX, type EditableBlockLists } from '@/domain/events/event-block-lists';
import type { BlockIcon } from '@/domain/invitation/blocks/shared';
import type { DetailItem } from '@/domain/invitation/blocks/details';
import type { DresscodeSwatch } from '@/domain/invitation/blocks/dresscode';
import type { GiftRegistry } from '@/domain/invitation/blocks/gifts';
import type { Protagonist } from '@/domain/invitation/blocks/protagonists';
import { LOCATION_VARIANTS_WITHOUT_PHOTO } from '@/domain/invitation/blocks/location';
import { fieldAppliesTo, fieldFor, type EditableBlockTexts } from '@/domain/events/event-block-texts';
import type { EventContentDraft } from '@/domain/events/event-content-draft';
import { BlockTextFields } from '../BlockTextFields';
import { CollectionEditor } from '../CollectionEditor';
import { Field, NativeField, RowField, type EditableCollections } from './fields';
import { DraftImageField, GalleryUploadButton, ImageUpload, type UploadImage } from './ImageUpload';
import { MusicField, type UploadMusic } from './MusicField';
import { LIST_EXAMPLES, type ExampleKey } from './list-examples';

/**
 * Lo que se pregunta en un paso: los campos del evento, su lista y los textos de esa sección.
 *
 * Qué campos son y en qué paso caen lo decide `domain/events/content-steps.ts`; aquí solo está
 * **cómo se ve cada uno** —su etiqueta, su ayuda, si es un área de texto o un control nativo—.
 * Esa frontera es lo que permite mover un campo de paso cambiando una línea del dominio, sin
 * tocar esta pantalla.
 *
 * ## Por qué una tabla y no un `switch` por paso
 *
 * Un `switch` con doce ramas repetiría la envoltura de etiqueta, ayuda y error en cada una, y la
 * decimotercera sección la volvería a repetir. Con la tabla, añadir un campo a un paso es una
 * línea en el dominio y otra aquí, y ningún paso conoce a los demás.
 */

/** Cómo se pinta cada campo del evento. La clave es la del borrador que se guarda. */
const FIELD_UI: Readonly<
  Record<
    EventFieldKey,
    {
      readonly label: string;
      readonly help?: string;
      readonly multiline?: boolean;
      /** Los dos controles nativos: la fecha y la hora. Ver `NativeField`. */
      readonly native?: 'date' | 'time';
      readonly required?: boolean;
      /** Con tope, el control enseña el contador. El número es el del esquema del dominio. */
      readonly maxLength?: number;
    }
  >
> = {
  celebrantName: { label: 'Nombre', help: 'Como quieres que aparezca en la portada.', required: true },
  celebrantLastName: { label: 'Apellidos' },
  celebrantFullName: {
    label: 'Nombre completo',
    help: 'Solo si quieres que se anuncie de otra forma.',
  },
  eventTypeLabel: { label: 'Título del evento', help: '«Nuestra boda», «Mis XV años».' },
  tagline: { label: 'Segunda frase', help: 'Va debajo de los nombres.' },
  story: {
    label: 'Su historia',
    help: 'Los saltos de línea se respetan: cada bloque será un párrafo.',
    multiline: true,
    /* El mismo tope que `eventContentDraftSchema`. Si uno de los dos cambia, cambian los dos. */
    maxLength: 400,
  },
  date: { label: 'Fecha', native: 'date', required: true },
  time: { label: 'Hora', native: 'time', required: true },
  city: { label: 'Ciudad' },
  heroImageUrl: { label: 'Foto de la portada', help: 'JPG, PNG o WebP, hasta 10 MB.' },
  storyImageUrl: { label: 'Foto de la historia' },
  closingImageUrl: { label: 'Foto del cierre' },
  /* Neutra a propósito: según el plan, el campo va en la confirmación o en el pie. */
  contactWhatsapp: {
    label: 'WhatsApp',
    help: 'Para que tus invitados te escriban o te confirmen. 10 dígitos; la lada 52 la ponemos nosotros.',
  },
  contactPhone: { label: 'Teléfono' },
  contactInstagram: { label: 'Instagram' },
  rsvpDeadline: { label: 'Fecha límite para confirmar', help: 'Opcional.', native: 'date' },
  musicUrl: {
    label: 'Música de fondo',
    help: 'El enlace directo a un archivo de audio (.mp3). Los de YouTube, Spotify o Drive no suenan en la invitación.',
  },
  musicTitle: { label: 'Nombre de la canción', help: 'Opcional. Se lee junto al botón de la música.' },
  musicVolume: { label: 'Volumen' },
};

/**
 * Cómo se llama cada icono en el selector de un detalle. El orden es el de uso más frecuente en
 * una invitación, no el alfabético: lo primero que se busca es el estacionamiento y los regalos.
 */
const ICON_OPTIONS: readonly { readonly value: BlockIcon; readonly label: string }[] = [
  { value: 'info', label: 'Información' },
  { value: 'parking', label: 'Estacionamiento' },
  { value: 'gift', label: 'Regalos' },
  { value: 'dress', label: 'Vestimenta' },
  { value: 'guests', label: 'Invitados / niños' },
  { value: 'church', label: 'Ceremonia' },
  { value: 'location', label: 'Lugar' },
  { value: 'car', label: 'Transporte' },
  { value: 'food', label: 'Comida' },
  { value: 'toast', label: 'Brindis' },
  { value: 'cake', label: 'Pastel' },
  { value: 'music', label: 'Música' },
  { value: 'party', label: 'Fiesta' },
  { value: 'camera', label: 'Fotos' },
  { value: 'flowers', label: 'Flores' },
  { value: 'heart', label: 'Corazón' },
  { value: 'sparkles', label: 'Destellos' },
  { value: 'calendar', label: 'Fecha' },
  { value: 'clock', label: 'Hora' },
  { value: 'phone', label: 'Teléfono' },
];

/** El ejemplo de un campo, si lo hay. Los que no lo tienen —fechas, fotos— no lo necesitan. */
function exampleOf(field: EventFieldKey, examples: EventFieldExamples): string | undefined {
  if (field in examples) return examples[field as keyof EventFieldExamples];

  return PLACEHOLDERS[field];
}

/** Un valor del borrador como texto de un campo. El volumen es el único número. */
function textOf(value: string | number | null): string | null {
  return typeof value === 'number' ? String(value) : value;
}

/** Cuántas fotos admite la galería. El mismo tope que `eventCollectionsSchema`. */
const GALLERY_MAX = 60;

/** Los ejemplos que no dependen del tipo de evento: formatos, no contenido. */
const PLACEHOLDERS: Readonly<Partial<Record<EventFieldKey, string>>> = {
  contactWhatsapp: '529991234567',
  contactPhone: '999 123 4567',
  contactInstagram: '@anaydiego',
  musicUrl: 'https://…/cancion.mp3',
};

export function StepFields({
  step,
  draft,
  errors,
  examples,
  labels,
  singleCelebrant,
  timeZone,
  collections,
  setCollections,
  blockTexts,
  texts,
  onTextChange,
  lists,
  setLists,
  uploadImage,
  uploadMusic,
  onEdit,
  dateTime,
  onQuietEdit,
  textFields = 'all',
  textOverrides,
  pendingExamples,
  dismissExample,
  registryId,
}: {
  readonly step: ContentStep;
  readonly draft: EventContentDraft;
  readonly errors: Readonly<Record<string, string>>;
  readonly examples: EventFieldExamples;
  /** Los rótulos que cambian con el tipo de evento. Lo que no esté aquí usa el de `FIELD_UI`. */
  readonly labels: Readonly<Record<string, string>>;
  /**
   * Si esta celebración tiene un festejado con nombre y apellidos, o celebra a una pareja.
   * De ello dependen dos campos de la portada. Ver `domain/events/content-hints.ts`.
   */
  readonly singleCelebrant: boolean;
  readonly timeZone: string;
  readonly collections: EditableCollections;
  readonly setCollections: Dispatch<SetStateAction<EditableCollections>>;
  readonly blockTexts: readonly EditableBlockTexts[];
  readonly texts: Readonly<Record<string, Record<string, string>>>;
  readonly onTextChange: (blockKey: string, field: string, value: string) => void;
  readonly lists: EditableBlockLists;
  readonly setLists: Dispatch<SetStateAction<EditableBlockLists>>;
  /** Sube una foto del evento. Ver `ImageUpload`. */
  readonly uploadImage: UploadImage;
  /** Sube la canción. Sin esto, el campo de la música no se pinta. Ver `MusicField`. */
  readonly uploadMusic?: UploadMusic;
  /** Avisa al guardado automático de un cambio que no viene de teclear. */
  readonly onEdit: () => void;
  /**
   * La fecha y la hora como estado del asistente, para que la portada y el paso «Fecha» enseñen
   * y editen el mismo valor (ver `StepField.mirror`). Sin esto, las copias no se pintan.
   */
  readonly dateTime?: {
    readonly values: Readonly<Record<'date' | 'time', string>>;
    readonly onChange: (field: 'date' | 'time', value: string) => void;
  };
  /** Como `onEdit`, pero sin recargar la vista previa: el volumen de la música. */
  readonly onQuietEdit?: () => void;
  /**
   * Qué textos de la sección se pintan. `'all'` en el editor del admin; el formulario del cliente
   * deja los textos para su etapa «Personalizar textos» y aquí solo enseña los que son contenido
   * suyo (el título y la descripción de la vestimenta).
   */
  readonly textFields?: 'all' | readonly string[];
  /** Rótulos y ejemplos distintos para algunos textos, por nombre de campo. */
  readonly textOverrides?: Readonly<
    Record<string, { readonly label?: string; readonly placeholder?: string; readonly help?: string }>
  >;
  /** Las listas que todavía enseñan su fila de ejemplo. Ver `list-examples.ts`. */
  readonly pendingExamples?: ReadonlySet<ExampleKey>;
  readonly dismissExample?: (key: ExampleKey) => void;
  /**
   * La variante elegida **ahora** en el selector (`hero.classic`), aunque no se haya guardado. Los
   * campos que solo aplican a algunas variantes se enseñan o esconden con ella. Sin esto, la
   * guardada.
   */
  readonly registryId?: string;
}) {
  /** La fila de ejemplo de una lista, si sigue pendiente. */
  function exampleFor<K extends ExampleKey>(key: K) {
    return pendingExamples?.has(key) && dismissExample
      ? { row: LIST_EXAMPLES[key], onDismiss: () => dismissExample(key) }
      : undefined;
  }

  const found = blockTexts.find((candidate) => candidate.blockKey === step.blockKey);
  const shown = (name: string) => textFields === 'all' || textFields.includes(name);
  const block: EditableBlockTexts | undefined = found && {
    ...found,
    fields: found.fields
      .filter((field) => shown(field.name) && fieldAppliesTo(field, registryId ?? found.registryId))
      .map((field) => ({ ...fieldFor(field, registryId ?? found.registryId), ...textOverrides?.[field.name] })),
  };

  /*
   * La fecha y la hora se piden juntas, en dos controles y como texto. La conversión al instante
   * la hace Postgres con la zona del evento: ver `event-content-draft.ts` para por qué hacerla en
   * el navegador guardaría la boda a otra hora para quien capture desde otro huso.
   */
  const pairs: readonly (readonly EventFieldKey[])[] = [['date', 'time']];

  /* Los textos del bloque que el paso coloca él mismo, entre los campos del evento. El resto se
     pintan al final: así esta pantalla no tiene que enumerar los rótulos de las doce secciones. */
  const placed = new Set(
    step.fields.filter((field) => field.from === 'block').map((field) => field.key),
  );
  const trailing = block?.fields.filter((field) => !placed.has(field.name)) ?? [];

  return (
    <>
      {renderFields()}
      {renderCollection()}
      {renderList()}
      {block && trailing.length > 0 && renderTexts(block, trailing)}
    </>
  );

  function renderFields(): ReactNode {
    /* Los apellidos y el nombre completo solo donde hay **un** festejado: en una boda se
       anuncia «Ana y Diego» —dos personas en un renglón—, así que no hay apellido que pedir ni
       nada que recomponer, y los dos campos solo invitan a llenarlos mal. */
    const asked = step.fields.filter(
      (field) =>
        /* Una copia solo se pinta si el asistente comparte el valor; si no, no habría con qué
           sincronizarla y lo escrito en ella se perdería. */
        (field.from === 'block' || !field.mirror || dateTime !== undefined) &&
        (field.from === 'block' ||
          singleCelebrant ||
          (field.key !== 'celebrantLastName' && field.key !== 'celebrantFullName')),
    );
    const mirrored = new Set(
      asked.flatMap((field) => (field.from === 'event' && field.mirror ? [field.key] : [])),
    );
    const eventKeys = asked
      .filter((field) => field.from === 'event')
      .map((field) => field.key as EventFieldKey);
    const painted = new Set<EventFieldKey>();

    return asked.map((field) => {
      if (field.from === 'block') {
        const only = block?.fields.find((candidate) => candidate.name === field.key);

        /* Un texto que el contrato del bloque ya no tiene: el paso lo nombra y no existe. No se
           pinta y no se rompe — es un desajuste del catálogo, no del contenido de nadie. */
        return block && only ? renderTexts(block, [only]) : null;
      }

      const key = field.key as EventFieldKey;

      if (painted.has(key)) return null;

      const pair = pairs.find((candidates) => candidates.includes(key));

      if (pair && pair.every((candidate) => eventKeys.includes(candidate))) {
        for (const candidate of pair) painted.add(candidate);

        return (
          <div className="content-editor__row" key={pair.join('-')}>
            {pair.map((candidate) => renderField(candidate, mirrored.has(candidate)))}
          </div>
        );
      }

      painted.add(key);

      return renderField(key, mirrored.has(key));
    });
  }

  /** Uno o varios textos de la sección, con la misma envoltura en los dos casos. */
  function renderTexts(
    target: EditableBlockTexts,
    fields: readonly EditableBlockTexts['fields'][number][],
  ): ReactNode {
    return (
      <BlockTextFields
        key={`textos-${fields.map((field) => field.name).join('-')}`}
        block={target}
        fields={fields}
        values={texts[target.blockKey] ?? {}}
        errors={errors}
        onChange={(name, value) => onTextChange(target.blockKey, name, value)}
      />
    );
  }

  function renderField(field: EventFieldKey, mirror = false): ReactNode {
    const ui = FIELD_UI[field];

    /* La canción y su volumen van juntos en un solo control: el volumen se ajusta oyéndola. */
    if (field === 'musicVolume') return null;

    if (field === 'musicUrl') {
      return uploadMusic ? (
        <MusicField
          key={field}
          initialUrl={draft.musicUrl}
          initialVolume={draft.musicVolume}
          error={errors.musicUrl ?? errors.musicVolume}
          upload={uploadMusic}
          onEdit={onEdit}
          onQuietEdit={onQuietEdit ?? onEdit}
        />
      ) : null;
    }

    if (ui.native) {
      const help = field === 'time' ? `Hora local de ${timeZone}` : ui.help;

      return (
        <NativeField
          key={field}
          id={`content-${field}${mirror ? '-copia' : ''}`}
          label={labels[field] ?? ui.label}
          help={help}
          error={errors[field]}
        >
          {dateTime && (field === 'date' || field === 'time') ? (
            /* Controlado por el asistente: la copia del paso «Fecha» y el original de la portada
               son el mismo valor. Solo el original lleva `name` y viaja en el formulario; la copia
               avisa con `onEdit` porque su `input` no tiene nada que enviar, pero sí que guardar. */
            <input
              className="dash-native-input"
              type={ui.native}
              name={mirror ? undefined : field}
              value={dateTime.values[field]}
              onChange={(event) => dateTime.onChange(field, event.target.value)}
            />
          ) : (
            <input
              className="dash-native-input"
              type={ui.native}
              name={field}
              defaultValue={draft[field] ?? ''}
            />
          )}
        </NativeField>
      );
    }

    /* Las fotos sueltas se suben; ver `ImageUpload`. El enlace pegado sigue valiendo. */
    if (field.endsWith('ImageUrl')) {
      return (
        <DraftImageField
          key={field}
          name={field}
          label={labels[field] ?? ui.label}
          help={ui.help}
          initial={textOf(draft[field])}
          error={errors[field]}
          upload={uploadImage}
          onEdit={onEdit}
        />
      );
    }

    return (
      <Field
        key={field}
        name={field}
        label={labels[field] ?? ui.label}
        help={ui.help}
        placeholder={exampleOf(field, examples)}
        required={ui.required}
        multiline={ui.multiline}
        maxLength={ui.maxLength}
        initial={textOf(draft[field])}
        errors={errors}
      />
    );
  }

  /**
   * La lista que la sección guarda en su `config`: los detalles o los colores de la vestimenta.
   * Ver `domain/events/event-block-lists.ts` para por qué no son colecciones del evento.
   */
  function renderList(): ReactNode {
    if (step.list === 'details') {
      return (
        <CollectionEditor<DetailItem>
          title="Los detalles"
          description="Avisos cortos: estacionamiento, regalos, si pueden ir niños. Un título y una frase."
          rows={lists.details ?? []}
          example={exampleFor('details')}
          max={BLOCK_LIST_MAX.details}
          addLabel="Añadir un detalle"
          emptyLabel="Todavía no hay detalles. Añade al menos uno."
          rowTitle={(row) => row.title}
          makeEmpty={() => ({ icon: 'info', title: '', description: null, action: null })}
          onChange={(details) => setLists((current) => ({ ...current, details }))}
          renderRow={(row, index, update) => (
            <>
              <div className="content-editor__row">
                <RowField
                  label="Título"
                  error={errors[`lists.details.${index}.title`]}
                  value={row.title}
                  onChange={(title) => update({ title: title ?? '' })}
                  placeholder="Estacionamiento"
                />
                <RowField
                  label="Icono"
                  error={errors[`lists.details.${index}.icon`]}
                  node={
                    <Select
                      value={row.icon}
                      onChange={(icon) => update({ icon })}
                      style={{ width: '100%' }}
                      options={ICON_OPTIONS.map((option) => ({ ...option }))}
                    />
                  }
                />
              </div>
              <RowField
                label="Descripción"
                error={errors[`lists.details.${index}.description`]}
                value={row.description ?? ''}
                onChange={(description) => update({ description })}
                placeholder="Hay lugar dentro de la hacienda, sin costo."
              />
            </>
          )}
        />
      );
    }

    if (step.list === 'dresscode') {
      return (
        <CollectionEditor<DresscodeSwatch>
          title="Los colores"
          description="Entre dos y seis. Con nombre, la sección también se entiende sin ver el color."
          rows={lists.dresscode ?? []}
          example={exampleFor('dresscode')}
          max={BLOCK_LIST_MAX.dresscode}
          addLabel="Añadir un color"
          emptyLabel="Todavía no hay colores. Añade al menos dos."
          rowTitle={(row, index) => row.label || row.color || `Color ${index + 1}`}
          makeEmpty={() => ({ color: '#c9a227', label: null, finish: 'flat' })}
          onChange={(dresscode) => setLists((current) => ({ ...current, dresscode }))}
          renderRow={(row, index, update) => (
            <div className="content-editor__row">
              <RowField
                label="Color"
                error={errors[`lists.dresscode.${index}.color`]}
                node={
                  <input
                    className="dash-native-input"
                    type="color"
                    value={row.color}
                    onChange={(event) => update({ color: event.target.value })}
                  />
                }
              />
              <RowField
                label="Nombre"
                error={errors[`lists.dresscode.${index}.label`]}
                value={row.label ?? ''}
                onChange={(label) => update({ label })}
                placeholder="Verde oliva"
              />
              <RowField
                label="Acabado"
                error={errors[`lists.dresscode.${index}.finish`]}
                node={
                  <Select
                    value={row.finish}
                    onChange={(finish) => update({ finish })}
                    style={{ width: '100%' }}
                    options={[
                      { value: 'flat', label: 'Liso' },
                      { value: 'metallic', label: 'Metálico' },
                    ]}
                  />
                }
              />
            </div>
          )}
        />
      );
    }

    if (step.list === 'protagonists') {
      return (
        <CollectionEditor<Protagonist>
          title="Las personas"
          description="Quién celebra, en el orden en que quieres presentarlos: la novia y el novio, o la quinceañera y sus papás."
          rows={lists.protagonists ?? []}
          example={exampleFor('protagonists')}
          max={BLOCK_LIST_MAX.protagonists}
          addLabel="Añadir una persona"
          emptyLabel="Todavía no hay nadie. Añade al menos una persona."
          rowTitle={(row, index) => row.name || row.role || `Persona ${index + 1}`}
          makeEmpty={() => ({ role: null, name: '', bio: null, image: null })}
          onChange={(protagonists) => setLists((current) => ({ ...current, protagonists }))}
          renderRow={(row, index, update) => (
            <>
              <ImageUpload
                label="Retrato"
                help="Opcional. Sin foto, el marco se queda con el color del tema."
                error={errors[`lists.protagonists.${index}.image`]}
                value={row.image?.url ?? ''}
                upload={uploadImage}
                onChange={(url) =>
                  update({
                    image: url ? { url, alt: row.image?.alt ?? `Retrato de ${row.name || 'la persona'}` } : null,
                  })
                }
              />
              <div className="content-editor__row">
                <RowField
                  label="Papel"
                  help="Lo que va encima del nombre."
                  error={errors[`lists.protagonists.${index}.role`]}
                  value={row.role ?? ''}
                  onChange={(role) => update({ role })}
                  placeholder="La novia"
                />
                <RowField
                  label="Nombre"
                  error={errors[`lists.protagonists.${index}.name`]}
                  value={row.name}
                  onChange={(name) => update({ name: name ?? '' })}
                  placeholder="Ana Villanueva"
                />
              </div>
              <RowField
                label="Unas líneas"
                help="Opcional. En primera persona se lee mejor."
                error={errors[`lists.protagonists.${index}.bio`]}
                value={row.bio ?? ''}
                onChange={(bio) => update({ bio })}
                placeholder="Nos conocimos en un concierto al que ninguno de los dos quería ir."
              />
            </>
          )}
        />
      );
    }

    if (step.list === 'gifts') {
      return (
        <CollectionEditor<GiftRegistry>
          title="Las mesas"
          description="Dónde pueden regalarles: una tienda con su número de evento, la lluvia de sobres o una transferencia. Puedes dejarla vacía y quedarse solo con el mensaje."
          rows={lists.gifts ?? []}
          example={exampleFor('gifts')}
          max={BLOCK_LIST_MAX.gifts}
          addLabel="Añadir una mesa"
          emptyLabel="Sin mesas: la sección muestra solo el mensaje."
          rowTitle={(row, index) => row.label || `Mesa ${index + 1}`}
          makeEmpty={() => ({ label: '', detail: null, action: null })}
          onChange={(gifts) => setLists((current) => ({ ...current, gifts }))}
          renderRow={(row, index, update) => (
            <>
              <div className="content-editor__row">
                <RowField
                  label="Dónde"
                  error={errors[`lists.gifts.${index}.label`]}
                  value={row.label}
                  onChange={(label) => update({ label: label ?? '' })}
                  placeholder="Liverpool"
                />
                <RowField
                  label="Dato"
                  help="El número de evento, la cuenta o cuándo se entregan."
                  error={errors[`lists.gifts.${index}.detail`]}
                  value={row.detail ?? ''}
                  onChange={(detail) => update({ detail })}
                  placeholder="Evento 51234567"
                />
              </div>
              <RowField
                label="Enlace a la mesa"
                help="Opcional. La dirección de la página de la tienda."
                error={errors[`lists.gifts.${index}.action.href`]}
                value={row.action?.href ?? ''}
                onChange={(href) => update({ action: href ? { label: 'Ver mesa', href } : null })}
                placeholder="https://mesaderegalos.liverpool.com.mx/…"
              />
            </>
          )}
        />
      );
    }

    return null;
  }

  /** La lista ordenada de este paso, si tiene una. Las tres son las de siempre. */
  function renderCollection(): ReactNode {
    if (step.collection === 'venues') {
      /* Sin variante conocida se ofrece: la mayoría de los diseños de sedes la pintan. */
      const venuePhoto = !registryId || !LOCATION_VARIANTS_WITHOUT_PHOTO.includes(registryId);

      return (
        <CollectionEditor<VenueRow>
          title="Sedes"
          description="La ceremonia, la recepción, lo que haga falta. Salen en el orden en que las pongas."
          rows={collections.venues}
          example={exampleFor('venues')}
          max={12}
          addLabel="Añadir una sede"
          emptyLabel="Todavía no hay ninguna sede."
          rowTitle={(row) => row.label || row.name}
          makeEmpty={() => ({
            id: null,
            kind: 'reception',
            label: '',
            name: '',
            address: null,
            detail: null,
            mapUrl: null,
            time: null,
            imageUrl: null,
            imageAlt: null,
          })}
          onChange={(venues) => setCollections((current) => ({ ...current, venues }))}
          renderRow={(row, index, update) => (
            <>
              <div className="content-editor__row">
                <RowField
                  label="Título"
                  error={errors[`venues.${index}.label`]}
                  value={row.label}
                  onChange={(label) => update({ label: label ?? '' })}
                  placeholder="Ceremonia religiosa"
                />
                <RowField
                  label="Clase"
                  error={errors[`venues.${index}.kind`]}
                  node={
                    <Select
                      value={row.kind}
                      onChange={(kind) => update({ kind })}
                      style={{ width: '100%' }}
                      options={[
                        { value: 'church', label: 'Ceremonia' },
                        { value: 'reception', label: 'Recepción' },
                        { value: 'other', label: 'Otro' },
                      ]}
                    />
                  }
                />
              </div>

              <RowField
                label="Nombre del lugar"
                error={errors[`venues.${index}.name`]}
                value={row.name}
                onChange={(name) => update({ name: name ?? '' })}
                placeholder="Parroquia de San Juan"
              />
              <RowField
                label="Dirección"
                error={errors[`venues.${index}.address`]}
                value={row.address ?? ''}
                onChange={(address) => update({ address })}
              />

              <div className="content-editor__row">
                <RowField
                  label="Hora"
                  help="Se aplica a la fecha del evento."
                  error={errors[`venues.${index}.time`]}
                  node={
                    <input
                      className="dash-native-input"
                      type="time"
                      value={row.time ?? ''}
                      onChange={(event) => update({ time: event.target.value || null })}
                    />
                  }
                />
                <RowField
                  label="Enlace al mapa"
                  error={errors[`venues.${index}.mapUrl`]}
                  value={row.mapUrl ?? ''}
                  onChange={(mapUrl) => update({ mapUrl })}
                  placeholder="https://maps.google.com/…"
                />
              </div>

              <RowField
                label="Nota"
                help="«Estacionamiento por la calle 60»."
                error={errors[`venues.${index}.detail`]}
                value={row.detail ?? ''}
                onChange={(detail) => update({ detail })}
              />

              {venuePhoto && (
                <ImageUpload
                  label="Foto del lugar (opcional)"
                  help="El diseño la usa de fondo o junto a los datos de la sede. Sin foto, se adapta."
                  error={errors[`venues.${index}.imageUrl`]}
                  value={row.imageUrl ?? ''}
                  upload={uploadImage}
                  onChange={(imageUrl) => update({ imageUrl: imageUrl || null })}
                />
              )}
            </>
          )}
        />
      );
    }

    if (step.collection === 'schedule') {
      return (
        <CollectionEditor<ScheduleRow>
          title="Qué pasa y cuándo"
          description="La hora se escribe tal cual: «7:00 pm», «al caer la tarde»."
          rows={collections.schedule}
          example={exampleFor('schedule')}
          max={30}
          addLabel="Añadir un momento"
          emptyLabel="Todavía no hay cronograma."
          rowTitle={(row) => row.title}
          makeEmpty={() => ({ id: null, timeLabel: '', title: '', description: null, icon: null })}
          onChange={(schedule) => setCollections((current) => ({ ...current, schedule }))}
          renderRow={(row, index, update) => (
            <>
              <div className="content-editor__row">
                <RowField
                  label="Hora"
                  error={errors[`schedule.${index}.timeLabel`]}
                  value={row.timeLabel}
                  onChange={(timeLabel) => update({ timeLabel: timeLabel ?? '' })}
                  placeholder="7:00 pm"
                />
                <RowField
                  label="Qué pasa"
                  error={errors[`schedule.${index}.title`]}
                  value={row.title}
                  onChange={(title) => update({ title: title ?? '' })}
                  placeholder="Cóctel de bienvenida"
                />
              </div>

              <RowField
                label="Detalle"
                error={errors[`schedule.${index}.description`]}
                value={row.description ?? ''}
                onChange={(description) => update({ description })}
              />
            </>
          )}
        />
      );
    }

    if (step.collection === 'gallery') {
      return (
        <>
        <GalleryUploadButton
          upload={uploadImage}
          remaining={GALLERY_MAX - collections.gallery.length}
          onUploaded={(url) =>
            setCollections((current) => ({
              ...current,
              gallery: [...current.gallery, { id: null, url, altText: null, caption: null }],
            }))
          }
        />
        <CollectionEditor<GalleryRow>
          title="Galería"
          description="Opcional. Las fotos que se ven en la sección de galería, en este orden. Sin fotos, la sección no aparece en la invitación."
          rows={collections.gallery}
          max={GALLERY_MAX}
          addLabel="Añadir una foto"
          emptyLabel="Sin fotos: la galería no aparecerá en la invitación."
          rowTitle={(row, index) => row.caption || row.altText || `Foto ${index + 1}`}
          makeEmpty={() => ({ id: null, url: '', altText: null, caption: null })}
          onChange={(gallery) => setCollections((current) => ({ ...current, gallery }))}
          renderRow={(row, index, update) => (
            <>
              <ImageUpload
                label="Foto"
                error={errors[`gallery.${index}.url`]}
                value={row.url}
                upload={uploadImage}
                onChange={(url) => update({ url })}
              />
              <div className="content-editor__row">
                <RowField
                  label="Descripción"
                  help="Para quien no puede ver la foto."
                  error={errors[`gallery.${index}.altText`]}
                  value={row.altText ?? ''}
                  onChange={(altText) => update({ altText })}
                />
                <RowField
                  label="Pie de foto"
                  error={errors[`gallery.${index}.caption`]}
                  value={row.caption ?? ''}
                  onChange={(caption) => update({ caption })}
                />
              </div>
            </>
          )}
        />
        </>
      );
    }

    return null;
  }
}
