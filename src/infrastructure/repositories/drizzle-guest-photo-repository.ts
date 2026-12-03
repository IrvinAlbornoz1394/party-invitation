import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { TenantScope } from '@/domain/auth/actor';
import {
  MAX_EVENT_PHOTOS,
  MAX_PHOTOS_PER_IP_HOUR,
  PHOTOS_PER_DEVICE,
  PHOTO_UPLOAD_DAYS_AFTER,
  guestPhotoKeys,
  type GuestGalleryResult,
  type GuestPhotoAlbum,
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
    photo: { readonly uploaderName: string | null; readonly byteSize: number },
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
              (id, client_id, event_id, storage_key, thumb_key, device_id, uploader_name, byte_size, client_ip)
            values (${id}::uuid, ${resolved.clientId}::uuid, ${resolved.eventId}::uuid, ${keys.full}, ${keys.thumb},
                    ${access.deviceId}::uuid, ${photo.uploaderName}, ${photo.byteSize}, ${access.clientIp}::inet)`,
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
                   e.palette_key, e.custom_colors, t.tokens as theme_tokens
              from public.events e
              join public.themes t on t.id = e.theme_id
             where e.id = ${resolved.eventId}::uuid`,
      );
      const row = event.rows.at(0);

      if (!row) return { outcome: 'closed' };

      const photos = await tx.execute<Row>(
        sql`select id, uploader_name from public.guest_photos
             where event_id = ${resolved.eventId}::uuid
             order by created_at`,
      );

      return {
        outcome: 'open',
        gallery: {
          title: row.title as string,
          celebrantName: row.celebrant_name as string,
          eventTypeLabel: (row.event_type_label as string | null) ?? null,
          musicUrl: (row.music_url as string | null) ?? null,
          musicVolume: row.music_volume === null || row.music_volume === undefined ? null : Number(row.music_volume),
          themeTokens: row.theme_tokens,
          paletteKey: (row.palette_key as string | null) ?? null,
          customColors: row.custom_colors ?? null,
          photos: photos.rows.map((photo) => ({
            id: photo.id as string,
            uploaderName: (photo.uploader_name as string | null) ?? null,
          })),
        },
      };
    });
  }

  async findGalleryPhotoKeys(access: Omit<GuestPhotoAccess, 'deviceId'>, photoId: string) {
    return db.transaction(async (tx) => {
      const resolved = await resolveGallery(tx, access);

      if (resolved.kind !== 'ok') return null;

      const result = await tx.execute<Row>(
        sql`select storage_key, thumb_key from public.guest_photos
             where id = ${photoId}::uuid and event_id = ${resolved.eventId}::uuid`,
      );
      const row = result.rows.at(0);

      return row ? { full: row.storage_key as string, thumb: row.thumb_key as string } : null;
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
                   to_char(${CLOSES_ON_SQL}, 'YYYY-MM-DD') as closes_on, ${CLOSED_SQL} as uploads_closed
              from public.events e where e.id = ${eventId}::uuid`,
      );
      const row = event.rows.at(0);

      if (!row) return null;

      const photos = await tx.execute<Row>(
        sql`select id, uploader_name, created_at, byte_size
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
        published: row.status === 'published',
        closesOn: (row.closes_on as string | null) ?? null,
        uploadsClosed: row.uploads_closed === true,
        photos: photos.rows.map((photo) => ({
          id: photo.id as string,
          uploaderName: (photo.uploader_name as string | null) ?? null,
          createdAt: new Date(photo.created_at as string),
          byteSize: Number(photo.byte_size),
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

  async deletePhoto(scope: TenantScope, eventId: string, photoId: string) {
    return withTenant(scope, async (tx) => {
      const result = await tx.execute<Row>(
        sql`delete from public.guest_photos
             where id = ${photoId}::uuid and event_id = ${eventId}::uuid
         returning storage_key, thumb_key`,
      );
      const row = result.rows.at(0);

      return row ? { full: row.storage_key as string, thumb: row.thumb_key as string } : null;
    });
  }
}
