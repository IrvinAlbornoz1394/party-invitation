import { canAdministerPlatform, type ClientActor, type TenantScope } from '@/domain/auth/actor';
import type { PlatformCredentials } from '@/domain/auth/platform-credentials';
import type { EventRepository } from '@/domain/events/event-repository';
import { normalizeEventSlug } from '@/domain/events/event-slug';
import type { ImageStorage, StoredImage } from '@/domain/media/image-storage';
import { sniffImageType } from '@/domain/media/uploaded-image';
import {
  MAX_GUEST_PHOTO_BYTES,
  MAX_GUEST_THUMB_BYTES,
  generatePhotoCode,
  isGuestPhotoKey,
  normalizePhotoCode,
  guestMessageSchema,
  type GalleryOpenMode,
  type GuestGalleryResult,
  type GuestPhotoAlbum,
  type GuestPhotoPageResult,
  type GuestPhotoPile,
  type GuestPhotoUploadResult,
} from '@/domain/photos/guest-photo';
import type { GuestPhotoRepository } from '@/domain/photos/guest-photo-repository';

/**
 * Las fotos de los invitados: la página pública del QR y el álbum del panel.
 *
 * Como en la lista de invitados, el plan (`album_colaborativo`) se comprueba aquí y no en la
 * pantalla: del lado público lo hace el repositorio dentro de la misma transacción que resuelve el
 * código; del lado del panel, cada caso de uso antes de tocar nada.
 */
const ALBUM_FEATURE = 'album_colaborativo';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function isUuid(value: string | null): value is string {
  return value !== null && UUID.test(value);
}

async function planIncludes(events: EventRepository, scope: TenantScope, eventId: string): Promise<boolean> {
  return (await events.includedFeatures(scope, eventId)).includes(ALBUM_FEATURE);
}

function publicAccess(input: { readonly slug: string; readonly code: string }) {
  const slug = normalizeEventSlug(input.slug);
  const code = normalizePhotoCode(input.code);

  return slug === null || code === null ? null : { slug, code };
}

export class OpenGuestPhotoPage {
  constructor(private readonly photos: GuestPhotoRepository) {}

  async execute(input: {
    readonly slug: string;
    readonly code: string;
    readonly clientIp: string | null;
    readonly deviceId: string | null;
  }): Promise<GuestPhotoPageResult> {
    const access = publicAccess(input);

    if (access === null) return { outcome: 'denied' };

    return this.photos.openPage({
      ...access,
      clientIp: input.clientIp,
      deviceId: isUuid(input.deviceId) ? input.deviceId : null,
    });
  }
}

export class UploadGuestPhoto {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly storage: ImageStorage,
  ) {}

  /**
   * Una foto con su miniatura, las dos ya achicadas en el teléfono. Se aceptan solo como JPEG —es
   * lo que produce el teléfono al achicarlas— y se comprueba por los bytes, no por el nombre.
   */
  async execute(input: {
    readonly slug: string;
    readonly code: string;
    readonly clientIp: string | null;
    readonly deviceId: string;
    readonly guestMessage: string;
    readonly full: File;
    readonly thumb: File;
  }): Promise<GuestPhotoUploadResult> {
    const access = publicAccess(input);

    if (access === null || !isUuid(input.deviceId)) return { outcome: 'denied' };

    if (input.full.size === 0 || input.thumb.size === 0) {
      return { outcome: 'invalid', reason: 'La foto llegó vacía. Vuelve a elegirla.' };
    }
    if (input.full.size > MAX_GUEST_PHOTO_BYTES || input.thumb.size > MAX_GUEST_THUMB_BYTES) {
      return { outcome: 'invalid', reason: 'La foto es demasiado pesada. Vuelve a elegirla.' };
    }

    const message = guestMessageSchema.safeParse(input.guestMessage);
    if (!message.success) {
      return { outcome: 'invalid', reason: message.error.issues.at(0)?.message ?? 'Revisa tu mensaje.' };
    }

    const [full, thumb] = await Promise.all([toJpeg(input.full), toJpeg(input.thumb)]);
    if (full === null || thumb === null) {
      return { outcome: 'invalid', reason: 'Ese archivo no es una foto. Elige otra.' };
    }

    return this.photos.upload(
      { ...access, clientIp: input.clientIp, deviceId: input.deviceId },
      { guestMessage: message.data, byteSize: input.full.size },
      async (keys) => {
        await this.storage.save(keys.full, full);
        try {
          await this.storage.save(keys.thumb, thumb);
        } catch (error) {
          await this.storage.remove?.(keys.full);
          throw error;
        }
      },
    );
  }
}

