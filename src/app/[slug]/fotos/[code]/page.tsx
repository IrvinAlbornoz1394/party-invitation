import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { GuestPhotoClosed, GuestPhotoUploader } from '@/components/photos/GuestPhotoUploader';
import { ThemeScope } from '@/components/invitation/theme/ThemeScope';
import { resolveInvitationTheme } from '@/domain/invitation/palettes';
import { MAX_GUEST_PHOTO_BYTES, PHOTOS_PER_DEVICE } from '@/domain/photos/guest-photo';
import { openGuestPhotoPage } from '@/infrastructure/container';
import { clientIpFromHeaders } from '@/lib/request-ip';
import { PHOTO_DEVICE_COOKIE } from './device';

export const metadata: Metadata = {
  title: 'Comparte tus fotos',
  robots: { index: false, follow: false, nocache: true },
};

interface PageProps {
  params: Promise<{ slug: string; code: string }>;
}

/**
 * La página del QR de las mesas: subir fotos del evento, y nada más.
 *
 * No enseña la invitación —ni la dirección, ni los nombres de las familias—: el QR va impreso y
 * cualquiera que pase lo puede escanear. Lo único que se toma del evento es su nombre y sus
 * colores, para que se sienta parte de la misma celebración.
 *
 * Un código equivocado acaba en la portada sin explicación, igual que en la invitación. Uno bueno
 * pero cerrado (QR apagado no: ese ya no casa; invitación vencida, sin publicar o sin el plan) se
 * explica, porque quien lo escaneó estaba invitado.
 */
export default async function GuestPhotosPage({ params }: PageProps) {
  const { slug, code } = await params;
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);

  const result = await openGuestPhotoPage.execute({
    slug,
    code,
    clientIp: clientIpFromHeaders(requestHeaders),
    deviceId: cookieStore.get(PHOTO_DEVICE_COOKIE)?.value ?? null,
  });

  if (result.outcome === 'denied') redirect('/');
  if (result.outcome === 'rate-limited') redirect('/?acceso=limite');
  if (result.outcome === 'closed') return <GuestPhotoClosed />;

  const { page } = result;

  return (
    <ThemeScope theme={resolveInvitationTheme(page.themeTokens, page.paletteKey, page.customColors)}>
      <GuestPhotoUploader
        uploadUrl={`/${slug}/fotos/${code}/subir`}
        title={page.title}
        celebrantName={page.celebrantName}
        eventTypeLabel={page.eventTypeLabel}
        initialRemaining={page.remaining}
        perDevice={PHOTOS_PER_DEVICE}
        full={page.full}
        maxBytes={MAX_GUEST_PHOTO_BYTES}
      />
    </ThemeScope>
  );
}
