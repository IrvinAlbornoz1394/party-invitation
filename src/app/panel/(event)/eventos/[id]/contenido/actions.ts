'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import type { EventContentDraftInput } from '@/domain/events/event-content-draft';
import type { ImageUploadResult } from '@/domain/media/uploaded-image';
import {
  editEventContent,
  eventMusic,
  submitEventContent,
  requestContentChanges,
  uploadEventImage,
} from '@/infrastructure/container';
import type { AudioUploadResult, AudioUploadTicket } from '@/domain/media/uploaded-audio';
import { requireEventAccess } from '@/lib/auth/current-session';
import {
  INITIAL_CONTENT_STATE,
  INITIAL_SUBMIT_STATE,
  type ContentFormState,
  type SubmitState,
} from './form-state';

/**
 * Guardar el contenido de un evento.
 *
 * Empieza por `requireEventAccess()`, y no es ceremonia heredada del layout: una Server Action es
 * un endpoint HTTP que se puede invocar directamente, sin pasar por ninguna pantalla. Un layout
 * no protege una acción — solo protege lo que se renderiza.
 *
 * Y esa comprobación tampoco es la última. El alcance limita el UPDATE a lo que RLS permite, y la
 * política de la base de datos sigue en pie aunque las dos capas anteriores se escriban mal.
 *
 * ## El visor se queda fuera por los tipos
 *
 * `requireEventAccess` devuelve `scope: null` cuando el rol es `viewer`, porque no existe ningún
 * actor de escritura que representarlo. Sin actor no hay llamada que hacer, así que este camino se
 * corta con un 404 antes de tocar nada — y no por un `if (role === 'viewer')` que algún día
 * alguien pudiera olvidar en la acción siguiente.
 */
export async function saveEventContentAction(
  _previous: ContentFormState,
  formData: FormData,
): Promise<ContentFormState> {
  const eventId = readText(formData, 'eventId');
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const draft: EventContentDraftInput = {
    celebrantName: readText(formData, 'celebrantName'),
    celebrantFullName: readText(formData, 'celebrantFullName'),
    celebrantLastName: readText(formData, 'celebrantLastName'),
    eventTypeLabel: readText(formData, 'eventTypeLabel'),
    tagline: readText(formData, 'tagline'),
    story: readText(formData, 'story'),
    date: readText(formData, 'date'),
    time: readText(formData, 'time'),
    city: readText(formData, 'city'),
    heroImageUrl: readText(formData, 'heroImageUrl'),
    storyImageUrl: readText(formData, 'storyImageUrl'),
    closingImageUrl: readText(formData, 'closingImageUrl'),
    contactPhone: readText(formData, 'contactPhone'),
    contactWhatsapp: readText(formData, 'contactWhatsapp'),
    contactInstagram: readText(formData, 'contactInstagram'),
    rsvpDeadline: readText(formData, 'rsvpDeadline'),
    musicUrl: readText(formData, 'musicUrl'),
    musicTitle: readText(formData, 'musicTitle'),
    musicVolume: readText(formData, 'musicVolume'),
  };

  /*
   * Las tres listas viajan como JSON en un campo oculto, y no como `venues[0][name]` repetido.
   * `FormData` no tiene forma nativa de expresar una lista de objetos ordenada: los nombres con
   * corchetes son una convención que hay que parsear a mano, y el orden dependería de que el
   * navegador conservara el de los campos. Con JSON, el orden ES el del array y quien lo valida
   * es el mismo esquema del dominio que valida todo lo demás.
   *
   * Un JSON mal formado —solo puede venir de una llamada hecha a mano— se trata como listas
   * vacías. Nunca revienta la acción: es el mismo criterio de fallar cerrado que el resto.
   */
  const collections = parseCollections(readText(formData, 'collections'));

  const result = await editEventContent.save(
    scope,
    eventId,
    draft,
    collections,
    parseBlockTextsField(readText(formData, 'blocks')),
    parseBlockTextsField(readText(formData, 'lists')),
    parseBlockTextsField(readText(formData, 'variants')),
    /* Las secciones apagadas en el editor. Sin el campo llega `{}` y el caso de uso no toca ninguna. */
    parseBlockTextsField(readText(formData, 'hidden')),
  );

  switch (result.outcome) {
    case 'saved':
      /*
       * Se revalida la vista previa además de la propia pantalla. Sin eso el marco seguiría
       * enseñando el contenido anterior después de guardar, y quien captura leería «guardado» al
       * lado de una invitación que no ha cambiado — el peor mensaje posible, porque invita a
       * guardar otra vez.
       */
      revalidatePath(`/panel/eventos/${eventId}/vista`);
      revalidatePath(`/panel/eventos/${eventId}/contenido`);
      revalidatePath(`/panel/eventos/${eventId}`);

      return {
        ...INITIAL_CONTENT_STATE,
        status: 'success',
        message: result.unpublished
          ? 'Contenido guardado. Tu invitación dejó de estar publicada mientras revisamos los cambios.'
          : 'Contenido guardado.',
      };

    case 'invalid':
      return {
        status: 'error',
        message: 'Revisa los campos marcados.',
        errors: result.errors,
      };

    case 'locked':
      return {
        status: 'error',
        message: 'Ya enviaste tu información, así que no se puede editar. Si necesitas cambiar algo, solicita cambios y te habilitamos la edición.',
        errors: {},
      };

    case 'not-found':
      /*
       * El evento dejó de estar en el alcance entre cargar la pantalla y guardar: le retiraron el
       * acceso, o el evento se archivó. No se detalla cuál — es el mismo criterio que el resto del
       * producto y aquí además da igual, porque en los dos casos lo que toca es volver a entrar.
       */
      return {
        status: 'error',
        message: 'Este evento ya no está disponible para tu cuenta.',
        errors: {},
      };
  }
}