async function toJpeg(file: File): Promise<StoredImage | null> {
  const bytes = new Uint8Array(await file.arrayBuffer());

  return sniffImageType(bytes) === 'jpg' ? { bytes, contentType: 'image/jpeg' } : null;
}

export class LoadGuestPhotoAlbum {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly events: EventRepository,
  ) {}

  /** `null` si el evento no está en el alcance o su plan no trae el álbum. */
  async execute(scope: TenantScope, eventId: string): Promise<GuestPhotoAlbum | null> {
    if (!(await planIncludes(this.events, scope, eventId))) return null;

    const album = await this.photos.loadAlbum(scope, eventId);

    /* El enlace del álbum existe desde el principio: el anfitrión lo puede compartir cuando quiera
       y, hasta la fecha, muestra el álbum cerrado con el día en que se abre. */
    if (album !== null && album.galleryCode === null) {
      const code = generatePhotoCode();

      if (await this.photos.setGalleryCode(scope, eventId, code)) return { ...album, galleryCode: code };
    }

    return album;
  }
}

export class SetGuestPhotoCode {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly events: EventRepository,
  ) {}

  /**
   * `generate` pone un código nuevo —el primero, o uno que sustituye al impreso—; `disable` lo
   * quita y la página deja de abrir. Devuelve el código vigente, o `false` si no se pudo.
   */
  async execute(actor: ClientActor, eventId: string, action: 'generate' | 'disable'): Promise<string | null | false> {
    if (!(await planIncludes(this.events, actor, eventId))) return false;

    const code = action === 'generate' ? generatePhotoCode() : null;

    return (await this.photos.setPhotoCode(actor, eventId, code)) ? code : false;
  }
}

export type PlatformPhotoQrResult =
  | {
      readonly outcome: 'ok';
      readonly slug: string;
      readonly code: string;
      readonly title: string;
      readonly celebrantName: string;
      readonly closesOn: string | null;
      readonly uploadsClosed: boolean;
    }
  /** La invitación no está publicada: el QR no tendría a dónde llevar todavía. */
  | { readonly outcome: 'not-published' }
  /** El plan del evento no trae fotos de invitados. */
  | { readonly outcome: 'no-plan' }
  | { readonly outcome: 'not-found' };

/**
 * El QR de las mesas, desde el panel de plataforma: el mismo código que genera el anfitrión, para
 * cuando el equipo prepara las tarjetas por él. `ensure` devuelve el vigente o crea el primero;
 * `renew` lo cambia y el impreso deja de servir.
 *
 * Solo con la invitación publicada: es cuando el evento ya está cerrado y tiene sentido imprimir.
 * `includedFeaturesAsPlatform` es también la autorización —sesión de plataforma y cliente vivo—:
 * sin ella devuelve una lista vacía y aquí se responde como si no existiera.
 */
