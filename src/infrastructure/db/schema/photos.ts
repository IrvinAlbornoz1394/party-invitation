import { foreignKey, index, inet, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { events } from './events';

/**
 * Las fotos que suben los invitados desde el QR de las mesas.
 *
 * Los archivos viven en el almacenamiento privado (no en `/media`, que es público); aquí queda el
 * registro para contarlas por teléfono, listarlas en el panel y borrarlas. Incremento
 * `2026-12-04_fotos_de_invitados`.
 */
export const guestPhotos = pgTable(
  'guest_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clientId: uuid('client_id').notNull(),
    eventId: uuid('event_id').notNull(),
    storageKey: text('storage_key').notNull().unique(),
    thumbKey: text('thumb_key').notNull().unique(),
    /** El teléfono que la subió: un uuid aleatorio en una cookie de la página de fotos. */
    deviceId: uuid('device_id').notNull(),
    uploaderName: text('uploader_name'),
    /** Lo que el invitado les escribe a los festejados, opcional. Incremento `2026-12-07_mensaje_del_invitado`. */
    guestMessage: text('guest_message'),
    byteSize: integer('byte_size').notNull(),
    clientIp: inet('client_ip'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** `null`: por revisar. El álbum compartido solo enseña las publicadas. */
    publishedAt: timestamp('published_at', { withTimezone: true }),
    /**
     * Descartada al revisar: nadie la ve y espera a que el anfitrión la rescate o la borre para
     * siempre. Nunca a la vez que `publishedAt`. Incremento `2026-12-06_fotos_descartadas`.
     */
    discardedAt: timestamp('discarded_at', { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      columns: [t.eventId, t.clientId],
      foreignColumns: [events.id, events.clientId],
      name: 'guest_photos_event_fk',
    }).onDelete('cascade'),
    index('guest_photos_event_created_idx').on(t.eventId, t.createdAt),
    index('guest_photos_event_device_idx').on(t.eventId, t.deviceId),
    index('guest_photos_client_id_idx').on(t.clientId),
    index('guest_photos_event_published_idx').on(t.eventId, t.publishedAt),
  ],
);
