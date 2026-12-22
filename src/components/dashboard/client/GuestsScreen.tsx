'use client';

import { useState, useTransition, type ComponentType } from 'react';
import Link from 'next/link';
import { Alert, Button, Dropdown, Modal, Segmented } from 'antd';
import type { MenuProps, TableProps } from 'antd';
import {
  Camera,
  CheckCircle2,
  Clock,
  EllipsisVertical,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Phone,
  Send,
  Trash2,
  Undo2,
  UserPlus,
  Users,
} from 'lucide-react';
import { IDLE_ACTION_STATE, type ActionState } from '@/app/action-state';
import {
  deleteGuestGroupAction,
  markInvitationSentAction,
  markPhotoReminderSentAction,
} from '@/app/panel/(event)/eventos/[id]/invitados/actions';
import { invitationUrl } from '@/domain/events/invitation-url';
import {
  guestInviteMessage,
  photoReminderMessage,
  summarizeGuestList,
  type GuestGroup,
  type GuestList,
} from '@/domain/guests/guest-group';
import { whatsappUrl } from '@/domain/invitation/blocks/rsvp';
import { guestPhotosUrl } from '@/domain/photos/guest-photo';
import { IdentityCell } from '../primitives/Cell';
import { CopyButton } from '../primitives/CopyButton';
import { DataTable } from '../primitives/DataTable';
import { PageHeader } from '../primitives/PageHeader';
import { SectionCard } from '../primitives/SectionCard';
import { StatusPill } from '../primitives/StatusPill';
import { rsvpStatus } from '../primitives/status-display';
import { siteUrl } from '../site-url';
import { GuestGroupDialog } from './GuestGroupDialog';
import { GuestMessageDialog } from './GuestMessageDialog';
import { longDay, shortDay } from './photos/photo-dates';
import './guests.css';

/**
 * La lista de invitados de un evento, por familia.
 *
 * Lo que se viene a hacer aquí es **repartir invitaciones** y ver quién ya respondió. Por eso las
 * dos cifras que mandan son «Confirmados» y «Sin enviar», y en cada familia la acción principal es
 * «Enviar por WhatsApp»: abre el chat con el mensaje ya escrito y la marca como enviada. Copiar el
 * enlace queda como secundaria, para quien lo reparte por otro lado.
 *
 * En pantallas anchas es una tabla; en el teléfono, una tarjeta por familia —una tabla de cinco
 * columnas no cabe en 360 px sin desplazarse de lado—. Editar, marcar a mano y quitar viven en el
 * menú de los tres puntos en los dos casos.
 *
 * Un visor ve la lista sin ninguna acción de edición; el servidor lo vuelve a comprobar.
 *
 * ## Después del evento: el recordatorio de fotos
 *
 * Desde el día siguiente al evento, y mientras la página de fotos siga recibiendo, la misma lista
 * sirve para lo otro que se le manda a cada familia: el recordatorio de subir sus fotos, con el
 * enlace de la página de fotos del evento. Es un segundo modo de esta pantalla (`Mode`) y no una
 * pantalla aparte porque es la misma lista, con los mismos números y el mismo gesto —un toque por
 * familia abre su chat con el mensaje escrito—; solo cambia qué se manda y qué marca se lleva la
 * cuenta (`photoReminderSentAt` en lugar de `sentAt`). Con el evento ya pasado se abre en ese modo.
 */

type Filter = 'all' | 'unsent' | 'sent';

/** Qué se está repartiendo: las invitaciones o el recordatorio de fotos. */
type Mode = 'invites' | 'photos';

/** La marca que lleva la cuenta en cada modo. */
function sentAtOf(group: GuestGroup, mode: Mode): Date | null {
  return mode === 'photos' ? group.photoReminderSentAt : group.sentAt;
}

