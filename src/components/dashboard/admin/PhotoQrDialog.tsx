'use client';

import { useEffect, useState, useTransition } from 'react';
import { Alert, Button, Modal, Spin } from 'antd';
import QRCode from 'qrcode';
import { Download, ImageDown, RefreshCw } from 'lucide-react';
import { photoQrAction, type PhotoQrView } from '@/app/admin/(authenticated)/eventos/fotos/actions';
import { plainQrCode, printableQrCard } from '@/components/photos/qr-card';
import { PHOTOS_PER_DEVICE } from '@/domain/photos/guest-photo';
import { formatLongDate } from '../format';
import { CopyButton } from '../primitives/CopyButton';
import { OpenButton } from '../primitives/OpenButton';
import '../client/guest-photos.css';

/**
 * El QR de las mesas para que los invitados suban sus fotos, desde el admin.
 *
 * Al abrir pide el código vigente —o crea el primero—, así que el admin no tiene que decidir nada
 * para descargarlo: es lo que se hace cuando el equipo imprime las tarjetas por el cliente.
 * «Generar uno nuevo» se pregunta, porque deja sin efecto el que ya esté impreso.
 */
export function PhotoQrDialog({
  event,
  onClose,
}: {
  readonly event: { readonly id: string; readonly title: string } | null;
  readonly onClose: () => void;
}) {
  const [view, setView] = useState<PhotoQrView | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [modal, modalHolder] = Modal.useModal();
  const eventId = event?.id ?? null;

  useEffect(() => {
    if (eventId === null) return;

    let alive = true;
    setView(null);
    setImage(null);
    startTransition(async () => {
      const result = await photoQrAction(eventId, 'ensure');
      if (alive) setView(result);
    });

    return () => {
      alive = false;
    };
  }, [eventId]);

  const url = view?.status === 'ok' ? view.url : null;

  useEffect(() => {
    if (url === null) return;

    let alive = true;
    void QRCode.toDataURL(url, { width: 480, margin: 1, errorCorrectionLevel: 'M' }).then((data) => {
      if (alive) setImage(data);
    });

    return () => {
      alive = false;
    };
  }, [url]);

  const renew = () =>
    void modal.confirm({
      title: '¿Generar un QR nuevo?',
      content: 'El QR actual dejará de funcionar. Si ya está impreso, habrá que imprimir el nuevo.',
      okText: 'Generar nuevo',
      cancelText: 'Cancelar',
      onOk: () => {
        if (eventId === null) return;
        startTransition(async () => setView(await photoQrAction(eventId, 'renew')));
      },
    });

  const download = async (kind: 'card' | 'code') => {
    if (view?.status !== 'ok') return;

    setDownloading(true);
    try {
      const blob =
        kind === 'card'
          ? await printableQrCard({
              url: view.url,
              celebrantName: view.celebrantName,
              title: view.title,
              perDevice: PHOTOS_PER_DEVICE,
            })
          : await plainQrCode(view.url);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = kind === 'card' ? `qr-fotos-${view.slug}-tarjeta.png` : `qr-fotos-${view.slug}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      open={event !== null}
      onCancel={onClose}
      footer={null}
      width={640}
      centered
      destroyOnHidden
      title={event ? `QR para fotos · ${event.title}` : 'QR para fotos'}
    >
      {modalHolder}

      {view === null ? (
        <div className="admin-photo-qr__loading">
          <Spin />
        </div>
      ) : view.status === 'error' ? (
        <Alert type="warning" showIcon title={view.message} />
      ) : (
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
            <p className="guest-photos__text">
              Para las mesas: quien lo escanee abre una página solo para subir fotos (hasta {PHOTOS_PER_DEVICE} por
              teléfono). Es el mismo QR que el cliente ve en su panel; las fotos le llegan a él para revisarlas.
            </p>

            {view.uploadsClosed ? (
              <Alert
                className="guest-photos__window"
                type="warning"
                showIcon
                title="La página de fotos ya cerró"
                description="Pasó la semana después del evento: ya no recibe fotos."
              />
            ) : (
              view.closesOn && (
                <p className="guest-photos__text">
                  Recibe fotos hasta el <strong>{longDay(view.closesOn)}</strong>.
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
                value={view.url}
                readOnly
                dir="ltr"
                aria-label="Dirección de la página de fotos"
                onFocus={(focusEvent) => focusEvent.currentTarget.select()}
              />
              <CopyButton value={view.url} iconOnly describedAs="Copiar la dirección de la página de fotos" />
              <OpenButton url={view.url} iconOnly describedAs="Abrir la página de fotos" />
            </div>

            <Button
              type="link"
              className="admin-photo-qr__renew"
              loading={isPending}
              icon={<RefreshCw size={14} aria-hidden="true" />}
              onClick={renew}
            >
              Generar uno nuevo
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function longDay(isoDate: string): string {
  return formatLongDate(new Date(`${isoDate}T12:00:00Z`), 'UTC');
}
