import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AlbumShow } from '@/components/photos/album/AlbumShow';
import { GuestPhotoClosed } from '@/components/photos/GuestPhotoUploader';
import { ThemeScope } from '@/components/invitation/theme/ThemeScope';
import { resolveInvitationTheme } from '@/domain/invitation/palettes';
import { openGuestGallery } from '@/infrastructure/container';
import { clientIpFromHeaders } from '@/lib/request-ip';

export const metadata: Metadata = {
  title: 'Álbum de la celebración',
  robots: { index: false, follow: false, nocache: true },
};

interface PageProps {
  params: Promise<{ slug: string; code: string }>;
}

/**
 * El álbum compartido: todas las fotos que subieron los invitados, presentadas como un video
 * —las fotos entran volando o desenrollándose y se acomodan en un collage, escena tras escena—.
 *
 * Solo abre con el código del álbum, que el anfitrión genera cuando decide compartirlo (ver el
 * incremento `2026-12-05_album_compartido`). Un código equivocado acaba en la portada, como en la
 * invitación; uno bueno pero apagado o vencido se explica.
 */
export default async function GuestAlbumPage({ params }: PageProps) {
  const { slug, code } = await params;

  const result = await openGuestGallery.execute({
    slug,
    code,
    clientIp: clientIpFromHeaders(await headers()),
  });

  if (result.outcome === 'denied') redirect('/');
  if (result.outcome === 'rate-limited') redirect('/?acceso=limite');
  if (result.outcome === 'closed') {
    return (
      <GuestPhotoClosed
        title="Este álbum ya no está disponible"
        text="Los anfitriones dejaron de compartirlo, o la invitación ya cumplió su vigencia."
      />
    );
  }

  const { gallery } = result;
  const base = `/${slug}/album/${code}`;

  return (
    <ThemeScope theme={resolveInvitationTheme(gallery.themeTokens, gallery.paletteKey, gallery.customColors)}>
      <AlbumShow
        celebrantName={gallery.celebrantName}
        subtitle={gallery.eventTypeLabel ?? gallery.title}
        musicUrl={gallery.musicUrl}
        musicVolume={gallery.musicVolume}
        photos={gallery.photos.map((photo) => ({
          id: photo.id,
          by: photo.uploaderName,
          thumb: `${base}/${photo.id}?tamano=miniatura`,
          full: `${base}/${photo.id}`,
        }))}
      />
    </ThemeScope>
  );
}
