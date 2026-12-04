import { cache } from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { InvitationRenderer } from '@/components/invitation/InvitationRenderer';
import { InvitationVisitor } from '@/components/invitation/InvitationVisitor';
import { InvitationUnavailable } from '@/components/marketing/InvitationUnavailable';
import type { InvitationAccessResult } from '@/domain/events/invitation';
import { asClosedRsvp, asManagedRsvp } from '@/domain/invitation/blocks/rsvp';
import { acceptsReplies, eventDayPhase } from '@/domain/invitation/event-day';
import { assembleInvitation } from '@/domain/invitation/event-content';
import { resolveInvitationTheme } from '@/domain/invitation/palettes';
import { resolveInvitation } from '@/infrastructure/container';
import { clientIpFromHeaders } from '@/lib/request-ip';
import { BRAND_OG_IMAGE } from '@/lib/og';

interface PageProps {
  params: Promise<{ slug: string; code: string }>;
}

/**
 * Resolución compartida entre `generateMetadata` y el componente de página.
 *
 * `cache()` de React deduplica la llamada dentro de una misma petición. Sin esto,
 * Next ejecutaría la resolución dos veces —una por la metadata y otra por el render—,
 * lo que registraría dos intentos y consumiría el doble del presupuesto de la IP.
 * Un invitado legítimo agotaría su límite en la mitad de recargas.
 */
const resolveAccess = cache(
  async (slug: string, code: string, clientIp: string | null): Promise<InvitationAccessResult> =>
    resolveInvitation.execute({ slug, code, clientIp }),
);

/** Lee la IP una sola vez por petición, por el mismo motivo que arriba. */
const requestIp = cache(async (): Promise<string | null> =>
  clientIpFromHeaders(await headers()),
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, code } = await params;
  const access = await resolveAccess(slug, code, await requestIp());

  /*
   * Sin acceso no se filtra ni el título. Si la metadata revelara el nombre del
   * festejado, bastaría con pedir la página y leer el <title> para saber qué eventos
   * existen, sin necesidad de acertar el código.
   */
  if (access.outcome !== 'granted') {
    return { title: 'Invitaciones digitales', robots: { index: false, follow: false } };
  }

  const { invitation } = access;
  const fullName = invitation.celebrantFullName ?? invitation.celebrantName;
  const description = invitation.tagline ?? `Te invitamos a celebrar con ${fullName}.`;

  return {
    title: `${fullName} · ${invitation.eventTypeLabel ?? 'Celebración'}`,
    description,
    /*
     * Las invitaciones no se indexan. Son privadas por diseño: si Google las rastreara,
     * el código de acceso dejaría de servir de nada en cuanto una apareciera en los
     * resultados de búsqueda.
     */
    robots: { index: false, follow: false, nocache: true },
    openGraph: {
      type: 'website',
      locale: 'es_MX',
      title: `${fullName} ${invitation.celebrantLastName ?? ''}`.trim(),
      description,
      siteName: 'MiEvento',
      // La foto del festejado si la hay; si no, el logo, para que el enlace nunca llegue sin imagen.
      images: invitation.storyImageUrl ? [{ url: invitation.storyImageUrl }] : [BRAND_OG_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      images: [invitation.storyImageUrl ?? BRAND_OG_IMAGE.url],
    },
  };
}

export default async function InvitationPage({ params }: PageProps) {
  const { slug, code } = await params;
  const access = await resolveAccess(slug, code, await requestIp());

  /*
   * Código incorrecto, evento inexistente, borrador o vencido: todos acaban en la
   * landing. No se distinguen ni con un mensaje de error, porque cualquier diferencia
   * de comportamiento serviría para averiguar qué invitaciones existen.
   */
  if (access.outcome === 'denied') {
    redirect('/');
  }

  /*
   * El límite sí se señala, con un parámetro que la landing puede leer para avisar
   * discretamente. Que exista un límite no es secreto, y sin ninguna pista un invitado
   * que se equivocó al teclear varias veces se quedaría sin entender por qué rebota.
   */
  if (access.outcome === 'rate-limited') {
    redirect('/?acceso=limite');
  }

  /*
   * El código es bueno pero la invitación no está a la vista todavía. Es el único caso en el que
   * a quien llega se le cuenta algo: ver `InvitationUnavailable`.
   */
  if (access.outcome === 'unavailable') {
    return <InvitationUnavailable reason={access.reason} />;
  }

  /*
   * De aquí en adelante no hay ninguna decisión más que tomar sobre qué se ve: los bloques, su
   * orden, sus variantes y el tema salen del evento. El motor los pinta.
   *
   * Las dos llamadas son puras y del dominio: una compone el contenido de cada bloque a partir
   * del evento (`event-content.ts`) y la otra interpreta los tokens del tema reparando el
   * contraste (`theme.ts`). Ninguna lanza — una invitación repartida no puede caerse porque un
   * bloque esté a medio configurar.
   */
  const { content, guest } = access;

  /*
   * La única decisión sobre quién mira: una familia que llega por su propio enlace, en un plan con
   * confirmación en línea, responde en la plataforma. Cualquier otro —el enlace general, o una
   * familia de un plan que ya no la incluye— confirma por WhatsApp. Ver `asManagedRsvp`.
   */
  /*
   * Y una sobre cuándo: desde el día del evento ya no se confirma —ni por la plataforma ni por
   * WhatsApp— y la invitación avisa que hoy se celebra o que ya se celebró. Ver `event-day.ts`.
   * El servidor lo vuelve a comprobar al guardar, así que esto es lo que se ve, no la única puerta.
   */
  const phase = eventDayPhase(content.source.startsAt, new Date());
  const open = acceptsReplies(phase);
  const managed = open && guest?.canReply === true;

  const assembled = assembleInvitation(content.source, content.blocks);
  const blocks = assembled.map((block) => {
    if (block.blockKey !== 'rsvp') return block;
    if (phase !== 'before') return { ...block, content: asClosedRsvp(block.content, phase) };
    return managed ? { ...block, content: asManagedRsvp(block.content) } : block;
  });

  return (
    <InvitationVisitor slug={slug} code={code} guest={managed ? guest : null}>
      <InvitationRenderer
        theme={resolveInvitationTheme(content.themeTokens, content.paletteKey, content.customColors)}
        blocks={blocks}
        musicUrl={content.musicUrl}
        musicTitle={content.musicTitle}
        musicVolume={content.musicVolume}
        eventDay={phase}
        signature
      />
    </InvitationVisitor>
  );
}
