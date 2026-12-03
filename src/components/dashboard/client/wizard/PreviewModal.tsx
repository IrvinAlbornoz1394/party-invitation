'use client';

import { Modal } from 'antd';
import { X } from 'lucide-react';

/**
 * La vista previa de la invitación en el teléfono: una ventana que ocupa casi toda la pantalla.
 *
 * «Casi» a propósito. Deja un margen de 10 px con el velo oscuro detrás y las esquinas
 * redondeadas, para que se lea como algo **encima** del formulario y no como otra página: abrir
 * la vista previa en una pestaña nueva sacaba al cliente del enlace y no siempre sabía volver.
 *
 * Se cierra con el botón «Cerrar» de la cabecera —una pastilla con texto, no solo una ✕ que en un
 * teléfono se pierde—, con la tecla Escape o tocando el velo.
 */
export function PreviewModal({
  open,
  onClose,
  title,
  src,
  frameKey,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Qué se está viendo: «Portada», «Galería», «Tu invitación». */
  readonly title: string;
  readonly src: string;
  /** Cambia cuando hay que recargar el marco (tras un guardado). */
  readonly frameKey: string;
}) {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      closable={false}
      destroyOnHidden
      width="100%"
      rootClassName="preview-modal"
      /* Dentro de la raíz del panel: ahí cuelgan las `--dash-*`. */
      getContainer={() => document.querySelector<HTMLElement>('.dash') ?? document.body}
      title={null}
    >
      <div className="preview-modal__head">
        <div className="preview-modal__title">
          <span className="preview-modal__eyebrow">Vista previa</span>
          <span className="preview-modal__name">{title}</span>
        </div>
        <button type="button" className="preview-modal__close" onClick={onClose} autoFocus>
          <X size={16} strokeWidth={2.2} aria-hidden="true" />
          Cerrar
        </button>
      </div>
      <iframe key={frameKey} className="preview-modal__frame" src={src} title={`Vista previa: ${title}`} />
    </Modal>
  );
}
