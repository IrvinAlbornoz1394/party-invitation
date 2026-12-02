import { z } from 'zod';
import { audioKeyOfUrl } from '@/domain/media/uploaded-audio';
import { IMAGE_URL_MESSAGE, imageUrlSchema } from '@/domain/media/image-url';
import { WHATSAPP_NUMBER_HINT, normalizeWhatsappNumber } from './whatsapp-number';

/**
 * Lo que el cliente captura de su propio evento.
 *
 * ## Dónde está la frontera
 *
 * No entre plataforma y cliente, sino entre **contenido** y **diseño** (`docs/PROJECT.md`,
 * revisado el 2026-08-27). El contenido es de quien celebra: sus nombres, su fecha, su historia,
 * sus fotos, cómo lo contactan. El diseño es del servicio: la plantilla, el tema, qué variante
 * pinta cada bloque y en qué orden van.
 *
 * Antes esta lista no existía porque la plataforma capturaba el contenido a mano desde una
 * conversación de WhatsApp. Eso no escala, y —lo que importa más— nunca protegió la calidad
 * visual: el contenido no era lo que la ponía en riesgo.
 *
 * ## Qué NO está aquí, y por qué
 *
 * `slug` y `accessCode` son la dirección y la llave de la invitación: cambiarlos rompe los
 * enlaces ya repartidos por WhatsApp, que es un daño que el cliente no puede prever al escribir
 * en un formulario.
 *
 * `templateId`, `themeId`, `planKey` y las variantes de cada bloque son diseño y oferta.
 *
 * `status` es publicar, y publicar es la operación que se paga.
 *
 * ## La fecha viaja partida a propósito
 *
 * `date` y `time` van por separado y como texto, no como un `Date`. El evento guarda su instante
 * en `timestamptz` **y** su zona, y la conversión de «17 de octubre a las 19:00 en Mérida» al
 * instante correcto la hace Postgres con `AT TIME ZONE`, no JavaScript. Con un `Date` construido
 * en el navegador, quien capture desde otra zona —o desde un teléfono con la zona mal puesta—
 * guardaría la boda a otra hora sin que nada lo señalara.
 */
export interface EventContentDraft {
  readonly celebrantName: string;
  readonly celebrantFullName: string | null;
  readonly celebrantLastName: string | null;
  readonly eventTypeLabel: string | null;
  readonly tagline: string | null;
  readonly story: string | null;
  /** `YYYY-MM-DD` en la hora local del evento. */
  readonly date: string;
  /** `HH:MM` en la hora local del evento. */
  readonly time: string;
  readonly city: string | null;
  readonly heroImageUrl: string | null;
  readonly storyImageUrl: string | null;
  readonly closingImageUrl: string | null;
  readonly contactPhone: string | null;
  readonly contactWhatsapp: string | null;
  readonly contactInstagram: string | null;
  /** `YYYY-MM-DD`, o null si no se pide confirmar para una fecha. */
  readonly rsvpDeadline: string | null;
  /** La música de fondo. Solo se guarda si el plan incluye `musica`. */
  readonly musicUrl: string | null;
  readonly musicTitle: string | null;
  /** De 0 a 100; `null` es el de siempre (`DEFAULT_MUSIC_VOLUME`). */
  readonly musicVolume: number | null;
}

/**
 * Texto opcional: se recorta y el vacío se guarda como NULL, no como cadena vacía.
 *
 * Importa más de lo que parece. La invitación decide si pinta una sección con `tagline ?? null`
 * y compañía, así que una cadena vacía guardada sería «hay frase» con la frase en blanco: un
 * hueco compuesto en medio de la portada. Un solo sitio decide que borrar el campo es borrarlo.
 */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value.length === 0 ? null : value))
    .nullable();

/**
 * El WhatsApp del organizador, guardado ya como lo exige `wa.me`. Ver `normalizeWhatsappNumber`.
 *
 * Guardado tal cual, con espacios o «+», el bloque de confirmación no validaba y la sección
 * desaparecía de la invitación sin que nadie lo notara.
 */
const optionalWhatsapp = optionalText(40)
  .transform((value) => (value === null ? null : (normalizeWhatsappNumber(value) ?? '')))
  .refine((value) => value !== '', WHATSAPP_NUMBER_HINT);

/**
 * URL opcional de una imagen.
 *
 * Un enlace `http(s)` o una foto subida (`/media/...`), y nada más: una ruta relativa mal escrita
 * se vería como una imagen rota en la invitación de un cliente. Ver `domain/media/image-url.ts`.
 */
