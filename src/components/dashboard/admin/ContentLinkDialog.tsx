'use client';

import { useEffect, useState, useTransition } from 'react';
import { Alert, Button, Input, Modal, Skeleton } from 'antd';
import { MessageCircle, RefreshCw, Share2, Unlock } from 'lucide-react';
import {
  generateContentLinkAction,
  reopenAndShareAction,
  shareContentLinkAction,
  type ContentLinkView,
} from '@/app/admin/(authenticated)/eventos/enlace/actions';
import { formatDate } from '../format';
import { CopyButton } from '../primitives/CopyButton';

/**
 * El enlace para que el cliente llene su información: un modal solo para eso, con el enlace,
 * el botón de copiar, las indicaciones y las notas.
 *
 * El admin no decide qué enlace mandar. Al abrir, el servidor devuelve el que toca
 * (`shareContentLinkAction`): el vigente mientras dure —tres días— o uno nuevo si ya venció.
 *
 * Si el cliente ya envió su información, o la invitación está publicada, el formulario está
 * cerrado y su enlace ya se usó. Entonces el modal lo dice y ofrece habilitar la edición, que
 * emite un enlace nuevo en el mismo paso (es lo que se hace cuando pide correcciones).
 *
 * «Generar uno nuevo» invalida el anterior: para cuando se mandó a quien no era.
 */
