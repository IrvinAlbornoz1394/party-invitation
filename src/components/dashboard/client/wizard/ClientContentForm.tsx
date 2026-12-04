'use client';

import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Modal } from 'antd';
import { ArrowLeft, ArrowRight, Check, Eye, ExternalLink, ListChecks, Send } from 'lucide-react';
import type { BlockVariantChoices } from '@/domain/events/block-variants';
import type { BaseTexts } from '@/domain/events/base-texts';
import type { EditableBlockLists } from '@/domain/events/event-block-lists';
import {
  eventFieldExamples,
  eventFieldLabels,
  hasSingleCelebrant,
} from '@/domain/events/content-hints';
import type { ContentStep, EventFieldKey, StepField } from '@/domain/events/content-steps';
import type { EventCollections } from '@/domain/events/event-collections';
import { fieldAppliesTo, fieldFor, type EditableBlockTexts } from '@/domain/events/event-block-texts';
import type { EventContentDraft } from '@/domain/events/event-content-draft';
import type { ImageUploadResult } from '@/domain/media/uploaded-image';
import { BlockTextFields } from '../BlockTextFields';
import { PageHeader } from '../../primitives/PageHeader';
import { SectionCard } from '../../primitives/SectionCard';
import type { UploadImage } from './ImageUpload';
import { makeMusicUploader, type MusicActions } from './music-upload';
import { VariantPicker } from './VariantPicker';
import { StepFields } from './StepFields';
import { SectionNavigator, StageStepper, type StageTab } from './ClientStageNav';
import { PreviewModal } from './PreviewModal';
import { stepExampleKey, useListExamples } from './list-examples';
import { currentRegistryId, useVariantToggles } from './variant-toggles';
import { isStepHidden, submittedPayload, useHiddenSections } from './hidden-sections';
import { HiddenOriginalFields, HiddenSectionNote, SectionSwitch } from './section-visibility';
import type { EditableCollections } from './fields';
import '../content-editor.css';

/**
 * El formulario del cliente, en tres etapas.
 *
 * Es el mismo contenido que el editor del admin (`ContentWizard`) —los mismos pasos, los mismos
 * campos, la misma acción de guardar—, repartido de otra forma para quien llega desde un enlace
 * de WhatsApp y probablemente desde el teléfono:
 *
 *   1. **Datos de tu evento.** Una sola pantalla con lo que sabe de memoria: nombres, fecha,
 *      hora, ciudad y el WhatsApp donde recibirá las confirmaciones. Al guardarla puede enviar ya.
 *   2. **Fotos y detalles.** Las secciones de su invitación, sin los textos: fotos, su historia,
 *      lugares, programa, regalos, vestimenta. Todo opcional; lo que deje vacío lo completa la
 *      plataforma en el admin.
 *   3. **Personalizar textos.** Los textos base (`domain/events/base-texts.ts`) ya escritos, por
 *      si quiere decir otra cosa.
 *
 * Las etapas 2 y 3 se abren después de guardar la 1 (decisión del 2026-11-18).
 *
 * ## Cada campo aparece exactamente una vez
 *
 * La acción de guardar lee **todos** los campos del evento del `FormData` y uno que no esté se
 * guarda vacío. Por eso las etapas reparten los campos sin duplicar ni perder ninguno: lo que la
 * 1 se lleva desaparece de su sección, y los dos textos de la portada que viven en el evento
 * (`eventTypeLabel`, `tagline`) se van a la 3. Como en el editor del admin, todo está montado y
 * solo se esconde lo que no toca: un guardado manda el formulario entero.
 *
 * ## Enviar
 *
 * «Enviar mis datos» está a la mano desde que se guarda la etapa 1. Guarda lo que haya en
 * pantalla, envía, y la página pasa a la vista cerrada (`ContentLockedScreen`).
 */

const STAGE_ONE: readonly EventFieldKey[] = [
  'celebrantName',
  'celebrantLastName',
  'date',
  'time',
  'city',
  'contactWhatsapp',
];