/**
 * Subir una foto del contenido.
 *
 * La misma puerta que guardar: sin acceso de escritura al evento no se sube nada, y el visor se
 * queda fuera por el mismo `scope === null`. La foto no se apunta en ninguna parte hasta que el
 * contenido que la usa se guarda; ver `UploadEventImage`.
 */
export async function uploadEventImageAction(formData: FormData): Promise<ImageUploadResult> {
  const eventId = readText(formData, 'eventId');
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const file = formData.get('file');

  if (!(file instanceof File)) return { status: 'error', message: 'Elige una foto.' };

  return uploadEventImage.execute(eventId, file);
}

/**
 * La música de fondo, en tres llamadas: dónde subirla, confirmar lo subido y —solo sin
 * almacenamiento externo— subirla entera. Ver `EventMusic`. La puerta es la misma que la de las
 * fotos: acceso de escritura al evento.
 */
export async function prepareMusicUploadAction(eventId: string, size: number): Promise<AudioUploadTicket> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  return eventMusic.prepare(eventId, size);
}

export async function confirmMusicUploadAction(eventId: string, url: string): Promise<AudioUploadResult> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  return eventMusic.confirm(eventId, url);
}

export async function uploadMusicAction(formData: FormData): Promise<AudioUploadResult> {
  const eventId = readText(formData, 'eventId');
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const file = formData.get('file');

  if (!(file instanceof File)) return { status: 'error', message: 'Elige una canción.' };

  return eventMusic.upload(eventId, file);
}

/** Lee las colecciones del campo oculto. Ante cualquier duda, tres listas vacías. */
function parseCollections(raw: string): {
  readonly venues: readonly unknown[];
  readonly schedule: readonly unknown[];
  readonly gallery: readonly unknown[];
} {
  const empty = { venues: [], schedule: [], gallery: [] };

  if (raw.length === 0) return empty;

  try {
    const parsed: unknown = JSON.parse(raw);

    if (typeof parsed !== 'object' || parsed === null) return empty;

    const value = parsed as Record<string, unknown>;

    return {
      venues: Array.isArray(value.venues) ? value.venues : [],
      schedule: Array.isArray(value.schedule) ? value.schedule : [],
      gallery: Array.isArray(value.gallery) ? value.gallery : [],
    };
  } catch {
    return empty;
  }
}

