import { z } from 'zod';

/**
 * Las fotos que los invitados suben desde el QR de las mesas.
 *
 * ## Los topes
 *
 * - **10 fotos por teléfono** ({@link PHOTOS_PER_DEVICE}). Lo bastante para lo mejor de la noche
 *   —el brindis, la mesa, el baile— y lo bastante poco para que nadie suba el carrete entero: con
 *   un tope, cada quien elige, y el álbum se llena de las buenas en vez de veinte casi iguales. Con
 *   150 invitados y la mitad participando salen unas 700 fotos, que ya es mucho que ver.
 * - **1,500 por evento** ({@link MAX_EVENT_PHOTOS}): el techo del almacenamiento. Cada foto se
 *   achica en el teléfono antes de subir (≈ 400 KB), así que un evento lleno ronda los 600 MB.
 * - **150 por IP y hora**: quien borra la cookie para saltarse el tope por teléfono. Es alto a
 *   propósito: en un salón con wifi todos los teléfonos salen por la misma IP.
 *
 * ## Por qué el teléfono y no la persona
 *
 * Porque no se le pide cuenta ni número a nadie: se escanea y se sube. El teléfono se reconoce por
 * un identificador aleatorio en una cookie de esa página (`device_id`). Quien quiera saltárselo
 * puede, pero no es una barrera de seguridad: es que el álbum no se desborde por accidente.
 */
export const PHOTOS_PER_DEVICE = 10;
export const MAX_EVENT_PHOTOS = 1500;
export const MAX_PHOTOS_PER_IP_HOUR = 150;

/**
 * Cuántos días después del día del evento sigue abierta la página de fotos (la dirección a la que
 * lleva el QR; el QR en sí no caduca, lo que se cierra es la página). Una semana: quien no subió sus fotos
 * esa noche tiene tiempo de hacerlo con calma. Se cuenta por día de calendario en la hora local del
 * evento: cierra al terminar el séptimo día. Antes del evento está abierto (sirve para probarlo), y
 * sin fecha también.
 */
export const PHOTO_UPLOAD_DAYS_AFTER = 7;

/**
 * Cuántos días después del día del evento se abre solo el álbum compartido, a las 00:00 en la hora
 * del evento. Dos: la fiesta del 15 termina de madrugada el 16, el 16 entero queda para subir las
 * que faltaron, y el 17 se abre. El anfitrión puede abrirlo antes o cerrarlo desde su panel.
 */
export const GALLERY_OPENS_DAYS_AFTER = 2;

/** Lo más que puede pesar una foto ya achicada en el teléfono. Una sin achicar no pasa. */
export const MAX_GUEST_PHOTO_BYTES = 4 * 1024 * 1024;
export const MAX_GUEST_THUMB_BYTES = 400 * 1024;

/** El lado largo al que se achica cada foto en el teléfono, y el de su miniatura. */
export const GUEST_PHOTO_MAX_SIDE = 2048;
export const GUEST_THUMB_MAX_SIDE = 480;

/**
 * El código del QR: 10 caracteres del mismo alfabeto que la invitación (sin i, l, o, u).
 *
 * Más largo que el de la invitación porque va impreso en las mesas y se puede fotografiar: 32^10
 * da para que, con el límite por IP, probar códigos sea inútil aunque se conozca el slug.
 */
export const PHOTO_CODE_LENGTH = 10;

const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';

export function generatePhotoCode(): string {
  const bytes = new Uint8Array(PHOTO_CODE_LENGTH);
  crypto.getRandomValues(bytes);

  let code = '';
  for (const byte of bytes) code += ALPHABET[byte & 0x1f];

  return code;
}

export function normalizePhotoCode(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();

  if (cleaned.length !== PHOTO_CODE_LENGTH) return null;
  for (const char of cleaned) if (!ALPHABET.includes(char)) return null;

  return cleaned;
}

