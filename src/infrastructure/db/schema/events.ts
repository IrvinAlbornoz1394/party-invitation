import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { timestamps } from './_shared';
import { users } from './auth';
import { plans } from './plans';
import { blocks, componentVariants, eventTypes, templates, themes } from './registry';
import { clients } from './clients';

/**
 * El camino de un evento. Su significado y sus transiciones viven en el dominio
 * (`domain/events/event-status.ts`); aquí solo está la forma que toma en Postgres.
 *
 * `review` se añadió después: es donde espera un evento que el cliente ya llenó y la plataforma
 * todavía no ha mirado. Va en el enum y no como una columna aparte para que la bandeja de
 * revisión sea una consulta por igualdad y no el cruce de dos campos.
 */
export const eventStatus = pgEnum('event_status', ['draft', 'review', 'published', 'archived']);
export const venueKind = pgEnum('venue_kind', ['church', 'reception', 'other']);

/**
 * Un evento: la unidad de trabajo de la plataforma.
 *
 * Criterio del reparto entre columnas y jsonb: lo que la plataforma consulta,
 * ordena o valida va en columna tipada (fecha, estado, slug, nombre). Lo que solo
 * el bloque sabe renderizar (papás, padrinos, tema de la fiesta, lineup) vive en
 * `event_blocks.config`. Así el panel puede listar y filtrar eventos sin abrir jsonb,
 * y añadir un tipo de evento con contenido distinto no cuesta una migración.
 */
