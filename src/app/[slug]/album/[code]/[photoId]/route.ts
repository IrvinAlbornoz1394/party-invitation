import { headers } from 'next/headers';
import { readGalleryPhoto } from '@/infrastructure/container';
import { clientIpFromHeaders } from '@/lib/request-ip';

/**
 * Una foto del álbum compartido: la miniatura (`?tamano=miniatura`) o la completa; con
 * `?descargar=1`, como archivo.
 *
 * Cada petición vuelve a comprobar el código del álbum: si el anfitrión deja de compartirlo, las
 * fotos dejan de servirse. La caché de la CDN es de una hora —un álbum de cien fotos abierto por
 * cien invitados no puede ser diez mil lecturas al almacenamiento—, así que apagarlo tarda como
 * mucho eso en notarse en una foto ya vista.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string; code: string; photoId: string }> },
): Promise<Response> {
  const { slug, code, photoId } = await params;
  const query = new URL(request.url).searchParams;

  const image = await readGalleryPhoto.execute({
    slug,
    code,
    photoId,
    clientIp: clientIpFromHeaders(await headers()),
    size: query.get('tamano') === 'miniatura' ? 'thumb' : 'full',
  });

  if (image === null) return new Response('No encontrado', { status: 404 });

  return new Response(Buffer.from(image.bytes), {
    headers: {
      'Content-Type': image.contentType,
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      ...(query.get('descargar') === '1'
        ? { 'Content-Disposition': `attachment; filename="foto-${photoId.slice(0, 8)}.jpg"` }
        : {}),
    },
  });
}
