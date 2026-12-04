'use client';

import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { Alert, Button } from 'antd';
import { ArrowLeft, ArrowRight, Check, ExternalLink } from 'lucide-react';
import type { BlockVariantChoices } from '@/domain/events/block-variants';
import type { EditableBlockLists } from '@/domain/events/event-block-lists';
import {
  eventFieldExamples,
  eventFieldLabels,
  hasSingleCelebrant,
} from '@/domain/events/content-hints';
import type { ContentStep } from '@/domain/events/content-steps';
import type { EventCollections } from '@/domain/events/event-collections';
import type { EditableBlockTexts } from '@/domain/events/event-block-texts';
import type { EventContentDraft } from '@/domain/events/event-content-draft';
import type { ImageUploadResult } from '@/domain/media/uploaded-image';
import { PageHeader } from '../../primitives/PageHeader';
import { SectionCard } from '../../primitives/SectionCard';
import type { UploadImage } from './ImageUpload';
import { makeMusicUploader, type MusicActions } from './music-upload';
import { StepFields } from './StepFields';
import type { EditableCollections } from './fields';
import { VariantPicker } from './VariantPicker';
import { stepExampleKey, useListExamples } from './list-examples';
import { currentRegistryId, useVariantToggles } from './variant-toggles';
import { isStepHidden, submittedPayload, useHiddenSections } from './hidden-sections';
import { HiddenOriginalFields, HiddenSectionNote, SectionSwitch } from './section-visibility';
import '../content-editor.css';

/**
 * El editor de contenido, un paso por sección de la invitación.
 *
 * Sustituye al formulario largo, y no por gusto: aquel agrupaba por **tipo de dato** —«Fotos»
 * juntaba la portada, la historia y la galería— cuando quien lo llena piensa por **sección**, que
 * es lo que su invitado va a ver. Con un paso por sección y esa misma sección pintada al lado, el
 * paso se explica solo y no hay que buscarla desplazándose.
 *
 * Los pasos salen de los bloques del evento (`domain/events/content-steps.ts`), así que el plan y
 * la plantilla los deciden sin que esta pantalla pregunte nada: una plantilla sin historia no
 * tiene paso de historia y un plan Esencial no enseña el de bienvenida.
 *
 * ## Todos los pasos están montados, solo uno se ve
 *
 * Es la decisión que sostiene lo demás. Un formulario que desmonta el paso anterior pierde sus
 * campos del `FormData` —y con ellos lo que se envía—, así que cada paso tendría que guardar solo
 * lo suyo con un esquema recortado, y habría doce esquemas donde hay uno. Escondiendo en lugar de
 * desmontar, cada guardado manda el formulario **entero**: una sola validación, un solo camino de
 * escritura, y volver atrás no pierde nada aunque no se haya guardado.
 *
 * El precio es que un campo obligatorio escondido bloquearía el envío del navegador sin poder
 * enfocarlo, así que el atributo `required` no se escribe: la validación de verdad es la del
 * servidor, que además contesta en castellano. Ver `fields.tsx`.
 *
 * ## Cada «Siguiente» guarda
 *
 * Y solo avanza si el servidor dijo que sí. Nadie pierde siete pasos por cerrar una pestaña, y el
 * render del paso siguiente ya sale con lo guardado. Si algo no valida, el paso no cambia y el
 * motivo aparece junto a su campo — o, si el campo era de otro paso, con el aviso que lleva hasta
 * él.
 *
 * ## Y mientras se escribe, el borrador se guarda solo
 *
 * Al dejar de teclear —poco menos de un segundo— el formulario se envía en silencio y el marco
 * recarga. Sin eso, la vista previa solo se ponía al día al pulsar «Siguiente», y como eso además
 * cambia de paso, **nunca se llegaba a ver lo que se acababa de escribir**: había que volver
 * atrás para mirarlo.
 *
 * Lo que **no** se hace es ensamblar la invitación en el navegador, que era la otra forma de
 * conseguir lo mismo. Eso significaría una segunda implementación del ensamblado —la del servidor
 * y la del cliente— y el día que divergieran, la vista previa mentiría. Que mienta es el único
 * fallo que una vista previa no se puede permitir. Guardando el borrador, lo que se ve es lo que
 * hay.
 *
 * El guardado automático es **mudo**: no pinta el aviso de arriba ni marca campos en rojo. Llama
 * a la acción directamente en vez de pasar por `useActionState`, así que su resultado no toca el
 * estado del formulario. Es deliberado — mientras alguien teclea su nombre, el campo pasa por
 * «vacío», y un formulario que grita a media palabra es peor que uno que espera. Quien informa es
 * el guardado explícito.
 *
 * ## La palomita de un paso dice si la sección está completa
 *
 * No que ya se pasó por ella. Antes se marcaba todo lo que quedaba a la izquierda del paso actual,
 * y eso llevaba a ver nueve palomitas y un «todavía falta información» al intentar publicar. Ahora
 * cada paso trae lo que le falta (`ContentStep.missing`, la misma regla que la publicación) y se
 * pinta como completo, pendiente u opcional —este último cuando el plan del evento no incluye la
 * sección y, por tanto, no hace falta llenarla para publicar—.
 *
 * ## El último paso es la invitación entera
 *
 * Ahí va el render completo y las acciones que cierran el trabajo: **publicar** si mira un admin,
 * **mandar a revisión** si mira el cliente. Las dos llegan en `banner`, que es lo que ya montaban
 * las dos páginas antes de esto.
 */
