'use client';

import {
  AUDIO_CONTENT_TYPE,
  type AudioUploadResult,
  type AudioUploadTicket,
} from '@/domain/media/uploaded-audio';
import type { UploadMusic } from './MusicField';

/** Las tres acciones del servidor que hacen falta para subir una canción. Ver `EventMusic`. */
export interface MusicActions {
  readonly prepare: (eventId: string, size: number) => Promise<AudioUploadTicket>;
  readonly confirm: (eventId: string, url: string) => Promise<AudioUploadResult>;
  readonly upload: (formData: FormData) => Promise<AudioUploadResult>;
}

/**
 * El subidor de canciones del asistente, con el evento ya puesto.
 *
 * Pide dónde subir; si el almacenamiento firma, sube directo con `XMLHttpRequest` —`fetch` no da
 * progreso de subida, y una canción por datos móviles tarda lo bastante como para necesitarlo— y
 * después confirma. Si no firma (desarrollo), manda el archivo a la acción.
 */
export function makeMusicUploader(eventId: string, actions: MusicActions): UploadMusic {
  return async (file, onProgress) => {
    const ticket = await actions.prepare(eventId, file.size);

    if (ticket.status === 'error') return ticket;

    if (ticket.status === 'server') {
      const formData = new FormData();
      formData.set('eventId', eventId);
      formData.set('file', file);
      return actions.upload(formData);
    }

    const sent = await put(ticket.uploadUrl, file, onProgress);

    if (!sent) return { status: 'error', message: 'No se pudo subir la canción. Revisa tu conexión e inténtalo de nuevo.' };

    return actions.confirm(eventId, ticket.url);
  };
}

function put(url: string, file: File, onProgress: (percent: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();

    request.open('PUT', url);
    /* El tipo lo fija el servidor, no el archivo: hay teléfonos que mandan un mp3 sin tipo. */
    request.setRequestHeader('Content-Type', AUDIO_CONTENT_TYPE);
    request.setRequestHeader('x-upsert', 'false');
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => resolve(request.status >= 200 && request.status < 300);
    request.onerror = () => resolve(false);
    request.send(file);
  });
}
