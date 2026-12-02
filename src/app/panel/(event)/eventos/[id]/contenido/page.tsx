import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContentLockedScreen } from '@/components/dashboard/client/ContentLockedScreen';
import { ClientContentForm } from '@/components/dashboard/client/wizard/ClientContentForm';
import { baseTextsFor, prefillBlockTexts, prefillEventTexts } from '@/domain/events/base-texts';
import { editEventContent, submitEventContent } from '@/infrastructure/container';
import { requireEventAccess } from '@/lib/auth/current-session';
import {
  requestChangesAction,
  saveEventContentAction,
  submitContentAction,
  uploadEventImageAction,
  prepareMusicUploadAction,
  confirmMusicUploadAction,
  uploadMusicAction,
} from './actions';
import { INITIAL_CONTENT_STATE } from './form-state';

export const metadata: Metadata = {
  title: 'Contenido · Panel',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * El contenido de un evento, editable por su cliente.
 *
 * Es la pantalla que existe en TODOS los planes, incluido Esencial, y con ella el panel deja de
 * ser exclusivo de Premium. La frontera del producto se movió el 2026-08-27: ya no separa
 * plataforma de cliente sino **contenido** de **diseño** (`docs/PROJECT.md`). Lo que el cliente
 * escribe aquí es suyo; la plantilla, el tema y las variantes siguen siendo del servicio.
 *
 * ## Un visor no entra
 *
 * `requireEventAccess` devuelve `scope: null` para un `viewer`, porque no hay ningún actor de
 * escritura que pueda representarlo. Sin actor no hay nada que cargar, así que responde 404 — el
 * mismo 404 que un evento inexistente. El menú tampoco enseña esta sección a un visor, pero eso
 * es una sugerencia de navegación y esto es el permiso: teclear la URL no sirve.
 *
 * La zona horaria se pasa a la pantalla y no se edita. Es un dato del evento que la plataforma
 * fija al darlo de alta, y cambiarla movería la hora de la boda sin que nadie tocara la hora.
 */
export default async function EventContentPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  /* La vuelta después del login: es la pantalla a la que apunta el correo que recibe el cliente,
     y sin esto acababa en el inicio del panel teniendo que buscar su evento. */
  const { scope } = await requireEventAccess(id, `/panel/eventos/${id}/contenido`);

  if (scope === null) notFound();

  /*
   * Las dos lecturas van en paralelo: no dependen entre sí y en serie cada carga de esta pantalla
   * pagaría dos viajes a la base uno detrás de otro.
   */
  const [form, collections, sections, progress] = await Promise.all([
    editEventContent.load(scope, id),
    editEventContent.loadCollections(scope, id),
    /* Los pasos y los textos de cada sección, los dos de la misma lectura que la vista previa: el
       formulario se reparte según los bloques que este evento lleva de verdad. */
    editEventContent.loadSections(scope, id),
    /* En qué punto está el evento y qué le falta. Se pide aquí, en el servidor y junto al resto,
       porque es lo primero que hay que enseñar: sin ello la pantalla es un formulario largo sin
       principio ni final. */
    submitEventContent.status(scope, id),
  ]);

  // Null significa que el evento no está en el alcance: mismo 404 que si no existiera.
  if (!form) notFound();

  /*
   * Enviado es enviado: el formulario se cierra y queda la pantalla de «ya lo tenemos» con la
   * opción de pedir cambios. Ver `ContentLockedScreen`.
   */
  if (progress && progress.status !== 'draft') {
    return (
      <ContentLockedScreen
        eventId={id}
        status={progress.status}
        changeRequestedAt={progress.clientProgress.changeRequestedAt}
        action={requestChangesAction}
      />
    );
  }

  /* Ningún texto en blanco si hay uno base que poner (ver `prefillBlockTexts`). */
  const base = baseTextsFor(form.eventTypeKey, { celebrantName: form.draft.celebrantName, date: form.draft.date });

  return (
    <ClientContentForm
      eventId={id}
      draft={prefillEventTexts(form.draft, base)}
      eventTypeKey={form.eventTypeKey}
      steps={sections.steps}
      collections={collections}
      blockTexts={prefillBlockTexts(sections.texts, base)}
      blockLists={sections.lists}
      variants={sections.variants}
      baseTexts={base}
      basicsSaved={progress?.clientProgress.savedAt != null}
      reviewNotes={progress?.clientProgress.reviewNotes ?? null}
      timeZone={TIME_ZONE_LABEL}
      action={saveEventContentAction}
      uploadAction={uploadEventImageAction}
      musicActions={{
        prepare: prepareMusicUploadAction,
        confirm: confirmMusicUploadAction,
        upload: uploadMusicAction,
      }}
      submitAction={submitContentAction}
      initialState={INITIAL_CONTENT_STATE}
    />
  );
}

/**
 * La zona que se enseña junto a la hora.
 *
 * Escrita a mano y no leída del evento **por ahora**: `events.time_zone` existe y trae
 * `America/Merida` por defecto, pero traerla hasta aquí exige otra consulta y hoy todos los
 * eventos son de la misma. Cuando el producto venda fuera, esto sale de la fila del evento.
 */
const TIME_ZONE_LABEL = 'Mérida';