export class ManageGuestPhotoQrForPlatform {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly events: EventRepository,
  ) {}

  async execute(
    credentials: PlatformCredentials,
    clientId: string,
    eventId: string,
    mode: 'ensure' | 'renew',
  ): Promise<PlatformPhotoQrResult> {
    if (!canAdministerPlatform(credentials.actor) || !isUuid(eventId)) return { outcome: 'not-found' };

    const features = await this.events.includedFeaturesAsPlatform(credentials, clientId, eventId);

    if (!features.includes(ALBUM_FEATURE)) return { outcome: 'no-plan' };

    const scope: TenantScope = { clientId, eventId: null };
    const album = await this.photos.loadAlbum(scope, eventId);

    if (album === null) return { outcome: 'not-found' };
    if (!album.published) return { outcome: 'not-published' };

    let code = album.photoCode;

    if (code === null || mode === 'renew') {
      const next = generatePhotoCode();

      if (!(await this.photos.setPhotoCode(scope, eventId, next))) return { outcome: 'not-found' };
      code = next;
    }

    return {
      outcome: 'ok',
      slug: album.slug,
      code,
      title: album.title,
      celebrantName: album.celebrantName,
      closesOn: album.closesOn,
      uploadsClosed: album.uploadsClosed,
    };
  }
}

export class ReadGuestPhoto {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly events: EventRepository,
    private readonly storage: ImageStorage,
  ) {}

  async execute(
    scope: TenantScope,
    eventId: string,
    photoId: string,
    size: 'full' | 'thumb',
  ): Promise<StoredImage | null> {
    if (!isUuid(photoId) || !isUuid(eventId)) return null;
    if (!(await planIncludes(this.events, scope, eventId))) return null;

    const keys = await this.photos.findPhotoKeys(scope, eventId, photoId);
    const key = keys?.[size] ?? null;

    if (key === null || !isGuestPhotoKey(key)) return null;

    return this.storage.read(key);
  }
}

/** Un archivo del ZIP de fotos. */
export interface GuestPhotoFile {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly date: Date;
}

/**
 * Las fotos de los invitados para descargarlas en un ZIP: todas, o solo las publicadas.
 *
 * Devuelve el nombre del archivo y las fotos como una secuencia que se va leyendo del almacenamiento
 * mientras se envía —unas cuantas por adelantado, no todas en memoria—. Una foto que ya no está en
 * el almacenamiento se salta. `null` si el evento no está en el alcance o su plan no trae el álbum.
 */
export class ExportGuestPhotos {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly events: EventRepository,
    private readonly storage: ImageStorage,
  ) {}

  async execute(
    scope: TenantScope,
    eventId: string,
    which: 'all' | 'published',
  ): Promise<{ readonly fileName: string; readonly count: number; readonly files: AsyncIterable<GuestPhotoFile> } | null> {
    if (!isUuid(eventId)) return null;
    if (!(await planIncludes(this.events, scope, eventId))) return null;

    const album = await this.photos.loadAlbum(scope, eventId);
    if (album === null) return null;

    const list = (await this.photos.listPhotoFiles(scope, eventId, which)).filter((file) => isGuestPhotoKey(file.key));
    const storage = this.storage;
    const AHEAD = 4;

    async function* files(): AsyncIterable<GuestPhotoFile> {
      const reads = list.map(() => null as Promise<StoredImage | null> | null);
      const start = (index: number) => {
        if (index < list.length && reads[index] === null) reads[index] = storage.read(list[index].key).catch(() => null);
      };

      for (let index = 0; index < list.length; index++) {
        for (let ahead = index; ahead < index + AHEAD; ahead++) start(ahead);
        const image = await reads[index];
        reads[index] = null;
        if (image === null || image === undefined) continue;

        yield { name: `foto-${String(index + 1).padStart(3, '0')}.jpg`, bytes: image.bytes, date: list[index].createdAt };
      }
    }

    return {
      fileName: `fotos-${album.slug}${which === 'published' ? '-publicadas' : ''}.zip`,
      count: list.length,
      files: files(),
    };
  }
}

/** Cuántas fotos se pueden tocar de una vez: el álbum entero cabe con holgura. */
const MAX_BATCH = 2000;

