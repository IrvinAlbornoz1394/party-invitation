"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "antd";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import type { BlockVariantChoices } from "@/domain/events/block-variants";

/**
 * La vista previa de la invitación en el teléfono: una ventana que ocupa casi toda la pantalla.
 *
 * «Casi» a propósito. Deja un margen de 10 px con el velo oscuro detrás y las esquinas
 * redondeadas, para que se lea como algo **encima** del formulario y no como otra página: abrir
 * la vista previa en una pestaña nueva sacaba al cliente del enlace y no siempre sabía volver.
 *
 * Se cierra con el botón «Cerrar» de la cabecera —una pastilla con texto, no solo una ✕ que en un
 * teléfono se pierde—, con la tecla Escape o tocando el velo.
 *
 * ## El carrusel de diseños
 *
 * Si la sección tiene varios diseños a su alcance, abajo hay una barra para pasar de uno a otro
 * con las flechas o deslizando el dedo, sin un desplegable que tape lo que se está mirando. Pasar
 * de diseño **no guarda**: el marco pide `?variante=` y la ruta pinta ese diseño solo ahí. Lo
 * que se queda es lo que se elige con «Aplicar este diseño».
 */
export function PreviewModal({
  open,
  onClose,
  title,
  src,
  frameKey,
  variants,
  applied,
  onApply,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Qué se está viendo: «Portada», «Galería», «Tu invitación». */
  readonly title: string;
  readonly src: string;
  /** Cambia cuando hay que recargar el marco (tras un guardado). */
  readonly frameKey: string;
  /** Los diseños de la sección, si se pueden cambiar. Sin ellos no hay carrusel. */
  readonly variants?: BlockVariantChoices;
  /** El diseño elegido ahora para la sección. */
  readonly applied?: string;
  readonly onApply?: (variantKey: string) => void;
}) {
  const options = variants?.options ?? [];
  const appliedIndex = Math.max(
    0,
    options.findIndex((option) => option.key === applied),
  );
  const [index, setIndex] = useState(appliedIndex);

  /* Cada vez que se abre (o cambia de sección) empieza en el diseño que ya tiene. */
  useEffect(() => {
    if (open) setIndex(appliedIndex);
    // Solo al abrir o al cambiar de sección: no al aplicar, que ya deja el índice donde está.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, variants?.blockKey]);

  const browsing = options[index];
  const hasCarousel =
    options.length > 1 && browsing !== undefined && onApply !== undefined;
  const frameSrc = hasCarousel
    ? `${src}${src.includes("?") ? "&" : "?"}variante=${browsing.key}`
    : src;
  const isApplied = browsing?.key === applied;

  const step = (delta: number) =>
    setIndex((current) => (current + delta + options.length) % options.length);

  /* Deslizar el dedo sobre la barra: más de 40 px en horizontal cambia de diseño. */
  const touchStart = useRef<number | null>(null);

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
      getContainer={() =>
        document.querySelector<HTMLElement>(".dash") ?? document.body
      }
      title={null}
    >
      <div className="preview-modal__head">
        <div className="preview-modal__title">
          <span className="preview-modal__eyebrow">Vista previa</span>
          <span className="preview-modal__name">{title}</span>
        </div>
        <button
          type="button"
          className="preview-modal__close"
          onClick={onClose}
          autoFocus
        >
          <X size={16} strokeWidth={2.2} aria-hidden="true" />
          Cerrar
        </button>
      </div>

      <iframe
        key={`${frameKey}-${hasCarousel ? browsing.key : ""}`}
        className="preview-modal__frame"
        src={frameSrc}
        title={`Vista previa: ${title}`}
      />

      {hasCarousel && (
        <div
          className="variant-carousel"
          onTouchStart={(event) => {
            touchStart.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const start = touchStart.current;
            const end = event.changedTouches[0]?.clientX;

            touchStart.current = null;
            if (
              start === null ||
              end === undefined ||
              Math.abs(end - start) < 40
            )
              return;
            step(end < start ? 1 : -1);
          }}
        >
          <div className="variant-carousel__row">
            <button
              type="button"
              className="variant-carousel__arrow"
              aria-label="Diseño anterior"
              onClick={() => step(-1)}
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>

            <div className="variant-carousel__info" aria-live="polite">
              <span className="variant-carousel__count">
                Diseño {index + 1} de {options.length}
                {isApplied && (
                  <span className="variant-carousel__badge">Actual</span>
                )}
              </span>
              <span className="variant-carousel__name">{browsing.name}</span>
              {browsing.description && (
                <span className="variant-carousel__desc">
                  {browsing.description}
                </span>
              )}
            </div>

            <button
              type="button"
              className="variant-carousel__arrow"
              aria-label="Diseño siguiente"
              onClick={() => step(1)}
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>

          {/* Con muchos diseños los puntos serían ruido: basta «Diseño 4 de 22». */}
          {options.length <= 12 && (
            <div className="variant-carousel__dots" aria-hidden="true">
              {options.map((option, dot) => (
                <span
                  key={option.key}
                  className="variant-carousel__dot"
                  data-current={dot === index ? "" : undefined}
                  data-applied={option.key === applied ? "" : undefined}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            className="variant-carousel__apply"
            disabled={isApplied}
            onClick={() => onApply(browsing.key)}
          >
            {isApplied ? (
              <>
                <Check size={16} strokeWidth={2.4} aria-hidden="true" />
                Este es el diseño de tu sección
              </>
            ) : (
              "Aplicar este diseño"
            )}
          </button>
        </div>
      )}
    </Modal>
  );
}