/**
 * Cuánto se espera desde la última tecla antes de guardar solo.
 *
 * Novecientos milisegundos es el hueco que deja alguien que **terminó** una frase, no el que hay
 * entre dos palabras. Más corto guarda a media palabra y recarga el marco mientras se escribe;
 * más largo y deja de sentirse como respuesta a lo que uno acaba de hacer.
 */
const AUTOSAVE_DELAY_MS = 900;

export function ContentWizard({
  eventId,
  draft,
  eventTypeKey,
  steps: allSteps,
  collections: initialCollections,
  blockTexts,
  blockLists,
  timeZone,
  action,
  uploadAction,
  musicActions,
  initialState,
  title = 'Contenido',
  description = 'Lo que dice tu invitación, sección por sección. El diseño lo ponemos nosotros.',
  previewUrl,
  banner,
  headerActions,
  openAtPreview = false,
  variants = null,
}: {
  readonly eventId: string;
  readonly draft: EventContentDraft;
  readonly eventTypeKey: string;
  readonly steps: readonly ContentStep[];
  readonly collections: EventCollections;
  readonly blockTexts: readonly EditableBlockTexts[];
  /** Los detalles y los colores, que viven en el `config` de su sección. */
  readonly blockLists: EditableBlockLists;
  readonly timeZone: string;
  readonly action: (state: ContentState, formData: FormData) => Promise<ContentState>;
  /** Sube una foto: recibe `eventId` y `file`. Ver `ImageUpload`. */
  readonly uploadAction: (formData: FormData) => Promise<ImageUploadResult>;
  /** Las acciones para subir la canción. Ver `music-upload.ts`. */
  readonly musicActions: MusicActions;
  readonly initialState: ContentState;
  readonly title?: string;
  readonly description?: string;
  readonly previewUrl?: string;
  /** Las acciones que cierran: publicar o mandar a revisión. Se pintan en el último paso. */
  readonly banner?: ReactNode;
  /**
   * Lo que tiene que estar a mano en **todos** los pasos, en la cabecera: el enlace para que el
   * cliente llene su información. No va en `banner` porque no cierra nada; delega la captura.
   */
  readonly headerActions?: ReactNode;
  /**
   * Abrir directamente en la vista previa.
   *
   * Es para el admin que entra a revisar un evento que ya le mandaron: lo que tiene que hacer es
   * mirar la invitación y publicarla, no recorrer once pasos de captura. Los pasos siguen ahí
   * para corregir algo, pero no son el camino.
   */
  readonly openAtPreview?: boolean;
  /**
   * Las variantes elegibles por sección, si el plan permite cambiarlas (`null` si no). El selector
   * va encima del teléfono y su elección viaja en el mismo guardado que lo demás.
   */
  readonly variants?: readonly BlockVariantChoices[] | null;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);

  /* Las secciones que se arreglan en la vista previa (`ContentStep.inPreview`) no son pasos de la
     tira: van debajo de la invitación entera. Para guardar cuentan como cualquier otra. */
  const steps = useMemo(() => allSteps.filter((candidate) => !candidate.inPreview), [allSteps]);
  const previewSections = useMemo(() => allSteps.filter((candidate) => candidate.inPreview), [allSteps]);

  const [collections, setCollections] = useState<EditableCollections>(initialCollections);
  const [texts, setTexts] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(blockTexts.map((block) => [block.blockKey, { ...block.values }])),
  );

  const [lists, setLists] = useState<EditableBlockLists>(blockLists);

  /* Las filas de ejemplo de las listas vacías: solo en pantalla. Ver `list-examples.ts`. */
  const { pending: pendingExamples, dismiss: dismissExample } = useListExamples(
    steps,
    blockLists,
    initialCollections,
  );
  /* El aviso cuando se intenta guardar con un ejemplo puesto. */
  const [exampleWarning, setExampleWarning] = useState<string | null>(null);

  /* La variante elegida por sección. Cambiarla cuenta como edición: el guardado automático la
     escribe y el marco recarga con el componente nuevo. */
  const [variantChoice, setVariantChoice] = useState<Record<string, string>>(() =>
    Object.fromEntries((variants ?? []).map((choice) => [choice.blockKey, choice.current])),
  );

  /* Los sí/no que dependen de la variante (los efectos de la portada): al cambiar de variante se
     recuerda lo de la que se deja y se pone lo de la nueva. Ver `variant-toggles.ts`. */
  const swapToggles = useVariantToggles(blockTexts, variants);

  const changeVariant = (blockKey: string, variantKey: string) => {
    const from = variantChoice[blockKey];
    const toggles = from ? swapToggles(blockKey, from, variantKey, texts[blockKey] ?? {}) : null;

    if (toggles) setTexts((current) => ({ ...current, [blockKey]: { ...current[blockKey], ...toggles } }));
    setVariantChoice((currentChoice) => ({ ...currentChoice, [blockKey]: variantKey }));
    /* Todo cambio recarga la vista previa salvo los de `markQuietEdit`. */
    reloadWanted.current = true;
    setEdits((count) => count + 1);
  };

  const lastStep = Math.max(steps.length - 1, 0);
  const [step, setStep] = useState(openAtPreview ? lastStep : 0);

  /*
   * Avanzar es consecuencia de guardar, no del clic. El botón marca la intención y el efecto la
   * cumple cuando el servidor contesta que guardó: así un error de validación deja el paso donde
   * estaba, con el motivo a la vista, en lugar de pasar de página dejándolo atrás.
   */
  const wantsNext = useRef(false);

  useEffect(() => {
    if (state.status === 'success' && wantsNext.current) {
      wantsNext.current = false;
      setStep((current) => Math.min(current + 1, lastStep));
    }
  }, [state, lastStep]);

  /*
   * El guardado automático. `edits` sube con cada pulsación —el `onInput` del formulario entero,
   * que recoge los campos sin controlar— y con cada cambio de las listas y los textos, que sí
   * viven en estado. El efecto de abajo espera a que pare y entonces guarda.
   */
  const [edits, setEdits] = useState(0);
  /* Sube solo cuando un guardado automático terminó bien. Es lo que recarga el marco: con el
     contador de pulsaciones, el `<iframe>` se habría remontado en cada tecla. */
  const [autosaved, setAutosaved] = useState(0);
  const [autosave, setAutosave] = useState<'idle' | 'saving'>('idle');
  /* La fecha y la hora, compartidas entre la portada y el paso «Fecha». Ver `StepField.mirror`. */
  const [when, setWhen] = useState<Record<'date' | 'time', string>>(() => ({
    date: draft.date ?? '',
    time: draft.time ?? '',
  }));
  const dateTime = useMemo(
    () => ({
      values: when,
      onChange: (field: 'date' | 'time', value: string) => setWhen((current) => ({ ...current, [field]: value })),
    }),
    [when],
  );
  const formRef = useRef<HTMLFormElement>(null);
  /* Hasta qué edición se guardó ya. Sin esto, al terminar un guardado explícito el efecto se
     vuelve a montar y escribe otra vez exactamente lo mismo. */
  const saved = useRef(0);
  /* Si desde el último guardado hubo algún cambio que el marco tenga que enseñar. Ver `markQuietEdit`. */
  const reloadWanted = useRef(false);

  /*
   * Añadir una foto, reordenar el cronograma o quitar una sede **no** disparan un `input`: son
   * botones. Por eso las dos escrituras de estado avisan por su cuenta, y así el guardado
   * automático tampoco se pierde esos cambios.
   */
  const changeCollections: Dispatch<SetStateAction<EditableCollections>> = (value) => {
    setCollections(value);
    /* Todo cambio recarga la vista previa salvo los de `markQuietEdit`. */
    reloadWanted.current = true;
    setEdits((count) => count + 1);
  };

  const changeLists: Dispatch<SetStateAction<EditableBlockLists>> = (value) => {
    setLists(value);
    /* Todo cambio recarga la vista previa salvo los de `markQuietEdit`. */
    reloadWanted.current = true;
    setEdits((count) => count + 1);
  };

  const changeText = (blockKey: string, field: string, value: string) => {
    setTexts((currentTexts) => ({
      ...currentTexts,
      [blockKey]: { ...currentTexts[blockKey], [field]: value },
    }));
    /* Todo cambio recarga la vista previa salvo los de `markQuietEdit`. */
    reloadWanted.current = true;
    setEdits((count) => count + 1);
  };

  /* Una foto subida o quitada cambia un campo oculto, que no dispara `input`. */
  const markEdited = () => {
    reloadWanted.current = true;
    setEdits((count) => count + 1);
  };
  /*
   * Un cambio que se guarda pero **no recarga** la vista previa: el volumen de la música. Se oye
   * al momento en el marco (ver `preview-music.ts`), y recargarlo cortaría la canción a media
   * frase cada vez que se mueve la barra.
   */
  const markQuietEdit = () => setEdits((count) => count + 1);

  /* Las secciones apagadas. Cambiar una cuenta como edición: el guardado automático la escribe y
     la vista previa deja de pintarla. Ver `hidden-sections.ts`. */
  const { hidden: hiddenSections, toggle: toggleSection } = useHiddenSections(allSteps, markEdited);
  const payload = submittedPayload({
    steps: allSteps,
    hidden: hiddenSections,
    texts,
    lists,
    collections,
    originalTexts: blockTexts,
    originalLists: blockLists,
    originalCollections: initialCollections,
  });

  /**
   * Si hay un ejemplo sin quitar en lo que se va a guardar: el paso actual, o todos los visibles
   * desde la vista previa. Devuelve el paso donde está, para llevar ahí a quien guarda.
   */
  const stepWithExample = (): number | null => {
    const candidates = onPreviewStep ? steps.map((_, index) => index) : [step];

    for (const index of candidates) {
      const candidate = steps[index];
      const key = candidate ? stepExampleKey(candidate) : null;

      if (candidate && key && pendingExamples.has(key) && !isStepHidden(candidate, hiddenSections)) return index;
    }

    return null;
  };

  const uploadMusic = makeMusicUploader(eventId, musicActions);

  const uploadImage: UploadImage = (file) => {
    const formData = new FormData();
    formData.set('eventId', eventId);
    formData.set('file', file);

    return uploadAction(formData);
  };

  useEffect(() => {
    if (edits === 0) return;

    const timer = setTimeout(() => {
      const form = formRef.current;

      /* Con un guardado explícito en vuelo no se pisa: ese ya está escribiendo lo mismo, y además
         es el que decide si se avanza de paso. */
      if (!form || isPending || saved.current === edits) return;

      saved.current = edits;
      setAutosave('saving');
      const reload = reloadWanted.current;
      reloadWanted.current = false;

      /*
       * La acción, llamada a mano y no por `useActionState`: así lo que conteste no sustituye al
       * estado del formulario y el guardado automático no puede pintar avisos ni marcar campos.
       * Ver la cabecera. Un fallo se traga a propósito —lo dirá el guardado explícito— y lo único
       * que cambia es que el marco no se recarga.
       */
      void action(initialState, new FormData(form))
        .then((result) => {
          setAutosave('idle');

          if (result.status !== 'success') {
            reloadWanted.current ||= reload;
            return;
          }

          if (reload) setAutosaved((value) => value + 1);
        })
        .catch(() => {
          setAutosave('idle');
          reloadWanted.current ||= reload;
        });
    }, AUTOSAVE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [edits, action, initialState, isPending]);

  /* El marco recarga su documento cuando cambia su `key`: al guardar —a mano o solo—, y al
     cambiar de paso. Son las tres veces que lo que enseña deja de ser lo que hay. */
  const current = steps[step];
  const previewKey = `${state.status}-${state.message}-${autosaved}-${current?.blockKey ?? 'todo'}`;
  const previewBase = previewUrl ?? `/panel/eventos/${eventId}/vista`;
  const previewSrc = current?.blockKey ? `${previewBase}?bloque=${current.blockKey}` : previewBase;

  const onPreviewStep = current?.blockKey === null;
  /* Solo hay selector si la sección tiene más de una variante que el plan alcance. */
  const currentVariants = variants?.find(
    (choice) => choice.blockKey === current?.blockKey && choice.options.length > 1,
  );
  const singleCelebrant = hasSingleCelebrant(eventTypeKey);
  const examples = eventFieldExamples(eventTypeKey);
  /* Los dos o tres rótulos que cambian con lo que se celebra. Ver `content-hints.ts`. */
  const labels = eventFieldLabels(eventTypeKey);

  /* La tarjeta de una sección: su interruptor, su aviso y sus campos. La usan los pasos y las
     secciones que viven en la vista previa. */
  const renderSection = (candidate: ContentStep) => (
    <SectionCard
      title={candidate.label}
      extra={
        candidate.hideable && (
          <SectionSwitch
            label={candidate.label}
            shown={!isStepHidden(candidate, hiddenSections)}
            onChange={(shown) => toggleSection(candidate.blockKey as string, shown)}
          />
        )
      }
    >
      {isStepHidden(candidate, hiddenSections) ? <HiddenSectionNote /> : <StepNotice step={candidate} />}
      {/* Apagada, sus campos no se envían: el `fieldset` deshabilitado los deja fuera
          del formulario y van los originales. */}
      <fieldset
        className="section-switch__body"
        disabled={isStepHidden(candidate, hiddenSections)}
      >
      <StepFields
        step={candidate}
        draft={draft}
        errors={state.errors}
        examples={examples}
        labels={labels}
        singleCelebrant={singleCelebrant}
        timeZone={timeZone}
        collections={collections}
        setCollections={changeCollections}
        blockTexts={blockTexts}
        texts={texts}
        onTextChange={changeText}
        lists={lists}
        setLists={changeLists}
        uploadImage={uploadImage}
        onEdit={markEdited}
        dateTime={dateTime}
        pendingExamples={pendingExamples}
        dismissExample={dismissExample}
        registryId={
          candidate.blockKey ? currentRegistryId(candidate.blockKey, variantChoice, undefined) : undefined
        }
      />
      </fieldset>
    </SectionCard>
  );

  return (
    <>
      <PageHeader title={title} description={description} actions={headerActions} />

      {state.status !== 'idle' && state.message && (
        <Alert
          className="content-editor__alert"
          type={state.status === 'success' ? 'success' : 'error'}
          title={state.message}
          showIcon
        />
      )}

      {exampleWarning && (
        <Alert
          className="content-editor__alert"
          type="warning"
          title={exampleWarning}
          showIcon
          closable
          onClose={() => setExampleWarning(null)}
        />
      )}

      {/*
        La tira de pasos. Se puede saltar a cualquiera sin guardar y no se pierde nada: todos
        están montados, así que sus valores siguen en el formulario y el siguiente guardado los
        manda igual.
      */}
      <nav className="wizard-steps" aria-label="Pasos del contenido">
        <ol className="wizard-steps__list">
          {steps.map((candidate, index) => {
            const status = isStepHidden(candidate, hiddenSections) ? 'hidden' : stepStatus(candidate);

            return (
              <li key={candidate.label}>
                <button
                  type="button"
                  className="wizard-steps__step"
                  data-state={index === step ? 'current' : status}
                  aria-current={index === step ? 'step' : undefined}
                  title={STATUS_TITLES[status]}
                  onClick={() => setStep(index)}
                >
                  <span className="wizard-steps__number">
                    {status === 'done' && index !== step ? <Check size={13} /> : index + 1}
                  </span>
                  {candidate.label}
                  {status === 'optional' && (
                    <span className="wizard-steps__tag">opcional</span>
                  )}
                  {status === 'hidden' && <span className="wizard-steps__tag">oculta</span>}
                  {/* El estado también en palabras: el color y el icono solos no le dicen nada a
                      un lector de pantalla. */}
                  <span className="dash-sr-only">{` (${STATUS_TITLES[status]})`}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="content-editor">
        <div className="content-editor__form">
          {/* Fuera del `<form>` del asistente, y no es un detalle: el `banner` trae sus propios
              formularios —mandar a revisión, publicar— y un `<form>` dentro de
              otro no es HTML válido. El navegador descarta el interior y React se queja de un
              envío que no esperaba, así que esos botones no hacían nada. En el último paso todos
              los pasos están ocultos, de modo que aquí se ve en el mismo sitio que antes. */}
          {onPreviewStep && banner}

          {/* Un `<form>` nativo y no el `<Form>` de antd: aquel llama a `preventDefault()` para
              validar por su cuenta y con eso React nunca ejecuta la acción de servidor. Está
              contado en detalle en `NewEventDialog`. */}
          <form
            ref={formRef}
            action={formAction}
            /* `onInput` en el formulario y no en cada campo: el evento burbujea desde cualquiera
               de ellos, así que un solo escucha cubre los cuarenta y los que vengan. */
            onInput={markEdited}
            /* Con un ejemplo sin quitar no se guarda: se lleva al paso y se dice qué hacer. Cancelar
               el `submit` aquí también cancela la acción de servidor. */
            onSubmit={(submitEvent) => {
              const blocked = stepWithExample();

              if (blocked === null) {
                setExampleWarning(null);
                return;
              }

              submitEvent.preventDefault();
              wantsNext.current = false;
              setStep(blocked);
              setExampleWarning(
                `En «${steps[blocked]?.label ?? ''}» sigue el ejemplo. Quítalo y pon tus datos, o apaga la sección si no la quieres mostrar.`,
              );
            }}
          >
            <input type="hidden" name="eventId" value={eventId} />
            {/* Para las secciones apagadas se envía lo original: ver `hidden-sections.ts`. */}
            <input type="hidden" name="collections" value={JSON.stringify(payload.collections)} />
            <input type="hidden" name="blocks" value={JSON.stringify(payload.texts)} />
            <input type="hidden" name="lists" value={JSON.stringify(payload.lists)} />
            <input type="hidden" name="hidden" value={JSON.stringify(payload.hidden)} />
            <HiddenOriginalFields steps={allSteps} hidden={hiddenSections} draft={draft} />
            {variants && <input type="hidden" name="variants" value={JSON.stringify(variantChoice)} />}

            {steps.map((candidate, index) =>
              candidate.blockKey === null ? (
                /* La vista previa no es una sección, pero ahí va la música: se sube y se ajusta
                   oyéndola con la invitación entera al lado. Ver `MUSIC_FIELDS`. */
                (candidate.fields.length > 0 || previewSections.length > 0) && (
                  <div key={candidate.label} hidden={index !== step} className="content-editor__preview-sections">
                    {candidate.fields.length > 0 && (
                    <SectionCard title="Música de fondo">
                      <StepFields
                        step={candidate}
                        draft={draft}
                        errors={state.errors}
                        examples={examples}
                        labels={labels}
                        singleCelebrant={singleCelebrant}
                        timeZone={timeZone}
                        collections={collections}
                        setCollections={changeCollections}
                        blockTexts={blockTexts}
                        texts={texts}
                        onTextChange={changeText}
                        lists={lists}
                        setLists={changeLists}
                        uploadImage={uploadImage}
                        uploadMusic={uploadMusic}
                        onEdit={markEdited}
                        dateTime={dateTime}
                        onQuietEdit={markQuietEdit}
                      />
                    </SectionCard>
                    )}
                    {previewSections.map((section) => (
                      <div key={section.label}>{renderSection(section)}</div>
                    ))}
                  </div>
                )
              ) : (
                /*
                  `hidden` y no un desmontaje: ver la cabecera. El atributo lo respeta la hoja de
                  estilos del panel y, a diferencia de `display:none` puesto a mano, lo entienden
                  igual los lectores de pantalla.
                */
                <div key={candidate.label} hidden={index !== step}>
                  {renderSection(candidate)}
                </div>
              ),
            )}

            <div className="content-editor__actions">
              <Button
                icon={<ArrowLeft size={15} />}
                size="large"
                disabled={step === 0}
                onClick={() => setStep((value) => Math.max(value - 1, 0))}
              >
                Atrás
              </Button>

              {!onPreviewStep && (
                <Button
                  type="primary"
                  size="large"
                  htmlType="submit"
                  loading={isPending}
                  icon={<ArrowRight size={15} />}
                  iconPlacement="end"
                  onClick={() => {
                    wantsNext.current = true;
                    /* Este guardado ya escribe todo lo tecleado hasta ahora: el automático no
                       tiene que repetirlo cuando el efecto se vuelva a montar. */
                    saved.current = edits;
                  }}
                >
                  {step === lastStep - 1 ? 'Guardar y ver la invitación' : 'Guardar y seguir'}
                </Button>
              )}

              {onPreviewStep && (
                /* En el último paso el guardado sigue disponible —se puede haber corregido algo
                   volviendo atrás— pero ya no avanza a ninguna parte: lo que cierra el trabajo son
                   las acciones del `banner`. */
                <Button type="default" size="large" htmlType="submit" loading={isPending}>
                  Guardar cambios
                </Button>
              )}
            </div>
          </form>
        </div>

        <aside className="content-editor__preview" data-has-picker={currentVariants ? '' : undefined}>
          {currentVariants && current?.blockKey && (
            <VariantPicker
              choices={currentVariants}
              value={variantChoice[current.blockKey] ?? currentVariants.current}
              onChange={(variantKey) => changeVariant(currentVariants.blockKey, variantKey)}
              saving={autosave === 'saving'}
            />
          )}

          <div className="content-editor__preview-head">
            <span className="content-editor__preview-label">
              {onPreviewStep ? 'La invitación completa' : current?.label}
            </span>
            <span className="content-editor__preview-note">
              {autosave === 'saving' ? 'Guardando…' : 'Se actualiza al dejar de escribir'}
            </span>
          </div>

          <div className="content-editor__phone">
            <iframe
              key={previewKey}
              className="content-editor__frame"
              src={previewSrc}
              title={
                onPreviewStep
                  ? 'Vista previa de la invitación'
                  : `Vista previa de la sección ${current?.label ?? ''}`
              }
            />
          </div>

          <p className="content-editor__hint">
            {onPreviewStep
              ? 'Esto es lo que verán tus invitados, en el orden en que lo verán.'
              : 'A la derecha va solo la sección que estás llenando.'}
          </p>

          {/* En pantallas chicas no hay emulador (no cabe junto al formulario): la vista previa se
              abre aparte, a pantalla completa, que en un teléfono es como se ve de verdad. */}
          <a className="content-editor__open-preview" href={previewSrc} target="_blank" rel="noreferrer">
            <ExternalLink size={14} aria-hidden="true" />
            {onPreviewStep ? 'Ver la invitación completa' : `Ver cómo queda «${current?.label ?? ''}»`}
          </a>
        </aside>
      </div>
    </>
  );
}

/**
 * En qué punto está una sección.
 *
 * - `done`      Se puede pintar tal como está.
 * - `pending`   La incluye el plan y le falta algo: frena la publicación.
 * - `optional`  El plan no la incluye y está incompleta: no frena nada.
 * - `todo`      El último paso, que no es una sección.
 */
type StepStatus = 'done' | 'pending' | 'optional' | 'todo' | 'hidden';

function stepStatus(step: ContentStep): StepStatus {
  if (step.blockKey === null) return 'todo';
  if (step.missing.length === 0) return 'done';

  return step.required ? 'pending' : 'optional';
}

const STATUS_TITLES: Readonly<Record<StepStatus, string>> = {
  done: 'Completa',
  pending: 'Le falta información para publicar',
  optional: 'Opcional: no está incluida en el plan del evento',
  todo: 'Revisa la invitación completa',
  hidden: 'Oculta: no se mostrará en la invitación',
};

/**
 * El aviso de arriba de cada paso: qué le falta para publicar, o que es opcional.
 *
 * Es la misma lista que enseña la vista previa al intentar publicar, puesta en la sección donde se
 * arregla. Sin esto, «La lista de detalles» se leía al final y había que adivinar en qué paso
 * estaba el hueco.
 */
function StepNotice({ step }: { readonly step: ContentStep }) {
  if (step.missing.length === 0) return null;

  if (!step.required) {
    return (
      <Alert
        className="content-editor__step-alert"
        type="info"
        showIcon
        title="Sección opcional"
        description="El plan del evento no incluye esta sección: puedes llenarla si quieres, pero no hace falta para publicar."
      />
    );
  }

  return (
    <Alert
      className="content-editor__step-alert"
      type="warning"
      showIcon
      title="Falta esto para poder publicar"
      description={
        <ul className="content-editor__missing">
          {step.missing.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      }
    />
  );
}

/**
 * Lo que la acción de guardar devuelve.
 *
 * Es el mismo contrato que usaban las dos páginas antes del editor por pasos: cada una trae su
 * propia acción —la del cliente y la de la plataforma— y las dos contestan igual.
 */
interface ContentState {
  readonly status: 'idle' | 'success' | 'error';
  readonly message: string;
  readonly errors: Readonly<Record<string, string>>;
}