export function ContentLinkDialog({
  event,
  clientPhone,
  onClose,
}: {
  /** El evento cuyo enlace se enseña; `null` cierra el modal. */
  readonly event: { readonly id: string; readonly title: string } | null;
  /** Para abrir directamente su chat. Sin teléfono, WhatsApp pide elegir el contacto. */
  readonly clientPhone?: string | null;
  readonly onClose: () => void;
}) {
  const [view, setView] = useState<ContentLinkView | null>(null);
  const [pending, startTransition] = useTransition();
  /* El sistema de compartir del teléfono (o del navegador que lo tenga). Se mira tras montar
     para que el servidor y el navegador pinten lo mismo. */
  const [canShare, setCanShare] = useState(false);

  useEffect(() => setCanShare(typeof navigator !== 'undefined' && 'share' in navigator), []);

  /* Por id y no por objeto: quien abre puede pasar un objeto nuevo en cada render. */
  const eventId = event?.id ?? null;

  useEffect(() => {
    if (!eventId) return;

    setView(null);
    startTransition(async () => setView(await shareContentLinkAction(eventId)));
  }, [eventId]);

  const run = (action: (id: string) => Promise<ContentLinkView>) => {
    if (!eventId) return;
    startTransition(async () => setView(await action(eventId)));
  };

  const message =
    view?.status === 'active'
      ? `¡Hola! Aquí puedes llenar los datos de tu invitación «${event?.title ?? ''}»: ${view.url}\n\nEl enlace vale tres días. Puedes guardar y volver cuando quieras; cuando termines, pulsa «Enviar».`
      : null;

  const whatsappHref = message ? whatsappUrl(clientPhone ?? null, message) : null;

  /* Cancelar la hoja de compartir rechaza la promesa: no es un error que haya que enseñar. */
  const share = () => {
    if (message) navigator.share({ text: message }).catch(() => undefined);
  };

  return (
    <Modal
      open={event !== null}
      onCancel={onClose}
      title="Enlace para que el cliente llene su información"
      footer={null}
      destroyOnHidden
    >
      {event && <p className="content-link__event">{event.title}</p>}

      {view === null && <Skeleton active paragraph={{ rows: 3 }} title={false} />}

      {view?.status === 'error' && <Alert type="error" showIcon title={view.message} />}

      {/* Solo pasa si falla la emisión justo después de comprobar que no había vigente. */}
      {view?.status === 'none' && (
        <Button type="primary" size="large" loading={pending} onClick={() => run(generateContentLinkAction)}>
          Generar enlace
        </Button>
      )}

      {view?.status === 'locked' && (
        <div className="content-link">
          <Alert
            type="info"
            showIcon
            title={
              view.reason === 'submitted'
                ? 'El cliente ya envió su información'
                : 'La invitación ya está publicada'
            }
            description={
              view.reason === 'submitted'
                ? 'Su enlace ya se usó y el formulario está cerrado. Si quiere hacer correcciones, habilítale la edición: se genera un enlace nuevo para compartirle.'
                : 'El formulario del cliente está cerrado. Si quiere hacer cambios, habilítale la edición: se genera un enlace nuevo para compartirle.'
            }
          />

          {view.changeRequestedAt && (
            <div className="content-link__request">
              <strong>Pidió cambios el {formatDate(new Date(view.changeRequestedAt))}.</strong>
              {view.changeRequestNote && <p>«{view.changeRequestNote}»</p>}
            </div>
          )}

          {view.reason === 'published' && (
            <p className="content-link__warning">
              Al habilitar la edición la invitación vuelve a borrador y deja de verse hasta que la
              publiques de nuevo.
            </p>
          )}

          <div>
            <Button
              type="primary"
              size="large"
              icon={<Unlock size={15} aria-hidden="true" />}
              loading={pending}
              onClick={() => run(reopenAndShareAction)}
            >
              Habilitar edición y generar enlace
            </Button>
          </div>
        </div>
      )}

      {view?.status === 'active' && (
        <div className="content-link">
          <p className="content-link__intro">
            Mándale este enlace al cliente. Entra sin código, llena los datos de su invitación y
            puede guardar y volver las veces que quiera hasta enviarla.
          </p>

          <div className="content-link__url">
            <Input
              readOnly
              size="large"
              value={view.url}
              aria-label="Enlace para el cliente"
              onFocus={(e) => e.target.select()}
            />
            <CopyButton value={view.url} label="Copiar" size="large" />
          </div>

          <div className="content-link__actions">
            {whatsappHref && (
              <a href={whatsappHref} target="_blank" rel="noreferrer">
                <Button icon={<MessageCircle size={15} aria-hidden="true" />}>Abrir en WhatsApp</Button>
              </a>
            )}
            {canShare && (
              <Button icon={<Share2 size={15} aria-hidden="true" />} onClick={share}>
                Compartir
              </Button>
            )}
          </div>

          <div className="content-link__notes">
            <p className="content-link__notes-title">Notas</p>
            <ul className="content-link__facts">
              <li>
                Vigente hasta el <strong>{formatDate(new Date(view.expiresAt))}</strong>. Mientras
                dure, aquí siempre aparece este mismo; si vence sin que el cliente termine, al volver
                a abrir este modal se genera uno nuevo.
              </li>
              <li>
                {view.openedAt
                  ? `El cliente ya entró (${formatDate(new Date(view.openedAt))}).`
                  : 'El cliente todavía no lo abre.'}
              </li>
              <li>
                Es de un solo uso: cuando el cliente envía su información deja de servir. Si después
                pide correcciones, habilítale la edición desde aquí.
              </li>
              <li>Solo sirve para este evento. No lo compartas en grupos: quien lo abra puede editar.</li>
            </ul>
          </div>

          <Button
            type="link"
            size="small"
            icon={<RefreshCw size={13} aria-hidden="true" />}
            loading={pending}
            onClick={() => run(generateContentLinkAction)}
            style={{ paddingInline: 0, justifySelf: 'start' }}
          >
            Generar uno nuevo (el anterior deja de servir)
          </Button>
        </div>
      )}
    </Modal>
  );
}

/** `wa.me` con el mensaje escrito; con teléfono abre su chat, sin él deja elegir a quién. */
function whatsappUrl(phone: string | null, message: string): string {
  const digits = phone?.replace(/\D/g, '') ?? '';
  const number = digits.length === 10 ? `52${digits}` : digits;

  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