export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clientId: uuid('client_id')
      .notNull()
      .references(() => clients.id, { onDelete: 'cascade' }),

    eventTypeKey: text('event_type_key')
      .notNull()
      .references(() => eventTypes.key, { onDelete: 'restrict', onUpdate: 'cascade' }),
    planKey: text('plan_key')
      .notNull()
      .references(() => plans.key, { onDelete: 'restrict', onUpdate: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => templates.id, { onDelete: 'restrict' }),
    themeId: uuid('theme_id')
      .notNull()
      .references(() => themes.id, { onDelete: 'restrict' }),
    /**
     * La paleta con la que se pinta la invitación, encima del tema. `null` = los colores del tema.
     *
     * Cuando hay una, sus colores **ganan** sobre los del tema y todo lo demás del tema
     * (tipografías, radios, ornamento, fotos) se queda. Es la clave de una paleta del banco
     * (`domain/invitation/palettes.ts`), que vive en el código y no en una tabla: por eso no hay
     * clave foránea. La valida el dominio al guardar, y si algún día se retira una paleta, la
     * invitación cae a los colores del tema en lugar de romperse (`resolveInvitationTheme`).
     */
    paletteKey: text('palette_key'),
    /**
     * Los colores **propios** del evento cuando ninguna paleta del banco le queda: `{ background,
     * ink, primary, accent }` en `#rrggbb` (ver `domain/invitation/custom-palette.ts`). `null` =
     * sin colores propios. Si hay, ganan sobre la paleta y el tema, y `palette_key` queda en `null`.
     * Son del evento y de nadie más: no se publican en el banco.
     */
    customColors: jsonb('custom_colors'),

    /**
     * Segmento público de la URL. Único entre los eventos vivos porque la invitación se sirve en
     * /<slug>/<code>; el de un evento eliminado queda libre.
     */
    slug: text('slug').notNull(),

    /**
     * Código de acceso de la invitación: el `k7m2p4` de `/fatima/k7m2p4`.
     *
     * Se guarda EN CLARO y no hasheado, y es una decisión consciente: el organizador
     * tiene que poder recuperar su URL completa desde el panel para volver a
     * compartirla. Hashearlo lo haría irrecuperable sin aportar nada, porque un dump
     * de esta tabla ya expondría todo el contenido del evento de todos modos.
     *
     * La protección real no está en ocultarlo, sino en que sea impredecible (CSPRNG,
     * ver domain/events/access-code.ts) y en el límite de intentos por IP.
     */
    accessCode: text('access_code').notNull(),

    /** Título interno para el panel; no necesariamente lo que ve el invitado. */
    title: text('title').notNull(),

    /** El o la festejada. Se guarda partido porque el diseño lo compone distinto en cada plantilla. */
    celebrantName: text('celebrant_name').notNull(),
    celebrantFullName: text('celebrant_full_name'),
    celebrantLastName: text('celebrant_last_name'),

    eventTypeLabel: text('event_type_label'),
    tagline: text('tagline'),
    story: text('story'),

    /**
     * Instante del evento en UTC más su zona horaria.
     *
     * Las dos cosas son necesarias: timestamptz da el instante correcto para la cuenta
     * regresiva y los recordatorios, y `time_zone` permite mostrar y programar en la
     * hora local del evento aunque el servidor esté en otra región.
     *
     * NULL = por definir: el evento se dio de alta sin fecha y la llena el cliente desde su
     * enlace. No se publica sin ella (increments/2026-11-28_fecha_por_definir.sql).
     */
    startsAt: timestamp('starts_at', { withTimezone: true }),
    timeZone: text('time_zone').notNull().default('America/Merida'),
    city: text('city'),

    status: eventStatus('status').notNull().default('draft'),
    /**
     * Si se espera que **el cliente** llene el contenido de este evento.
     *
     * Lo marca quien da de alta el evento, y con ello se le manda al cliente el enlace a su
     * formulario. Después se apaga solo en cuanto la plataforma guarda contenido por su cuenta:
     * si el admin ya escribió la información, seguir esperando al cliente sobra —y dejarle el
     * formulario abierto invitaría a que sobrescribiera lo que el admin acaba de guardar—.
     *
     * Se puede volver a encender desde la lista de eventos («Enviar enlace al cliente»), que es
     * el caso de un evento que empezó llenando la plataforma y termina llenando el cliente.
     *
     * Es una bandera de flujo, no un permiso: quién puede escribir en un evento lo decide la
     * membresía y lo aplica la base de datos. Esta solo dice a quién le toca.
     */
    clientFillsContent: boolean('client_fills_content').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    /** Vigencia de la invitación; se calcula al publicar con `plans.duration_months`. */
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    rsvpDeadline: date('rsvp_deadline'),

    musicUrl: text('music_url'),
    musicTitle: text('music_title'),
    /** De 0 a 100. `null` es el volumen de siempre. Ver el incremento `2026-12-02_volumen_musica`. */
    musicVolume: smallint('music_volume'),
    /**
     * El mensaje para mandar cada invitación por WhatsApp desde la lista de invitados. `null`: el
     * sugerido del código (`DEFAULT_GUEST_INVITE_MESSAGE`). Incremento `2026-12-03_invitacion_enviada`.
     */
    guestInviteMessage: text('guest_invite_message'),
    /**
     * El código del QR de fotos de las mesas (`/<slug>/fotos/<código>`). `null`: apagado.
     * Distinto del de la invitación a propósito. Incremento `2026-12-04_fotos_de_invitados`.
     */
    photoCode: text('photo_code'),
    /**
     * El código del álbum compartido (`/<slug>/album/<código>`). `null`: no se comparte. Incremento
     * `2026-12-05_album_compartido`.
     */
    galleryCode: text('gallery_code'),
    /** `null`: el álbum se abre solo por fecha; `true`/`false`: abierto o cerrado por el anfitrión. */
    galleryOpen: boolean('gallery_open'),

    heroImageUrl: text('hero_image_url'),
    storyImageUrl: text('story_image_url'),
    closingImageUrl: text('closing_image_url'),

    contactPhone: text('contact_phone'),
    /** Solo dígitos con lada de país, formato wa.me. Se valida en la capa de aplicación. */
    contactWhatsapp: text('contact_whatsapp'),
    contactInstagram: text('contact_instagram'),

    /*
     * El seguimiento del cliente que llena su información con el enlace
     * (`sql/increments/2026-11-18_enlace_del_cliente.sql`). De aquí sale lo que el admin ve en la
     * lista: «Sin abrir», «Llenando», «Enviado», y si hay una petición de cambios.
     */
    clientOpenedAt: timestamp('client_opened_at', { withTimezone: true }),
    clientSavedAt: timestamp('client_saved_at', { withTimezone: true }),
    contentSubmittedAt: timestamp('content_submitted_at', { withTimezone: true }),
    changeRequestedAt: timestamp('change_requested_at', { withTimezone: true }),
    changeRequestNote: text('change_request_note'),
    /** Las correcciones que la plataforma le pidió al cliente al revisar, y cuándo. Se limpian al
        publicar (increments/2026-11-28_correcciones_del_admin.sql). */
    reviewNotes: text('review_notes'),
    reviewNotesAt: timestamp('review_notes_at', { withTimezone: true }),

    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    /**
     * Eliminado lógico (`sql/increments/2026-11-20_eliminado_logico.sql`). La política de RLS de
     * `events` lo excluye, así que para cualquier consulta con contexto de tenant el evento
     * sencillamente no existe; las funciones SECURITY DEFINER lo filtran a mano.
     */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('events_slug_active_key').on(t.slug).where(sql`deleted_at is null`),
    /**
     * Objetivo de las claves ajenas compuestas de las tablas hijas.
     *
     * Toda tabla que cuelga de un evento repite `client_id` para que las
     * políticas de RLS no tengan que hacer joins. Esta única garantiza que ese
     * valor repetido no pueda contradecir al del evento: la FK compuesta
     * (event_id, client_id) obliga a que apunten a la misma fila.
     */
    unique('events_id_client_id_key').on(t.id, t.clientId),
    index('events_client_id_starts_at_idx').on(t.clientId, t.startsAt),
    index('events_status_idx').on(t.status),
  ],
);

