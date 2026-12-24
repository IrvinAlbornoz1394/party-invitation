import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/site';

/**
 * Qué puede recorrer un buscador. Lo público es la portada, las plantillas y el formulario de
 * cotización; el resto son paneles con sesión o enlaces privados. Las invitaciones de cada
 * evento no se listan aquí: ya llevan `noindex` en su propia página, y nombrar su ruta no
 * aporta nada.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/panel', '/acceso', '/llenar', '/api/'],
      },
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
