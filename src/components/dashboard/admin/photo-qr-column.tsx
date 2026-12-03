import { Button, Tooltip } from 'antd';
import type { TableColumnType } from 'antd';
import { QrCode } from 'lucide-react';
import type { EventSummary } from '@/domain/events/event-repository';

/**
 * El QR de fotos de invitados, al final de la fila. Solo en los publicados: antes no hay
 * invitación cerrada y el QR no tendría sentido imprimirse. Ver `PhotoQrDialog`.
 */
export function photoQrColumn(onOpen: (event: EventSummary) => void): TableColumnType<EventSummary> {
  return {
    title: '',
    key: 'photo-qr',
    width: 56,
    align: 'right',
    render: (_value, event) =>
      event.status !== 'published' ? null : (
        <Tooltip title="QR para fotos de invitados">
          <Button
            type="text"
            icon={<QrCode size={15} strokeWidth={1.9} aria-hidden="true" />}
            aria-label={`QR para fotos de ${event.title}`}
            onClick={(clickEvent) => {
              clickEvent.stopPropagation();
              onOpen(event);
            }}
            onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
          />
        </Tooltip>
      ),
  };
}
