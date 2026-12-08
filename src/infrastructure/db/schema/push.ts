import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAtOnly } from './_shared';
import { users } from './auth';

/**
 * Los teléfonos y navegadores donde una cuenta aceptó recibir avisos push.
 *
 * Una fila por suscripción (`endpoint`), no por persona: quien acepta en el teléfono y en la
 * computadora recibe el aviso en los dos. Que la fila exista **es** el registro de que aceptó;
 * al desactivarlos se borra.
 *
 * Va sellada (`AUTH_PLANE_TABLES`): `p256dh` y `auth` son las claves con las que se cifra cada
 * aviso para ese navegador, y el rol de la aplicación solo llega aquí por las funciones
 * SECURITY DEFINER de `sql/0001_security.sql`. Incremento `2026-12-08_avisos_push`.
 */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent'),
    ...createdAtOnly,
  },
  (t) => [index('push_subscriptions_user_id_idx').on(t.userId)],
);
