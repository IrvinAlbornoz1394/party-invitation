/**
 * Cómo se pregunta «quién celebra» según el tipo de celebración.
 *
 * En una boda celebran dos y en unos XV una; preguntar con el mismo rótulo y el mismo ejemplo
 * para todo obliga a traducir mentalmente («¿pongo a los dos?»). El tipo ya está elegido justo
 * arriba, así que el campo puede hablar en sus términos.
 *
 * Va por clave del catálogo (`event_types.key`). Un tipo que todavía no tiene texto propio cae en
 * el genérico: activar un tipo nuevo en el catálogo no rompe el formulario, solo lo deja neutro.
 */
export type CelebrantCopy = {
  readonly label: string;
  readonly help: string;
  /** Un nombre de ejemplo. Con él se arma también el ejemplo del título. */
  readonly example: string;
};

const GENERIC: CelebrantCopy = {
  label: 'Quién celebra',
  help: 'Como se anuncia en la portada: «Fátima», «Ana y Luis».',
  example: 'Fátima',
};

const BY_EVENT_TYPE: Readonly<Record<string, CelebrantCopy>> = {
  wedding: {
    label: 'Nombres de los novios',
    help: 'Como se anuncian en la portada, en el orden en que quieren aparecer: «Ana y Luis».',
    example: 'Ana y Luis',
  },
  quince: {
    label: 'Nombre de la quinceañera',
    help: 'Como se anuncia en la portada: su nombre, o el que usa todo el mundo.',
    example: 'Fátima',
  },
  baptism: {
    label: 'Nombre de quien se bautiza',
    help: 'Como se anuncia en la portada: «Mateo».',
    example: 'Mateo',
  },
  presentation: {
    label: 'Nombre de quien se presenta',
    help: 'Como se anuncia en la portada: «Valentina».',
    example: 'Valentina',
  },
  graduation: {
    label: 'Nombre de quien se gradúa',
    help: 'Como se anuncia en la portada: «Daniela».',
    example: 'Daniela',
  },
  baby_shower: {
    label: 'Papás o bebé',
    help: 'Como se anuncia en la portada: «Laura y Pablo» o el nombre del bebé.',
    example: 'Laura y Pablo',
  },
  birthday: {
    label: 'Nombre del cumpleañero',
    help: 'Como se anuncia en la portada: «Sofía».',
    example: 'Sofía',
  },
  gender_reveal: {
    label: 'Nombres de los papás',
    help: 'Como se anuncian en la portada: «Laura y Pablo».',
    example: 'Laura y Pablo',
  },
  corporate: {
    label: 'Empresa u organización',
    help: 'Como se anuncia en la portada: «Grupo Aurora».',
    example: 'Grupo Aurora',
  },
};

export function celebrantCopy(eventTypeKey: string): CelebrantCopy {
  return BY_EVENT_TYPE[eventTypeKey] ?? GENERIC;
}
