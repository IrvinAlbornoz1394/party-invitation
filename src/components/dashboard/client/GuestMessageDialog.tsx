'use client';

import { useRef, useState, useTransition } from 'react';
import { Alert, Button, Input, Modal } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import { RotateCcw } from 'lucide-react';
import type { ActionState } from '@/app/action-state';
import { saveGuestInviteMessageAction } from '@/app/panel/(event)/eventos/[id]/invitados/actions';
import {
  DEFAULT_GUEST_INVITE_MESSAGE,
  GUEST_MESSAGE_TOKENS,
  MAX_GUEST_INVITE_MESSAGE,
  guestInviteMessage,
} from '@/domain/guests/guest-group';

/**
 * El mensaje con el que se manda cada invitación por WhatsApp.
 *
 * Arranca con el sugerido (en primera persona, ver `DEFAULT_GUEST_INVITE_MESSAGE`) o con el que ya
 * se guardó. Debajo se ve **cómo le llegaría** a una familia de ejemplo, con un enlace de ejemplo,
 * en una burbuja de chat: es la forma de notar que falta un saludo o que el enlace quedó en medio
 * de una frase sin tener que mandárselo a nadie para probar.
 */
export function GuestMessageDialog({
  open,
  eventId,
  saved,
  celebrant,
  exampleUrl,
  onClose,
  onResult,
}: {
  readonly open: boolean;
  readonly eventId: string;
  /** El guardado para el evento. `null`: el sugerido. */
  readonly saved: string | null;
  readonly celebrant: string;
  /** Un enlace con la forma de los de verdad, para la vista previa. */
  readonly exampleUrl: string;
  readonly onClose: () => void;
  readonly onResult: (state: ActionState) => void;
}) {
  const [text, setText] = useState(saved ?? DEFAULT_GUEST_INVITE_MESSAGE);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const area = useRef<TextAreaRef>(null);

  const preview = guestInviteMessage(text.trim() || null, {
    family: 'Familia Robles',
    celebrant,
    url: exampleUrl,
  });

  /* Pone la marca donde está el cursor, no al final: así se arma la frase en orden. */
  const insert = (token: string) => {
    const element = area.current?.resizableTextArea?.textArea;
    const start = element?.selectionStart ?? text.length;
    const end = element?.selectionEnd ?? text.length;
    const next = `${text.slice(0, start)}${token}${text.slice(end)}`;

    setText(next);
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const save = () =>
    startTransition(async () => {
      const result = await saveGuestInviteMessageAction(eventId, text);

      if (result.status === 'error') {
        setError(result.message);
        return;
      }
      onResult(result);
      onClose();
    });

  return (
    <Modal
      title="Mensaje de invitación"
      open={open}
      onCancel={onClose}
      destroyOnHidden
      width={560}
      /* Dentro de la raíz del panel: ahí cuelgan las `--dash-*` de la vista previa. */
      getContainer={() => document.querySelector<HTMLElement>('.dash') ?? document.body}
      footer={[
        <Button key="cancel" onClick={onClose}>
          Cancelar
        </Button>,
        <Button key="save" type="primary" loading={isPending} onClick={save}>
          Guardar mensaje
        </Button>,
      ]}
    >
      <p className="dash-form__intro">
        Es lo que le llega a cada familia al tocar «Enviar por WhatsApp». Las marcas entre llaves se cambian por
        los datos de cada una.
      </p>

      {error && <Alert type="error" showIcon message={error} className="dash-form__alert" />}

      <div className="guest-message__tokens" aria-label="Insertar en el mensaje">
        {GUEST_MESSAGE_TOKENS.map(({ token, label }) => (
          <button key={token} type="button" className="guest-message__token" onClick={() => insert(token)}>
            <code>{token}</code>
            <span>{label}</span>
          </button>
        ))}
      </div>

      <Input.TextArea
        ref={area}
        id="guest-message"
        aria-label="Mensaje"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
        autoSize={{ minRows: 5, maxRows: 10 }}
        maxLength={MAX_GUEST_INVITE_MESSAGE}
        showCount
      />

      <div className="guest-message__tools">
        <Button
          type="link"
          size="small"
          icon={<RotateCcw size={14} aria-hidden="true" />}
          disabled={text === DEFAULT_GUEST_INVITE_MESSAGE}
          onClick={() => setText(DEFAULT_GUEST_INVITE_MESSAGE)}
        >
          Usar el mensaje sugerido
        </Button>
        {!text.includes('{enlace}') && (
          <span className="guest-message__warn">Sin {'{enlace}'}: lo pondremos al final.</span>
        )}
      </div>

      <div className="guest-message__preview">
        <span className="guest-message__preview-label">Así le llegaría a «Familia Robles»</span>
        <div className="guest-message__chat">
          <p className="guest-message__bubble">{preview}</p>
        </div>
      </div>
    </Modal>
  );
}
