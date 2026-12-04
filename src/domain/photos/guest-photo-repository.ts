import type { TenantScope } from '@/domain/auth/actor';
import type {
  GalleryOpenMode,
  GuestGalleryResult,
  GuestPhotoAlbum,
  GuestPhotoPile,
  GuestPhotoPageResult,
  GuestPhotoUploadResult,
} from './guest-photo';

export interface GuestPhotoAccess {
  readonly slug: string;
  readonly code: string;
  readonly clientIp: string | null;
  /** El teléfono, si ya trae su cookie. */
  readonly deviceId: string | null;
}

export interface GuestPhotoRepository {
  /** La página pública: si el código abre y cuántas le quedan a este teléfono. */
  openPage(access: GuestPhotoAccess): Promise<GuestPhotoPageResult>;

  /**
   * Registra una foto y la guarda con `store`, todo o nada: los topes se cuentan con el teléfono
   * bloqueado y, si `store` falla, el registro no queda.
   */
  upload(
    access: GuestPhotoAccess & { readonly deviceId: string },
    photo: { readonly guestMessage: string | null; readonly byteSize: number },
    store: (keys: { readonly full: string; readonly thumb: string }) => Promise<void>,
  ): Promise<GuestPhotoUploadResult>;

  /** El álbum compartido: si el código abre, sus fotos. */
  openGallery(access: Omit<GuestPhotoAccess, 'deviceId'>): Promise<GuestGalleryResult>;
  /** Las claves de una foto del álbum compartido, comprobando el código de nuevo. */
  findGalleryPhotoKeys(
    access: Omit<GuestPhotoAccess, 'deviceId'>,
    photoId: string,
  ): Promise<{ readonly full: string; readonly thumb: string } | null>;
  setGalleryCode(scope: TenantScope, eventId: string, code: string | null): Promise<boolean>;
  setGalleryMode(scope: TenantScope, eventId: string, mode: GalleryOpenMode): Promise<boolean>;
  /** Pasa las fotos a un montón: por revisar, el álbum o descartadas. Devuelve cuántas cambiaron. */
  setPhotosPile(scope: TenantScope, eventId: string, photoIds: readonly string[], pile: GuestPhotoPile): Promise<number>;

  loadAlbum(scope: TenantScope, eventId: string): Promise<GuestPhotoAlbum | null>;
  setPhotoCode(scope: TenantScope, eventId: string, code: string | null): Promise<boolean>;
  findPhotoKeys(
    scope: TenantScope,
    eventId: string,
    photoId: string,
  ): Promise<{ readonly full: string; readonly thumb: string } | null>;
  /**
   * Las fotos a descargar en ZIP —todas menos las descartadas, o solo las del álbum—, de la más
   * vieja a la más nueva.
   */
  listPhotoFiles(
    scope: TenantScope,
    eventId: string,
    which: 'all' | 'published',
  ): Promise<readonly { readonly id: string; readonly key: string; readonly createdAt: Date }[]>;
  /** Borra los registros y devuelve las claves para quitar los archivos. */
  deletePhotos(
    scope: TenantScope,
    eventId: string,
    photoIds: readonly string[],
  ): Promise<readonly { readonly full: string; readonly thumb: string }[]>;
}
