'use client';

import { useMemo, useState, useTransition, type CSSProperties } from 'react';
import { Alert, Button, Modal } from 'antd';
import {
  Camera,
  Check,
  CheckCheck,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderDown,
  Images,
  Inbox,
  ListChecks,
  QrCode,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ActionState } from '@/app/action-state';
import { IDLE_ACTION_STATE } from '@/app/action-state';
import { deleteGuestPhotosAction, publishGuestPhotosAction } from '@/app/panel/(event)/eventos/[id]/fotos/actions';
import type { GuestPhoto, GuestPhotoAlbum } from '@/domain/photos/guest-photo';
import { formatDate, pluralize } from '../../format';
import { EmptyState } from '../../primitives/EmptyState';
import { PageHeader } from '../../primitives/PageHeader';
import { shortDay } from './photo-dates';
import './photos.css';

type Tab = 'review' | 'published';

/**
 * «Álbum de fotos»: las fotos que mandaron los invitados.
 *
 * Arriba, la portada del álbum: cuántas llegaron, cuántas faltan por revisar y cuántas se ven, con
 * las últimas en abanico, la descarga en ZIP (todas o solo las publicadas) y el acceso al álbum
 * tal como lo ven los invitados. Debajo, las fotos en dos montones: las que llegaron y nadie ha
 * revisado («Por revisar») y las que están «En el álbum», las únicas que ven los invitados. Lo que
 * llegue después cae en «Por revisar», así que nunca se cuela nada sin que el anfitrión lo vea.
 * Para actuar sobre varias se entra en modo «Seleccionar»: tocar la foto la elige y las acciones
 * viven en una barra pegada abajo, al alcance del pulgar.
 *
 * El nombre que el invitado deja al subir se ve aquí —para saber de quién es— y nunca en el
 * álbum compartido.
 */
export function PhotoAlbumScreen({
  album,
  galleryUrl,
  canEdit,
}: {
  readonly album: GuestPhotoAlbum;
  readonly galleryUrl: string | null;
  readonly canEdit: boolean;
}) {
  const [feedback, setFeedback] = useState<ActionState>(IDLE_ACTION_STATE);
  const [viewing, setViewing] = useState<GuestPhoto | null>(null);
  const [isPending, startTransition] = useTransition();
  const [modal, modalHolder] = Modal.useModal();
  const container = () => document.querySelector<HTMLElement>('.dash') ?? document.body;

  const pending = useMemo(() => album.photos.filter((photo) => photo.publishedAt === null), [album.photos]);
  const published = useMemo(() => album.photos.filter((photo) => photo.publishedAt !== null), [album.photos]);

  /** Publica o regresa a revisión. No se pregunta: se deshace con un clic. */
  const publish = (ids: readonly string[], value: boolean, after?: () => void) =>
    startTransition(async () => {
      setFeedback(await publishGuestPhotosAction(album.eventId, [...ids], value));
      after?.();
    });

  const confirmDelete = (ids: readonly string[], after?: () => void) =>
    void modal.confirm({
      title: ids.length === 1 ? '¿Borrar esta foto?' : `¿Borrar ${ids.length} fotos?`,
      content: 'Se borran para siempre y no se pueden recuperar.',
      okText: 'Borrar',
      okButtonProps: { danger: true },
      cancelText: 'Cancelar',
      getContainer: container,
      onOk: async () => {
        setFeedback(await deleteGuestPhotosAction(album.eventId, [...ids]));
        after?.();
      },
    });

  return (
    <>
      {modalHolder}
      <PageHeader
        title="Álbum de fotos"
        description="Las fotos que te mandan tus invitados con el QR. Revísalas, elige cuáles se ven en el álbum y descárgalas cuando quieras."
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

      <div className="photo-album">
        <AlbumHero album={album} galleryUrl={galleryUrl} pending={pending.length} published={published.length} />

        <PhotoReview
          key={`${pending.length}-${published.length}`}
          eventId={album.eventId}
          pending={pending}
          published={published}
          canEdit={canEdit}
          busy={isPending}
          onView={setViewing}
          onPublish={publish}
          onDelete={confirmDelete}
        />
      </div>

      <PhotoViewer
        eventId={album.eventId}
        photo={viewing}
        canEdit={canEdit}
        busy={isPending}
        container={container}
        onClose={() => setViewing(null)}
        onPublish={(photo, value) => publish([photo.id], value, () => setViewing(null))}
        onDelete={(photo) => confirmDelete([photo.id], () => setViewing(null))}
      />
    </>
  );
}

