import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { TenantScope } from '@/domain/auth/actor';
import {
  MAX_EVENT_PHOTOS,
  MAX_PHOTOS_PER_IP_HOUR,
  PHOTOS_PER_DEVICE,
  PHOTO_UPLOAD_DAYS_AFTER,
  GALLERY_OPENS_DAYS_AFTER,
  type GalleryOpenMode,
  guestPhotoKeys,
  type GalleryGuest,
  type GuestGalleryResult,
  type GuestPhotoAlbum,
  type GuestPhotoPile,
  type GuestPhotoPageResult,
  type GuestPhotoUploadResult,
} from '@/domain/photos/guest-photo';
import type { GuestPhotoAccess, GuestPhotoRepository } from '@/domain/photos/guest-photo-repository';
import { db } from '../db/client';
import { withTenant, type TenantTransaction } from '../db/tenant';
import { eventPlanIncludes } from './drizzle-guest-repository';

type Row = Record<string, unknown>;

/** La funcionalidad del plan que abre la página de fotos. */
const ALBUM_FEATURE = 'album_colaborativo';

/** El último día que el QR recibe fotos, en la hora local del evento. `null` sin fecha. */
const CLOSES_ON_SQL = sql`((e.starts_at at time zone e.time_zone)::date + ${PHOTO_UPLOAD_DAYS_AFTER}::int)`;
/** Si ya pasó ese día. Sin fecha, `false`: abierto. */
const CLOSED_SQL = sql`coalesce((now() at time zone e.time_zone)::date > ${CLOSES_ON_SQL}, false)`;

/** El día en que el álbum se abre solo, en la hora local del evento. `null` sin fecha. */
const OPENS_ON_SQL = sql`((e.starts_at at time zone e.time_zone)::date + ${GALLERY_OPENS_DAYS_AFTER}::int)`;
/** Si el álbum se ve hoy: el anfitrión manda; si no dijo nada, la fecha. Sin fecha, cerrado. */
const IS_OPEN_SQL = sql`coalesce(e.gallery_open, coalesce((now() at time zone e.time_zone)::date >= ${OPENS_ON_SQL}, false))`;
/** Días que faltan para que se abra solo. */
const DAYS_LEFT_SQL = sql`(${OPENS_ON_SQL} - (now() at time zone e.time_zone)::date)`;

/** Un arreglo de uuid como literal de Postgres. Los ids llegan ya validados por el caso de uso. */
function uuidArray(ids: readonly string[]) {
  return sql`${`{${ids.join(',')}}`}::uuid[]`;
}

function modeOf(value: unknown): GalleryOpenMode {
  return value === true ? 'open' : value === false ? 'closed' : 'auto';
}

type Resolved =
  | { readonly kind: 'ok'; readonly eventId: string; readonly clientId: string }
  | { readonly kind: 'closed' | 'rate-limited' | 'denied' };

/**
 * La puerta de la página de fotos, dentro de una transacción: el código (con su límite por IP),
 * el contexto de tenant y el plan. Lo mismo para abrir la página que para cada subida: una página
 * abierta ayer no autoriza a subir hoy si el QR se apagó.
 */
async function resolve(tx: TenantTransaction, access: GuestPhotoAccess): Promise<Resolved> {
  const result = await tx.execute<Row>(
    sql`select event_id, client_id, rate_limited, code_matched
          from app.resolve_photo_access(${access.slug}, ${access.code}, ${access.clientIp}::inet)`,
  );
  const row = result.rows.at(0);

  if (!row) return { kind: 'denied' };
  if (row.rate_limited === true) return { kind: 'rate-limited' };

  const eventId = row.event_id as string | null;
  const clientId = row.client_id as string | null;

  if (!eventId || !clientId) return { kind: row.code_matched === true ? 'closed' : 'denied' };

  await tx.execute(sql`select set_config('app.current_client_id', ${clientId}, true)`);

  if (!(await eventPlanIncludes(tx, eventId, ALBUM_FEATURE))) return { kind: 'closed' };

  /* La vigencia del QR: hasta `PHOTO_UPLOAD_DAYS_AFTER` días después del día del evento. */
  const window = await tx.execute<Row>(
    sql`select ${CLOSED_SQL} as closed from public.events e where e.id = ${eventId}::uuid`,
  );
  if (window.rows.at(0)?.closed === true) return { kind: 'closed' };

  return { kind: 'ok', eventId, clientId };
}