/**
 * Configuración de bloques del evento: el resultado de "Configurar las variantes de
 * cada bloque" y "Activar o desactivar las secciones permitidas por el plan".
 *
 * Se crea copiando `template_blocks` al crear el evento, y desde ahí el admin lo ajusta.
 */
export const eventBlocks = pgTable(
  'event_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull(),
    clientId: uuid('client_id').notNull(),
    blockKey: text('block_key')
      .notNull()
      .references(() => blocks.key, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** Variante elegida del Component Registry. El renderer resuelve por `registry_id`. */
    variantId: uuid('variant_id')
      .notNull()
      .references(() => componentVariants.id, { onDelete: 'restrict' }),
    position: smallint('position').notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    /**
     * Si quien arma la invitación decidió no mostrar la sección. Distinto de `is_enabled`, que es
     * del plan y lo recalcula el mantenimiento del catálogo: este solo lo cambia el editor. Ver
     * `sql/increments/2026-12-01_secciones_ocultas.sql`.
     */
    isHidden: boolean('is_hidden').notNull().default(false),
    /** Contenido específico del bloque. Su forma la valida un esquema Zod por bloque. */
    config: jsonb('config').notNull().default({}).$type<Record<string, unknown>>(),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.eventId, t.clientId],
      foreignColumns: [events.id, events.clientId],
      name: 'event_blocks_event_fk',
    }).onDelete('cascade'),
    unique('event_blocks_event_block_key').on(t.eventId, t.blockKey),
    index('event_blocks_client_id_idx').on(t.clientId),
  ],
);

/** Sedes del evento: templo y salón son dos lugares distintos con dos horas distintas. */
export const eventVenues = pgTable(
  'event_venues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull(),
    clientId: uuid('client_id').notNull(),
    kind: venueKind('kind').notNull(),
    label: text('label').notNull(),
    name: text('name').notNull(),
    address: text('address'),
    detail: text('detail'),
    mapUrl: text('map_url'),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    /**
     * La fotografía de la sede.
     *
     * Es de la sede y no del bloque a propósito: cuatro de los siete componentes de ubicación la
     * pintan y los otros tres no, así que guardarla en `event_blocks.config` la perdería al
     * cambiar de variante — que es justo lo que el plan Plus vende poder hacer.
     */
    imageUrl: text('image_url'),
    imageAlt: text('image_alt'),
    position: smallint('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.eventId, t.clientId],
      foreignColumns: [events.id, events.clientId],
      name: 'event_venues_event_fk',
    }).onDelete('cascade'),
    index('event_venues_event_id_idx').on(t.eventId),
    index('event_venues_client_id_idx').on(t.clientId),
  ],
);

