import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { tenantScopeOf } from '@/domain/auth/actor';
import { PhotoAlbumScreen } from '@/components/dashboard/client/photos/PhotoAlbumScreen';
import { siteUrl } from '@/components/dashboard/site-url';
import { guestAlbumUrl } from '@/domain/photos/guest-photo';
import { loadGuestPhotoAlbum } from '@/infrastructure/container';
import { requireEventAccess } from '@/lib/auth/current-session';

export const metadata: Metadata = {
  title: 'Álbum de fotos · Panel',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * Las fotos que suben los invitados con el QR: revisarlas, publicarlas y descargarlas en ZIP. El QR
 * y el enlace del álbum van aparte, en `compartir/`.
 *
 * Sin `album_colaborativo` en el plan responde 404, como el resto de las secciones de Premium: el
 * menú no la ofrece, y esto es el permiso. El visor ve y descarga; publicar y borrar, los demás.
 */
export default async function PhotoAlbumPage({ params }: { readonly params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { membership, scope } = await requireEventAccess(id, `/panel/eventos/${id}/fotos`);

  const album = await loadGuestPhotoAlbum.execute(tenantScopeOf(membership), id);

  if (album === null) notFound();

  return (
    <PhotoAlbumScreen
      album={album}
      galleryUrl={album.galleryCode ? guestAlbumUrl(siteUrl(), album.slug, album.galleryCode) : null}
      canEdit={scope !== null}
    />
  );
}
