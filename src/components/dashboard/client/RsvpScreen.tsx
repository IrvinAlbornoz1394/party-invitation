'use client';

import { useState } from 'react';
import type { TableProps } from 'antd';
import { CheckCircle2, Clock, ListFilter, Users, XCircle } from 'lucide-react';
import { summarizeGuestList, type GuestGroup, type GuestList } from '@/domain/guests/guest-group';
import { formatDate, pluralize, toPercentage } from '../format';
import { IdentityCell } from '../primitives/Cell';
import { DataTable } from '../primitives/DataTable';
import { EmptyState } from '../primitives/EmptyState';
import { PageHeader } from '../primitives/PageHeader';
import { SectionCard } from '../primitives/SectionCard';
import { StatusPill } from '../primitives/StatusPill';
import { rsvpStatus } from '../primitives/status-display';
import './event-home.css';
import './guests.css';

type Filter = 'all' | 'confirmed' | 'pending' | 'declined';

/**
 * Las confirmaciones de un evento: cuántos vienen y quién falta.
 *
 * ## Las cifras son los filtros
 *
 * Antes había cuatro tarjetas de cifras, una tarjeta de barras con las mismas cuentas y, debajo,
 * pestañas con esas cuentas otra vez para filtrar la tabla. Tres veces lo mismo, y en el teléfono
 * las pestañas se salían de la pantalla. Ahora arriba va la cifra que pide el salón —personas
 * confirmadas de los lugares apartados— y debajo cuatro mosaicos que **son** el filtro: se toca
 * «Sin responder» y la lista enseña a quién hay que escribirle. Cuatro columnas en escritorio,
 * dos por dos en el teléfono: nada se desborda.
 *
 * La lista es una tabla en pantallas anchas y una tarjeta por familia en el teléfono.
 */
