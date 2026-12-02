import { z } from 'zod';
import { blockImageSchema, isoInstant, line } from './shared';

/**
 * El contenido del bloque **portada**, y con él el contrato que toda variante cumple.
 *
 * `docs/PROJECT.md` lo pide en una línea —«todas las variantes deberán implementar la misma
 * interfaz»— y este archivo es donde eso deja de ser una intención. Una variante no recibe lo
 * que le convenga a su diseño: recibe esto, entero, y decide cómo pintarlo. Por eso cambiar
 * `hero.classic` por `hero.split` en un evento no toca ningún dato ni ninguna otra parte del
 * sistema.
 *
 * ## Por qué vive en el dominio y no junto a los componentes
 *
 * Porque es la forma de `event_blocks.config` —la columna jsonb donde el panel guarda lo que
 * el admin escribe—, y esa forma tiene que existir antes y por encima de cualquier
 * componente. El esquema es a la vez el contrato de render y el validador de escritura: si
 * alguien guarda una portada sin fecha, falla al guardarla, no al renderizarla en el móvil de
 * un invitado.
 *
 * ## Por qué campos partidos y no un bloque de texto
 *
 * `celebrantName` y `celebrantLastName` van separados, igual que en la tabla `events`, porque
 * cada variante los compone distinto: la clásica los apila, la partida pone el apellido en
 * versalitas debajo y una futura variante podría querer solo el nombre. Unirlos aquí obligaría
 * a que todas eligieran la misma composición — que es justo lo que una variante debe poder
 * decidir.
 *
 * ## Qué NO está aquí
 *
 * Colores, tipografías y espaciados. Eso lo pone el tema, y un tema nunca viaja dentro del
 * contenido: si `heroContentSchema` tuviera un campo `color`, cambiar de tema dejaría de
 * cambiar el aspecto del evento y habría que editar cada bloque a mano.
 */

/** Un color de la foto, en `#rrggbb` minúsculas. */
const photoColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-f]{6}$/i)
  .transform((value) => value.toLowerCase());

export const heroContentSchema = z.object({
  /** El rótulo pequeño de arriba: «Mis XV años», «Nuestra boda». */
  eventTypeLabel: line(60).nullable().default(null),
  /** La frase de invitación previa al nombre: «Con la bendición de Dios te invitamos a…». */
  intro: line(240).nullable().default(null),
  celebrantName: line(80),
  celebrantLastName: line(80).nullable().default(null),
  tagline: z.string().trim().max(400).nullable().default(null),
  /**
   * La fecha **tal como se lee** («Sábado 17 de octubre, 2026»), aparte del instante.
   *
   * No se deriva de `startsAt` formateando en el servidor porque las dos cosas no siempre
   * coinciden: hay invitaciones que muestran «Octubre 2026» o «El día de nuestra boda» y aun
   * así necesitan el instante exacto para la cuenta regresiva. Derivarla obligaría a meter un
   * catálogo de formatos en el bloque para cubrir casos que se resuelven escribiéndola.
   */
  dateLabel: line(80),
  city: line(80).nullable().default(null),
  /** El instante del evento, en ISO con zona. Alimenta la cuenta regresiva. */
  startsAt: isoInstant,
  image: blockImageSchema.nullable().default(null),
  /** Si la portada muestra la cuenta regresiva. Es contenido, no diseño: el organizador decide. */
  showCountdown: z.boolean().default(true),
  /**
   * Si la portada pone sus efectos encima de la foto: el velo o el degradado que garantiza que el
   * texto se lea. Hay fotos que ya traen su propio difuminado o fondo, y con el velo encima se
   * ensucian; por eso lo decide quien arma la invitación. Solo cuenta en las variantes que tienen
   * efectos (`HERO_PHOTO_EFFECT_VARIANTS`); las demás no pintan nada encima de la foto.
   */
  photoEffects: z.boolean().default(true),
  /**
   * El color del velo, en `#rrggbb`. `null` es el del tema (`--inv-color-overlay`).
   *
   * Contradice a medias el «Qué NO está aquí» de arriba, y a propósito: no es el aspecto de la
   * invitación sino un ajuste **a esta foto**. Una foto clara pide un velo más denso, una con
   * cielo azul queda mejor con un velo del mismo tono; eso no lo puede saber el tema.
   */
  photoVeilColor: photoColor.nullable().default(null),
  /** Qué tan sólido es el velo en su punto más denso, de 0 a 100. `null` es lo del diseño. */
  photoVeilStrength: z.number().int().min(0).max(100).nullable().default(null),
  /**
   * El color del texto que va sobre la foto. `null` es automático: el del tema, o —si el velo
   * tiene color propio— blanco o casi negro, el que contraste con él. Solo lo toca el admin.
   */
  photoTextColor: photoColor.nullable().default(null),
});

/**
 * Las portadas que ponen algo **encima** de la foto, y por tanto en las que se ofrece apagarlo:
 *
 * - `classic`, `centered`, `card` y `script`: el velo `inv-scrim`, desde abajo, el centro, arriba
 *   o la columna del texto.
 * - `depth` y `reel`: el degradado de `DepthPhoto` / `FilmPhoto`. El grano de `reel` no es un
 *   efecto de la foto sino de la película entera, y se queda.
 *
 * Las demás enmarcan la foto —arco, polaroid, media luna, tarjeta— sin nada encima.
 */
export const HERO_PHOTO_EFFECT_VARIANTS: readonly string[] = [
  'hero.classic',
  'hero.centered',
  'hero.card',
  'hero.script',
  'hero.depth',
  'hero.reel',
];

/**
 * ## Por qué la portada no tiene botón
 *
 * Lo tuvo, y decía «Ver la invitación» apuntando al primer bloque. Era un botón que prometía algo
 * que ya estaba pasando: quien lo lee **está** viendo la invitación, y lo único que hacía era
 * desplazar la página — que es lo que hace el dedo. Un botón cuya acción es la que el usuario ya
 * sabe hacer no informa, ocupa.
 *
 * Lo que sí hacía falta es lo que ahora resuelve `shared/ScrollHint.tsx`: **decir que hay más
 * abajo**. Una portada a pantalla completa no da ninguna pista de que la página siga, y esa es la
 * duda real; se responde con una señal que se quita sola, no con un control permanente.
 *
 * Se quita del contrato y no solo del render, igual que en la historia: un campo que ninguna de
 * las seis variantes pinta es una pregunta que el panel seguiría haciendo y que nadie responde.
 * `event_blocks.config` puede traerlo de eventos ya guardados y no pasa nada — el esquema no es
 * estricto, así que la clave sobrante se descarta al validar.
 */

/**
 * El contenido de una portada, ya validado.
 *
 * `z.input` sería el objeto que se guarda —con campos ausentes—; este es el de salida, con los
 * `null` y los `true` ya puestos. Las variantes reciben siempre esta forma, así que ninguna
 * tiene que escribir `content.showCountdown ?? true` ni preguntarse si un campo llegó.
 */
export type HeroContent = z.output<typeof heroContentSchema>;

/** Lo que se guarda en `event_blocks.config`, antes de aplicar los valores por defecto. */
export type HeroContentInput = z.input<typeof heroContentSchema>;
