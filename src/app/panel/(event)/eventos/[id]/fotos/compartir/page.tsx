import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { tenantScopeOf } from '@/domain/auth/actor';
import { PhotoShareScreen } from '@/components/dashboard/client/photos/PhotoShareScreen';
import { siteUrl } from '@/components/dashboard/site-url';
import { PHOTOS_PER_DEVICE, guestAlbumUrl, guestPhotosUrl } from '@/domain/photos/guest-photo';
import { loadGuestPhotoAlbum } from '@/infrastructure/container';
import { requireEventAccess } from '@/lib/auth/current-session';

export const metadata: Metadata = {
  title: 'QR y enlace · Panel',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * Lo que se comparte de las fotos: el QR de las mesas (para recibirlas) y el enlace del álbum
 * (para verlas). Mismo permiso que «Álbum de fotos»: sin `album_colaborativo`, 404.
 */
export default async function PhotoSharePage({ params }: { readonly params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { membership, scope } = await requireEventAccess(id, `/panel/eventos/${id}/fotos/compartir`);

  const album = await loadGuestPhotoAlbum.execute(tenantScopeOf(membership), id);

  if (album === null) notFound();

  return (
    <PhotoShareScreen
      album={album}
      url={album.photoCode ? guestPhotosUrl(siteUrl(), album.slug, album.photoCode) : null}
      galleryUrl={album.galleryCode ? guestAlbumUrl(siteUrl(), album.slug, album.galleryCode) : null}
      perDevice={PHOTOS_PER_DEVICE}
      canEdit={scope !== null}
    />
  );
}