/* ── La portada del álbum ──────────────────────────────────────────────── */

function AlbumHero({
  album,
  galleryUrl,
  pending,
  published,
}: {
  readonly album: GuestPhotoAlbum;
  readonly galleryUrl: string | null;
  readonly pending: number;
  readonly published: number;
}) {
  const total = pending + published;
  const fan = album.photos.slice(0, 3);
  const zip = `/panel/eventos/${album.eventId}/fotos/zip`;
  const status = albumStatus(album);

  return (
    <section className="photo-hero" aria-labelledby="photo-hero-title">
      <div className={`photo-hero__fan${fan.length === 0 ? ' is-empty' : ''}`} aria-hidden="true">
        {fan.length === 0
          ? [0, 1, 2].map((index) => (
              <span key={index} className="photo-hero__card" style={{ '--i': index } as CSSProperties}>
                <Camera size={24} strokeWidth={1.25} />
              </span>
            ))
          : fan.map((photo, index) => (
              <span key={photo.id} className="photo-hero__card" style={{ '--i': index } as CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
                <img src={photoUrl(album.eventId, photo.id, 'thumb')} alt="" />
              </span>
            ))}
      </div>

      <div className="photo-hero__copy">
        <p className="photo-hero__eyebrow">{album.celebrantName}</p>
        <h2 className="photo-hero__title" id="photo-hero-title">
          {total === 0 ? 'Tu álbum te espera' : pluralize(total, 'foto', 'fotos')}
        </h2>
        {total === 0 ? (
          <p className="photo-hero__lead">
            {album.photoCode
              ? 'Cuando tus invitados escaneen el QR y suban sus fotos, aparecerán aquí.'
              : 'Genera el QR para las mesas y aquí irán llegando las fotos de tus invitados.'}
          </p>
        ) : (
          <p className={`photo-hero__status photo-hero__status--${status.tone}`}>
            <span className="photo-hero__dot" aria-hidden="true" />
            {status.text}
          </p>
        )}
      </div>

      <div className="photo-hero__actions">
        {total > 0 ? (
          <>
            <a className="photo-hero__download" href={zip} download>
              <span className="photo-hero__download-icon" aria-hidden="true">
                <Download size={20} />
              </span>
              <span className="photo-hero__download-text">
                <strong>Descargar todas</strong>
                <small>{pluralize(total, 'foto', 'fotos')} · archivo ZIP</small>
              </span>
            </a>
            {published > 0 && published < total && (
              <a className="photo-hero__download is-soft" href={`${zip}?cuales=publicadas`} download>
                <span className="photo-hero__download-icon" aria-hidden="true">
                  <FolderDown size={20} />
                </span>
                <span className="photo-hero__download-text">
                  <strong>Solo las del álbum</strong>
                  <small>{pluralize(published, 'foto', 'fotos')} · archivo ZIP</small>
                </span>
              </a>
            )}
          </>
        ) : (
          <Button type="primary" size="large" href={`/panel/eventos/${album.eventId}/fotos/compartir`} icon={<QrCode size={17} aria-hidden="true" />}>
            Ir al QR y enlace
          </Button>
        )}
        {galleryUrl && (
          <Button
            className="photo-hero__guest"
            type="text"
            href={galleryUrl}
            target="_blank"
            rel="noopener noreferrer"
            icon={<ExternalLink size={15} aria-hidden="true" />}
          >
            Ver el álbum como invitado
          </Button>
        )}
      </div>
    </section>
  );
}

function albumStatus(album: GuestPhotoAlbum): { readonly tone: 'on' | 'wait' | 'off'; readonly text: string } {
  if (album.galleryMode === 'closed') return { tone: 'off', text: 'Álbum cerrado: nadie lo ve' };
  if (album.galleryIsOpen) return { tone: 'on', text: 'Álbum abierto: tus invitados ya lo ven' };
  if (album.galleryOpensOn) return { tone: 'wait', text: `El álbum se abre el ${shortDay(album.galleryOpensOn)}` };
  return { tone: 'wait', text: 'El álbum todavía no se abre' };
}

/* ── Revisar y agregar al álbum ────────────────────────────────────────── */

const TABS: readonly {
  readonly value: Tab;
  readonly label: string;
  readonly hint: string;
  readonly icon: typeof Inbox;
}[] = [
  { value: 'review', label: 'Por revisar', hint: 'Nadie las ve todavía', icon: Inbox },
  { value: 'published', label: 'En el álbum', hint: 'Tus invitados las ven', icon: Eye },
];

function PhotoReview({
  eventId,
  pending,
  published,
  canEdit,
  busy,
  onView,
  onPublish,
  onDelete,
}: {
  readonly eventId: string;
  readonly pending: readonly GuestPhoto[];
  readonly published: readonly GuestPhoto[];
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly onView: (photo: GuestPhoto) => void;
  readonly onPublish: (ids: readonly string[], value: boolean, after?: () => void) => void;
  readonly onDelete: (ids: readonly string[], after?: () => void) => void;
}) {
  /* Se monta de nuevo cuando cambian los montones (`key`), así que empieza donde hay trabajo. */
  const [tab, setTab] = useState<Tab>(pending.length > 0 || published.length === 0 ? 'review' : 'published');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const photos = tab === 'review' ? pending : published;
  const chosen = photos.filter((photo) => selected.has(photo.id)).map((photo) => photo.id);
  const allChosen = photos.length > 0 && chosen.length === photos.length;

  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const changeTab = (value: Tab) => {
    setTab(value);
    stopSelecting();
  };

  if (pending.length + published.length === 0) {
    return (
      <section className="dash-card photo-review">
        <EmptyState
          icon={Camera}
          title="Todavía no llegan fotos"
          description="Cuando tus invitados escaneen el QR y suban sus fotos, aparecerán aquí para que las revises."
        />
      </section>
    );
  }

  return (
    <section className="dash-card photo-review" aria-label="Fotos">
      <div className="photo-tabs" role="tablist" aria-label="Montones de fotos">
        {TABS.map(({ value, label, hint, icon: Icon }) => {
          const count = value === 'review' ? pending.length : published.length;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              id={`photo-tab-${value}`}
              aria-controls="photo-tab-panel"
              aria-selected={tab === value}
              className={`photo-tab photo-tab--${value}${tab === value ? ' is-active' : ''}${value === 'review' && count > 0 ? ' is-hot' : ''}`}
              onClick={() => changeTab(value)}
            >
              <span className="photo-tab__top">
                <span className="photo-tab__icon" aria-hidden="true">
                  <Icon size={17} />
                </span>
                <span className="photo-tab__count">{count}</span>
              </span>
              <span className="photo-tab__label">{label}</span>
              <span className="photo-tab__hint">{hint}</span>
            </button>
          );
        })}
      </div>

      <div id="photo-tab-panel" role="tabpanel" aria-labelledby={`photo-tab-${tab}`}>
        {photos.length > 0 && (
          <div className="photo-review__bar">
            <p className="photo-review__help">
              {selecting
                ? 'Toca las fotos que quieras elegir.'
                : tab === 'review'
                  ? 'Toca una foto para verla en grande y decidir si va al álbum.'
                  : 'Estas son las fotos que ven tus invitados en el álbum.'}
            </p>
            {canEdit && !selecting && (
              <div className="photo-review__tools">
                <Button icon={<ListChecks size={16} aria-hidden="true" />} onClick={() => setSelecting(true)}>
                  Seleccionar
                </Button>
                {tab === 'review' && (
                  <Button
                    type="primary"
                    loading={busy}
                    icon={<CheckCheck size={16} aria-hidden="true" />}
                    onClick={() => onPublish(photos.map((photo) => photo.id), true)}
                  >
                    Agregar todas al álbum
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {photos.length === 0 ? (
          <EmptyState
            icon={tab === 'review' ? CheckCheck : Images}
            title={tab === 'review' ? 'Todo revisado' : 'El álbum está vacío'}
            description={
              tab === 'review'
                ? 'Si alguien sube más fotos, aparecerán aquí y no saldrán en el álbum hasta que las agregues.'
                : 'Revisa las que llegaron en «Por revisar» y agrega al álbum las que quieras que vean tus invitados.'
            }
          />
        ) : (
          <ul className={`photo-review__grid${selecting ? ' is-selecting' : ''}`} key={tab}>
            {photos.map((photo, index) => {
              const isChosen = selected.has(photo.id);
              return (
                <li key={photo.id} className={isChosen ? 'is-selected' : undefined} style={{ '--i': Math.min(index, 20) } as CSSProperties}>
                  <button
                    type="button"
                    className="photo-review__tile"
                    onClick={() => (selecting ? toggle(photo.id) : onView(photo))}
                    aria-pressed={selecting ? isChosen : undefined}
                    aria-label={`${selecting ? 'Elegir' : 'Ver'} la foto${photo.uploaderName ? ` de ${photo.uploaderName}` : ''}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
                    <img src={photoUrl(eventId, photo.id, 'thumb')} alt="" loading="lazy" decoding="async" />
                    <span className="photo-review__meta">
                      <span>{photo.uploaderName ?? 'Sin nombre'}</span>
                      <span>{formatDate(photo.createdAt)}</span>
                    </span>
                    {selecting && (
                      <span className="photo-review__check" aria-hidden="true">
                        <Check size={15} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {selecting && (
        <div className="photo-review__selbar" role="region" aria-label="Fotos elegidas">
          <div className="photo-review__selinfo">
            <button type="button" className="photo-review__selclose" onClick={stopSelecting} aria-label="Terminar de seleccionar">
              <X size={18} />
            </button>
            <span className="photo-review__selcount">{chosen.length === 0 ? 'Elige fotos' : pluralize(chosen.length, 'elegida', 'elegidas')}</span>
            <button
              type="button"
              className="photo-review__selall"
              onClick={() => setSelected(allChosen ? new Set() : new Set(photos.map((photo) => photo.id)))}
            >
              {allChosen ? 'Ninguna' : 'Todas'}
            </button>
          </div>
          <div className="photo-review__selactions">
            {tab === 'review' ? (
              <Button type="primary" loading={busy} disabled={chosen.length === 0} icon={<Upload size={16} aria-hidden="true" />} onClick={() => onPublish(chosen, true, stopSelecting)}>
                Agregar al álbum
              </Button>
            ) : (
              <Button loading={busy} disabled={chosen.length === 0} icon={<EyeOff size={16} aria-hidden="true" />} onClick={() => onPublish(chosen, false, stopSelecting)}>
                Sacar del álbum
              </Button>
            )}
            <Button danger disabled={chosen.length === 0} icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => onDelete(chosen, stopSelecting)} aria-label="Borrar las elegidas">
              <span className="photo-review__seltext">Borrar</span>
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function PhotoViewer({
  eventId,
  photo,
  canEdit,
  busy,
  container,
  onClose,
  onPublish,
  onDelete,
}: {
  readonly eventId: string;
  readonly photo: GuestPhoto | null;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly container: () => HTMLElement;
  readonly onClose: () => void;
  readonly onPublish: (photo: GuestPhoto, value: boolean) => void;
  readonly onDelete: (photo: GuestPhoto) => void;
}) {
  return (
    <Modal
      open={photo !== null}
      onCancel={onClose}
      footer={null}
      width={880}
      centered
      destroyOnHidden
      getContainer={container}
      title={photo?.uploaderName ? `Foto de ${photo.uploaderName}` : 'Foto'}
    >
      {photo && (
        <div className="photo-viewer">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
          <img src={photoUrl(eventId, photo.id, 'full')} alt="" />
          <div className="photo-viewer__bar">
            <span className="photo-viewer__info">
              Llegó el {formatDate(photo.createdAt)}
              {photo.publishedAt ? ' · en el álbum' : ' · por revisar'}
            </span>
            <div className="photo-viewer__actions">
              <Button href={`${photoUrl(eventId, photo.id, 'full')}?descargar=1`} icon={<Download size={16} aria-hidden="true" />}>
                Descargar
              </Button>
              {canEdit &&
                (photo.publishedAt ? (
                  <Button loading={busy} icon={<EyeOff size={16} aria-hidden="true" />} onClick={() => onPublish(photo, false)}>
                    Sacar del álbum
                  </Button>
                ) : (
                  <Button type="primary" loading={busy} icon={<Upload size={16} aria-hidden="true" />} onClick={() => onPublish(photo, true)}>
                    Agregar al álbum
                  </Button>
                ))}
              {canEdit && (
                <Button danger icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => onDelete(photo)}>
                  Borrar
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function photoUrl(eventId: string, photoId: string, size: 'full' | 'thumb'): string {
  const base = `/panel/eventos/${eventId}/fotos/${photoId}`;
  return size === 'thumb' ? `${base}?tamano=miniatura` : base;
}
