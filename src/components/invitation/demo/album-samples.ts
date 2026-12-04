import { albumContentSchema, type AlbumContent } from '@/domain/invitation/blocks/album';
import type { DemoSample } from './sample';

/**
 * Ejemplos del álbum de los invitados: el anuncio antes de la fiesta (boda y XV) y el álbum ya
 * abierto, para ver cómo cambia la sección después.
 */
export const ALBUM_SAMPLES: readonly DemoSample<AlbumContent>[] = [
  {
    key: 'boda',
    name: 'Boda',
    content: albumContentSchema.parse({
      eyebrow: 'Tus fotos, nuestro álbum',
      title: 'Tú también eres parte de esta historia',
      message:
        'Esa noche encontrarás un código en tu mesa: escanéalo y comparte tus fotos favoritas. Días después, todas juntas se convertirán en nuestro álbum.',
    }),
  },
  {
    key: 'quince',
    name: 'XV Años',
    content: albumContentSchema.parse({
      eyebrow: 'Tus fotos, mi álbum',
      title: 'Quiero ver mi noche con tus ojos',
      message:
        'Esa noche encontrarás un código en tu mesa: escanéalo y comparte tus fotos favoritas. Días después, todas juntas se convertirán en el álbum de mis XV.',
    }),
  },
  {
    key: 'listo',
    name: 'Álbum abierto',
    content: albumContentSchema.parse({
      eyebrow: 'Tus fotos, nuestro álbum',
      title: 'Tú también eres parte de esta historia',
      showAlbumLink: true,
      phase: 'ready',
      albumUrl: '#',
    }),
  },
];
