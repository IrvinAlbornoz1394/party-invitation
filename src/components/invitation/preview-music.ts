/**
 * La música de la vista previa, manejada desde el editor.
 *
 * En el editor, la invitación vive dentro de un `<iframe>` que se recarga al guardar. Si tocara
 * su canción sola —como hace con un invitado—, cada guardado la volvería a empezar, y sumada a un
 * reproductor en el formulario sonarían dos. Así que dentro del marco la música **no arranca
 * sola**: espera órdenes del editor por `postMessage`, y le cuenta si está sonando.
 *
 * - Editor → marco: `{ play?, volume? }`. El volumen se aplica al momento, sin recargar nada.
 * - Marco → editor: `ready` al montar (para que el editor le mande lo que tenga) y `state` cada vez
 *   que la canción empieza o se para, también desde el botón flotante de la propia invitación.
 *
 * Los dos lados son del mismo origen; aun así se comprueba `origin` y una marca propia, para no
 * reaccionar a mensajes de extensiones o de otras páginas.
 */

const TAG = 'mievento-preview-music';

export type ToPreview = { readonly tag: typeof TAG; readonly play?: boolean; readonly volume?: number };

export type FromPreview =
  | { readonly tag: typeof TAG; readonly kind: 'ready' }
  | { readonly tag: typeof TAG; readonly kind: 'state'; readonly playing: boolean };

/** Si esta invitación se está pintando dentro del editor. Solo en el navegador. */
export function insideEditor(): boolean {
  return typeof window !== 'undefined' && window.parent !== window;
}

export function readToPreview(event: MessageEvent): ToPreview | null {
  if (event.origin !== window.location.origin) return null;

  const data = event.data as Partial<ToPreview> | null;

  return data?.tag === TAG ? (data as ToPreview) : null;
}

export function readFromPreview(event: MessageEvent): FromPreview | null {
  if (event.origin !== window.location.origin) return null;

  const data = event.data as Partial<FromPreview> | null;

  return data?.tag === TAG && (data.kind === 'ready' || data.kind === 'state') ? (data as FromPreview) : null;
}

/** Del marco al editor. */
export function tellEditor(message: { kind: 'ready' } | { kind: 'state'; playing: boolean }): void {
  window.parent.postMessage({ tag: TAG, ...message }, window.location.origin);
}

/** Del editor a los marcos de vista previa de la página. */
export function tellPreview(message: { play?: boolean; volume?: number }): void {
  for (const frame of document.querySelectorAll<HTMLIFrameElement>('iframe.content-editor__frame')) {
    frame.contentWindow?.postMessage({ tag: TAG, ...message }, window.location.origin);
  }
}