export function RsvpScreen({ list }: { readonly list: GuestList }) {
  const [filter, setFilter] = useState<Filter>('all');
  const summary = summarizeGuestList(list.groups);

  if (list.groups.length === 0) {
    return (
      <>
        <PageHeader title="Confirmaciones" description="Quién viene y cuántos son." />
        <SectionCard>
          <EmptyState
            icon={Users}
            title="Todavía no hay invitaciones"
            description="Agrega a tus invitados por familia en «Invitados» y mándale a cada una su enlace. Sus respuestas aparecerán aquí."
          />
        </SectionCard>
      </>
    );
  }

  const rows = list.groups.filter((group) => matches(group, filter));
  const filled = toPercentage(summary.attendees, summary.seats);

  const tiles: readonly {
    readonly key: Filter;
    readonly label: string;
    readonly value: number;
    readonly icon: typeof CheckCircle2;
    readonly tone: string;
  }[] = [
    { key: 'all', label: 'Todas', value: summary.families, icon: ListFilter, tone: 'azure' },
    { key: 'confirmed', label: 'Confirmaron', value: summary.confirmedFamilies, icon: CheckCircle2, tone: 'sage' },
    { key: 'pending', label: 'Sin responder', value: summary.pendingFamilies, icon: Clock, tone: 'gold' },
    { key: 'declined', label: 'No asistirán', value: summary.declinedFamilies, icon: XCircle, tone: 'slate' },
  ];

  return (
    <>
      <PageHeader title="Confirmaciones" description="Quién viene, cuántos son y quién falta por responder." />

      <div className="event-home">
        <section className="event-card rsvp-hero" aria-label="Resumen de confirmaciones">
          <div className="rsvp-hero__main">
            <p className="rsvp-hero__count">
              <span className="rsvp-hero__number">{summary.attendees}</span>
              <span className="rsvp-hero__of">
                {summary.attendees === 1 ? 'persona confirmada' : 'personas confirmadas'}
                <br />
                de {pluralize(summary.seats, 'lugar apartado', 'lugares apartados')}
              </span>
            </p>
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
            {summary.pendingSeats > 0 && (
              <p className="event-card__text">
                Todavía pueden llegar {pluralize(summary.pendingSeats, 'lugar', 'lugares')} de las familias que no han
                respondido.
              </p>
            )}
          </div>

          {/* Familias por respuesta; tocar una filtra la lista de abajo. */}
          <div className="rsvp-filter" role="group" aria-label="Filtrar familias por respuesta">
            {tiles.map(({ key, label, value, icon: Icon, tone }) => (
              <button
                key={key}
                type="button"
                className="rsvp-hero__stat rsvp-filter__tile"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                <span className={`rsvp-hero__stat-icon dash-tone-${tone}`} aria-hidden="true">
                  <Icon size={15} strokeWidth={1.8} />
                </span>
                <span className="rsvp-hero__stat-value">{value}</span>
                <span className="rsvp-hero__stat-label">{label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Escritorio: tabla. */}
        <div className="guests-table">
          <SectionCard flush>
            <DataTable
              rows={rows}
              rowKey="id"
              mobileCards={false}
              minWidth={760}
              columns={COLUMNS}
              empty={{ title: 'Nadie en esta lista por ahora' }}
            />
          </SectionCard>
        </div>

        {/* Teléfono: una tarjeta por familia. */}
        <div className="guests-cards">
          {rows.length === 0 ? (
            <SectionCard>
              <p className="guests-cards__empty-title">Nadie en esta lista por ahora</p>
            </SectionCard>
          ) : (
            <ul className="guests-cards__list">
              {rows.map((group) => (
                <li key={group.id}>
                  <RsvpCard group={group} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

function RsvpCard({ group }: { readonly group: GuestGroup }) {
  return (
    <article className="guest-card">
      <header className="guest-card__head">
        <div className="guest-card__who">
          <h3 className="guest-card__name">{group.name}</h3>
          <p className="guest-card__meta">
            <span>
              <Users size={13} aria-hidden="true" />
              {attendeesOf(group)}
            </span>
            <span>
              <Clock size={13} aria-hidden="true" />
              {group.reply ? `Respondió ${formatDate(group.reply.respondedAt)}` : 'Aún no responde'}
            </span>
          </p>
        </div>
        <StatusPill appearance={rsvpStatus(group.reply)} />
      </header>

      {group.reply?.message && <blockquote className="rsvp-card__message">{group.reply.message}</blockquote>}
      {group.notes && <p className="guest-card__notes">{group.notes}</p>}
    </article>
  );
}

function attendeesOf(group: GuestGroup): string {
  return group.reply?.status === 'confirmed'
    ? `${group.reply.attendees} de ${group.seats}`
    : `— de ${group.seats}`;
}

function matches(group: GuestGroup, filter: Filter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'pending':
      return group.reply === null;
    default:
      return group.reply?.status === filter;
  }
}

const COLUMNS: TableProps<GuestGroup>['columns'] = [
  {
    title: 'Invitación',
    dataIndex: 'name',
    key: 'name',
    render: (_value, group) => <IdentityCell primary={group.name} secondary={group.notes} />,
  },
  {
    title: 'Respuesta',
    key: 'reply',
    width: 150,
    render: (_value, group) => <StatusPill appearance={rsvpStatus(group.reply)} />,
  },
  {
    title: 'Asistentes',
    key: 'attendees',
    width: 120,
    render: (_value, group) => <span className="dash-cell__secondary">{attendeesOf(group)}</span>,
  },
  {
    title: 'Mensaje',
    key: 'message',
    render: (_value, group) =>
      group.reply?.message ? (
        <span style={{ whiteSpace: 'pre-line' }}>{group.reply.message}</span>
      ) : (
        <span className="dash-cell__secondary">—</span>
      ),
  },
  {
    title: 'Respondió',
    key: 'respondedAt',
    width: 130,
    render: (_value, group) => (
      <span className="dash-cell__secondary">
        {group.reply ? formatDate(group.reply.respondedAt) : 'Aún no'}
      </span>
    ),
  },
];
