'use client';

import { useEffect, useState, useTransition } from 'react';
import { Alert, Button, Dropdown, Modal } from 'antd';
import type { MenuProps } from 'antd';
import QRCode from 'qrcode';
import {
  CalendarClock,
  Camera,
  Download,
  EllipsisVertical,
  Eye,
  ImageDown,
  Lock,
  LockOpen,
  MessageCircle,
  Power,
  QrCode,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import type { ActionState } from '@/app/action-state';
import { IDLE_ACTION_STATE } from '@/app/action-state';
import {
  renewGuestGalleryCodeAction,
  setGuestGalleryModeAction,
  setGuestPhotoCodeAction,
} from '@/app/panel/(event)/eventos/[id]/fotos/actions';
import type { GalleryOpenMode, GuestPhotoAlbum } from '@/domain/photos/guest-photo';
import { plainQrCode, printableQrCard } from '@/components/photos/qr-card';
import { pluralize } from '../../format';
import { CopyButton } from '../../primitives/CopyButton';
import { OpenButton } from '../../primitives/OpenButton';
import { PageHeader } from '../../primitives/PageHeader';
import { longDay, shortDay, tinyDay } from './photo-dates';
import '../event-home.css';
import './photos.css';

/**
 * «QR y enlace»: lo que se comparte, en dos pasos que se leen en orden.
 *
 * 1. **Para recibir fotos**, el QR de las mesas: generarlo, descargarlo listo para imprimir o
 *    solo el código, y —si hace falta— cambiarlo por uno nuevo o apagarlo. Generar uno nuevo deja
 *    sin efecto el impreso: se pregunta antes, porque el error típico es hacerlo con las tarjetas
 *    ya en las mesas.
 * 2. **Para ver las fotos**, el enlace del álbum: existe desde el principio y se abre solo dos
 *    días después del evento, salvo que el anfitrión lo abra o lo cierre antes.
 *
 * Revisar, publicar y descargar las fotos va en «Álbum de fotos».
 */
export function PhotoShareScreen({
  album,
  url,
  galleryUrl,
  perDevice,
  canEdit,
}: {
  readonly album: GuestPhotoAlbum;
  /** La dirección que lleva el QR, o `null` si está apagado. */
  readonly url: string | null;
  /** La dirección del álbum (se crea sola al abrir el panel). */
  readonly galleryUrl: string | null;
  readonly perDevice: number;
  readonly canEdit: boolean;
}) {
  const [feedback, setFeedback] = useState<ActionState>(IDLE_ACTION_STATE);
  const [isPending, startTransition] = useTransition();
  const [modal, modalHolder] = Modal.useModal();
  const container = () => document.querySelector<HTMLElement>('.dash') ?? document.body;
  const publishedCount = album.photos.filter((photo) => photo.publishedAt !== null).length;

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
          ? `Quien tenga el enlace verá ${pluralize(publishedCount, 'foto publicada', 'fotos publicadas')} desde ahora, sin esperar a la fecha.`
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

  return (
    <>
      {modalHolder}
      <PageHeader
        title="QR y enlace"
        description="Lo que compartes con tus invitados: el QR para que te manden sus fotos y el enlace para que vean el álbum."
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

      <div className="photo-share">
        <UploadStep
          url={url}
          album={album}
          perDevice={perDevice}
          canEdit={canEdit}
          busy={isPending}
          onGenerate={() => setCode('generate')}
          onRegenerate={confirmRegenerate}
          onDisable={confirmDisable}
        />
        <ViewStep
          album={album}
          galleryUrl={galleryUrl}
          publishedCount={publishedCount}
          canEdit={canEdit}
          busy={isPending}
          onMode={confirmMode}
          onRenew={confirmRenew}
        />
      </div>
    </>
  );
}

/* ── Paso 1: recibir fotos ─────────────────────────────────────────────── */

function UploadStep({
  url,
  album,
  perDevice,
  canEdit,
  busy,
  onGenerate,
  onRegenerate,
  onDisable,
}: {
  readonly url: string | null;
  readonly album: GuestPhotoAlbum;
  readonly perDevice: number;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly onGenerate: () => void;
  readonly onRegenerate: () => void;
  readonly onDisable: () => void;
}) {
  const status = url === null ? 'off' : album.uploadsClosed ? 'closed' : album.published ? 'live' : 'waiting';

  return (
    <article className="photo-step photo-step--upload" aria-labelledby="photo-step-upload">
      <header className="photo-step__band">
        <span className="photo-step__number" aria-hidden="true">1</span>
        <div className="photo-step__heading">
          <p className="photo-step__eyebrow">Para recibir fotos</p>
          <h2 className="photo-step__title" id="photo-step-upload">
            El QR de las mesas
          </h2>
        </div>
        <StatusPill
          tone={status === 'live' ? 'on' : status === 'off' ? 'muted' : 'wait'}
          label={
            { off: 'Sin generar', closed: 'Ya cerró', live: 'Recibiendo fotos', waiting: 'Espera tu publicación' }[status]
          }
        />
        {url && canEdit && (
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
            <Button type="text" className="photo-step__more" aria-label="Más opciones del QR" icon={<EllipsisVertical size={18} />} loading={busy} />
          </Dropdown>
        )}
      </header>

      {url ? (
        <QrBody url={url} album={album} perDevice={perDevice} />
      ) : (
        <div className="photo-step__body photo-step__body--empty">
          <span className="photo-step__glyph" aria-hidden="true">
            <QrCode size={40} strokeWidth={1.25} />
          </span>
          <ol className="photo-howto">
            <li>
              <Smartphone size={16} aria-hidden="true" /> El invitado escanea el QR desde su mesa.
            </li>
            <li>
              <Camera size={16} aria-hidden="true" /> Sube hasta {perDevice} fotos, sin ver tu invitación.
            </li>
            <li>
              <Eye size={16} aria-hidden="true" /> Te llegan al álbum para que elijas cuáles se ven.
            </li>
          </ol>
          {canEdit ? (
            <Button type="primary" size="large" loading={busy} icon={<QrCode size={17} aria-hidden="true" />} onClick={onGenerate}>
              Generar QR
            </Button>
          ) : (
            <p className="photo-step__text">Todavía no se ha generado.</p>
          )}
        </div>
      )}
    </article>
  );
}

function QrBody({ url, album, perDevice }: { readonly url: string; readonly album: GuestPhotoAlbum; readonly perDevice: number }) {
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
    <div className="photo-step__body photo-qr">
      <div className="photo-qr__ticket">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- un data URL generado aquí
          <img src={image} alt="Código QR para subir fotos" width={220} height={220} />
        ) : (
          <span className="photo-qr__placeholder" aria-hidden="true" />
        )}
        <span className="photo-qr__caption">Escanea y comparte tus fotos</span>
      </div>

      <div className="photo-qr__side">
        <p className="photo-step__text">
          Imprímelo y ponlo en cada mesa. Cada teléfono puede subir hasta <strong>{perDevice} fotos</strong>.
          {!album.published && ' Abrirá en cuanto tu invitación esté publicada.'}
        </p>

        {album.uploadsClosed ? (
          <Alert
            className="photo-step__alert"
            type="warning"
            showIcon
            message="La página de fotos ya cerró"
            description="Pasó la semana después de tu evento: ya no recibe fotos. Las que llegaron están en «Álbum de fotos»."
          />
        ) : (
          album.closesOn && (
            <p className="photo-step__text">
              Recibe fotos hasta el <strong>{longDay(album.closesOn)}</strong>, por si alguien no alcanzó a subirlas esa
              noche.
            </p>
          )
        )}

        <div className="photo-step__actions">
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

        <LinkField url={url} label="la página de fotos" />
      </div>
    </div>
  );
}