/** Los dos textos de la portada que viven en el evento: van con los demás textos, en la etapa 3. */
const STAGE_THREE_EVENT: readonly EventFieldKey[] = ['eventTypeLabel', 'tagline'];

/**
 * Los textos de una sección que son contenido del cliente y no texto base: se piden en la etapa 2,
 * junto al resto de la sección, y no se repiten en la 3.
 */
const CLIENT_TEXTS: Readonly<Record<string, readonly string[]>> = {
  dresscode: ['title', 'description'],
};

const CLIENT_TEXT_OVERRIDES: Readonly<
  Record<string, Readonly<Record<string, { label?: string; placeholder?: string; help?: string }>>>
> = {
  dresscode: {
    title: {
      label: 'Título (opcional)',
      placeholder: 'Formal, cóctel, de jardín…',
      help: 'El tipo de vestimenta. Si lo dejas vacío, ponemos «Código de vestimenta».',
    },
    description: {
      label: 'Descripción (opcional)',
      help: 'Lo que los colores no dicen: «evita el blanco», «zapato cómodo».',
    },
  },
};

/** Los textos que no pueden quedar vacíos aunque el cliente los borre: vuelven al texto base. */
const REQUIRED_FALLBACK: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  dresscode: { title: 'Código de vestimenta' },
};

const AUTOSAVE_DELAY_MS = 900;

type View =
  | { readonly stage: 1 }
  | { readonly stage: 2; readonly index: number }
  | { readonly stage: 3 }
  /* Revisar y enviar: el único sitio desde donde se envía. */
  | { readonly stage: 4 };

interface ContentState {
  readonly status: 'idle' | 'success' | 'error';
  readonly message: string;
  readonly errors: Readonly<Record<string, string>>;
}

interface SubmitState {
  readonly status: 'idle' | 'success' | 'error';
  readonly message: string;
}

