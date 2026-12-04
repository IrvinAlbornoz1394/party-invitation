import { tenantScopeOf } from '@/domain/auth/actor';
import { exportGuestPhotos } from '@/infrastructure/container';
import { requireEventAccess } from '@/lib/auth/current-session';
import { zipStream } from '@/lib/zip-stream';

/** Un álbum grande desde el almacenamiento tarda: más que el tope por omisión de una función. */
export const maxDuration = 300;

/**
 * Las fotos de los invitados en un ZIP: todas, o con `?cuales=publicadas` solo las del álbum.
 *
 * Cualquiera que alcance el evento puede descargarlas, igual que cada foto suelta. El ZIP se
 * escribe mientras se envía: la descarga empieza enseguida y el servidor no junta el álbum en
 * memoria.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const { membership } = await requireEventAccess(id);
  const which = new URL(request.url).searchParams.get('cuales') === 'publicadas' ? 'published' : 'all';

  const result = await exportGuestPhotos.execute(tenantScopeOf(membership), id, which);

  if (result === null) return new Response('No encontrado', { status: 404 });
  if (result.count === 0) return new Response('No hay fotos para descargar', { status: 404 });

  return new Response(zipStream(result.files), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${result.fileName}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
