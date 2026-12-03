import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { tenantScopeOf } from '@/domain/auth/actor';
import { GuestPhotosScreen } from '@/components/dashboard/client/GuestPhotosScreen';
import { siteUrl } from '@/components/dashboard/site-url';
import { PHOTOS_PER_DEVICE, guestAlbumUrl, guestPhotosUrl } from '@/domain/photos/guest-photo';
import { loadGuestPhotoAlbum } from '@/infrastructure/container';
import { requireEventAccess } from '@/lib/auth/current-session';

export const metadata: Metadata = {
  title: 'Fotos de invitados · Panel',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * El QR de las mesas y las fotos que suben los invitados con él.
 *
 * Sin `album_colaborativo` en el plan responde 404, como el resto de las secciones de Premium: el
 * menú no la ofrece, y esto es el permiso. El visor ve las fotos; generar el QR y borrar, los demás.
 */
export default async function GuestPhotosPage({ params }: { readonly params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { membership, scope } = await requireEventAccess(id, `/panel/eventos/${id}/fotos`);

  const album = await loadGuestPhotoAlbum.execute(tenantScopeOf(membership), id);

  if (album === null) notFound();

  return (
    <GuestPhotosScreen
      album={album}
      url={album.photoCode ? guestPhotosUrl(siteUrl(), album.slug, album.photoCode) : null}
      galleryUrl={album.galleryCode ? guestAlbumUrl(siteUrl(), album.slug, album.galleryCode) : null}
      perDevice={PHOTOS_PER_DEVICE}
      canEdit={scope !== null}
    />
  );
}
