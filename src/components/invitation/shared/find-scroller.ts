/**
 * El contenedor que de verdad se desplaza alrededor de un nodo, o `null` si es la ventana.
 *
 * En la invitación es la ventana; en la vista previa del panel es el marco del teléfono, que se
 * desplaza por su cuenta. Lo comparten `ParallaxScene` y `story.reel`, que miden el avance contra
 * él y no contra `window`.
 */
export function findScroller(node: HTMLElement): HTMLElement | null {
  let current = node.parentElement;
  while (current && current !== document.body) {
    const { overflowY } = getComputedStyle(current);
    if (/(auto|scroll|overlay)/.test(overflowY) && current.scrollHeight > current.clientHeight) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}