/** La dirección de la página de fotos, la que lleva el QR. */
export function guestPhotosUrl(siteUrl: string, slug: string, code: string): string {
  return `${siteUrl.replace(/\/+$/, '')}/${slug}/fotos/${code}`;
}

/**
 * La dirección del álbum compartido: la página animada para ver todas las fotos. Su código tiene la
 * misma forma que el del QR (`generatePhotoCode`, `normalizePhotoCode`) pero es otro, y es `null`
 * mientras el anfitrión no la comparte. Ver el incremento `2026-12-05_album_compartido`.
 */
export function guestAlbumUrl(siteUrl: string, slug: string, code: string): string {
  return `${siteUrl.replace(/\/+$/, '')}/${slug}/album/${code}`;
}

/** Lo más largo que puede ser el mensaje de un invitado: unas líneas, no una carta. */
export const GUEST_MESSAGE_MAX = 280;

/**
 * El mensaje opcional que el invitado deja a los festejados al subir sus fotos. Sale en el álbum
 * compartido debajo de sus fotos, sin su nombre.
 */
export const guestMessageSchema = z
  .string()
  .trim()
  .max(GUEST_MESSAGE_MAX, `Tu mensaje admite hasta ${GUEST_MESSAGE_MAX} caracteres.`)
  .transform((value) => (value.length === 0 ? null : value));

/**
 * El nombre opcional de quien sube. La página de fotos ya no lo pide —pide un mensaje—, pero las
 * fotos que llegaron con nombre lo conservan.
 */
export const uploaderNameSchema = z
  .string()
  .trim()
  .max(60, 'Tu nombre admite hasta 60 caracteres.')
  .transform((value) => (value.length === 0 ? null : value));

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const GUEST_PHOTO_KEY = new RegExp(`^guest-photos/${UUID}/${UUID}(\\.thumb)?\\.jpg$`);

/**
 * Dónde se guarda cada foto. Fuera de `events/…` a propósito: `/media` sirve en público todo lo
 * que tenga forma de `isMediaKey`, y estas fotos solo las ve el organizador desde su panel.
 */
export function guestPhotoKeys(eventId: string, photoId: string): { full: string; thumb: string } {
  return {
    full: `guest-photos/${eventId}/${photoId}.jpg`,
    thumb: `guest-photos/${eventId}/${photoId}.thumb.jpg`,
  };
}

export function isGuestPhotoKey(key: string): boolean {
  return GUEST_PHOTO_KEY.test(key);
}

/** Una foto, como la ve el panel. */
export interface GuestPhoto {
  readonly id: string;
  readonly uploaderName: string | null;
  /** El mensaje que dejó con esa subida, si dejó uno. */
  readonly guestMessage: string | null;
  readonly createdAt: Date;
  readonly byteSize: number;
  /** Puesta en el álbum. Solo estas salen en el álbum compartido. */
  readonly publishedAt: Date | null;
  /** Descartada al revisar: espera a que la rescaten o la borren para siempre. */
  readonly discardedAt: Date | null;
}

/**
 * Los tres montones de la revisión. Lo que llega cae en `pending`; deslizar a la derecha lo pasa a
 * `published` (el álbum) y a la izquierda a `discarded`, que no borra: es una preconfirmación, y
 * desde ahí se rescata o se borra para siempre.
 */
export type GuestPhotoPile = 'pending' | 'published' | 'discarded';

export function photoPile(photo: Pick<GuestPhoto, 'publishedAt' | 'discardedAt'>): GuestPhotoPile {
  if (photo.publishedAt !== null) return 'published';
  if (photo.discardedAt !== null) return 'discarded';
  return 'pending';
}

/** Cómo se decide si el álbum compartido se ve: por fecha, o como lo dejó el anfitrión. */
export type GalleryOpenMode = 'auto' | 'open' | 'closed';

