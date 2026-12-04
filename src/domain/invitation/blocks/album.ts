import { z } from 'zod';
import { line } from './shared';

/**
 * El contenido del bloque **álbum de los invitados**: el anuncio de que esa noche habrá un QR en
 * cada mesa para subir fotos, y de que con todas se hará un álbum.
 *
 * Solo existe en los planes con `album_colaborativo` (`blocks.feature_key`), y quien arma la
 * invitación lo puede apagar como cualquier sección. Sus controles van en el último paso del
 * editor, la vista previa, y no en un paso propio: es un aviso, no un dato que haya que llenar.
 *
 * ## No lleva el enlace para subir
 *
 * La página de fotos va aparte de la invitación (decisión del 2026-12-03): el QR se descubre esa
 * noche, en la mesa. El bloque solo lo anuncia para que el invitado llegue con ganas de tomar
 * fotos para el álbum.
 *
 * ## Cambia con el tiempo
 *
 * `phase` la pone el evento (ver `projectFromEvent`), nunca el editor:
 *
 * - `before`: hasta que termina el día del evento. El anuncio.
 * - `after`: ya pasó la fiesta. Gracias por las fotos, y cuándo se abre el álbum si se sabe.
 * - `ready`: el álbum compartido ya se ve **y** el anfitrión decidió enseñar su enlace aquí
 *   (`showAlbumLink`, apagado de inicio). Entonces el bloque lleva el botón al álbum.
 *
 * El enlace del álbum (`albumUrl`) solo sale del servidor en `ready`: con el interruptor apagado
 * no viaja ni en el HTML, porque el álbum es otro permiso y lo comparte el anfitrión.
 */

export const ALBUM_PHASES = ['before', 'after', 'ready'] as const;

export type AlbumPhase = (typeof ALBUM_PHASES)[number];

export const albumContentSchema = z.object({
  eyebrow: line(60).nullable().default(null),
  title: line(120),
  message: line(600).nullable().default(null),
  /** Si, cuando se abra, la invitación enseña el botón al álbum. Lo decide el anfitrión. */
  showAlbumLink: z.boolean().default(false),
  phase: z.enum(ALBUM_PHASES).default('before'),
  /** El álbum compartido (`/<slug>/album/<código>`). Solo en `ready`. */
  albumUrl: z.string().trim().min(1).max(300).nullable().default(null),
  /** «jueves 17 de diciembre»: cuándo se abre el álbum, para decirlo en `after`. */
  opensOnLabel: line(80).nullable().default(null),
});

export type AlbumContent = z.output<typeof albumContentSchema>;

export type AlbumContentInput = z.input<typeof albumContentSchema>;
