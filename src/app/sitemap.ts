import type { MetadataRoute } from 'next';
import { DEMO_TEMPLATES } from '@/components/invitation/demo/templates';
import { absoluteUrl } from '@/lib/site';

/** Las páginas que queremos que un buscador encuentre: portada, cotización y cada plantilla. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: absoluteUrl('/'), changeFrequency: 'weekly', priority: 1 },
    { url: absoluteUrl('/cotizar'), changeFrequency: 'monthly', priority: 0.8 },
    ...DEMO_TEMPLATES.map((template) => ({
      url: absoluteUrl(`/plantillas/${template.key}`),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ];
}