export function ClientContentForm({
  eventId,
  draft,
  eventTypeKey,
  steps,
  collections: initialCollections,
  blockTexts,
  blockLists,
  baseTexts,
  basicsSaved,
  reviewNotes = null,
  timeZone,
  action,
  uploadAction,
  musicActions,
  submitAction,
  initialState,
  variants = null,
}: {
  readonly eventId: string;
  readonly draft: EventContentDraft;
  readonly eventTypeKey: string;
  readonly steps: readonly ContentStep[];
  readonly collections: EventCollections;
  readonly blockTexts: readonly EditableBlockTexts[];
  readonly blockLists: EditableBlockLists;
  /** Para devolver a su texto base un título obligatorio que se vació. `null` sin banco. */
  readonly baseTexts: BaseTexts | null;
  /** Si el cliente ya guardó alguna vez: entonces las etapas 2 y 3 están abiertas desde el inicio. */
  readonly basicsSaved: boolean;
  /** Las correcciones que le pidió la plataforma al revisar. Se enseñan arriba hasta publicar. */
  readonly reviewNotes?: string | null;
  readonly timeZone: string;
  readonly action: (state: ContentState, formData: FormData) => Promise<ContentState>;
  readonly uploadAction: (formData: FormData) => Promise<ImageUploadResult>;
  /** Las acciones para subir la canción. Ver `music-upload.ts`. */
  readonly musicActions: MusicActions;
  readonly submitAction: (state: SubmitState, formData: FormData) => Promise<SubmitState>;
  readonly initialState: ContentState;
  /** Las variantes elegibles por sección si el plan permite cambiarlas. Ver `ContentWizard`. */
  readonly variants?: readonly BlockVariantChoices[] | null;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(action, initialState);

  /* ── Las etapas, a partir de los pasos de siempre ─────────────────────────── */

  const sectionSteps = useMemo(() => steps.filter((step) => step.blockKey !== null), [steps]);
  /* La música vive en el paso de la vista previa (ver `MUSIC_FIELDS`); aquí va en la etapa 3, que
     es la última. Vacío si el plan no la incluye. */
  const musicStep = useMemo(() => steps.find((step) => step.blockKey === null && step.fields.length > 0), [steps]);
  const presentEventFields = useMemo(
    () =>
      new Set(
        sectionSteps.flatMap((step) =>
          step.fields.filter((field) => field.from === 'event').map((field) => field.key as EventFieldKey),
        ),
      ),
    [sectionSteps],
  );

  const stageOneStep: ContentStep = useMemo(
    () => ({
      blockKey: 'hero',
      label: 'Datos de tu evento',
      fields: STAGE_ONE.filter((key) => presentEventFields.has(key)).map(
        (key): StepField => ({ from: 'event', key }),
      ),
      collection: null,
      list: null,
      required: true,
      missing: [],
      hideable: false,
      hidden: false,
      inPreview: false,
    }),
    [presentEventFields],
  );

  const stageThreeEventStep: ContentStep = useMemo(
    () => ({
      blockKey: 'hero',
      label: 'Portada',
      fields: STAGE_THREE_EVENT.filter((key) => presentEventFields.has(key)).map(
        (key): StepField => ({ from: 'event', key }),
      ),
      collection: null,
      list: null,
      required: false,
      missing: [],
      hideable: false,
      hidden: false,
      inPreview: false,
    }),
    [presentEventFields],
  );

  const stageTwoSteps = useMemo(
    () =>
      sectionSteps
        .map((step) => {
          const clientTexts = CLIENT_TEXTS[step.blockKey ?? ''] ?? [];

          return {
            ...step,
            fields: step.fields.filter((field) =>
              field.from === 'event'
                ? !STAGE_ONE.includes(field.key as EventFieldKey) &&
                  !STAGE_THREE_EVENT.includes(field.key as EventFieldKey)
                : clientTexts.includes(field.key),
            ),
            clientTexts,
          };
        })
        .filter(
          (step) =>
            step.fields.length > 0 || step.collection !== null || step.list !== null || step.clientTexts.length > 0,
        ),
    [sectionSteps],
  );

  /* ── El estado de lo que no son campos sueltos ────────────────────────────── */

  const [collections, setCollections] = useState<EditableCollections>(initialCollections);
  const [lists, setLists] = useState<EditableBlockLists>(blockLists);
  /* Los textos ya llegan llenos con su texto base desde la página (`prefillBlockTexts`). */
  const [texts, setTexts] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(blockTexts.map((block) => [block.blockKey, { ...block.values }])),
  );

  /* Lo que viaja al servidor: un título obligatorio vaciado vuelve a su texto base. */
  const textsToSave = useMemo(() => {
    const out: Record<string, Record<string, string>> = {};

    for (const [blockKey, values] of Object.entries(texts)) {
      const fallback = REQUIRED_FALLBACK[blockKey] ?? {};
      out[blockKey] = { ...values };

      for (const [name, value] of Object.entries(fallback)) {
        if (!out[blockKey][name]?.trim()) out[blockKey][name] = baseTexts?.blocks[blockKey as never]?.[name] ?? value;
      }
    }

    return out;
  }, [texts, baseTexts]);

  /* ── Navegación ───────────────────────────────────────────────────────────── */

  const [view, setView] = useState<View>({ stage: 1 });
  const [unlocked, setUnlocked] = useState(basicsSaved);
  /* A dónde ir cuando el guardado explícito conteste que sí. Ver `ContentWizard`: avanzar es
     consecuencia de guardar, no del clic. */
  const goAfterSave = useRef<View | null>(null);

  useEffect(() => {
    if (state.status !== 'success' || !goAfterSave.current) return;

    const next = goAfterSave.current;
    goAfterSave.current = null;
    setUnlocked(true);
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [state]);

  /* ── Guardado automático (igual que en el editor del admin) ───────────────── */

  const [edits, setEdits] = useState(0);
  const [autosaved, setAutosaved] = useState(0);
  const [autosave, setAutosave] = useState<'idle' | 'saving'>('idle');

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
  const formRef = useRef<HTMLFormElement>(null);
  const saved = useRef(0);
  /* Si desde el último guardado hubo algún cambio que el marco tenga que enseñar. Ver `markQuietEdit`. */
  const reloadWanted = useRef(false);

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
    setTexts((current) => ({ ...current, [blockKey]: { ...current[blockKey], [field]: value } }));
    /* Todo cambio recarga la vista previa salvo los de `markQuietEdit`. */
    reloadWanted.current = true;
    setEdits((count) => count + 1);
  };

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

  /* Las filas de ejemplo de las listas vacías, solo en pantalla. Ver `list-examples.ts`. */
  const { pending: pendingExamples, dismiss: dismissExample } = useListExamples(steps, blockLists, initialCollections);
  const [exampleWarning, setExampleWarning] = useState<string | null>(null);

  /* Las secciones que el cliente decide no mostrar. Ver `hidden-sections.ts`. */
  const { hidden: hiddenSections, toggle: toggleSection } = useHiddenSections(steps, markEdited);
  const payload = submittedPayload({
    steps: sectionSteps,
    hidden: hiddenSections,
    texts: textsToSave,
    lists,
    collections,
    originalTexts: blockTexts,
    originalLists: blockLists,
    originalCollections: initialCollections,
  });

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

      if (!form || isPending || saved.current === edits) return;

      saved.current = edits;
      setAutosave('saving');
      const reload = reloadWanted.current;
      reloadWanted.current = false;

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

  /* ── Enviar ───────────────────────────────────────────────────────────────── */

  const [confirming, setConfirming] = useState(false);
  /* La vista previa a pantalla completa del teléfono. Ver `PreviewModal`. */
  const [previewOpen, setPreviewOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const send = async () => {
    const form = formRef.current;
    if (!form) return;

    setSending(true);
    setSendError(null);

    /* Primero se guarda lo que haya en pantalla: quien escribe y pulsa «Enviar» de inmediato no
       puede perder lo último que tecleó porque el guardado automático no llegó. */
    const savedNow = await action(initialState, new FormData(form));

    if (savedNow.status !== 'success') {
      setSending(false);
      setConfirming(false);
      setSendError(savedNow.message || 'Revisa los campos marcados antes de enviar.');
      return;
    }

    const formData = new FormData();
    formData.set('eventId', eventId);
    const result = await submitAction({ status: 'idle', message: '' }, formData);

    setSending(false);

    if (result.status === 'success') {
      setConfirming(false);
      router.refresh();
    } else {
      setConfirming(false);
      setSendError(result.message);
    }
  };

  /* ── Lo que se pinta ──────────────────────────────────────────────────────── */

  const singleCelebrant = hasSingleCelebrant(eventTypeKey);
  const examples = eventFieldExamples(eventTypeKey);
  const labels = eventFieldLabels(eventTypeKey);

  const currentStageTwo = view.stage === 2 ? stageTwoSteps[view.index] : undefined;
  const previewBlock = view.stage === 1 ? 'hero' : (currentStageTwo?.blockKey ?? null);
  const previewKey = `${state.status}-${state.message}-${autosaved}-${previewBlock ?? 'todo'}`;
  const previewBase = `/panel/eventos/${eventId}/vista`;
  const previewSrc = previewBlock ? `${previewBase}?bloque=${previewBlock}` : previewBase;
  /* El diseño de una sección solo se cambia en «Contenido», donde se configura cada sección. */
  const currentVariants =
    view.stage === 2
      ? variants?.find((choice) => choice.blockKey === previewBlock && choice.options.length > 1)
      : undefined;

  const lastStageTwo = stageTwoSteps.length - 1;
  const firstStageTwo: View = stageTwoSteps.length > 0 ? { stage: 2, index: 0 } : { stage: 3 };

  const fieldProps = {
    draft,
    errors: state.errors,
    examples,
    labels,
    singleCelebrant,
    timeZone,
    collections,
    setCollections: changeCollections,
    blockTexts,
    texts,
    onTextChange: changeText,
    lists,
    setLists: changeLists,
    uploadImage,
    uploadMusic,
    onEdit: markEdited,
    onQuietEdit: markQuietEdit,
    pendingExamples,
    dismissExample,
  };

  const stageTabs: readonly (Omit<StageTab, 'enabled'> & { readonly target: View })[] = [
    { key: 1, label: 'Datos del evento', hint: 'Nombres, fecha y contacto', target: { stage: 1 } },
    { key: 2, label: 'Contenido', hint: 'Fotos, lugares y secciones', target: firstStageTwo },
    { key: 3, label: 'Textos', hint: musicStep ? 'Frases y música, si quieres' : 'Las frases, si quieres', target: { stage: 3 } },
    { key: 4, label: 'Enviar', hint: 'Revisa y envíanos todo', target: { stage: 4 } },
  ];
  const activeTab = view.stage;

  /* Cómo va cada sección: la barra de «Contenido» y el resumen de «Enviar». */
  const sectionItems = stageTwoSteps.map((step) => ({
    label: step.label,
    state: isStepHidden(step, hiddenSections)
      ? ('hidden' as const)
      : step.missing.length === 0
        ? ('filled' as const)
        : ('empty' as const),
  }));
  const readySections = sectionItems.filter((item) => item.state === 'filled');
  const pendingSections = sectionItems.filter((item) => item.state === 'empty');

  const textBlocks = blockTexts
    /* Los textos de una sección oculta no se ofrecen: no se van a ver ni a guardar. */
    .filter((block) => !hiddenSections.has(block.blockKey))
    .map((block) => {
      /* Con la variante elegida ahora en el selector, aunque no se haya guardado. */
      const registryId = currentRegistryId(block.blockKey, variantChoice, block.registryId) ?? block.registryId;

      return {
        ...block,
        fields: block.fields
          .filter(
            (field) =>
              !(CLIENT_TEXTS[block.blockKey] ?? []).includes(field.name) && fieldAppliesTo(field, registryId),
          )
          .map((field) => fieldFor(field, registryId)),
      };
    })
    .filter((block) => block.fields.length > 0);

  return (
    <>
      <PageHeader
        title="Tu invitación"
        description="Llena lo que tengas a la mano. Puedes guardar y volver cuando quieras; lo que falte lo completamos nosotros."
      />

      {reviewNotes && (
        <Alert
          className="content-editor__alert client-review-notes"
          type="warning"
          showIcon
          title="Te pedimos unas correcciones"
          description={
            <>
              <p className="client-review-notes__body">{reviewNotes}</p>
              <p className="client-review-notes__hint">
                Ya está lo que habías guardado. Corrige lo que te indicamos y vuelve a enviar tu
                información.
              </p>
            </>
          }
        />
      )}

      <StageStepper
        tabs={stageTabs.map((tab) => ({ ...tab, enabled: tab.key === 1 || unlocked }))}
        current={activeTab}
        onSelect={(key) => setView(stageTabs.find((tab) => tab.key === key)!.target)}
      />

      {state.status === 'error' && state.message && (
        <Alert className="content-editor__alert" type="error" title={state.message} showIcon />
      )}
      {sendError && <Alert className="content-editor__alert" type="error" title={sendError} showIcon />}


      <div className="content-editor content-editor--client">
        <div className="content-editor__form">

          <form
            ref={formRef}
            action={formAction}
            onInput={markEdited}
            /* Con un ejemplo sin quitar en la sección que se guarda, no se guarda. Ver `ContentWizard`. */
            onSubmit={(submitEvent) => {
              const currentStep = view.stage === 2 ? stageTwoSteps[view.index] : undefined;
              const key = currentStep ? stepExampleKey(currentStep) : null;

              if (!currentStep || !key || !pendingExamples.has(key) || isStepHidden(currentStep, hiddenSections)) {
                setExampleWarning(null);
                return;
              }

              submitEvent.preventDefault();
              goAfterSave.current = null;
              setExampleWarning(
                `En «${currentStep.label}» sigue el ejemplo. Quítalo y pon tus datos, o apaga la sección si no la quieres mostrar.`,
              );
            }}
          >
            <input type="hidden" name="eventId" value={eventId} />
            {/* Para las secciones apagadas se envía lo original: ver `hidden-sections.ts`. */}
            <input type="hidden" name="collections" value={JSON.stringify(payload.collections)} />
            <input type="hidden" name="blocks" value={JSON.stringify(payload.texts)} />
            <input type="hidden" name="lists" value={JSON.stringify(payload.lists)} />
            <input type="hidden" name="hidden" value={JSON.stringify(payload.hidden)} />
            <HiddenOriginalFields
              steps={sectionSteps}
              hidden={hiddenSections}
              draft={draft}
              askedElsewhere={[...STAGE_ONE, ...STAGE_THREE_EVENT]}
            />
            {variants && <input type="hidden" name="variants" value={JSON.stringify(variantChoice)} />}

            {/* Etapa 1 */}
            <div hidden={view.stage !== 1}>
              <SectionCard title={stageOneStep.label}>
                <p className="dash-form__help" style={{ marginTop: 0 }}>
                  Lo básico de tu celebración. Toma un par de minutos.
                </p>
                <StepFields step={stageOneStep} {...fieldProps} textFields={[]} />
              </SectionCard>
            </div>

            {/* Etapa 2: una sección a la vez */}
            {stageTwoSteps.length > 0 && (
              <div hidden={view.stage !== 2}>
                <SectionNavigator
                  sections={sectionItems}
                  current={view.stage === 2 ? view.index : 0}
                  onSelect={(index) => setView({ stage: 2, index })}
                />

                {stageTwoSteps.map((step, index) => (
                  <div key={step.label} hidden={!(view.stage === 2 && view.index === index)}>
                    <SectionCard
                      title={step.label}
                      extra={
                        step.hideable && (
                          <SectionSwitch
                            label={step.label}
                            shown={!isStepHidden(step, hiddenSections)}
                            onChange={(shown) => toggleSection(step.blockKey as string, shown)}
                          />
                        )
                      }
                    >
                      {isStepHidden(step, hiddenSections) && <HiddenSectionNote />}
                      <fieldset className="section-switch__body" disabled={isStepHidden(step, hiddenSections)}>
                        <StepFields
                          step={step}
                          {...fieldProps}
                          registryId={step.blockKey ? currentRegistryId(step.blockKey, variantChoice, undefined) : undefined}
                          textFields={step.clientTexts}
                          textOverrides={CLIENT_TEXT_OVERRIDES[step.blockKey ?? '']}
                        />
                      </fieldset>
                    </SectionCard>
                  </div>
                ))}
              </div>
            )}

            {/* Etapa 3 */}
            <div hidden={view.stage !== 3}>
              <SectionCard title="Personalizar textos">
                <p className="dash-form__help" style={{ marginTop: 0 }}>
                  Ya pusimos textos para cada sección. Cámbialos solo si quieres decir otra cosa.
                </p>
                {stageThreeEventStep.fields.length > 0 && (
                  <StepFields step={stageThreeEventStep} {...fieldProps} textFields={[]} />
                )}
                {textBlocks.map((block) => (
                  <div key={block.blockKey} className="client-texts__block">
                    <h3 className="client-texts__title">{SECTION_TITLES[block.blockKey] ?? block.blockKey}</h3>
                    <BlockTextFields
                      block={block}
                      fields={block.fields}
                      values={texts[block.blockKey] ?? {}}
                      errors={state.errors}
                      onChange={(name, value) => changeText(block.blockKey, name, value)}
                    />
                  </div>
                ))}
              </SectionCard>

              {musicStep && (
                <SectionCard title="Música de fondo">
                  <StepFields step={musicStep} {...fieldProps} textFields={[]} />
                </SectionCard>
              )}
            </div>

            {/* Etapa 4: revisar y enviar. Es el único sitio con «Enviar mis datos». */}
            <div hidden={view.stage !== 4}>
              <SectionCard title="Revisa y envía tu información">
                <p className="dash-form__help" style={{ marginTop: 0 }}>
                  Cuando la envíes, nuestro equipo arma tu invitación con lo que llenaste. Lo que haya
                  quedado vacío lo completamos nosotros.
                </p>

                <ul className="client-review">
                  <li className="client-review__row" data-state="filled">
                    <span className="client-review__mark" aria-hidden="true">
                      <Check size={14} strokeWidth={2.6} />
                    </span>
                    <span className="client-review__text">
                      <strong>Datos del evento</strong>
                      <span>Nombres, fecha y contacto guardados.</span>
                    </span>
                  </li>
                  {sectionItems.length > 0 && (
                    <li className="client-review__row" data-state={pendingSections.length === 0 ? 'filled' : 'empty'}>
                      <span className="client-review__mark" aria-hidden="true">
                        {pendingSections.length === 0 ? <Check size={14} strokeWidth={2.6} /> : <ListChecks size={14} />}
                      </span>
                      <span className="client-review__text">
                        <strong>
                          Contenido: {readySections.length} de {readySections.length + pendingSections.length} secciones listas
                        </strong>
                        {pendingSections.length > 0 ? (
                          <span>
                            Les falta información a: {pendingSections.map((item) => item.label).join(', ')}. Puedes
                            llenarlas o dejárnoslas a nosotros.
                          </span>
                        ) : (
                          <span>Todas las secciones que se van a mostrar tienen lo necesario.</span>
                        )}
                      </span>
                    </li>
                  )}
                </ul>

                <div className="client-review__actions">
                  <Button size="large" icon={<Eye size={16} aria-hidden="true" />} onClick={() => setPreviewOpen(true)}>
                    Ver mi invitación completa
                  </Button>
                  <Button
                    type="primary"
                    size="large"
                    icon={<Send size={15} aria-hidden="true" />}
                    onClick={() => setConfirming(true)}
                  >
                    Enviar mis datos
                  </Button>
                </div>
                <p className="client-review__note">
                  Después de enviar ya no podrás editar desde aquí; si quieres cambiar algo, podrás
                  solicitarlo.
                </p>
              </SectionCard>
            </div>

            {/*
              Solo en el teléfono (ver `.section-tools` en `content-editor.css`) y solo en
              «Contenido»: el diseño de la sección y la vista previa, al final de lo que se llena.
              En las demás etapas no hay sección que diseñar ni que mirar. En pantallas anchas
              siguen en la columna de la derecha, junto al teléfono.
            */}
            {view.stage === 2 && (
              <div className="section-tools">
                {currentVariants && (
                  <VariantPicker
                    choices={currentVariants}
                    value={variantChoice[currentVariants.blockKey] ?? currentVariants.current}
                    onChange={(variantKey) => changeVariant(currentVariants.blockKey, variantKey)}
                    saving={autosave === 'saving'}
                    idSuffix="-pie"
                  />
                )}
                <Button
                  block
                  size="large"
                  className="section-tools__preview"
                  icon={<Eye size={16} aria-hidden="true" />}
                  onClick={() => setPreviewOpen(true)}
                >
                  {previewBlock === null ? 'Ver mi invitación completa' : 'Ver cómo queda esta sección'}
                </Button>
              </div>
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

            <div className="content-editor__actions">
              {view.stage === 1 && (
                <Button
                  type="primary"
                  size="large"
                  htmlType="submit"
                  loading={isPending}
                  icon={<Check size={15} />}
                  onClick={() => {
                    goAfterSave.current = firstStageTwo;
                    saved.current = edits;
                  }}
                >
                  Guardar y continuar
                </Button>
              )}

              {view.stage === 2 && (
                <>
                  <Button
                    icon={<ArrowLeft size={15} />}
                    size="large"
                    onClick={() => setView(view.index === 0 ? { stage: 1 } : { stage: 2, index: view.index - 1 })}
                  >
                    Atrás
                  </Button>
                  <Button
                    type="primary"
                    size="large"
                    htmlType="submit"
                    loading={isPending}
                    icon={<ArrowRight size={15} />}
                    iconPlacement="end"
                    onClick={() => {
                      goAfterSave.current = view.index >= lastStageTwo ? { stage: 3 } : { stage: 2, index: view.index + 1 };
                      saved.current = edits;
                    }}
                  >
                    Guardar y seguir
                  </Button>
                </>
              )}

              {view.stage === 3 && (
                <>
                  <Button
                    icon={<ArrowLeft size={15} />}
                    size="large"
                    onClick={() => setView(stageTwoSteps.length > 0 ? { stage: 2, index: lastStageTwo } : { stage: 1 })}
                  >
                    Atrás
                  </Button>
                  <Button
                    type="primary"
                    size="large"
                    htmlType="submit"
                    loading={isPending}
                    icon={<ArrowRight size={15} />}
                    iconPlacement="end"
                    onClick={() => {
                      goAfterSave.current = { stage: 4 };
                      saved.current = edits;
                    }}
                  >
                    Guardar y seguir
                  </Button>
                </>
              )}

              {view.stage === 4 && (
                <Button icon={<ArrowLeft size={15} />} size="large" onClick={() => setView({ stage: 3 })}>
                  Atrás
                </Button>
              )}
            </div>
          </form>
        </div>

        <aside className="content-editor__preview" data-has-picker={currentVariants ? '' : undefined}>
          {currentVariants && (
            <VariantPicker
              choices={currentVariants}
              value={variantChoice[currentVariants.blockKey] ?? currentVariants.current}
              onChange={(variantKey) => changeVariant(currentVariants.blockKey, variantKey)}
              saving={autosave === 'saving'}
            />
          )}

          <div className="content-editor__preview-head">
            <span className="content-editor__preview-label">
              {previewBlock === null ? 'Tu invitación' : view.stage === 1 ? 'Portada' : currentStageTwo?.label}
            </span>
            <span className="content-editor__preview-note">
              {autosave === 'saving' ? 'Guardando…' : 'Se actualiza al dejar de escribir'}
            </span>
          </div>

          <div className="content-editor__phone">
            <iframe key={previewKey} className="content-editor__frame" src={previewSrc} title="Vista previa de tu invitación" />
          </div>

          {/* Sin emulador en pantallas chicas: la vista previa se abre aparte. Ver `content-editor.css`. */}
          <a className="content-editor__open-preview" href={previewSrc} target="_blank" rel="noreferrer">
            <ExternalLink size={14} aria-hidden="true" />
            Ver cómo queda tu invitación
          </a>
        </aside>
      </div>

      <PreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={previewBlock === null ? 'Tu invitación' : view.stage === 1 ? 'Portada' : (currentStageTwo?.label ?? '')}
        src={previewSrc}
        frameKey={previewKey}
        variants={currentVariants}
        applied={currentVariants ? (variantChoice[currentVariants.blockKey] ?? currentVariants.current) : undefined}
        onApply={currentVariants ? (variantKey) => changeVariant(currentVariants.blockKey, variantKey) : undefined}
      />

      <Modal
        open={confirming}
        title="¿Enviar tu información?"
        okText="Sí, enviar"
        cancelText="Todavía no"
        confirmLoading={sending}
        onOk={() => void send()}
        onCancel={() => setConfirming(false)}
      >
        <p>
          Guardamos lo que llenaste y se lo pasamos al equipo para armar tu invitación. Lo que haya
          quedado vacío lo completamos nosotros.
        </p>
        <p style={{ marginBottom: 0 }}>
          Después de enviarla ya no podrás editarla desde aquí. Si quieres cambiar algo, podrás
          solicitarlo.
        </p>
      </Modal>
    </>
  );
}

const SECTION_TITLES: Readonly<Record<string, string>> = {
  welcome: 'Pantalla de bienvenida',
  hero: 'Portada',
  protagonists: 'Protagonistas',
  story: 'Historia',
  calendar: 'Fecha',
  details: 'Detalles',
  dresscode: 'Vestimenta',
  gifts: 'Mesa de regalos',
  schedule: 'Programa',
  gallery: 'Galería',
  location: 'Ubicación',
  rsvp: 'Confirmación',
  closing: 'Despedida',
  footer: 'Pie',
};
