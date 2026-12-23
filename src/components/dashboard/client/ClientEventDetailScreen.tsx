'use client';

import { IS_SINGLE_PRODUCT } from '@/domain/catalog/single-product';
import { Button } from 'antd';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  MessageCircle,
  Send,
  Users,
  XCircle,
} from 'lucide-react';
import type { EventSummary } from '@/domain/events/event-repository';
import { generalInviteMessage, type RsvpSummary } from '@/domain/guests/guest-group';
import { invitationUrl } from '@/domain/events/invitation-url';
import { daysUntil, formatLongDate, pluralize, toPercentage } from '../format';
import { CopyButton } from '../primitives/CopyButton';
import { OpenButton } from '../primitives/OpenButton';
import { PageHeader } from '../primitives/PageHeader';
import { StatusPill } from '../primitives/StatusPill';
import { eventStatus } from '../primitives/status-display';
import { siteUrl } from '../site-url';
import './event-home.css';

/**
 * El resumen de un evento visto por su cliente: la primera pantalla de su panel.
 *
 * El orden depende de qué se puede hacer con las respuestas:
 *
 * - **Con confirmaciones en la plataforma** (`panel_confirmaciones`): primero quién viene —es lo
 *   que se viene a mirar cada día—, después los datos del evento y al final el enlace general,
 *   que con lista de invitados casi no se usa (cada familia tiene el suyo).
 * - **Sin ellas** (responden por WhatsApp): primero el enlace para compartir, con «Enviar por
 *   WhatsApp» como acción principal, y después los datos del evento. Un contador de respuestas
 *   que nunca se movería no tiene sitio.
 */
export function ClientEventDetailScreen({
  event,
  canReachClient,
  rsvp,
}: {
  readonly event: EventSummary;
  /** El resumen de confirmaciones, o `null` si el plan no las registra en la plataforma. */
  readonly rsvp: RsvpSummary | null;
  /** Si quien mira alcanza el cliente entero y tiene más eventos a los que volver. */
  readonly canReachClient: boolean;
}) {
  const url = invitationUrl(siteUrl(), event.slug, event.accessCode);
  const base = `/panel/eventos/${event.id}`;

  return (
    <>
      <PageHeader
        title={event.title}
        description={formatLongDate(event.startsAt)}
        actions={
          canReachClient ? (
            <Link href="/panel/eventos">
              <Button size="large" icon={<ArrowLeft size={16} strokeWidth={2} />}>
                Todos tus eventos
              </Button>
            </Link>
          ) : undefined
        }
      />

      {rsvp ? (
        <div className="event-home">
          <RsvpHero summary={rsvp} base={base} closed={isEventDayReached(event)} />
          <div className="event-home__pair">
            <EventFacts event={event} />
            <ShareCard event={event} url={url} compact />
          </div>
        </div>
      ) : (
        <div className="event-home">
          <ShareCard event={event} url={url} />
          <div className="event-home__pair">
            <EventFacts event={event} />
            <aside className="event-card event-card--note">
              <span className="event-card__icon dash-tone-sage" aria-hidden="true">
                <MessageCircle size={18} strokeWidth={1.7} />
              </span>
              <div>
                <h2 className="event-card__title">Las confirmaciones te llegan por WhatsApp</h2>
                <p className="event-card__text">
                  Tus invitados confirman o avisan que no podrán ir desde la invitación, y su mensaje llega
                  directo al WhatsApp que registraste.
                </p>
              </div>
            </aside>
          </div>
        </div>
      )}
    </>
  );
}

/** Quién viene: la cifra grande, la barra de lugares y el desglose por familia. */
function RsvpHero({
  summary,
  base,
  closed,
}: {
  readonly summary: RsvpSummary;
  readonly base: string;
  /** Llegó el día del evento: la invitación ya no recibe confirmaciones. */
  readonly closed: boolean;
}) {
  const filled = toPercentage(summary.attendees, summary.seats);

  return (
    <section className="event-card rsvp-hero" aria-labelledby="rsvp-hero-title">
      <div className="rsvp-hero__head">
        <h2 className="event-card__eyebrow" id="rsvp-hero-title">
          Confirmaciones
        </h2>
        <Link href={`${base}/confirmaciones`} className="event-card__link">
          Ver detalle <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>

      <div className="rsvp-hero__main">
        <p className="rsvp-hero__count">
          <span className="rsvp-hero__number">{summary.attendees}</span>
          <span className="rsvp-hero__of">
            {summary.attendees === 1 ? 'persona confirmada' : 'personas confirmadas'}
            <br />
            de {pluralize(summary.seats, 'lugar apartado', 'lugares apartados')}
          </span>
        </p>

        {closed && (
          <p className="event-card__text">
            Las confirmaciones cerraron al llegar el día del evento: esta es la cuenta final.
          </p>
        )}

        <div
          className="rsvp-hero__bar"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={summary.seats}
          aria-valuenow={summary.attendees}
          aria-label="Lugares confirmados"
        >
          <span style={{ width: `${filled}%` }} />
        </div>
      </div>

      <ul className="rsvp-hero__stats">
        <HeroStat icon={CheckCircle2} tone="sage" label="Confirmaron" value={summary.confirmedFamilies} />
        <HeroStat icon={Clock} tone="gold" label="Sin responder" value={summary.pendingFamilies} />
        <HeroStat icon={XCircle} tone="slate" label="No asistirán" value={summary.declinedFamilies} />
        <HeroStat icon={Send} tone="rose" label="Sin enviar" value={summary.unsentFamilies} />
      </ul>

      <div className="rsvp-hero__actions">
        <Link href={`${base}/invitados`}>
          <Button type="primary" size="large" icon={<Users size={16} aria-hidden="true" />}>
            Invitados y envíos
          </Button>
        </Link>
        <Link href={`${base}/confirmaciones`}>
          <Button size="large">Ver confirmaciones</Button>
        </Link>
      </div>
    </section>
  );
}

