import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ClientFillLinkButton } from '@/components/dashboard/admin/ClientFillLinkButton';
import { EventPublishPanel } from '@/components/dashboard/admin/EventPublishPanel';
import { ContentWizard } from '@/components/dashboard/client/wizard/ContentWizard';
import { siteUrl } from '@/components/dashboard/site-url';
import { baseTextsFor, prefillBlockTexts, prefillEventTexts } from '@/domain/events/base-texts';
import { invitationUrl } from '@/domain/events/invitation-url';
import {
  editEventContent,
  findEventForPlatform,
  findEventOverviewForPlatform,
} from '@/infrastructure/container';
import { requirePlatformCredentials } from '@/lib/auth/current-session';
import {
  publishEventAction,
  saveAdminContentAction,
  uploadAdminEventImageAction,
  prepareAdminMusicUploadAction,
  confirmAdminMusicUploadAction,
  uploadAdminMusicAction,
} from './actions';
import { INITIAL_ADMIN_CONTENT_STATE, INITIAL_PUBLISH_STATE } from './form-state';

export const metadata: Metadata = {
  title: 'Contenido del evento · Plataforma',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * El contenido de un evento, llenado por la plataforma.
 *
 * Existe porque no todos los clientes llenan su formulario: muchos mandan los datos por WhatsApp
 * y esperan que se los capturemos. Hasta ahora eso no se podía hacer desde ninguna parte — el
 * editor vivía solo en el panel del cliente, detrás de una membresía que un admin no tiene.
 *
 * ## Es la misma pantalla, no una copia
 *
 * Reutiliza `EventContentScreen` con otra acción de guardado, otro encabezado y otra ruta de
 * vista previa. Escribir un segundo editor con los mismos trece campos y las mismas tres
 * colecciones habría sido más rápido hoy y una fuente de divergencia para siempre: el día que
 * los dos formularios no coincidieran, el admin guardaría algo que el cliente no puede escribir.
 *
 * ## El cliente se resuelve en el servidor
 *
 * La dirección solo trae el identificador del evento. A qué cliente pertenece lo dice
 * `findEventForPlatform`, y con eso se abre el contexto para la operación. Nunca llega por la
 * URL ni por un campo oculto: eso convertiría la pantalla en «dime de quién quieres ver el
 * contenido».
 */
export default async function AdminEventContentPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const credentials = await requirePlatformCredentials();
  const event = await findEventForPlatform.execute(credentials, id);

  if (event === null) notFound();

  const [form, collections, sections, overview] = await Promise.all([
    editEventContent.loadAsPlatform(credentials, event.clientId, id),
    editEventContent.loadCollectionsAsPlatform(credentials, event.clientId, id),
    editEventContent.loadSectionsAsPlatform(credentials, event.clientId, id),
    findEventOverviewForPlatform.execute(credentials, event.clientId, id),
  ]);

  if (!form || !collections) notFound();

  /* Ningún texto en blanco si hay uno base que poner, igual que en el formulario del cliente. */
  const base = baseTextsFor(form.eventTypeKey, { celebrantName: form.draft.celebrantName, date: form.draft.date });

  return (
    <ContentWizard
      eventId={id}
      draft={prefillEventTexts(form.draft, base)}
      eventTypeKey={form.eventTypeKey}
      steps={sections.steps}
      collections={collections}
      blockTexts={prefillBlockTexts(sections.texts, base)}
      blockLists={sections.lists}
      variants={sections.variants}
      timeZone={TIME_ZONE_LABEL}
      action={saveAdminContentAction}
      uploadAction={uploadAdminEventImageAction}
      musicActions={{
        prepare: prepareAdminMusicUploadAction,
        confirm: confirmAdminMusicUploadAction,
        upload: uploadAdminMusicAction,
      }}
      initialState={INITIAL_ADMIN_CONTENT_STATE}
      title={event.title}
      description={`Contenido de la invitación de ${event.clientName ?? 'este cliente'}. Se guarda igual que lo guardaría el cliente.`}
      previewUrl={`/admin/eventos/${id}/vista`}
      /* Un evento que ya llegó a revisión no se entra a capturar, se entra a mirar y publicar:
         la pantalla abre en la vista previa y los pasos quedan para corregir algo. */
      /* El enlace para que el cliente llene su información, en la cabecera y no en el último paso:
         se decide delegar la captura desde cualquier paso, no al ir a publicar. */
      headerActions={event.status === 'archived' ? null : <ClientFillLinkButton eventId={id} eventTitle={event.title} />}
      openAtPreview={event.status === 'review' || event.clientProgress.changeRequestedAt !== null}
      banner={
        <EventPublishPanel
          eventId={id}
          status={event.status}
          clientFillsContent={event.clientFillsContent}
          publishAction={publishEventAction}
          eventTitle={event.title}
          clientPhone={null}
          clientProgress={event.clientProgress}
          initialState={INITIAL_PUBLISH_STATE}
          invitationUrl={invitationUrl(siteUrl(), event.slug, event.accessCode)}
          overview={overview}
        />
      }
    />
  );
}

/* La misma etiqueta que en el panel del cliente: la zona se enseña, no se edita. */
const TIME_ZONE_LABEL = 'Mérida';
