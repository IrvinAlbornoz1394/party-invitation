/** Las fotos de los invitados se sirven por el panel (son privadas): la grande o la miniatura. */
export function photoUrl(eventId: string, photoId: string, size: 'full' | 'thumb'): string {
  const base = `/panel/eventos/${eventId}/fotos/${photoId}`;
  return size === 'thumb' ? `${base}?tamano=miniatura` : base;
}
