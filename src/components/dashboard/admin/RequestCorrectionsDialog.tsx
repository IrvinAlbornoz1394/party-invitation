'use client';

import { useState, useTransition } from 'react';
import { Alert, Button, Input, Modal } from 'antd';
import { MessageCircle, Send } from 'lucide-react';
import {
  requestCorrectionsAction,
  type CorrectionsResult,
} from '@/app/admin/(authenticated)/eventos/enlace/actions';
import { formatDate } from '../format';
import { CopyButton } from '../primitives/CopyButton';

/** El mismo tope que el servidor (`CORRECTION_NOTES_MAX`): el contador no debe engañar. */
const NOTES_MAX = 2000;

/**
 * «Solicitar correcciones»: al revisar lo que envió el cliente, se le escriben observaciones y se
 * le devuelve el formulario.
 *
 * Dos pasos en el mismo modal. Primero las observaciones. Al enviarlas, el servidor reabre el
 * formulario, genera el enlace nuevo (el anterior ya se usó al enviar) y le manda el correo; el
 * modal pasa a la confirmación, con el enlace para copiarlo o mandarlo por WhatsApp con un mensaje
 * que ya dice que se le piden correcciones.
 */
export function RequestCorrectionsDialog({
  open,
  eventId,
  eventTitle,
  clientPhone,
  published,
  onClose,
}: {
  readonly open: boolean;
  readonly eventId: string;
  readonly eventTitle: string;
  readonly clientPhone: string | null;
  /** Si la invitación está publicada: al pedir correcciones vuelve a borrador, y se avisa. */
  readonly published: boolean;
  readonly onClose: () => void;
}) {
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<CorrectionsResult | null>(null);
  const [pending, startTransition] = useTransition();

  const sent = result?.status === 'sent' ? result : null;

  const close = () => {
    onClose();
    /* Se limpia al cerrar: la próxima vez empieza en blanco, no en la confirmación anterior. */
    setNotes('');
    setResult(null);
  };

  const submit = () =>
    startTransition(async () => setResult(await requestCorrectionsAction(eventId, notes)));

  const message = sent
    ? `¡Hola! Revisamos la información de tu invitación «${eventTitle}» y te pedimos unas correcciones antes de publicarla:\n\n${notes.trim()}\n\nEntra aquí para revisarla; ya está lo que habías guardado: ${sent.url}\n\nEl enlace vale hasta el ${formatDate(new Date(sent.expiresAt))}. Cuando termines, pulsa «Enviar». ¡Gracias!`
    : null;

  return (
    <Modal
      open={open}
      onCancel={close}
      title={sent ? 'Correcciones enviadas' : 'Solicitar correcciones al cliente'}
      footer={null}
      width={560}
      destroyOnHidden
    >
      <p className="content-link__event">{eventTitle}</p>

      {sent && message ? (
        <div className="content-link">
          {sent.emailed ? (
            <Alert
              type="success"
              showIcon
              title={`Le enviamos un correo a ${sent.emailTo}`}
              description="Lleva tus observaciones y el enlace para entrar a corregir."
            />
          ) : (
            <Alert
              type="warning"
              showIcon
              title={sent.emailTo ? 'No se pudo enviar el correo' : 'El cliente no tiene correo registrado'}
              description="Las observaciones quedaron guardadas y el formulario ya está abierto. Compártele el enlace por WhatsApp."
            />
          )}

          <p className="content-link__intro">
            Compártele también el enlace por WhatsApp: al entrar ve tus observaciones arriba de su
            formulario, con lo que ya había guardado.
          </p>

          <div className="content-link__url">
            <Input
              readOnly
              size="large"
              value={sent.url}
              aria-label="Enlace para el cliente"
              onFocus={(e) => e.target.select()}
            />
            <CopyButton value={sent.url} label="Copiar" size="large" />
          </div>

          <div className="content-link__actions">
            <a href={whatsappUrl(clientPhone, message)} target="_blank" rel="noreferrer">
              <Button type="primary" icon={<MessageCircle size={15} aria-hidden="true" />}>
                Enviar por WhatsApp
              </Button>
            </a>
            <CopyButton value={message} label="Copiar mensaje completo" />
          </div>

          <div className="content-link__notes">
            <p className="content-link__notes-title">Notas</p>
            <ul className="content-link__facts">
              <li>
                Vigente hasta el <strong>{formatDate(new Date(sent.expiresAt))}</strong>. Si vence,
                «Enlace para el cliente» genera uno nuevo.
              </li>
              <li>Es de un solo uso: deja de servir cuando el cliente vuelva a enviar su información.</li>
              <li>Las observaciones se le quitan al cliente cuando publiques la invitación.</li>
            </ul>
          </div>

          <div>
            <Button onClick={close}>Listo</Button>
          </div>
        </div>
      ) : (
        <div className="content-link">
          <p className="content-link__intro">
            Escribe lo que el cliente tiene que revisar o corregir. Al enviarlo se le abre de nuevo
            su formulario, con lo que ya había guardado, y le mandamos un correo con estas
            observaciones y un enlace nuevo.
          </p>

          <div>
            <label className="dash-form__label" htmlFor="corrections-notes">
              Observaciones
            </label>
            <Input.TextArea
              id="corrections-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={6}
              maxLength={NOTES_MAX}
              showCount
              placeholder={'Ej.: La foto de portada sale borrosa, ¿nos mandas otra?\nRevisa la dirección de la recepción: falta el número.'}
            />
          </div>

          {published && (
            <p className="content-link__warning">
              La invitación está publicada: al pedir correcciones vuelve a borrador y deja de verse
              hasta que la publiques de nuevo.
            </p>
          )}

          {result?.status === 'error' && <Alert type="error" showIcon title={result.message} />}

          <div className="dash-form-actions">
            <Button onClick={close}>Cancelar</Button>
            <Button
              type="primary"
              icon={<Send size={15} aria-hidden="true" />}
              loading={pending}
              disabled={notes.trim().length === 0}
              onClick={submit}
            >
              Enviar al cliente
            </Button>
          </div>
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
