'use client';

import { useMemo, useState, useTransition, type CSSProperties } from 'react';
import { Alert, Button, Checkbox, Dropdown, Modal, Segmented } from 'antd';
import {
  Camera,
  CheckCheck,
  ChevronDown,
  Download,
  ExternalLink,
  Images,
  QrCode,
  Trash2,
  Undo2,
  Upload,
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
 * revisado, y las publicadas, que son las únicas que salen en el álbum. Lo que llegue después de
 * publicar cae en «Por revisar», así que nunca se cuela nada sin que el anfitrión lo vea.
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
      title: ids.length === 1 ? '¿Quitar esta foto?' : `¿Quitar ${ids.length} fotos?`,
      content: 'Se borran y no se pueden recuperar.',
      okText: 'Quitar',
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

  return (
    <section className="photo-hero" aria-labelledby="photo-hero-title">
      <div className="photo-hero__copy">
        <p className="photo-hero__eyebrow">{album.celebrantName}</p>
        <h2 className="photo-hero__title" id="photo-hero-title">
          {total === 0 ? 'Tu álbum te espera' : pluralize(total, 'foto de tus invitados', 'fotos de tus invitados')}
        </h2>
        <p className="photo-hero__lead">{heroLead(album, total)}</p>

        <dl className="photo-hero__stats">
          <div className={pending > 0 ? 'is-attention' : undefined}>
            <dt>Por revisar</dt>
            <dd>{pending}</dd>
          </div>
          <div>
            <dt>Publicadas</dt>
            <dd>{published}</dd>
          </div>
          <div>
            <dt>Álbum</dt>
            <dd className="photo-hero__state">
              {album.galleryMode === 'closed' ? 'Cerrado' : album.galleryIsOpen ? 'Abierto' : 'Por abrir'}
            </dd>
          </div>
        </dl>

        <div className="photo-hero__actions">
          {total > 0 ? (
            <div className="photo-hero__zip">
              <Button type="primary" size="large" href={zip} icon={<Download size={17} aria-hidden="true" />}>
                Descargar todas (ZIP)
              </Button>
              <Dropdown
                trigger={['click']}
                placement="bottomRight"
                disabled={published === 0}
                menu={{
                  items: [
                    {
                      key: 'published',
                      label: <a href={`${zip}?cuales=publicadas`}>Solo las publicadas ({published})</a>,
                      icon: <CheckCheck size={15} />,
                    },
                  ],
                }}
              >
                <Button type="primary" size="large" aria-label="Más opciones de descarga" icon={<ChevronDown size={17} />} />
              </Dropdown>
            </div>
          ) : (
            <Button type="primary" size="large" href={`/panel/eventos/${album.eventId}/fotos/compartir`} icon={<QrCode size={17} aria-hidden="true" />}>
              Ir al QR y enlace
            </Button>
          )}
          {galleryUrl && (
            <Button size="large" href={galleryUrl} target="_blank" rel="noopener noreferrer" icon={<ExternalLink size={16} aria-hidden="true" />}>
              Ver como invitado
            </Button>
          )}
        </div>
      </div>

      <div className={`photo-hero__fan${fan.length === 0 ? ' is-empty' : ''}`} aria-hidden="true">
        {fan.length === 0
          ? [0, 1, 2].map((index) => (
              <span key={index} className="photo-hero__card" style={{ '--i': index } as CSSProperties}>
                <Camera size={26} strokeWidth={1.25} />
              </span>
            ))
          : fan.map((photo, index) => (
              <span key={photo.id} className="photo-hero__card" style={{ '--i': index } as CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
                <img src={photoUrl(album.eventId, photo.id, 'thumb')} alt="" />
              </span>
            ))}
      </div>
    </section>
  );
}

function heroLead(album: GuestPhotoAlbum, total: number): string {
  if (total === 0) {
    return album.photoCode
      ? 'Cuando tus invitados escaneen el QR y suban sus fotos, aparecerán aquí.'
      : 'Genera el QR para las mesas y aquí irán llegando las fotos de tus invitados.';
  }
  if (album.galleryMode === 'closed') return 'Cerraste el álbum: nadie lo ve hasta que lo vuelvas a abrir.';
  if (album.galleryIsOpen) return 'El álbum está abierto: quien tenga el enlace ve las publicadas.';
  if (album.galleryOpensOn) return `El álbum se abre solo el ${shortDay(album.galleryOpensOn)}. Ve publicando las que quieras que se vean.`;
  return 'Ve publicando las que quieras que se vean en el álbum.';
}

/* ── Revisar y publicar ────────────────────────────────────────────────── */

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
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const photos = tab === 'review' ? pending : published;
  const chosen = photos.filter((photo) => selected.has(photo.id)).map((photo) => photo.id);
  const allChosen = photos.length > 0 && chosen.length === photos.length;
  const clear = () => setSelected(new Set());

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const changeTab = (value: Tab) => {
    setTab(value);
    clear();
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
      <div className="photo-review__toolbar">
        <Segmented<Tab>
          value={tab}
          onChange={changeTab}
          options={[
            {
              value: 'review',
              label: (
                <span className="photo-review__tab">
                  Por revisar <span className={`photo-review__count${pending.length > 0 ? ' is-hot' : ''}`}>{pending.length}</span>
                </span>
              ),
            },
            {
              value: 'published',
              label: (
                <span className="photo-review__tab">
                  Publicadas <span className="photo-review__count">{published.length}</span>
                </span>
              ),
            },
          ]}
        />

        {canEdit && photos.length > 0 && (
          <div className="photo-review__bulk">
            <Checkbox
              checked={allChosen}
              indeterminate={chosen.length > 0 && !allChosen}
              onChange={() => setSelected(allChosen ? new Set() : new Set(photos.map((photo) => photo.id)))}
            >
              {chosen.length > 0 ? `${chosen.length} seleccionadas` : 'Seleccionar todas'}
            </Checkbox>

            {tab === 'review' &&
              (chosen.length > 0 ? (
                <Button type="primary" loading={busy} icon={<Upload size={15} aria-hidden="true" />} onClick={() => onPublish(chosen, true, clear)}>
                  Publicar ({chosen.length})
                </Button>
              ) : (
                <Button
                  type="primary"
                  loading={busy}
                  icon={<CheckCheck size={15} aria-hidden="true" />}
                  onClick={() => onPublish(photos.map((photo) => photo.id), true, clear)}
                >
                  Publicar todas
                </Button>
              ))}

            {tab === 'published' && chosen.length > 0 && (
              <Button loading={busy} icon={<Undo2 size={15} aria-hidden="true" />} onClick={() => onPublish(chosen, false, clear)}>
                Regresar a revisión ({chosen.length})
              </Button>
            )}

            {chosen.length > 0 && (
              <Button danger icon={<Trash2 size={15} aria-hidden="true" />} onClick={() => onDelete(chosen, clear)}>
                Quitar ({chosen.length})
              </Button>
            )}
          </div>
        )}
      </div>

      {photos.length === 0 ? (
        <EmptyState
          icon={tab === 'review' ? CheckCheck : Images}
          title={tab === 'review' ? 'Todo revisado' : 'Todavía no publicas fotos'}
          description={
            tab === 'review'
              ? 'Si alguien sube más fotos, aparecerán aquí y no saldrán en el álbum hasta que las publiques.'
              : 'Revisa las que llegaron y publica las que quieras que salgan en el álbum.'
          }
        />
      ) : (
        <ul className="photo-review__grid" key={tab}>
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              className={selected.has(photo.id) ? 'is-selected' : undefined}
              style={{ '--i': Math.min(index, 20) } as CSSProperties}
            >
              <button
                type="button"
                className="photo-review__tile"
                onClick={() => onView(photo)}
                aria-label={`Ver la foto${photo.uploaderName ? ` de ${photo.uploaderName}` : ''}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
                <img src={photoUrl(eventId, photo.id, 'thumb')} alt="" loading="lazy" decoding="async" />
                <span className="photo-review__meta">
                  <span>{photo.uploaderName ?? 'Sin nombre'}</span>
                  <span>{formatDate(photo.createdAt)}</span>
                </span>
              </button>
              {canEdit && (
                <Checkbox
                  className="photo-review__pick"
                  checked={selected.has(photo.id)}
                  onChange={() => toggle(photo.id)}
                  aria-label={`Seleccionar la foto${photo.uploaderName ? ` de ${photo.uploaderName}` : ''}`}
                />
              )}
            </li>
          ))}
        </ul>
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
              {photo.publishedAt ? ' · publicada' : ' · por revisar'}
            </span>
            <div className="photo-viewer__actions">
              <Button href={`${photoUrl(eventId, photo.id, 'full')}?descargar=1`} icon={<Download size={16} aria-hidden="true" />}>
                Descargar
              </Button>
              {canEdit &&
                (photo.publishedAt ? (
                  <Button loading={busy} icon={<Undo2 size={16} aria-hidden="true" />} onClick={() => onPublish(photo, false)}>
                    Regresar a revisión
                  </Button>
                ) : (
                  <Button type="primary" loading={busy} icon={<Upload size={16} aria-hidden="true" />} onClick={() => onPublish(photo, true)}>
                    Publicar
                  </Button>
                ))}
              {canEdit && (
                <Button danger icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => onDelete(photo)}>
                  Quitar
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