function HeroStat({
  icon: Icon,
  tone,
  label,
  value,
}: {
  readonly icon: typeof CheckCircle2;
  readonly tone: 'sage' | 'gold' | 'slate' | 'rose';
  readonly label: string;
  readonly value: number;
}) {
  return (
    <li className="rsvp-hero__stat">
      <span className={`rsvp-hero__stat-icon dash-tone-${tone}`} aria-hidden="true">
        <Icon size={15} strokeWidth={1.8} />
      </span>
      <span className="rsvp-hero__stat-value">{value}</span>
      <span className="rsvp-hero__stat-label">
        {label}
        <span className="dash-sr-only"> {value === 1 ? 'familia' : 'familias'}</span>
      </span>
    </li>
  );
}

/** Si ya es el día del evento (o pasó): desde entonces la invitación no recibe confirmaciones. */
function isEventDayReached(event: EventSummary): boolean {
  const days = daysUntil(event.startsAt);

  return days !== null && days <= 0;
}

/** La fecha con su cuenta regresiva, y el estado de la invitación. */
function EventFacts({ event }: { readonly event: EventSummary }) {
  const days = daysUntil(event.startsAt);
  const countdown =
    days === null
      ? { big: '—', small: 'Falta elegir la fecha' }
      : days > 1
        ? { big: String(days), small: 'días para tu evento' }
        : days === 1
          ? { big: '1', small: 'día: ¡es mañana!' }
          : days === 0
            ? { big: 'Hoy', small: '¡es el gran día!' }
            : { big: '✓', small: 'Ya se celebró' };

  return (
    <section className="event-card event-facts" aria-labelledby="event-facts-title">
      <h2 className="event-card__eyebrow" id="event-facts-title">
        Tu evento
      </h2>

      <div className="event-facts__countdown">
        <span className="event-facts__days">{countdown.big}</span>
        <span className="event-facts__days-label">{countdown.small}</span>
      </div>

      <dl className="event-facts__list">
        <div>
          <dt>
            <CalendarDays size={14} aria-hidden="true" /> Fecha
          </dt>
          <dd>{formatLongDate(event.startsAt)}</dd>
        </div>
        <div>
          <dt>Invitación</dt>
          <dd>
            <StatusPill appearance={eventStatus(event.status)} />
          </dd>
        </div>
        {/* Producto único: el cliente no ve planes (`single-product.ts`). */}
        {!IS_SINGLE_PRODUCT && (
          <div>
            <dt>Plan</dt>
            <dd className="event-facts__plan">{event.planKey}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

/**
 * El enlace general de la invitación. «Enviar por WhatsApp» es la acción principal —abre
 * WhatsApp con el mensaje escrito para elegir a quién—; copiar y abrir quedan como secundarias.
 */
function ShareCard({
  event,
  url,
  compact = false,
}: {
  readonly event: EventSummary;
  readonly url: string;
  /** Con lista de invitados: el enlace general es secundario, así que la tarjeta va más sobria. */
  readonly compact?: boolean;
}) {
  const published = event.status === 'published';
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(generalInviteMessage(url))}`;

  return (
    <section
      className={`event-card share-card${compact ? ' share-card--compact' : ''}`}
      aria-labelledby="share-card-title"
    >
      <h2 className="event-card__eyebrow" id="share-card-title">
        {compact ? 'Enlace general' : 'Comparte tu invitación'}
      </h2>
      <p className="event-card__text">
        {!published
          ? 'Tu invitación todavía no está publicada: el enlace abrirá en cuanto lo esté.'
          : compact
            ? 'Para compartirla en general. A cada familia mándale su propio enlace desde Invitados, para que pueda confirmar.'
            : 'Mándala por WhatsApp a tus invitados. Desde ahí la ven y te confirman.'}
      </p>

      <Button
        type="primary"
        size="large"
        block
        className="share-card__whatsapp"
        href={whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        icon={<MessageCircle size={17} strokeWidth={2} aria-hidden="true" />}
      >
        Enviar por WhatsApp
      </Button>

      <div className="share-card__link">
        <input
          className="share-card__url"
          value={url}
          readOnly
          dir="ltr"
          aria-label="Enlace de la invitación"
          onFocus={(focusEvent) => focusEvent.currentTarget.select()}
        />
        <CopyButton value={url} iconOnly describedAs="Copiar el enlace de la invitación" />
        <OpenButton url={url} iconOnly describedAs="Abrir la invitación en una pestaña nueva" />
      </div>
    </section>
  );
}
