import { tenantScopeOf } from '@/domain/auth/actor';
import { readGuestPhoto } from '@/infrastructure/container';
import { requireEventAccess } from '@/lib/auth/current-session';

/**
 * Una foto de los invitados, para el panel: la miniatura (`?tamano=miniatura`) o la completa, y
 * con `?descargar=1` como archivo.
 *
 * Pasa por aquí y no por `/media` porque estas fotos son privadas: solo quien alcanza el evento
 * las ve. Por lo mismo la caché es `private`: el navegador la guarda, una CDN no.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; photoId: string }> },
): Promise<Response> {
  const { id, photoId } = await params;
  const { membership } = await requireEventAccess(id);
  const query = new URL(request.url).searchParams;
  const size = query.get('tamano') === 'miniatura' ? 'thumb' : 'full';

  const image = await readGuestPhoto.execute(tenantScopeOf(membership), id, photoId, size);

  if (image === null) return new Response('No encontrado', { status: 404 });

  return new Response(Buffer.from(image.bytes), {
    headers: {
      'Content-Type': image.contentType,
      'Cache-Control': 'private, max-age=86400, immutable',
      ...(query.get('descargar') === '1'
        ? { 'Content-Disposition': `attachment; filename="foto-${photoId.slice(0, 8)}.jpg"` }
        : {}),
    },
  });
}
