import { randomUUID } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { PHOTOS_PER_DEVICE } from '@/domain/photos/guest-photo';
import { uploadGuestPhoto } from '@/infrastructure/container';
import { clientIpFromHeaders } from '@/lib/request-ip';
import { PHOTO_DEVICE_COOKIE, PHOTO_DEVICE_COOKIE_OPTIONS } from '../device';

/**
 * Una foto (con su miniatura) desde la página del QR. Una por petición: así cada una cabe de sobra
 * en el límite de cuerpo de Vercel (4.5 MB) y el teléfono puede enseñar el avance foto a foto.
 *
 * Pública y sin sesión: la autorización es el slug y el código, que el caso de uso vuelve a
 * resolver con su límite por IP. La cookie del teléfono se crea aquí la primera vez.
 *
 * Responde siempre JSON con un mensaje que habla al invitado.
 */
export type GuestPhotoUploadResponse =
  | { readonly status: 'ok'; readonly remaining: number }
  | {
      readonly status: 'error';
      readonly reason: 'limit' | 'full' | 'invalid' | 'closed' | 'retry';
      readonly message: string;
    };

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string; code: string }> },
): Promise<Response> {
  const { slug, code } = await params;
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply({ status: 'error', reason: 'invalid', message: 'No pudimos leer la foto. Vuelve a intentarlo.' });
  }

  const full = form.get('full');
  const thumb = form.get('thumb');
  const message = form.get('message');

  if (!(full instanceof File) || !(thumb instanceof File)) {
    return reply({ status: 'error', reason: 'invalid', message: 'Falta la foto. Vuelve a elegirla.' });
  }

  const existing = cookieStore.get(PHOTO_DEVICE_COOKIE)?.value ?? null;
  const deviceId = existing ?? randomUUID();

  let result;
  try {
    result = await uploadGuestPhoto.execute({
      slug,
      code,
      clientIp: clientIpFromHeaders(requestHeaders),
      deviceId,
      guestMessage: typeof message === 'string' ? message : '',
      full,
      thumb,
    });
  } catch (error) {
    console.error('[fotos] falló una subida', error);

    return reply({ status: 'error', reason: 'retry', message: 'No se pudo subir esta foto. Vuelve a intentarlo.' });
  }

  if (existing === null) cookieStore.set(PHOTO_DEVICE_COOKIE, deviceId, PHOTO_DEVICE_COOKIE_OPTIONS);

  switch (result.outcome) {
    case 'saved':
      return reply({ status: 'ok', remaining: result.remaining });
    case 'limit':
      return reply({
        status: 'error',
        reason: 'limit',
        message: `Ya subiste tus ${PHOTOS_PER_DEVICE} fotos desde este teléfono. ¡Gracias!`,
      });
    case 'full':
      return reply({ status: 'error', reason: 'full', message: 'El álbum del evento ya está lleno. ¡Gracias!' });
    case 'invalid':
      return reply({ status: 'error', reason: 'invalid', message: result.reason });
    case 'rate-limited':
      return reply({
        status: 'error',
        reason: 'retry',
        message: 'Se están subiendo muchas fotos a la vez. Espera unos minutos y vuelve a intentarlo.',
      });
    case 'closed':
    case 'denied':
      return reply({ status: 'error', reason: 'closed', message: 'Este álbum ya no recibe fotos.' });
  }
}

function reply(body: GuestPhotoUploadResponse): Response {
  return Response.json(body, { headers: { 'Cache-Control': 'no-store' } });
}