/* ── Paso 2: ver las fotos ─────────────────────────────────────────────── */

function ViewStep({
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
    <article className="photo-step photo-step--view" aria-labelledby="photo-step-view">
      <header className="photo-step__band">
        <span className="photo-step__number" aria-hidden="true">2</span>
        <div className="photo-step__heading">
          <p className="photo-step__eyebrow">Para ver las fotos</p>
          <h2 className="photo-step__title" id="photo-step-view">
            El enlace del álbum
          </h2>
        </div>
        <StatusPill
          tone={mode === 'closed' ? 'off' : album.galleryIsOpen ? 'on' : 'wait'}
          label={mode === 'closed' ? 'Cerrado' : album.galleryIsOpen ? 'Abierto' : 'Se abre solo'}
        />
        {galleryUrl && canEdit && (
          <Dropdown trigger={['click']} placement="bottomRight" menu={{ items }}>
            <Button type="text" className="photo-step__more" aria-label="Más opciones del álbum" icon={<EllipsisVertical size={18} />} loading={busy} />
          </Dropdown>
        )}
      </header>

      <div className="photo-step__body">
        <p className="photo-step__text">
          Una página con las fotos que publiques: una portada animada y luego todas, en cuadrícula, para verlas en grande y
          descargarlas. Las que están por revisar no salen.
        </p>

        <Timeline album={album} />
        <GalleryStatus album={album} publishedCount={publishedCount} />

        {galleryUrl ? (
          <>
            <div className="photo-step__actions">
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
            <LinkField url={galleryUrl} label="el álbum" />
          </>
        ) : (
          <p className="photo-step__text">El enlace del álbum no está disponible por ahora.</p>
        )}
      </div>
    </article>
  );
}