/**
 * Los textos de cada sección, del campo oculto que los serializa.
 *
 * Va sin tipar más allá de «un objeto»: quien sabe qué bloques tiene este evento y qué campos
 * admite cada uno es el dominio (`parseBlockTexts`), y adelantar aquí esa forma sería escribir la
 * misma regla en dos sitios. Un JSON ilegible —solo puede venir de una llamada hecha a mano— se
 * trata como «no se mandó nada», que es el mismo fallar cerrado que las colecciones.
 */
function parseBlockTextsField(raw: string): unknown {
  if (raw.length === 0) return {};

  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);

  return typeof value === 'string' ? value.trim() : '';
}

/**
 * El cliente da por terminada su información.
 *
 * Comprueba, mueve el estado y avisa al equipo — el orden y el porqué están en
 * `SubmitEventContent`. Aquí solo se traduce el resultado a lo que la pantalla enseña.
 *
 * El acceso se vuelve a comprobar aunque el botón solo salga en la pantalla del evento: una
 * acción de servidor es una dirección pública, y el botón es una comodidad, no una barrera.
 */
export async function submitContentAction(
  _previous: SubmitState,
  formData: FormData,
): Promise<SubmitState> {
  const eventId = readText(formData, 'eventId');
  const { scope } = await requireEventAccess(eventId);

  /* `scope` es nulo cuando la membresía es de solo lectura: un visor puede mirar la invitación
     de su evento y no puede mandarla a revisión, que es una escritura. */
  if (scope === null) notFound();

  const result = await submitEventContent.execute(scope, eventId);

  switch (result.outcome) {
    case 'submitted':
      revalidatePath(`/panel/eventos/${eventId}/contenido`);
      revalidatePath(`/panel/eventos/${eventId}`);

      return {
        status: 'success',
        message: result.notified
          ? 'Listo. Avisamos al equipo y lo revisamos en breve.'
          : 'Listo, ya lo tenemos. Lo revisamos en breve.',
      };
    case 'incomplete':
      /* Ya no ocurre —el envío no exige que esté completo—, pero el caso de uso lo conserva en su
         contrato y se contesta igual de claro si algún día vuelve. */
      return {
        ...INITIAL_SUBMIT_STATE,
        status: 'error',
        message: 'Todavía falta información. Revisa lo que aparece arriba.',
      };
    case 'wrong-status':
      return {
        ...INITIAL_SUBMIT_STATE,
        status: 'error',
        message: 'Este evento ya no está en borrador: puede que ya lo hayas mandado.',
      };
    case 'not-found':
      return {
        ...INITIAL_SUBMIT_STATE,
        status: 'error',
        message: 'Este evento ya no está disponible para tu cuenta.',
      };
  }
}

/**
 * Con la información ya enviada, el cliente pide poder cambiar algo. Queda anotado en el evento
 * y avisa a la plataforma por correo; quien le devuelve la edición es el admin.
 */
export async function requestChangesAction(
  _previous: SubmitState,
  formData: FormData,
): Promise<SubmitState> {
  const eventId = readText(formData, 'eventId');
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const result = await requestContentChanges.execute(scope, eventId, readText(formData, 'note') || null);

  switch (result.outcome) {
    case 'requested':
      revalidatePath(`/panel/eventos/${eventId}/contenido`);

      return {
        status: 'success',
        message: 'Listo, avisamos al equipo. En cuanto te habiliten la edición podrás volver a entrar aquí.',
      };
    case 'not-needed':
      return { status: 'error', message: 'Tu información todavía se puede editar: no hace falta pedir cambios.' };
    case 'not-found':
      return { status: 'error', message: 'Este evento ya no está disponible para tu cuenta.' };
  }
}
