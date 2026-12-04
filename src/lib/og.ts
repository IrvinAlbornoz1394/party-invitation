/**
 * La imagen de vista previa de MiEvento: la que WhatsApp, Facebook o iMessage enseñan al pegar
 * un enlace del sitio. 1200×630 es la medida que todos muestran en grande; el logo va apilado y
 * centrado para que siga entero cuando WhatsApp la recorta en cuadrado para la miniatura.
 *
 * Se regenera con sharp a partir de `public/brand/isologo.png` y `public/brand/logo.png`.
 */
export const BRAND_OG_IMAGE = {
  url: '/brand/og-mievento.png',
  width: 1200,
  height: 630,
  alt: 'MiEvento · Invitaciones digitales',
} as const;