/** Cronograma. Normalizado y no jsonb porque se ordena y porque alimentará recordatorios. */
export const eventScheduleItems = pgTable(
  'event_schedule_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull(),
    clientId: uuid('client_id').notNull(),
    position: smallint('position').notNull(),
    /** Etiqueta tal como se muestra ('12:00'). Se guarda aparte del instante real. */
    timeLabel: text('time_label').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    title: text('title').notNull(),
    description: text('description'),
    /**
     * El icono del hito, del vocabulario único de la invitación (`blockIconSchema`).
     *
     * Se guarda con el momento y no con el bloque porque es del momento: «misa» lleva su icono
     * tanto si el cronograma se pinta en línea de tiempo como si se pinta en cinta, y el
     * interruptor `marker` del bloque decide si se enseñan o se sustituyen por puntos — sin
     * obligar a volver a elegir doce iconos.
     */
    icon: text('icon'),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.eventId, t.clientId],
      foreignColumns: [events.id, events.clientId],
      name: 'event_schedule_items_event_fk',
    }).onDelete('cascade'),
    unique('event_schedule_items_event_position_key').on(t.eventId, t.position),
    index('event_schedule_items_client_id_idx').on(t.clientId),
  ],
);

/**
 * Galería.
 *
 * Se guarda `storage_key` además de `url` para el día que las fotos dejen de ser
 * enlaces de Unsplash y pasen a un bucket propio: el key es la identidad estable y
 * la url es solo la forma de servirla. `width`/`height` evitan el salto de layout
 * al cargar, que es crítico en móvil.
 */
export const eventGalleryItems = pgTable(
  'event_gallery_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull(),
    clientId: uuid('client_id').notNull(),
    position: smallint('position').notNull(),
    url: text('url').notNull(),
    storageKey: text('storage_key'),
    altText: text('alt_text'),
    /**
     * El pie visible de la foto, distinto del texto alternativo.
     *
     * `alt_text` describe la imagen para quien no puede verla y **siempre** debe existir; esto es
     * un texto que se lee debajo y casi nunca existe. Fundirlos dejaría la descripción impresa
     * bajo cada foto en las galerías que muestran pie.
     */
    caption: text('caption'),
    width: integer('width'),
    height: integer('height'),
    byteSize: integer('byte_size'),
    contentType: text('content_type'),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.eventId, t.clientId],
      foreignColumns: [events.id, events.clientId],
      name: 'event_gallery_items_event_fk',
    }).onDelete('cascade'),
    unique('event_gallery_items_event_position_key').on(t.eventId, t.position),
    index('event_gallery_items_client_id_idx').on(t.clientId),
  ],
);

/** Mensajes/dedicatorias que muestra la invitación (distintos del libro de firmas público). */
export const eventMessages = pgTable(
  'event_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull(),
    clientId: uuid('client_id').notNull(),
    position: smallint('position').notNull(),
    quote: text('quote').notNull(),
    author: text('author').notNull(),
    authorRole: text('author_role'),
    groupLabel: text('group_label'),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.eventId, t.clientId],
      foreignColumns: [events.id, events.clientId],
      name: 'event_messages_event_fk',
    }).onDelete('cascade'),
    unique('event_messages_event_position_key').on(t.eventId, t.position),
    index('event_messages_client_id_idx').on(t.clientId),
  ],
);

/** Mesa de regalos. Varias filas porque suele haber más de una tienda. */
export const eventGiftRegistries = pgTable(
  'event_gift_registries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull(),
    clientId: uuid('client_id').notNull(),
    position: smallint('position').notNull().default(0),
    name: text('name').notNull(),
    detail: text('detail'),
    url: text('url'),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.eventId, t.clientId],
      foreignColumns: [events.id, events.clientId],
      name: 'event_gift_registries_event_fk',
    }).onDelete('cascade'),
    index('event_gift_registries_event_id_idx').on(t.eventId),
    index('event_gift_registries_client_id_idx').on(t.clientId),
  ],
);
