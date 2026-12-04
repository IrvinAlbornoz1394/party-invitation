import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AlbumLocked, AlbumShow } from '@/components/photos/album/AlbumShow';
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
 * El álbum compartido: todas las fotos que subieron los invitados. Una portada con fotos que
 * entran volando o desenrollándose y, con «Ver el álbum», la cuadrícula con todas. Solo fotos: el
 * nombre que el invitado pueda dejar al subirlas lo ven los anfitriones, no el álbum.
 *
 * Solo abre con el código del álbum, que se crea solo (ver el incremento
 * `2026-12-05_album_compartido`), y solo muestra las fotos que el anfitrión publicó. Antes de su
 * fecha —dos días después del evento— enseña la portada cerrada con el día en que se abre. Un
 * código equivocado acaba en la portada del sitio, como en la invitación; uno bueno pero cerrado
 * por el anfitrión se explica.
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
        title="Este álbum no está disponible"
        text="Los anfitriones lo cerraron por ahora, o la invitación ya cumplió su vigencia."
      />
    );
  }

  if (result.outcome === 'locked') {
    const { gallery } = result;

    return (
      <ThemeScope theme={resolveInvitationTheme(gallery.themeTokens, gallery.paletteKey, gallery.customColors)}>
        <AlbumLocked
          celebrantName={gallery.celebrantName}
          subtitle={gallery.eventTypeLabel ?? gallery.title}
          opensOn={result.opensOn}
          daysLeft={result.daysLeft}
        />
      </ThemeScope>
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
        guests={gallery.guests.map((guest) => ({
          message: guest.message,
          photos: guest.photos.map((photo) => ({
            id: photo.id,
            thumb: `${base}/${photo.id}?tamano=miniatura`,
            full: `${base}/${photo.id}`,
          })),
        }))}
      />
    </ThemeScope>
  );
}
