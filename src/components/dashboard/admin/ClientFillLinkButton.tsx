'use client';

import { useState } from 'react';
import { Button } from 'antd';
import { Link2 } from 'lucide-react';
import { ContentLinkDialog } from './ContentLinkDialog';

/**
 * El enlace para que el cliente llene su información, en la cabecera del editor de contenido.
 *
 * Vivía en el panel de publicar, que solo se ve en el último paso —la vista previa—, y ahí se leía
 * como una acción más de publicación cuando no lo es: sirve para **delegar la captura**, que es lo
 * contrario de cerrarla. En la cabecera está a mano desde cualquier paso, que es cuando de verdad
 * se decide «esto que lo llene el cliente».
 *
 * El botón dice para qué es el enlace y no solo «enlace»: en esta pantalla hay dos —este y el de
 * la invitación publicada— y confundirlos es mandarle al cliente la invitación cuando se le quería
 * pedir sus datos, o al revés.
 */
export function ClientFillLinkButton({
  eventId,
  eventTitle,
  clientPhone = null,
}: {
  readonly eventId: string;
  readonly eventTitle: string;
  readonly clientPhone?: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="dash-client-fill">
      <Button icon={<Link2 size={15} strokeWidth={1.9} aria-hidden="true" />} onClick={() => setOpen(true)}>
        Enlace para el cliente
      </Button>
      <p className="dash-client-fill__hint">Para que el cliente llene su información desde su teléfono.</p>

      <ContentLinkDialog
        event={open ? { id: eventId, title: eventTitle } : null}
        clientPhone={clientPhone}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
