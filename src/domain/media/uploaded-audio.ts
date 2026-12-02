import { MEDIA_ROUTE } from './uploaded-image';

/**
 * La música subida: un mp3 por evento, guardado junto a sus fotos y servido por `/media`.
 *
 * ## Por qué no viaja como las fotos
 *
 * Una foto pasa por el servidor —se recibe en una acción, se revisa y se guarda— porque se encoge
 * en el navegador antes de subir. Una canción no se encoge: un mp3 de cuatro minutos pesa de 4 a
 * 10 MB, y en Vercel una petición no puede pasar de 4.5 MB **ni de ida ni de vuelta**. Así que el
 * archivo va directo del navegador al almacenamiento con una URL firmada, y se lee con otra
 * (`/media` redirige). El servidor solo firma, y después revisa los primeros bytes.
 */

export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

export const AUDIO_CONTENT_TYPE = 'audio/mpeg';

/** Lo que acepta el selector de archivos. La extensión, por los teléfonos que no mandan el tipo. */
export const AUDIO_ACCEPT = 'audio/mpeg,audio/mp3,.mp3';

/** El volumen cuando nadie lo ha elegido, de 0 a 100. Es el que la invitación tuvo siempre. */
export const DEFAULT_MUSIC_VOLUME = 45;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const AUDIO_KEY_PATTERN = new RegExp(`^events\\/(${UUID})\\/${UUID}\\.mp3$`);

export function isAudioKey(key: string): boolean {
  return AUDIO_KEY_PATTERN.test(key);
}

/** El evento al que pertenece una clave de audio, o `null` si no es una. */
export function eventOfAudioKey(key: string): string | null {
  return AUDIO_KEY_PATTERN.exec(key)?.[1] ?? null;
}

/** La clave de una URL `/media/...` de audio, o `null`. */
export function audioKeyOfUrl(url: string): string | null {
  const prefix = `${MEDIA_ROUTE}/`;

  if (!url.startsWith(prefix)) return null;

  const key = url.slice(prefix.length);

  return isAudioKey(key) ? key : null;
}

/**
 * Si los primeros bytes son de un mp3: la etiqueta `ID3` al principio, o directamente una trama
 * MPEG (once bits de sincronía a uno). Un archivo renombrado a `.mp3` no pasa.
 */
export function looksLikeMp3(bytes: Uint8Array): boolean {
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;

  return bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0;
}

/** Lo que contesta el servidor al pedir dónde subir una canción. */
export type AudioUploadTicket =
  /** Subir directo con `PUT` a `uploadUrl`; al terminar, confirmar con `url`. */
  | { readonly status: 'direct'; readonly uploadUrl: string; readonly url: string }
  /** Sin almacenamiento externo (desarrollo): mandar el archivo a la acción del servidor. */
  | { readonly status: 'server' }
  | { readonly status: 'error'; readonly message: string };

export type AudioUploadResult =
  | { readonly status: 'success'; readonly url: string }
  | { readonly status: 'error'; readonly message: string };
