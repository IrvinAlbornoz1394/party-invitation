import { z } from 'zod';

/**
 * La fecha y la hora del evento cuando pueden quedar **por definir**.
 *
 * El admin puede dar de alta (o editar) un evento sin fecha para que el cliente la llene desde su
 * enlace. Las dos van juntas o ninguna: `starts_at` es un solo instante, y una fecha sin hora
 * obligaría a inventar una hora que nadie dijo.
 *
 * Vacío llega como `''` desde el `<form>`; aquí se queda como `''` y el repositorio lo guarda como
 * NULL. El formulario del cliente (`event-content-draft.ts`) sí las exige: es quien las define.
 */
export const optionalEventDate = z
  .union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Revisa la fecha del evento.')])
  .default('');

export const optionalEventTime = z
  .union([z.literal(''), z.string().regex(/^\d{2}:\d{2}$/, 'Revisa la hora del evento.')])
  .default('');

/** Una sin la otra no se puede guardar: avisa en el campo que falta. */
export function checkDateTimePair(
  value: { readonly date: string; readonly time: string },
  ctx: z.RefinementCtx,
): void {
  if (value.date !== '' && value.time === '') {
    ctx.addIssue({ code: 'custom', path: ['time'], message: 'Pon también la hora, o deja las dos vacías.' });
  }

  if (value.date === '' && value.time !== '') {
    ctx.addIssue({ code: 'custom', path: ['date'], message: 'Pon también la fecha, o deja las dos vacías.' });
  }
}
