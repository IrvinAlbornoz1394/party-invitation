'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { Alert, Button, Checkbox, Dropdown, Modal, Segmented } from 'antd';
import type { MenuProps } from 'antd';
import QRCode from 'qrcode';
import {
  CalendarClock,
  Camera,
  CheckCheck,
  Download,
  EllipsisVertical,
  Film,
  ImageDown,
  Lock,
  LockOpen,
  MessageCircle,
  Power,
  QrCode,
  RefreshCw,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type { ActionState } from '@/app/action-state';
import { IDLE_ACTION_STATE } from '@/app/action-state';
import {
  deleteGuestPhotosAction,
  publishGuestPhotosAction,
  renewGuestGalleryCodeAction,
  setGuestGalleryModeAction,
  setGuestPhotoCodeAction,
} from '@/app/panel/(event)/eventos/[id]/fotos/actions';
import type { GalleryOpenMode, GuestPhoto, GuestPhotoAlbum } from '@/domain/photos/guest-photo';
import { plainQrCode, printableQrCard } from '@/components/photos/qr-card';
import { formatDate, formatLongDate, pluralize } from '../format';
import { CopyButton } from '../primitives/CopyButton';
import { EmptyState } from '../primitives/EmptyState';
import { OpenButton } from '../primitives/OpenButton';
import { PageHeader } from '../primitives/PageHeader';
import { SectionCard } from '../primitives/SectionCard';
import './event-home.css';
import './guest-photos.css';

type Tab = 'review' | 'published';

/**
 * El QR de las mesas y el álbum que se llena con él.
 *
 * Arriba el QR, que es lo que se prepara antes del evento: generarlo, descargarlo listo para
 * imprimir (una tarjeta con el nombre y las instrucciones) o solo el código, y —si hace falta—
 * cambiarlo por uno nuevo o apagarlo. Generar uno nuevo deja sin efecto el impreso: se pregunta
 * antes, porque el error típico es hacerlo con las tarjetas ya en las mesas.
 *
 * Después, el álbum animado: su enlace existe desde el principio y se abre solo dos días después
 * del evento (el día siguiente todavía es para subir fotos), salvo que el anfitrión lo abra o lo
 * cierre antes. Y debajo, las fotos en dos montones: las que llegaron y nadie ha revisado, y las
 * publicadas, que son las únicas que salen en el álbum. Lo que llegue después de publicar cae en
 * «Por revisar», así que nunca se cuela nada sin que el anfitrión lo vea.
 */
export function GuestPhotosScreen({
  album,
  url,
  galleryUrl,
  perDevice,
  canEdit,
}: {
  readonly album: GuestPhotoAlbum;
  /** La dirección que lleva el QR, o `null` si está apagado. */
  readonly url: string | null;
  /** La dirección del álbum animado (se crea sola al abrir esta pantalla). */
  readonly galleryUrl: string | null;
  readonly perDevice: number;
  readonly canEdit: boolean;
}) {
  const [feedback, setFeedback] = useState<ActionState>(IDLE_ACTION_STATE);
  const [viewing, setViewing] = useState<GuestPhoto | null>(null);
  const [isPending, startTransition] = useTransition();
  const [modal, modalHolder] = Modal.useModal();
  const container = () => document.querySelector<HTMLElement>('.dash') ?? document.body;

  const pending = useMemo(() => album.photos.filter((photo) => photo.publishedAt === null), [album.photos]);
  const published = useMemo(() => album.photos.filter((photo) => photo.publishedAt !== null), [album.photos]);

  const setCode = (action: 'generate' | 'disable') =>
    startTransition(async () => setFeedback(await setGuestPhotoCodeAction(album.eventId, action)));

  const confirmRegenerate = () =>
    void modal.confirm({
      title: '¿Generar un QR nuevo?',
      content: 'El QR actual dejará de funcionar. Si ya lo imprimiste, tendrás que imprimir el nuevo.',
      okText: 'Generar nuevo',
      cancelText: 'Cancelar',
      getContainer: container,
      onOk: () => setCode('generate'),
    });

  const confirmDisable = () =>
    void modal.confirm({
      title: '¿Apagar el QR?',
      content: 'Quien lo escanee ya no podrá subir fotos. Las que ya llegaron se quedan en tu álbum.',
      okText: 'Apagar',
      okButtonProps: { danger: true },
      cancelText: 'Cancelar',
      getContainer: container,
      onOk: () => setCode('disable'),
    });

  const setMode = (mode: GalleryOpenMode) =>
    startTransition(async () => setFeedback(await setGuestGalleryModeAction(album.eventId, mode)));

  const confirmMode = (mode: GalleryOpenMode) => {
    if (mode === 'auto') return setMode(mode);

    void modal.confirm({
      title: mode === 'open' ? '¿Abrir el álbum ya?' : '¿Cerrar el álbum?',
      content:
        mode === 'open'
          ? `Quien tenga el enlace verá ${pluralize(published.length, 'foto publicada', 'fotos publicadas')} desde ahora, sin esperar a la fecha.`
          : 'Nadie podrá verlo, aunque llegue la fecha, hasta que lo vuelvas a abrir. Las fotos se quedan aquí.',
      okText: mode === 'open' ? 'Abrir ya' : 'Cerrar álbum',
      okButtonProps: mode === 'closed' ? { danger: true } : undefined,
      cancelText: 'Cancelar',
      getContainer: container,
      onOk: () => setMode(mode),
    });
  };

  const confirmRenew = () =>
    void modal.confirm({
      title: '¿Cambiar el enlace del álbum?',
      content: 'El enlace actual dejará de abrir. Tendrás que mandar el nuevo a quien quieras que lo vea.',
      okText: 'Cambiar enlace',
      cancelText: 'Cancelar',
      getContainer: container,
      onOk: () => startTransition(async () => setFeedback(await renewGuestGalleryCodeAction(album.eventId))),
    });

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
        title="Fotos de invitados"
        description="Pon el QR en las mesas: tus invitados lo escanean y te mandan sus fotos. Tú las revisas y eliges cuáles salen en el álbum."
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

      <div className="guest-photos">
        <section className="dash-card guest-photos__qr" aria-labelledby="guest-photos-qr-title">
          {url ? (
            <QrPanel
              url={url}
              album={album}
              perDevice={perDevice}
              canEdit={canEdit}
              busy={isPending}
              onRegenerate={confirmRegenerate}
              onDisable={confirmDisable}
            />
          ) : (
            <div className="guest-photos__qr-empty">
              <span className="guest-photos__qr-icon dash-tone-plum" aria-hidden="true">
                <QrCode size={26} strokeWidth={1.5} />
              </span>
              <div>
                <h2 className="guest-photos__title" id="guest-photos-qr-title">
                  Tu QR para las mesas
                </h2>
                <p className="guest-photos__text">
                  Al escanearlo, cada invitado abre una página solo para subir fotos —no ve tu invitación— y puede
                  mandar hasta {perDevice} desde su teléfono, revisándolas antes de enviarlas. La página recibe fotos
                  hasta una semana después de tu evento, y te llegan aquí para que las revises.
                </p>
                {canEdit ? (
                  <Button
                    type="primary"
                    size="large"
                    loading={isPending}
                    icon={<QrCode size={17} aria-hidden="true" />}
                    onClick={() => setCode('generate')}
                  >
                    Generar QR
                  </Button>
                ) : (
                  <p className="guest-photos__text">Todavía no se ha generado.</p>
                )}
              </div>
            </div>
          )}
        </section>

        <GalleryCard
          album={album}
          galleryUrl={galleryUrl}
          publishedCount={published.length}
          canEdit={canEdit}
          busy={isPending}
          onMode={confirmMode}
          onRenew={confirmRenew}
        />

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

function GalleryCard({
  album,
  galleryUrl,
  publishedCount,
  canEdit,
  busy,
  onMode,
  onRenew,
}: {
  readonly album: GuestPhotoAlbum;
  readonly galleryUrl: string | null;
  readonly publishedCount: number;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly onMode: (mode: GalleryOpenMode) => void;
  readonly onRenew: () => void;
}) {
  const mode = album.galleryMode;
  const items: MenuProps['items'] = [
    !album.galleryIsOpen && { key: 'open', label: 'Abrir ya', icon: <LockOpen size={15} />, onClick: () => onMode('open') },
    mode !== 'auto' && {
      key: 'auto',
      label: album.galleryOpensOn ? `Abrir solo el ${shortDay(album.galleryOpensOn)}` : 'Volver a la fecha automática',
      icon: <CalendarClock size={15} />,
      onClick: () => onMode('auto'),
    },
    { key: 'renew', label: 'Cambiar el enlace', icon: <RefreshCw size={15} />, onClick: onRenew },
    mode !== 'closed' && { type: 'divider' as const },
    mode !== 'closed' && {
      key: 'closed',
      label: 'Cerrar álbum',
      icon: <Power size={15} />,
      danger: true,
      onClick: () => onMode('closed'),
    },
  ].filter((item) => item !== false);

  return (
    <section className="dash-card guest-photos__qr" aria-labelledby="guest-photos-share-title">
      <div className="guest-photos__qr-empty">
        <span className="guest-photos__qr-icon dash-tone-rose" aria-hidden="true">
          <Film size={24} strokeWidth={1.5} />
        </span>
        <div className="guest-photos__qr-body">
          <div className="guest-photos__qr-head">
            <h2 className="guest-photos__title" id="guest-photos-share-title">
              Álbum animado para compartir
            </h2>
            {galleryUrl && canEdit && (
              <Dropdown trigger={['click']} placement="bottomRight" menu={{ items }}>
                <Button type="text" aria-label="Más opciones del álbum" icon={<EllipsisVertical size={18} />} loading={busy} />
              </Dropdown>
            )}
          </div>
          <p className="guest-photos__text">
            Las fotos que publiques, en una página animada como un video: van entrando, se desenrollan y forman un
            collage. Las que están por revisar no salen.
          </p>

          <GalleryStatus album={album} publishedCount={publishedCount} />

          {galleryUrl ? (
            <>
              <div className="guest-photos__downloads">
                <Button
                  type="primary"
                  size="large"
                  className="share-card__whatsapp"
                  href={`https://wa.me/?text=${encodeURIComponent(shareText(album, galleryUrl))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  icon={<MessageCircle size={17} aria-hidden="true" />}
                >
                  Compartir por WhatsApp
                </Button>
              </div>
              <div className="share-card__link guest-photos__link">
                <input
                  className="share-card__url"
                  value={galleryUrl}
                  readOnly
                  dir="ltr"
                  aria-label="Dirección del álbum"
                  onFocus={(event) => event.currentTarget.select()}
                />
                <CopyButton value={galleryUrl} iconOnly describedAs="Copiar la dirección del álbum" />
                <OpenButton url={galleryUrl} iconOnly describedAs="Abrir el álbum" />
              </div>
            </>
          ) : (
            <p className="guest-photos__text">El enlace del álbum no está disponible por ahora.</p>
          )}
        </div>
      </div>
    </section>
  );
}

/** En qué estado está el álbum, en una línea, con su icono. */
function GalleryStatus({ album, publishedCount }: { readonly album: GuestPhotoAlbum; readonly publishedCount: number }) {
  if (album.galleryMode === 'closed') {
    return (
      <p className="guest-photos__status guest-photos__status--closed">
        <Power size={15} aria-hidden="true" />
        <span>Cerraste el álbum: el enlace no abre hasta que lo vuelvas a abrir.</span>
      </p>
    );
  }

  if (album.galleryIsOpen) {
    return (
      <p className="guest-photos__status guest-photos__status--open">
        <LockOpen size={15} aria-hidden="true" />
        <span>
          {publishedCount > 0
            ? `Abierto: quien tenga el enlace ve ${pluralize(publishedCount, 'foto publicada', 'fotos publicadas')}.`
            : 'Abierto, pero todavía no publicas ninguna foto: el álbum se ve vacío.'}
        </span>
      </p>
    );
  }

  return (
    <p className="guest-photos__status">
      <Lock size={15} aria-hidden="true" />
      <span>
        {album.galleryOpensOn ? (
          <>
            Se abre solo el <strong>{longDay(album.galleryOpensOn)}</strong>. El día después de tu evento todavía es
            para subir fotos; mientras, el enlace muestra el álbum cerrado con esa fecha.
          </>
        ) : (
          'Se abrirá solo dos días después de tu evento, en cuanto tenga fecha.'
        )}
      </span>
    </p>
  );
}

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

  return (
    <SectionCard
      title="Álbum"
      subtitle={
        albumSubtitle(pending.length, published.length)
      }
    >
      {pending.length + published.length === 0 ? (
        <EmptyState
          icon={Camera}
          title="Todavía no llegan fotos"
          description="Cuando tus invitados escaneen el QR y suban sus fotos, aparecerán aquí para que las revises."
        />
      ) : (
        <>
          <div className="guest-photos__toolbar">
            <Segmented<Tab>
              value={tab}
              onChange={changeTab}
              options={[
                { value: 'review', label: `Por revisar (${pending.length})` },
                { value: 'published', label: `Publicadas (${published.length})` },
              ]}
            />

            {canEdit && photos.length > 0 && (
              <div className="guest-photos__bulk">
                <Checkbox
                  checked={allChosen}
                  indeterminate={chosen.length > 0 && !allChosen}
                  onChange={() => setSelected(allChosen ? new Set() : new Set(photos.map((photo) => photo.id)))}
                >
                  {chosen.length > 0 ? `${chosen.length} seleccionadas` : 'Seleccionar todas'}
                </Checkbox>

                {tab === 'review' &&
                  (chosen.length > 0 ? (
                    <Button
                      type="primary"
                      loading={busy}
                      icon={<Upload size={15} aria-hidden="true" />}
                      onClick={() => onPublish(chosen, true, clear)}
                    >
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
              icon={tab === 'review' ? CheckCheck : Film}
              title={tab === 'review' ? 'Todo revisado' : 'Todavía no publicas fotos'}
              description={
                tab === 'review'
                  ? 'Si alguien sube más fotos, aparecerán aquí y no saldrán en el álbum hasta que las publiques.'
                  : 'Revisa las que llegaron y publica las que quieras que salgan en el álbum.'
              }
            />
          ) : (
            <ul className="guest-photos__grid">
              {photos.map((photo) => (
                <li key={photo.id} className={selected.has(photo.id) ? 'is-selected' : undefined}>
                  <button
                    type="button"
                    className="guest-photos__tile"
                    onClick={() => onView(photo)}
                    aria-label={`Ver la foto${photo.uploaderName ? ` de ${photo.uploaderName}` : ''}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
                    <img src={photoUrl(eventId, photo.id, 'thumb')} alt="" loading="lazy" decoding="async" />
                    {photo.uploaderName && <span className="guest-photos__by">{photo.uploaderName}</span>}
                  </button>
                  {canEdit && (
                    <Checkbox
                      className="guest-photos__pick"
                      checked={selected.has(photo.id)}
                      onChange={() => toggle(photo.id)}
                      aria-label={`Seleccionar la foto${photo.uploaderName ? ` de ${photo.uploaderName}` : ''}`}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </SectionCard>
  );
}

function albumSubtitle(pending: number, published: number): string | undefined {
  if (pending + published === 0) return undefined;
  if (pending === 0) return 'Todo revisado: solo las publicadas salen en el álbum';

  return `${pluralize(pending, 'foto nueva', 'fotos nuevas')} por revisar · solo las publicadas salen en el álbum`;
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
        <div className="guest-photos__viewer">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
          <img src={photoUrl(eventId, photo.id, 'full')} alt="" />
          <div className="guest-photos__viewer-bar">
            <span className="guest-photos__text">
              Llegó el {formatDate(photo.createdAt)}
              {photo.publishedAt ? ' · publicada' : ' · por revisar'}
            </span>
            <div className="guest-photos__viewer-actions">
              <Button href={`${photoUrl(eventId, photo.id, 'full')}?descargar=1`} icon={<Download size={16} aria-hidden="true" />}>
                Descargar
              </Button>
              {canEdit &&
                (photo.publishedAt ? (
                  <Button loading={busy} icon={<Undo2 size={16} aria-hidden="true" />} onClick={() => onPublish(photo, false)}>
                    Regresar a revisión
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    loading={busy}
                    icon={<Upload size={16} aria-hidden="true" />}
                    onClick={() => onPublish(photo, true)}
                  >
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

function shareText(album: GuestPhotoAlbum, galleryUrl: string): string {
  if (album.galleryIsOpen) return `Ya están las fotos de la celebración. Míralas aquí: ${galleryUrl}`;
  if (album.galleryOpensOn) {
    return `Aquí estará el álbum con las fotos de la celebración; se abre el ${shortDay(album.galleryOpensOn)}: ${galleryUrl}`;
  }
  return `Aquí estará el álbum con las fotos de la celebración: ${galleryUrl}`;
}

function QrPanel({
  url,
  album,
  perDevice,
  canEdit,
  busy,
  onRegenerate,
  onDisable,
}: {
  readonly url: string;
  readonly album: GuestPhotoAlbum;
  readonly perDevice: number;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly onRegenerate: () => void;
  readonly onDisable: () => void;
}) {
  const [image, setImage] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let alive = true;
    void QRCode.toDataURL(url, { width: 480, margin: 1, errorCorrectionLevel: 'M' }).then((data) => {
      if (alive) setImage(data);
    });
    return () => {
      alive = false;
    };
  }, [url]);

  const download = async (kind: 'card' | 'code') => {
    setDownloading(true);
    try {
      const blob =
        kind === 'card'
          ? await printableQrCard({ url, celebrantName: album.celebrantName, title: album.title, perDevice })
          : await plainQrCode(url);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = kind === 'card' ? `qr-fotos-${album.slug}-tarjeta.png` : `qr-fotos-${album.slug}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="guest-photos__qr-live">
      <div className="guest-photos__qr-image">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- un data URL generado aquí
          <img src={image} alt="Código QR para subir fotos" width={240} height={240} />
        ) : (
          <span className="guest-photos__qr-placeholder" aria-hidden="true" />
        )}
      </div>

      <div className="guest-photos__qr-body">
        <div className="guest-photos__qr-head">
          <h2 className="guest-photos__title" id="guest-photos-qr-title">
            Tu QR para las mesas
          </h2>
          {canEdit && (
            <Dropdown
              trigger={['click']}
              placement="bottomRight"
              menu={{
                items: [
                  { key: 'new', label: 'Generar uno nuevo', icon: <RefreshCw size={15} />, onClick: onRegenerate },
                  { key: 'off', label: 'Apagar el QR', icon: <Power size={15} />, danger: true, onClick: onDisable },
                ],
              }}
            >
              <Button type="text" aria-label="Más opciones del QR" icon={<EllipsisVertical size={18} />} loading={busy} />
            </Dropdown>
          )}
        </div>

        <p className="guest-photos__text">
          Imprímelo y ponlo en cada mesa. Cada teléfono puede subir hasta {perDevice} fotos.
          {!album.published && ' Abrirá en cuanto tu invitación esté publicada.'}
        </p>

        {album.uploadsClosed ? (
          <Alert
            className="guest-photos__window"
            type="warning"
            showIcon
            message="La página de fotos ya cerró"
            description="Pasó la semana después de tu evento: ya no recibe fotos. Las que llegaron siguen aquí abajo."
          />
        ) : (
          album.closesOn && (
            <p className="guest-photos__text">
              La página recibe fotos hasta el <strong>{closingDay(album.closesOn)}</strong>, una semana después de tu
              evento, por si alguien no alcanzó a subirlas esa noche.
            </p>
          )
        )}

        <div className="guest-photos__downloads">
          <Button
            type="primary"
            size="large"
            loading={downloading}
            icon={<ImageDown size={17} aria-hidden="true" />}
            onClick={() => void download('card')}
          >
            Descargar para imprimir
          </Button>
          <Button size="large" icon={<Download size={17} aria-hidden="true" />} onClick={() => void download('code')}>
            Solo el QR
          </Button>
        </div>

        <div className="share-card__link guest-photos__link">
          <input
            className="share-card__url"
            value={url}
            readOnly
            dir="ltr"
            aria-label="Dirección de la página de fotos"
            onFocus={(event) => event.currentTarget.select()}
          />
          <CopyButton value={url} iconOnly describedAs="Copiar la dirección de la página de fotos" />
          <OpenButton url={url} iconOnly describedAs="Abrir la página de fotos" />
        </div>
      </div>
    </div>
  );
}

/** «AAAA-MM-DD» (ya en la hora del evento) como «viernes, 25 de diciembre de 2026». */
function closingDay(isoDate: string): string {
  return formatLongDate(new Date(`${isoDate}T12:00:00Z`), 'UTC');
}

const longDay = closingDay;

/** «AAAA-MM-DD» como «jueves 17 de diciembre», para mensajes cortos. */
function shortDay(isoDate: string): string {
  return new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${isoDate}T12:00:00Z`))
    .replace(',', '');
}