/**
 * La puerta del álbum compartido: su código (con el límite por IP), el contexto y el plan. Sin
 * ventana de fechas: el álbum se ve mientras la invitación esté vigente y el anfitrión lo comparta.
 */
async function resolveGallery(
  tx: TenantTransaction,
  access: Omit<GuestPhotoAccess, 'deviceId'>,
): Promise<Resolved> {
  const result = await tx.execute<Row>(
    sql`select event_id, client_id, rate_limited, code_matched
          from app.resolve_gallery_access(${access.slug}, ${access.code}, ${access.clientIp}::inet)`,
  );
  const row = result.rows.at(0);

  if (!row) return { kind: 'denied' };
  if (row.rate_limited === true) return { kind: 'rate-limited' };

  const eventId = row.event_id as string | null;
  const clientId = row.client_id as string | null;

  if (!eventId || !clientId) return { kind: row.code_matched === true ? 'closed' : 'denied' };

  await tx.execute(sql`select set_config('app.current_client_id', ${clientId}, true)`);

  if (!(await eventPlanIncludes(tx, eventId, ALBUM_FEATURE))) return { kind: 'closed' };

  return { kind: 'ok', eventId, clientId };
}

async function countForDevice(tx: TenantTransaction, eventId: string, deviceId: string | null): Promise<number> {
  if (deviceId === null) return 0;

  const result = await tx.execute<Row>(
    sql`select count(*)::int as total from public.guest_photos
         where event_id = ${eventId}::uuid and device_id = ${deviceId}::uuid`,
  );

  return Number(result.rows.at(0)?.total ?? 0);
}

async function countForEvent(tx: TenantTransaction, eventId: string): Promise<number> {
  const result = await tx.execute<Row>(
    sql`select count(*)::int as total from public.guest_photos where event_id = ${eventId}::uuid`,
  );

  return Number(result.rows.at(0)?.total ?? 0);
}

export class DrizzleGuestPhotoRepository implements GuestPhotoRepository {
  async openPage(access: GuestPhotoAccess): Promise<GuestPhotoPageResult> {
    return db.transaction(async (tx) => {
      const resolved = await resolve(tx, access);

      if (resolved.kind !== 'ok') {
        /* Un código que no casa se calla igual que en la invitación: no se distingue de un slug
           inexistente. Uno bueno pero cerrado sí se explica: lo escaneó alguien invitado. */
        return { outcome: resolved.kind };
      }

      const event = await tx.execute<Row>(
        sql`select e.title, e.celebrant_name, e.event_type_label, e.palette_key, e.custom_colors,
                   t.tokens as theme_tokens
              from public.events e
              join public.themes t on t.id = e.theme_id
             where e.id = ${resolved.eventId}::uuid`,
      );
      const row = event.rows.at(0);

      if (!row) return { outcome: 'closed' };

      const [mine, total] = await Promise.all([
        countForDevice(tx, resolved.eventId, access.deviceId),
        countForEvent(tx, resolved.eventId),
      ]);

      return {
        outcome: 'open',
        page: {
          eventId: resolved.eventId,
          clientId: resolved.clientId,
          title: row.title as string,
          celebrantName: row.celebrant_name as string,
          eventTypeLabel: (row.event_type_label as string | null) ?? null,
          remaining: Math.max(0, PHOTOS_PER_DEVICE - mine),
          full: total >= MAX_EVENT_PHOTOS,
          themeTokens: row.theme_tokens,
          paletteKey: (row.palette_key as string | null) ?? null,
          customColors: row.custom_colors ?? null,
        },
      };
    });
  }

