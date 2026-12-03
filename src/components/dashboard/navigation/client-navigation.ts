import { CalendarDays, LayoutDashboard, Settings, Users } from 'lucide-react';
import type { UserRole } from '@/domain/auth/actor';
import type { Crumb, Navigation } from './nav-model';

/**
 * El menú del panel de un cliente.
 *
 * Es deliberadamente corto. Un cliente entra a ver cómo va su boda, no a administrar una
 * plataforma: cada opción que no vaya a usar es una que tiene que descartar para encontrar
 * la que sí. No hay grupo de catálogo porque el catálogo no es cosa suya —la plantilla, el
 * tema y las variantes las configura la plataforma, según `docs/PROJECT.md`— y enseñárselo
 * sin poder tocarlo solo generaría la pregunta de por qué no puede.
 *
 * `count` lleva el número de eventos cuando hay más de uno. Es una función y no una
 * constante porque ese dato sale de la base de datos y cambia por sesión.
 *
 * ## «Equipo» es del dueño
 *
 * Es la única opción que varía por rol, porque es la única capacidad que varía por rol: repartir
 * accesos al cliente entero. Un colaborador que la viera pulsaría una pantalla que le responde
 * 404, y eso se lee como un panel roto en lugar de como el límite de lo suyo.
 *
 * Y esto **no es el permiso**, igual que en el menú de un evento: la página vuelve a comprobarlo
 * con `canManageUsers()` y el dominio otra vez debajo. Un menú es una sugerencia de navegación;
 * que una opción no aparezca no impide teclear su URL.
 */
export function buildClientNavigation(
  eventCount: number,
  role: UserRole,
  /** El evento, si el cliente tiene **uno solo**: entonces no hay resumen ni lista que enseñar. */
  onlyEventId: string | null = null,
): Navigation {
  const canManageUsers = role === 'owner';

  /*
   * Con un solo evento, el panel del cliente no existe: `/panel` entra directo al evento y
   * «Resumen» y «Eventos» redirigen ahí. Desde Ajustes o Equipo, la vuelta es «Mi evento».
   */
  if (onlyEventId !== null) {
    return [
      {
        items: [
          { href: `/panel/eventos/${onlyEventId}`, label: 'Mi evento', icon: CalendarDays },
          ...(canManageUsers ? [{ href: '/panel/equipo', label: 'Equipo', icon: Users }] : []),
        ],
      },
      { label: 'Cuenta', items: [{ href: '/panel/ajustes', label: 'Ajustes', icon: Settings }] },
    ];
  }

  return [
    {
      items: [
        /*
         * `/panel/inicio` y no `/panel`: esa raíz es ahora el SELECTOR de entrada, que vive
         * fuera de este armazón y no tiene menú. Apuntar «Resumen» ahí sacaría a la persona del
         * panel cada vez que pulsara la primera opción de su propio menú.
         */
        { href: '/panel/inicio', label: 'Resumen', icon: LayoutDashboard },
        {
          href: '/panel/eventos',
          label: 'Eventos',
          icon: CalendarDays,
          // Un contador de "1" no informa de nada: se enseña solo cuando hay algo que contar.
          count: eventCount > 1 ? eventCount : undefined,
        },
        ...(canManageUsers ? [{ href: '/panel/equipo', label: 'Equipo', icon: Users }] : []),
      ],
    },
    {
      label: 'Cuenta',
      items: [{ href: '/panel/ajustes', label: 'Ajustes', icon: Settings }],
    },
  ];
}

/** La raíz de las migas de pan del panel de un cliente. */
export const CLIENT_ROOT_CRUMB: Crumb = { label: 'Panel', href: '/panel' };