/** Las dos fechas que importan, en una línea: hasta cuándo se suben y cuándo se abre el álbum. */
function Timeline({ album }: { readonly album: GuestPhotoAlbum }) {
  if (!album.closesOn && !album.galleryOpensOn) return null;

  const stops: { key: string; date: string; label: string; done: boolean }[] = [];
  if (album.galleryOpensOn) {
    stops.push({
      key: 'opens',
      date: album.galleryOpensOn,
      label: album.galleryMode === 'auto' ? 'Se abre el álbum' : 'Fecha automática',
      done: album.galleryIsOpen,
    });
  }
  if (album.closesOn) {
    stops.push({ key: 'closes', date: album.closesOn, label: 'Último día para subir', done: album.uploadsClosed });
  }

  return (
    <ol className="photo-timeline">
      {stops.map((stop) => {
        const { day, month } = tinyDay(stop.date);
        return (
          <li key={stop.key} className={stop.done ? 'is-done' : undefined}>
            <span className="photo-timeline__date">
              <b>{day}</b>
              {month}
            </span>
            <span className="photo-timeline__label">{stop.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function GalleryStatus({ album, publishedCount }: { readonly album: GuestPhotoAlbum; readonly publishedCount: number }) {
  if (album.galleryMode === 'closed') {
    return (
      <p className="photo-note photo-note--off">
        <Power size={15} aria-hidden="true" />
        <span>Cerraste el álbum: el enlace no abre hasta que lo vuelvas a abrir.</span>
      </p>
    );
  }

  if (album.galleryIsOpen) {
    return (
      <p className="photo-note photo-note--on">
        <LockOpen size={15} aria-hidden="true" />
        <span>
          {publishedCount > 0
            ? `Quien tenga el enlace ve ${pluralize(publishedCount, 'foto publicada', 'fotos publicadas')}.`
            : 'Abierto, pero todavía no publicas ninguna foto: el álbum se ve vacío.'}
        </span>
      </p>
    );
  }

  return (
    <p className="photo-note">
      <Lock size={15} aria-hidden="true" />
      <span>
        {album.galleryOpensOn
          ? 'El día después de tu evento todavía es para subir fotos; mientras, el enlace muestra el álbum cerrado con su fecha.'
          : 'Se abrirá solo dos días después de tu evento, en cuanto tenga fecha.'}
      </span>
    </p>
  );
}

/* ── Piezas ────────────────────────────────────────────────────────────── */

function StatusPill({ tone, label }: { readonly tone: 'on' | 'wait' | 'off' | 'muted'; readonly label: string }) {
  return (
    <span className={`photo-pill photo-pill--${tone}`}>
      <span className="photo-pill__dot" aria-hidden="true" />
      {label}
    </span>
  );
}

function LinkField({ url, label }: { readonly url: string; readonly label: string }) {
  return (
    <div className="share-card__link photo-step__link">
      <input
        className="share-card__url"
        value={url}
        readOnly
        dir="ltr"
        aria-label={`Dirección de ${label}`}
        onFocus={(event) => event.currentTarget.select()}
      />
      <CopyButton value={url} iconOnly describedAs={`Copiar la dirección de ${label}`} />
      <OpenButton url={url} iconOnly describedAs={`Abrir ${label}`} />
    </div>
  );
}

function shareText(album: GuestPhotoAlbum, galleryUrl: string): string {
  if (album.galleryIsOpen) return `Ya están las fotos de la celebración. Míralas aquí: ${galleryUrl}`;
  if (album.galleryOpensOn) {
    return `Aquí estará el álbum con las fotos de la celebración; se abre el ${shortDay(album.galleryOpensOn)}: ${galleryUrl}`;
  }
  return `Aquí estará el álbum con las fotos de la celebración: ${galleryUrl}`;
}
