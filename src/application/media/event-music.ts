import { randomUUID } from 'node:crypto';
import type { ImageStorage } from '@/domain/media/image-storage';
import { mediaUrlFor } from '@/domain/media/uploaded-image';
import {
  AUDIO_CONTENT_TYPE,
  MAX_AUDIO_BYTES,
  audioKeyOfUrl,
  eventOfAudioKey,
  isAudioKey,
  looksLikeMp3,
  type AudioUploadResult,
  type AudioUploadTicket,
} from '@/domain/media/uploaded-audio';

/**
 * La música de fondo que sube el cliente o el admin: un mp3 por evento.
 *
 * El recorrido normal es en tres pasos, porque el archivo no cabe por el servidor (ver
 * `domain/media/uploaded-audio.ts`):
 *
 * 1. `prepare` firma una URL de subida para una clave nueva del evento.
 * 2. El navegador sube el archivo directo al almacenamiento.
 * 3. `confirm` lee los primeros bytes: si no es un mp3 lo borra y lo dice. Hasta aquí la URL no
 *    se ha devuelto, así que un archivo que no pasa nunca llega al formulario.
 *
 * Sin almacenamiento que sepa firmar —el disco, en desarrollo— `prepare` contesta `server` y el
 * archivo va entero a `upload`, como una foto.
 */

const TOO_BIG = 'La canción pesa más de 20 MB. Prueba con otra versión del mp3 (128 o 192 kbps).';
const NOT_MP3 = 'Ese archivo no es un mp3. Si tu canción está en otro formato, conviértela a mp3 primero.';

/** Cuánto vale la URL firmada de lectura. La redirección de `/media` se cachea mucho menos. */
export const MUSIC_READ_SECONDS = 7 * 24 * 60 * 60;

export class EventMusic {
  constructor(private readonly storage: ImageStorage) {}

  async prepare(eventId: string, size: number): Promise<AudioUploadTicket> {
    if (size <= 0) return { status: 'error', message: 'El archivo está vacío.' };
    if (size > MAX_AUDIO_BYTES) return { status: 'error', message: TOO_BIG };

    if (!this.storage.signUpload) return { status: 'server' };

    const key = keyFor(eventId);

    if (key === null) return { status: 'error', message: 'No se pudo subir la canción.' };

    return {
      status: 'direct',
      uploadUrl: await this.storage.signUpload(key, AUDIO_CONTENT_TYPE),
      url: mediaUrlFor(key),
    };
  }

  async confirm(eventId: string, url: string): Promise<AudioUploadResult> {
    const key = audioKeyOfUrl(url);

    /* Solo claves de este evento: confirmar no puede servir para dar por buena la de otro. */
    if (key === null || eventOfAudioKey(key) !== eventId || !this.storage.readHead) {
      return { status: 'error', message: 'No se pudo subir la canción.' };
    }

    const head = await this.storage.readHead(key, 4);

    if (head === null) return { status: 'error', message: 'La canción no terminó de subir. Vuelve a intentarlo.' };

    if (!looksLikeMp3(head)) {
      await this.storage.remove?.(key);
      return { status: 'error', message: NOT_MP3 };
    }

    return { status: 'success', url };
  }

  async upload(eventId: string, file: File): Promise<AudioUploadResult> {
    if (file.size === 0) return { status: 'error', message: 'El archivo está vacío.' };
    if (file.size > MAX_AUDIO_BYTES) return { status: 'error', message: TOO_BIG };

    const bytes = new Uint8Array(await file.arrayBuffer());

    if (!looksLikeMp3(bytes)) return { status: 'error', message: NOT_MP3 };

    const key = keyFor(eventId);

    if (key === null) return { status: 'error', message: 'No se pudo subir la canción.' };

    await this.storage.save(key, { bytes, contentType: AUDIO_CONTENT_TYPE });

    return { status: 'success', url: mediaUrlFor(key) };
  }

  /**
   * Cómo servir una canción guardada: una URL firmada a la que redirigir —el almacenamiento
   * atiende los rangos que pide el `<audio>` y la respuesta no pasa por Vercel— o, en desarrollo,
   * los bytes. `null` si la clave no es de audio o no existe.
   */
  async read(
    key: string,
  ): Promise<
    | { readonly kind: 'redirect'; readonly url: string }
    | { readonly kind: 'bytes'; readonly bytes: Uint8Array }
    | null
  > {
    if (!isAudioKey(key)) return null;

    if (this.storage.signRead) {
      /* El almacenamiento no firma una clave que no existe: eso es un 404, no un error. */
      const url = await this.storage.signRead(key, MUSIC_READ_SECONDS).catch(() => null);

      return url === null ? null : { kind: 'redirect', url };
    }

    const stored = await this.storage.read(key);

    return stored ? { kind: 'bytes', bytes: stored.bytes } : null;
  }
}

/** Una clave nueva de audio para el evento, o `null` si el id no tiene forma de uuid. */
function keyFor(eventId: string): string | null {
  const key = `events/${eventId}/${randomUUID()}.mp3`;

  return isAudioKey(key) ? key : null;
}