const optionalImageUrl = z
  .union([z.literal(''), imageUrlSchema(IMAGE_URL_MESSAGE)])
  .transform((value) => (value === '' ? null : value))
  .nullable();

/** Sitios cuyos enlaces son páginas de reproducción y no archivos de audio. Ver `musicUrl`. */
const STREAMING_PAGE =
  /^https?:\/\/([a-z0-9-]+\.)*(youtube\.com|youtu\.be|spotify\.com|music\.apple\.com|soundcloud\.com|deezer\.com|tiktok\.com|instagram\.com|facebook\.com|drive\.google\.com|docs\.google\.com)(\/|$)/i;

export const eventContentDraftSchema = z.object({
  /*
   * El único obligatorio, y con motivo: es lo que la invitación anuncia. Sin él, la portada no
   * tiene nada que decir y `assembleInvitation` descartaría el bloque `hero` entero — dejando una
   * invitación sin portada en lugar de un formulario con un error.
   */
  celebrantName: z.string().trim().min(1, 'Escribe el nombre de quien celebra.').max(120),
  celebrantFullName: optionalText(180),
  celebrantLastName: optionalText(120),
  eventTypeLabel: optionalText(60),
  tagline: optionalText(240),
  /*
   * La historia se guarda tal cual, con sus saltos de línea: el bloque `story` los convierte en
   * párrafos con `paragraphsFromText`. Recortar solo los extremos deja la forma que se escribió.
   *
   * El tope son **cuatrocientos caracteres**, y bajó desde cuatro mil el 2026-09-10 por una razón
   * de diseño y no de almacenamiento: la sección se compone en una columna angosta y un texto
   * largo la convierte en un muro que nadie lee en un teléfono. El formulario enseña el contador con
   * este mismo número —ver `maxLength` en `wizard/StepFields.tsx`—, así que si este cambia, aquel
   * también: un contador que diga 200 mientras el servidor acepta más no informa, engaña.
   */
  story: optionalText(400),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige la fecha del evento.'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Elige la hora del evento.'),
  city: optionalText(120),
  heroImageUrl: optionalImageUrl,
  storyImageUrl: optionalImageUrl,
  closingImageUrl: optionalImageUrl,
  contactPhone: optionalText(40),
  contactWhatsapp: optionalWhatsapp,
  contactInstagram: optionalText(60),
  rsvpDeadline: z
    .union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Revisa la fecha límite.')])
    .transform((value) => (value === '' ? null : value))
    .nullable(),
  /*
   * La música de fondo. Solo la pide el formulario cuando el plan incluye `musica` (Plus y
   * Premium), y solo la guarda el servidor en ese caso —ver `saveContentDraft`—: el campo puede
   * llegar en cualquier petición, pero en Esencial no se escribe.
   */
  musicUrl: z
    .string()
    .trim()
    .superRefine((value, context) => {
      /* Vacío, o el mp3 subido desde el formulario (ver `domain/media/uploaded-audio.ts`). */
      if (value === '' || audioKeyOfUrl(value) !== null) return;

      if (!z.url({ protocol: /^https?$/ }).safeParse(value).success) {
        context.addIssue({ code: 'custom', message: 'Sube el mp3, o pega el enlace completo, con https://.' });
        return;
      }

      /*
       * La invitación toca la música con un `<audio>`, que solo entiende un **archivo** de audio.
       * Las páginas de YouTube, Spotify, Drive y compañía son páginas, no archivos: se guardaban
       * sin aviso y la invitación se quedaba muda (comprobado el 2026-12-01). Se rechazan aquí,
       * que es donde todavía se puede decir por qué.
       */
      if (STREAMING_PAGE.test(value)) {
        context.addIssue({
          code: 'custom',
          message:
            'Ese enlace es de una página (YouTube, Spotify, Drive…) y no suena en la invitación. Sube el archivo mp3.',
        });
      }
    })
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .default(null),
  musicTitle: optionalText(120).default(null),
  /* Vacío es el volumen de siempre (`DEFAULT_MUSIC_VOLUME`); se guarda `null` para que cambiar
     ese valor algún día alcance a todos los eventos que nunca lo tocaron. */
  musicVolume: z
    .union([z.literal(''), z.coerce.number().int().min(0).max(100, 'El volumen va de 0 a 100.')])
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .default(null),
});

export type EventContentDraftInput = z.input<typeof eventContentDraftSchema>;