export function GuestsScreen({
  list,
  canEdit,
}: {
  readonly list: GuestList;
  readonly canEdit: boolean;
}) {
  const [dialog, setDialog] = useState<{ readonly group: GuestGroup | null } | null>(null);
  const [feedback, setFeedback] = useState<ActionState>(IDLE_ACTION_STATE);
  const [filter, setFilter] = useState<Filter>('all');
  const [editingMessage, setEditingMessage] = useState(false);
  const [modal, modalHolder] = Modal.useModal();
  const summary = summarizeGuestList(list.groups);

  /* El recordatorio solo se ofrece mientras sirve: pasado el evento y con la página de fotos abierta. */
  const reminder = list.photoReminder?.phase === 'open' ? list.photoReminder : null;
  const [mode, setMode] = useState<Mode>(reminder ? 'photos' : 'invites');
  const photos = reminder !== null && mode === 'photos';
  const photosUrl =
    photos && reminder.photoCode ? guestPhotosUrl(siteUrl(), list.eventSlug, reminder.photoCode) : null;

  const unsentFamilies = list.groups.filter((group) => sentAtOf(group, photos ? 'photos' : 'invites') === null).length;
  const sentFamilies = summary.families - unsentFamilies;

  const shown = list.groups.filter((group) => {
    const sent = sentAtOf(group, photos ? 'photos' : 'invites') !== null;

    return filter === 'all' ? true : filter === 'sent' ? sent : !sent;
  });

  const actions: RowContext = {
    list,
    canEdit,
    mode: photos ? 'photos' : 'invites',
    photosUrl,
    photosLastDay: reminder?.closesOn ? shortDay(reminder.closesOn) : null,
    onEdit: (group) => setDialog({ group }),
    onResult: setFeedback,
    confirmDelete: (group, run) => {
      void modal.confirm({
        title: `¿Quitar «${group.name}»?`,
        /* Dice lo que se pierde: el enlace deja de abrir y su respuesta sale de la cuenta. */
        content: group.reply
          ? 'Su enlace dejará de funcionar y su respuesta saldrá de las confirmaciones.'
          : 'Su enlace dejará de funcionar.',
        okText: 'Quitar',
        okButtonProps: { danger: true },
        cancelText: 'Cancelar',
        onOk: run,
      });
    },
  };

  return (
    <>
      {modalHolder}
      <PageHeader
        title="Invitados"
        description="Cada familia recibe su propio enlace por WhatsApp. Desde él confirma cuántos asistirán o avisa que no podrá ir."
        actions={
          canEdit ? (
            <Button
              type="primary"
              size="large"
              icon={<UserPlus size={16} strokeWidth={2} />}
              onClick={() => setDialog({ group: null })}
            >
              Agregar invitación
            </Button>
          ) : undefined
        }
      />

      <div role="status" aria-live="polite">
        {feedback.message && (
          <Alert
            className="dash-page-alert"
            type={feedback.status === 'error' ? 'error' : 'success'}
            showIcon
            closable
            message={feedback.message}
            onClose={() => setFeedback(IDLE_ACTION_STATE)}
          />
        )}
      </div>

      {/* Un enlace de una invitación en borrador no abre: se avisa antes de que alguien los
          reparta y la familia se encuentre con la portada. */}
      {list.eventStatus !== 'published' && list.groups.length > 0 && (
        <Alert
          className="dash-page-alert"
          type="info"
          showIcon
          message="Los enlaces funcionarán cuando la invitación esté publicada. Puedes ir preparando la lista."
        />
      )}

      {reminder && (
        <section className="guests-reminder" aria-label="Recordatorio de fotos">
          <Segmented<Mode>
            block
            value={mode}
            onChange={(next) => {
              setMode(next);
              setFilter('all');
            }}
            options={[
              { value: 'photos', label: 'Recordatorio de fotos' },
              { value: 'invites', label: 'Invitaciones' },
            ]}
          />
          {photos && (
            <div className="guests-reminder__body">
              <span className="guests-reminder__icon dash-tone-gold" aria-hidden="true">
                <Camera size={18} strokeWidth={1.6} />
              </span>
              <p className="guests-reminder__text">
                <strong>Tu evento ya pasó: pídeles sus fotos.</strong> Toca «Recordar por WhatsApp» en cada familia y
                le llega el enlace para subirlas desde su teléfono
                {reminder.closesOn ? (
                  <>
                    . Recibe fotos hasta el <strong>{longDay(reminder.closesOn)}</strong>.
                  </>
                ) : (
                  '.'
                )}
              </p>
            </div>
          )}
          {/* Sin código no hay página a la que mandarlos: se enciende donde se administra el QR. */}
          {photos && reminder.photoCode === null && (
            <Alert
              type="warning"
              showIcon
              message="La página para subir fotos está apagada"
              description={
                <>
                  Enciéndela en <Link href={`/panel/eventos/${list.eventId}/fotos/compartir`}>«QR y enlace»</Link> y
                  vuelve aquí para mandar el recordatorio.
                </>
              }
            />
          )}
        </section>
      )}

      {/* Las dos que importan van primero y resaltadas: quién viene y a quién falta escribirle. */}
      <div className="guests-stats">
        <GuestStat
          icon={CheckCircle2}
          tone="sage"
          highlight
          label="Confirmados"
          value={summary.attendees}
          suffix={`de ${summary.seats} lugares`}
        />
        <GuestStat
          icon={Send}
          tone="gold"
          highlight
          label={photos ? 'Sin recordar' : 'Sin enviar'}
          value={unsentFamilies}
          suffix={`de ${summary.families}`}
        />
        <GuestStat icon={Users} tone="azure" label="Invitaciones" value={summary.families} />
        <GuestStat
          icon={Clock}
          tone="plum"
          label="Por responder"
          value={summary.pendingFamilies}
          suffix={`de ${summary.families}`}
        />
      </div>

      <div className="guests-filter">
        {list.groups.length > 0 && (
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `Todas · ${summary.families}` },
              { value: 'unsent', label: `${photos ? 'Sin recordar' : 'Sin enviar'} · ${unsentFamilies}` },
              { value: 'sent', label: `${photos ? 'Recordadas' : 'Enviadas'} · ${sentFamilies}` },
            ]}
          />
        )}
        {/* El mensaje que se edita es el de la invitación; el del recordatorio es fijo. */}
        {canEdit && !photos && (
          <Button
            className="guests-filter__message"
            icon={<MessageSquareText size={15} aria-hidden="true" />}
            onClick={() => setEditingMessage(true)}
          >
            Mensaje de WhatsApp
          </Button>
        )}
      </div>

      {/* Escritorio: tabla. */}
      <div className="guests-table">
        <SectionCard flush>
          <DataTable
            rows={shown}
            rowKey="id"
            mobileCards={false}
            minWidth={860}
            columns={columns(actions)}
            empty={emptyState(list.groups.length, filter, canEdit, actions.mode)}
          />
        </SectionCard>
      </div>

      {/* Teléfono: una tarjeta por familia. */}
      <div className="guests-cards">
        {shown.length === 0 ? (
          <SectionCard>
            <p className="guests-cards__empty-title">
              {emptyState(list.groups.length, filter, canEdit, actions.mode).title}
            </p>
            <p className="guests-cards__empty">
              {emptyState(list.groups.length, filter, canEdit, actions.mode).description}
            </p>
          </SectionCard>
        ) : (
          <ul className="guests-cards__list">
            {shown.map((group) => (
              <li key={group.id}>
                <GuestCard group={group} context={actions} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {canEdit && (
        <GuestMessageDialog
          key={editingMessage ? 'abierto' : 'cerrado'}
          open={editingMessage}
          eventId={list.eventId}
          saved={list.inviteMessage}
          celebrant={list.celebrant}
          exampleUrl={invitationUrl(siteUrl(), list.eventSlug, 'ABC123')}
          onClose={() => setEditingMessage(false)}
          onResult={setFeedback}
        />
      )}

      {canEdit && (
        <GuestGroupDialog
          /* El formulario es no controlado: sin `key`, abrir otra familia conservaría los
             valores de la anterior. */
          key={dialog?.group?.id ?? 'new'}
          open={dialog !== null}
          eventId={list.eventId}
          group={dialog?.group ?? null}
          onClose={() => setDialog(null)}
          onResult={setFeedback}
        />
      )}
    </>
  );
}

interface RowContext {
  readonly list: GuestList;
  readonly canEdit: boolean;
  readonly mode: Mode;
  /** El enlace de la página de fotos. `null` fuera del modo de fotos o con la página apagada. */
  readonly photosUrl: string | null;
  /** El último día para subir fotos, ya escrito. `null` sin fecha. */
  readonly photosLastDay: string | null;
  readonly onEdit: (group: GuestGroup) => void;
  readonly onResult: (state: ActionState) => void;
  readonly confirmDelete: (group: GuestGroup, run: () => Promise<void>) => void;
}

function emptyState(total: number, filter: Filter, canEdit: boolean, mode: Mode) {
  if (total > 0 && mode === 'photos') {
    return filter === 'unsent'
      ? { title: 'Ya les recordaste a todas', description: 'Todas las familias tienen el enlace para subir sus fotos.' }
      : { title: 'Todavía no le recuerdas a ninguna', description: 'Toca «Recordar por WhatsApp» en cada familia.' };
  }

  if (total > 0) {
    return filter === 'unsent'
      ? { title: 'Ya enviaste todas', description: 'Todas las familias tienen su invitación.' }
      : { title: 'Todavía no envías ninguna', description: 'Toca «Enviar por WhatsApp» en cada familia.' };
  }

  return {
    title: 'Todavía no hay invitaciones',
    description: canEdit
      ? 'Agrega a cada familia con su WhatsApp y los lugares que le apartas, y mándale su enlace.'
      : 'Cuando se agreguen familias, aparecerán aquí con su enlace.',
  };
}

/** Una cifra de arriba. Las resaltadas llevan fondo de color: son las que se vienen a mirar. */
function GuestStat({
  icon: Icon,
  tone,
  label,
  value,
  suffix,
  highlight = false,
}: {
  readonly icon: ComponentType<{ readonly size?: number; readonly strokeWidth?: number }>;
  readonly tone: 'sage' | 'gold' | 'azure' | 'plum';
  readonly label: string;
  readonly value: number;
  readonly suffix?: string;
  readonly highlight?: boolean;
}) {
  return (
    <div className={`guests-stat guests-stat--${tone}`} data-highlight={highlight ? '' : undefined}>
      <span className={`guests-stat__icon dash-tone-${tone}`} aria-hidden="true">
        <Icon size={17} strokeWidth={1.6} />
      </span>
      <span className="guests-stat__label">{label}</span>
      <span className="guests-stat__value">
        {value}
        {suffix && <span className="guests-stat__suffix">{suffix}</span>}
      </span>
    </div>
  );
}

/** «Enviada · 3 dic» o «Sin enviar»; en el modo de fotos, «Recordada · 3 dic» o «Sin recordar». */
function SentPill({ group, mode }: { readonly group: GuestGroup; readonly mode: Mode }) {
  const sentAt = sentAtOf(group, mode);

  if (sentAt === null) {
    return (
      <StatusPill appearance={{ label: mode === 'photos' ? 'Sin recordar' : 'Sin enviar', tone: 'attention' }} />
    );
  }

  const day = sentAt.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

  return (
    <StatusPill
      appearance={{ label: `${mode === 'photos' ? 'Recordada' : 'Enviada'} · ${day}`, tone: 'positive' }}
    />
  );
}

function columns(context: RowContext): TableProps<GuestGroup>['columns'] {
  const { canEdit, mode } = context;

  return [
    {
      title: 'Invitación',
      dataIndex: 'name',
      key: 'name',
      render: (_value, group) => <IdentityCell primary={group.name} secondary={group.phone ?? group.notes} />,
    },
    {
      title: 'Lugares',
      dataIndex: 'seats',
      key: 'seats',
      width: 90,
      align: 'center',
    },
    {
      title: mode === 'photos' ? 'Recordatorio' : 'Envío',
      key: 'sent',
      width: 160,
      render: (_value, group) => <SentPill group={group} mode={mode} />,
    },
    {
      title: 'Respuesta',
      key: 'reply',
      width: 140,
      render: (_value, group) => <StatusPill appearance={rsvpStatus(group.reply)} />,
    },
    {
      title: '',
      key: 'actions',
      width: canEdit ? 300 : 260,
      align: 'right',
      render: (_value, group) => (
        <span className="guests-row-actions">
          <SendButton group={group} context={context} />
          <LinkCopy group={group} context={context} />
          {canEdit && <RowMenu group={group} context={context} />}
        </span>
      ),
    },
  ];
}

function GuestCard({ group, context }: { readonly group: GuestGroup; readonly context: RowContext }) {
  return (
    <article className="guest-card">
      <header className="guest-card__head">
        <div className="guest-card__who">
          <h3 className="guest-card__name">{group.name}</h3>
          <p className="guest-card__meta">
            <span>
              <Users size={13} aria-hidden="true" />
              {group.seats === 1 ? '1 lugar' : `${group.seats} lugares`}
            </span>
            {group.phone && (
              <span>
                <Phone size={13} aria-hidden="true" />
                {group.phone}
              </span>
            )}
          </p>
        </div>
        {context.canEdit && <RowMenu group={group} context={context} />}
      </header>

      <div className="guest-card__status">
        <SentPill group={group} mode={context.mode} />
        <StatusPill appearance={rsvpStatus(group.reply)} />
      </div>

      {group.notes && <p className="guest-card__notes">{group.notes}</p>}

      <div className="guest-card__actions">
        <SendButton group={group} context={context} block />
        <LinkCopy group={group} context={context} />
      </div>
    </article>
  );
}

/** Lo que se le manda: su enlace de invitación o, en el modo de fotos, el de la página de fotos. */
function linkOf(context: RowContext, group: GuestGroup): string | null {
  return context.mode === 'photos'
    ? context.photosUrl
    : invitationUrl(siteUrl(), context.list.eventSlug, group.inviteCode);
}

/**
 * La acción principal: abre WhatsApp con el mensaje ya escrito y marca la familia como enviada.
 *
 * Es un enlace de verdad (`target="_blank"`), no un `window.open` tras una espera: así el
 * navegador del teléfono no lo trata como ventana emergente y la pantalla del panel se queda
 * abierta detrás. La marca va en paralelo; si el mensaje al final no salió, se quita desde el menú.
 *
 * En el modo de fotos es el mismo botón con el otro mensaje («Recordar por WhatsApp») y la otra
 * marca. Con la página de fotos apagada no hay enlace que mandar y queda deshabilitado.
 */
function SendButton({
  group,
  context,
  block = false,
}: {
  readonly group: GuestGroup;
  readonly context: RowContext;
  readonly block?: boolean;
}) {
  const [, startTransition] = useTransition();

  /* Las familias de antes, cuando el número era opcional: primero hay que ponérselo. */
  if (!group.phone) {
    return context.canEdit ? (
      <Button
        block={block}
        icon={<Phone size={15} aria-hidden="true" />}
        onClick={() => context.onEdit(group)}
      >
        Agregar WhatsApp
      </Button>
    ) : null;
  }

  const photos = context.mode === 'photos';
  const sent = sentAtOf(group, context.mode) !== null;
  const url = linkOf(context, group);

  if (url === null) {
    return (
      <Button block={block} disabled icon={<MessageCircle size={15} strokeWidth={2} aria-hidden="true" />}>
        Recordar por WhatsApp
      </Button>
    );
  }

  const message = photos
    ? photoReminderMessage({ family: group.name, url, lastDay: context.photosLastDay })
    : guestInviteMessage(context.list.inviteMessage, {
        family: group.name,
        celebrant: context.list.celebrant,
        url,
      });
  const mark = photos ? markPhotoReminderSentAction : markInvitationSentAction;

  return (
    <Button
      type={sent ? 'default' : 'primary'}
      block={block}
      className="guests-send"
      data-sent={sent ? '' : undefined}
      href={whatsappUrl(group.phone, message)}
      target="_blank"
      rel="noopener noreferrer"
      icon={<MessageCircle size={15} strokeWidth={2} aria-hidden="true" />}
      aria-label={
        photos
          ? `${sent ? 'Recordar otra vez' : 'Recordar'} a ${group.name} que suba sus fotos, por WhatsApp`
          : `${sent ? 'Reenviar' : 'Enviar'} su invitación a ${group.name} por WhatsApp`
      }
      onClick={() => {
        if (sent || !context.canEdit) return;
        startTransition(async () => {
          const result = await mark(context.list.eventId, group.id, true);

          if (result.status === 'error') context.onResult(result);
        });
      }}
    >
      {photos ? (sent ? 'Recordar otra vez' : 'Recordar por WhatsApp') : sent ? 'Reenviar' : 'Enviar por WhatsApp'}
    </Button>
  );
}

/** Copiar el enlace: secundaria, pero a un toque. */
function LinkCopy({ group, context }: { readonly group: GuestGroup; readonly context: RowContext }) {
  const url = linkOf(context, group);

  if (url === null) return null;

  return (
    <CopyButton
      value={url}
      iconOnly
      describedAs={context.mode === 'photos' ? 'el enlace para subir fotos' : `el enlace de ${group.name}`}
    />
  );
}

/** Los tres puntos: editar, marcar el envío a mano y quitar. */
function RowMenu({ group, context }: { readonly group: GuestGroup; readonly context: RowContext }) {
  const [isPending, startTransition] = useTransition();
  const photos = context.mode === 'photos';
  const sent = sentAtOf(group, context.mode) !== null;
  const mark = photos ? markPhotoReminderSentAction : markInvitationSentAction;

  const run = (task: () => Promise<ActionState>) =>
    startTransition(async () => {
      context.onResult(await task());
    });

  const items: MenuProps['items'] = [
    { key: 'edit', icon: <Pencil size={15} />, label: 'Editar' },
    sent
      ? { key: 'unsent', icon: <Undo2 size={15} />, label: photos ? 'Marcar como no recordada' : 'Marcar como no enviada' }
      : { key: 'sent', icon: <Send size={15} />, label: photos ? 'Marcar como recordada' : 'Marcar como enviada' },
    { type: 'divider' },
    { key: 'delete', icon: <Trash2 size={15} />, label: 'Quitar', danger: true },
  ];

  const onClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'edit') context.onEdit(group);
    if (key === 'sent' || key === 'unsent') {
      run(() => mark(context.list.eventId, group.id, key === 'sent'));
    }
    if (key === 'delete') {
      context.confirmDelete(group, async () => {
        context.onResult(await deleteGuestGroupAction(context.list.eventId, group.id));
      });
    }
  };

  return (
    <Dropdown menu={{ items, onClick }} trigger={['click']} placement="bottomRight">
      <Button
        type="text"
        loading={isPending}
        aria-label={`Más acciones para ${group.name}`}
        icon={<EllipsisVertical size={17} aria-hidden="true" />}
      />
    </Dropdown>
  );
}