function cleanIds(photoIds: readonly string[]): string[] | null {
  if (photoIds.length === 0 || photoIds.length > MAX_BATCH) return null;
  if (!photoIds.every((id) => isUuid(id))) return null;

  return [...new Set(photoIds)];
}

export class DeleteGuestPhotos {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly events: EventRepository,
    private readonly storage: ImageStorage,
  ) {}

  /** Quita las fotos, publicadas o no. Devuelve cuántas se quitaron, o `false` si no se pudo. */
  async execute(actor: ClientActor, eventId: string, photoIds: readonly string[]): Promise<number | false> {
    const ids = cleanIds(photoIds);

    if (ids === null) return false;
    if (!(await planIncludes(this.events, actor, eventId))) return false;

    const keys = await this.photos.deletePhotos(actor, eventId, ids);

    await Promise.all(
      keys.flatMap((key) => [this.storage.remove?.(key.full), this.storage.remove?.(key.thumb)]),
    );

    return keys.length;
  }
}

const PILES: readonly GuestPhotoPile[] = ['pending', 'published', 'discarded'];

export class ReviewGuestPhotos {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly events: EventRepository,
  ) {}

  /**
   * Pasa las fotos a un montón: al álbum, a descartadas (preconfirmación, no borra) o de vuelta a
   * «por revisar».
   */
  async execute(
    actor: ClientActor,
    eventId: string,
    photoIds: readonly string[],
    pile: GuestPhotoPile,
  ): Promise<number | false> {
    const ids = cleanIds(photoIds);

    if (ids === null || !PILES.includes(pile)) return false;
    if (!(await planIncludes(this.events, actor, eventId))) return false;

    return this.photos.setPhotosPile(actor, eventId, ids, pile);
  }
}

export class SetGuestGalleryMode {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly events: EventRepository,
  ) {}

  /** `auto` se abre solo en su fecha; `open` ya; `closed` no se ve aunque llegue la fecha. */
  async execute(actor: ClientActor, eventId: string, mode: GalleryOpenMode): Promise<boolean> {
    if (mode !== 'auto' && mode !== 'open' && mode !== 'closed') return false;
    if (!(await planIncludes(this.events, actor, eventId))) return false;

    return this.photos.setGalleryMode(actor, eventId, mode);
  }
}

export class OpenGuestGallery {
  constructor(private readonly photos: GuestPhotoRepository) {}

  async execute(input: {
    readonly slug: string;
    readonly code: string;
    readonly clientIp: string | null;
  }): Promise<GuestGalleryResult> {
    const access = publicAccess(input);

    if (access === null) return { outcome: 'denied' };

    return this.photos.openGallery({ ...access, clientIp: input.clientIp });
  }
}

export class ReadGalleryPhoto {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly storage: ImageStorage,
  ) {}

  /** Una foto del álbum compartido, si el código del álbum sigue abriendo. */
  async execute(input: {
    readonly slug: string;
    readonly code: string;
    readonly clientIp: string | null;
    readonly photoId: string;
    readonly size: 'full' | 'thumb';
  }): Promise<StoredImage | null> {
    const access = publicAccess(input);

    if (access === null || !isUuid(input.photoId)) return null;

    const keys = await this.photos.findGalleryPhotoKeys({ ...access, clientIp: input.clientIp }, input.photoId);
    const key = keys?.[input.size] ?? null;

    if (key === null || !isGuestPhotoKey(key)) return null;

    return this.storage.read(key);
  }
}

export class SetGuestGalleryCode {
  constructor(
    private readonly photos: GuestPhotoRepository,
    private readonly events: EventRepository,
  ) {}

  /** Cambia el enlace del álbum: el anterior deja de abrir. */
  async execute(actor: ClientActor, eventId: string): Promise<string | false> {
    if (!(await planIncludes(this.events, actor, eventId))) return false;

    const code = generatePhotoCode();

    return (await this.photos.setGalleryCode(actor, eventId, code)) ? code : false;
  }
}
