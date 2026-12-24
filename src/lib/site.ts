/**
 * La dirección pública del sitio y su nombre, para todo lo que necesita una URL absoluta:
 * Open Graph, la URL canónica, `robots.txt`, el mapa del sitio y los datos estructurados.
 *
 * Sale de `NEXT_PUBLIC_SITE_URL`. El día que el dominio definitivo esté listo basta con poner
 * esa variable en Vercel: nada de lo que se le enseña a los buscadores lleva el dominio escrito.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ??
  // En Vercel, si falta la variable, el dominio de producción que Vercel expone por su cuenta.
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'http://localhost:3001')
).replace(/\/+$/, '');

export const SITE_NAME = 'MiEvento';

/** Una ruta del sitio como URL absoluta. */
export function absoluteUrl(path = '/'): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * Serializa datos estructurados para un `<script type="application/ld+json">`. Se escapa `<`
 * para que un texto con `</script>` no pueda cerrar la etiqueta.
 */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
