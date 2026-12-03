'use client';

import { useEffect, useState, useTransition } from 'react';
import { Alert, Button, Dropdown, Modal } from 'antd';
import QRCode from 'qrcode';
import { Camera, Download, EllipsisVertical, ImageDown, Power, QrCode, RefreshCw, Trash2 } from 'lucide-react';
import type { ActionState } from '@/app/action-state';
import { IDLE_ACTION_STATE } from '@/app/action-state';
import { deleteGuestPhotoAction, setGuestPhotoCodeAction } from '@/app/panel/(event)/eventos/[id]/fotos/actions';
import type { GuestPhoto, GuestPhotoAlbum } from '@/domain/photos/guest-photo';
import { plainQrCode, printableQrCard } from '@/components/photos/qr-card';
import { formatDate, formatLongDate, pluralize } from '../format';
import { CopyButton } from '../primitives/CopyButton';
import { EmptyState } from '../primitives/EmptyState';
import { OpenButton } from '../primitives/OpenButton';
import { PageHeader } from '../primitives/PageHeader';
import { SectionCard } from '../primitives/SectionCard';
import './event-home.css';
import './guest-photos.css';

/**
 * El QR de las mesas y el álbum que se llena con él.
 *
 * Arriba el QR, que es lo que se prepara antes del evento: generarlo, descargarlo listo para
 * imprimir (una tarjeta con el nombre y las instrucciones) o solo el código, y —si hace falta—
 * cambiarlo por uno nuevo o apagarlo. Debajo, las fotos según llegan, la más reciente primero.
 *
 * Generar uno nuevo deja sin efecto el impreso: se pregunta antes, porque el error típico es
 * hacerlo con las tarjetas ya en las mesas.
 */
export function GuestPhotosScreen({
  album,
  url,
  perDevice,
  canEdit,
}: {
  readonly album: GuestPhotoAlbum;
  /** La dirección que lleva el QR, o `null` si está apagado. */
  readonly url: string | null;
  readonly perDevice: number;
  readonly canEdit: boolean;
}) {
  const [feedback, setFeedback] = useState<ActionState>(IDLE_ACTION_STATE);
  const [viewing, setViewing] = useState<GuestPhoto | null>(null);
  const [isPending, startTransition] = useTransition();
  const [modal, modalHolder] = Modal.useModal();
  const base = `/panel/eventos/${album.eventId}/fotos`;
  const container = () => document.querySelector<HTMLElement>('.dash') ?? document.body;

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

  const confirmDelete = (photo: GuestPhoto) =>
    void modal.confirm({
      title: '¿Quitar esta foto?',
      content: 'Se borra del álbum y no se puede recuperar.',
      okText: 'Quitar',
      okButtonProps: { danger: true },
      cancelText: 'Cancelar',
      getContainer: container,
      onOk: async () => {
        const result = await deleteGuestPhotoAction(album.eventId, photo.id);
        setFeedback(result);
        setViewing(null);
      },
    });

  return (
    <>
      {modalHolder}
      <PageHeader
        title="Fotos de invitados"
        description="Pon el QR en las mesas: tus invitados lo escanean y te mandan sus fotos de la celebración."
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
                  hasta una semana después de tu evento, y solo tú las ves aquí.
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

        <SectionCard
          title="Álbum"
          subtitle={
            album.photos.length > 0
              ? `${pluralize(album.photos.length, 'foto', 'fotos')}, la más reciente primero`
              : undefined
          }
        >
          {album.photos.length === 0 ? (
            <EmptyState
              icon={Camera}
              title="Todavía no llegan fotos"
              description="Cuando tus invitados escaneen el QR y suban sus fotos, aparecerán aquí."
            />
          ) : (
            <ul className="guest-photos__grid">
              {album.photos.map((photo) => (
                <li key={photo.id}>
                  <button
                    type="button"
                    className="guest-photos__tile"
                    onClick={() => setViewing(photo)}
                    aria-label={`Ver la foto${photo.uploaderName ? ` de ${photo.uploaderName}` : ''}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
                    <img src={`${base}/${photo.id}?tamano=miniatura`} alt="" loading="lazy" decoding="async" />
                    {photo.uploaderName && <span className="guest-photos__by">{photo.uploaderName}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <Modal
        open={viewing !== null}
        onCancel={() => setViewing(null)}
        footer={null}
        width={880}
        centered
        destroyOnHidden
        getContainer={container}
        title={viewing?.uploaderName ? `Foto de ${viewing.uploaderName}` : 'Foto'}
      >
        {viewing && (
          <div className="guest-photos__viewer">
            {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
            <img src={`${base}/${viewing.id}`} alt="" />
            <div className="guest-photos__viewer-bar">
              <span className="guest-photos__text">Llegó el {formatDate(viewing.createdAt)}</span>
              <div className="guest-photos__viewer-actions">
                <Button href={`${base}/${viewing.id}?descargar=1`} icon={<Download size={16} aria-hidden="true" />}>
                  Descargar
                </Button>
                {canEdit && (
                  <Button danger icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => confirmDelete(viewing)}>
                    Quitar
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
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
