import { timingSafeEqual } from 'node:crypto';
import { sendWeeklySummaries } from '@/infrastructure/container';
import { env } from '@/lib/env';

/**
 * El resumen semanal de confirmaciones: Vercel Cron lo llama los lunes (ver `vercel.json`) y a cada
 * evento con confirmación en línea le llega, a quienes lo llevan, un push y un correo con la
 * cuenta: «87 confirmados, 6 familias no asistirán y 12 faltan por responder».
 *
 * Vercel manda `Authorization: Bearer <CRON_SECRET>`. Sin el secreto configurado la ruta no
 * corre: abierta, cualquiera podría disparar correos a todos los clientes.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  if (!authorized(request.headers.get('authorization'))) {
    return new Response('No autorizado', { status: 401 });
  }

  const result = await sendWeeklySummaries.execute();
  return Response.json(result);
}

function authorized(header: string | null): boolean {
  if (!env.CRON_SECRET || !header) return false;
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