/** El estado del QR y el álbum de un evento, para el panel. */
export interface GuestPhotoAlbum {
  readonly eventId: string;
  readonly slug: string;
  readonly title: string;
  readonly celebrantName: string;
  /** `null`: el QR está apagado (o nunca se generó). */
  readonly photoCode: string | null;
  /** El código del álbum compartido. Se crea solo la primera vez que se abre el panel. */
  readonly galleryCode: string | null;
  readonly galleryMode: GalleryOpenMode;
  /** El día en que se abre solo (AAAA-MM-DD, hora del evento), o `null` sin fecha. */
  readonly galleryOpensOn: string | null;
  /** Si hoy se ve, contando el modo y la fecha. */
  readonly galleryIsOpen: boolean;
  readonly published: boolean;
  /** El último día en que el QR recibe fotos (AAAA-MM-DD, hora del evento), o `null` sin fecha. */
  readonly closesOn: string | null;
  /** Ya pasó `closesOn`: el QR no recibe más fotos. */
  readonly uploadsClosed: boolean;
  readonly photos: readonly GuestPhoto[];
}

/** La página pública de fotos: lo poco que se enseña del evento. */
export interface GuestPhotoPage {
  readonly eventId: string;
  readonly clientId: string;
  readonly title: string;
  readonly celebrantName: string;
  readonly eventTypeLabel: string | null;
  /** Cuántas puede subir todavía este teléfono. */
  readonly remaining: number;
  /** El álbum del evento ya llegó al tope. */
  readonly full: boolean;
  /** Tema de la invitación, crudo: lo interpreta quien pinta. */
  readonly themeTokens: unknown;
  readonly paletteKey: string | null;
  readonly customColors: unknown;
}

export type GuestPhotoPageResult =
  | { readonly outcome: 'open'; readonly page: GuestPhotoPage }
  /** El código es bueno pero el evento ya no recibe fotos (no publicado, vencido o sin el plan). */
  | { readonly outcome: 'closed' }
  | { readonly outcome: 'rate-limited' }
  | { readonly outcome: 'denied' };

export type GuestPhotoUploadResult =
  | { readonly outcome: 'saved'; readonly remaining: number }
  | { readonly outcome: 'limit' }
  | { readonly outcome: 'full' }
  | { readonly outcome: 'invalid'; readonly reason: string }
  | { readonly outcome: 'closed' }
  | { readonly outcome: 'rate-limited' }
  | { readonly outcome: 'denied' };

/** Una foto del álbum compartido: lo que se enseña de ella a quien lo ve. */
export interface GalleryPhoto {
  readonly id: string;
}

/**
 * Las fotos publicadas de un invitado (un teléfono) y su mensaje. Sin nombre y sin el teléfono:
 * en el álbum solo van las fotos y lo que escribió.
 */
export interface GalleryGuest {
  readonly photos: readonly GalleryPhoto[];
  /** El más reciente que dejó en sus fotos publicadas, o `null`. */
  readonly message: string | null;
}

/** El álbum compartido, para la página animada. */
export interface GuestGallery {
  readonly title: string;
  readonly celebrantName: string;
  readonly eventTypeLabel: string | null;
  readonly musicUrl: string | null;
  readonly musicVolume: number | null;
  readonly themeTokens: unknown;
  readonly paletteKey: string | null;
  readonly customColors: unknown;
  /** Por invitado, en el orden en que se publicó su primera foto. */
  readonly guests: readonly GalleryGuest[];
}

export type GuestGalleryResult =
  | { readonly outcome: 'open'; readonly gallery: GuestGallery }
  /** Todavía no se abre: se enseña la portada con la fecha. `photos` va vacío. */
  | {
      readonly outcome: 'locked';
      readonly gallery: GuestGallery;
      readonly opensOn: string | null;
      /** Cuántos días faltan, en la hora del evento. */
      readonly daysLeft: number | null;
    }
  | { readonly outcome: 'closed' }
  | { readonly outcome: 'rate-limited' }
  | { readonly outcome: 'denied' };