  async upload(
    access: GuestPhotoAccess & { readonly deviceId: string },
    photo: { readonly guestMessage: string | null; readonly byteSize: number },
    store: (keys: { readonly full: string; readonly thumb: string }) => Promise<void>,
  ): Promise<GuestPhotoUploadResult> {
    return db.transaction(async (tx) => {
      const resolved = await resolve(tx, access);

      if (resolved.kind !== 'ok') return { outcome: resolved.kind };

      /* Las subidas de un mismo teléfono se ponen en fila: diez fotos mandadas a la vez no pueden
         contarse todas contra el mismo «me quedan 10». */
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`${resolved.eventId}:${access.deviceId}`}, 0))`,
      );

      const mine = await countForDevice(tx, resolved.eventId, access.deviceId);
      if (mine >= PHOTOS_PER_DEVICE) return { outcome: 'limit' };

      if ((await countForEvent(tx, resolved.eventId)) >= MAX_EVENT_PHOTOS) return { outcome: 'full' };

      if (access.clientIp !== null) {
        const fromIp = await tx.execute<Row>(
          sql`select count(*)::int as total from public.guest_photos
               where event_id = ${resolved.eventId}::uuid
                 and client_ip = ${access.clientIp}::inet
                 and created_at > now() - interval '1 hour'`,
        );

        if (Number(fromIp.rows.at(0)?.total ?? 0) >= MAX_PHOTOS_PER_IP_HOUR) return { outcome: 'rate-limited' };
      }

      const id = randomUUID();
      const keys = guestPhotoKeys(resolved.eventId, id);

      await tx.execute(
        sql`insert into public.guest_photos
              (id, client_id, event_id, storage_key, thumb_key, device_id, guest_message, byte_size, client_ip)
            values (${id}::uuid, ${resolved.clientId}::uuid, ${resolved.eventId}::uuid, ${keys.full}, ${keys.thumb},
                    ${access.deviceId}::uuid, ${photo.guestMessage}, ${photo.byteSize}, ${access.clientIp}::inet)`,
      );

      /* Dentro de la transacción: si el almacenamiento falla, el registro se deshace y la foto no
         cuenta contra el tope del teléfono. */
      await store(keys);

      return { outcome: 'saved', remaining: Math.max(0, PHOTOS_PER_DEVICE - mine - 1) };
    });
  }

  async openGallery(access: Omit<GuestPhotoAccess, 'deviceId'>): Promise<GuestGalleryResult> {
    return db.transaction(async (tx) => {
      const resolved = await resolveGallery(tx, access);

      if (resolved.kind !== 'ok') return { outcome: resolved.kind };

      const event = await tx.execute<Row>(
        sql`select e.title, e.celebrant_name, e.event_type_label, e.music_url, e.music_volume,
                   e.palette_key, e.custom_colors, t.tokens as theme_tokens, e.gallery_open,
                   ${IS_OPEN_SQL} as is_open, to_char(${OPENS_ON_SQL}, 'YYYY-MM-DD') as opens_on,
                   ${DAYS_LEFT_SQL} as days_left
              from public.events e
              join public.themes t on t.id = e.theme_id
             where e.id = ${resolved.eventId}::uuid`,
      );
      const row = event.rows.at(0);

      /* Cerrado por el anfitrión: como un álbum que no existe para quien llega. */
      if (!row || row.gallery_open === false) return { outcome: 'closed' };

      const base = {
        title: row.title as string,
        celebrantName: row.celebrant_name as string,
        eventTypeLabel: (row.event_type_label as string | null) ?? null,
        musicUrl: (row.music_url as string | null) ?? null,
        musicVolume: row.music_volume === null || row.music_volume === undefined ? null : Number(row.music_volume),
        themeTokens: row.theme_tokens,
        paletteKey: (row.palette_key as string | null) ?? null,
        customColors: row.custom_colors ?? null,
      };

      if (row.is_open !== true) {
        return {
          outcome: 'locked',
          gallery: { ...base, guests: [] },
          opensOn: (row.opens_on as string | null) ?? null,
          daysLeft: row.days_left === null || row.days_left === undefined ? null : Number(row.days_left),
        };
      }

      /* Solo las publicadas: lo que llegó después de revisar espera a la siguiente revisión. */
      const photos = await tx.execute<Row>(
        sql`select id, device_id, guest_message from public.guest_photos
             where event_id = ${resolved.eventId}::uuid and published_at is not null
             order by published_at, created_at`,
      );

      return {
        outcome: 'open',
        gallery: { ...base, guests: groupByGuest(photos.rows) },
      };
    });
  }

  async findGalleryPhotoKeys(access: Omit<GuestPhotoAccess, 'deviceId'>, photoId: string) {
    return db.transaction(async (tx) => {
      const resolved = await resolveGallery(tx, access);

      if (resolved.kind !== 'ok') return null;

      /* Solo publicadas y solo con el álbum abierto: una foto por revisar no sale ni conociendo su id. */
      const result = await tx.execute<Row>(
        sql`select p.storage_key, p.thumb_key
              from public.guest_photos p
              join public.events e on e.id = p.event_id
             where p.id = ${photoId}::uuid and p.event_id = ${resolved.eventId}::uuid
               and p.published_at is not null and ${IS_OPEN_SQL}`,
      );
      const row = result.rows.at(0);

      return row ? { full: row.storage_key as string, thumb: row.thumb_key as string } : null;
    });
  }

  async setGalleryMode(scope: TenantScope, eventId: string, mode: GalleryOpenMode): Promise<boolean> {
    const value = mode === 'open' ? true : mode === 'closed' ? false : null;

    return withTenant(scope, async (tx) => {
      const result = await tx.execute<Row>(
        sql`update public.events set gallery_open = ${value} where id = ${eventId}::uuid returning id`,
      );

      return result.rows.length > 0;
    });
  }

  async setPhotosPile(
    scope: TenantScope,
    eventId: string,
    photoIds: readonly string[],
    pile: GuestPhotoPile,
  ): Promise<number> {
    if (photoIds.length === 0) return 0;

    return withTenant(scope, async (tx) => {
      const result = await tx.execute<Row>(
        sql`update public.guest_photos
               set published_at = case when ${pile === 'published'} then coalesce(published_at, now()) end,
                   discarded_at = case when ${pile === 'discarded'} then coalesce(discarded_at, now()) end
             where event_id = ${eventId}::uuid and id = any(${uuidArray(photoIds)})
         returning id`,
      );

      return result.rows.length;
    });
  }

  async setGalleryCode(scope: TenantScope, eventId: string, code: string | null): Promise<boolean> {
    return withTenant(scope, async (tx) => {
      const result = await tx.execute<Row>(
        sql`update public.events set gallery_code = ${code} where id = ${eventId}::uuid returning id`,
      );

      return result.rows.length > 0;
    });
  }

  async loadAlbum(scope: TenantScope, eventId: string): Promise<GuestPhotoAlbum | null> {
    return withTenant(scope, async (tx) => {
      const event = await tx.execute<Row>(
        sql`select e.id, e.slug, e.title, e.celebrant_name, e.photo_code, e.gallery_code, e.status::text as status,
                   to_char(${CLOSES_ON_SQL}, 'YYYY-MM-DD') as closes_on, ${CLOSED_SQL} as uploads_closed,
                   e.gallery_open, ${IS_OPEN_SQL} as gallery_is_open,
                   to_char(${OPENS_ON_SQL}, 'YYYY-MM-DD') as gallery_opens_on
              from public.events e where e.id = ${eventId}::uuid`,
      );
      const row = event.rows.at(0);

      if (!row) return null;

      const photos = await tx.execute<Row>(
        sql`select id, uploader_name, guest_message, created_at, byte_size, published_at, discarded_at
              from public.guest_photos
             where event_id = ${eventId}::uuid
             order by created_at desc`,
      );

      return {
        eventId: row.id as string,
        slug: row.slug as string,
        title: row.title as string,
        celebrantName: row.celebrant_name as string,
        photoCode: (row.photo_code as string | null) ?? null,
        galleryCode: (row.gallery_code as string | null) ?? null,
        galleryMode: modeOf(row.gallery_open),
        galleryOpensOn: (row.gallery_opens_on as string | null) ?? null,
        galleryIsOpen: row.gallery_is_open === true,
        published: row.status === 'published',
        closesOn: (row.closes_on as string | null) ?? null,
        uploadsClosed: row.uploads_closed === true,
        photos: photos.rows.map((photo) => ({
          id: photo.id as string,
          uploaderName: (photo.uploader_name as string | null) ?? null,
          guestMessage: (photo.guest_message as string | null) ?? null,
          createdAt: new Date(photo.created_at as string),
          byteSize: Number(photo.byte_size),
          publishedAt: photo.published_at ? new Date(photo.published_at as string) : null,
          discardedAt: photo.discarded_at ? new Date(photo.discarded_at as string) : null,
        })),
      };
    });
  }

  async setPhotoCode(scope: TenantScope, eventId: string, code: string | null): Promise<boolean> {
    return withTenant(scope, async (tx) => {
      const result = await tx.execute<Row>(
        sql`update public.events set photo_code = ${code} where id = ${eventId}::uuid returning id`,
      );

      return result.rows.length > 0;
    });
  }

  async findPhotoKeys(scope: TenantScope, eventId: string, photoId: string) {
    return withTenant(scope, async (tx) => {
      const result = await tx.execute<Row>(
        sql`select storage_key, thumb_key from public.guest_photos
             where id = ${photoId}::uuid and event_id = ${eventId}::uuid`,
      );
      const row = result.rows.at(0);

      return row ? { full: row.storage_key as string, thumb: row.thumb_key as string } : null;
    });
  }

  async listPhotoFiles(scope: TenantScope, eventId: string, which: 'all' | 'published') {
    return withTenant(scope, async (tx) => {
      const result = await tx.execute<Row>(
        sql`select id, storage_key, created_at from public.guest_photos
             where event_id = ${eventId}::uuid
               and discarded_at is null
               and (${which === 'all'} or published_at is not null)
             order by created_at, id`,
      );

      return result.rows.map((row) => ({
        id: row.id as string,
        key: row.storage_key as string,
        createdAt: new Date(row.created_at as string),
      }));
    });
  }

  async deletePhotos(scope: TenantScope, eventId: string, photoIds: readonly string[]) {
    if (photoIds.length === 0) return [];

    return withTenant(scope, async (tx) => {
      const result = await tx.execute<Row>(
        sql`delete from public.guest_photos
             where event_id = ${eventId}::uuid and id = any(${uuidArray(photoIds)})
         returning storage_key, thumb_key`,
      );

      return result.rows.map((row) => ({ full: row.storage_key as string, thumb: row.thumb_key as string }));
    });
  }
}

/**
 * Junta las fotos publicadas por teléfono. Llegan en orden de publicación, así que cada invitado
 * queda donde se publicó su primera foto, y su mensaje es el último que dejó.
 */
function groupByGuest(rows: readonly Row[]): GalleryGuest[] {
  const byDevice = new Map<string, { photos: { id: string }[]; message: string | null }>();

  for (const row of rows) {
    const device = row.device_id as string;
    const guest = byDevice.get(device) ?? { photos: [], message: null };
    guest.photos.push({ id: row.id as string });
    const message = (row.guest_message as string | null) ?? null;
    if (message !== null) guest.message = message;
    byDevice.set(device, guest);
  }

  return [...byDevice.values()];
}
