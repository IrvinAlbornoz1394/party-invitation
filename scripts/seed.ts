/**
 * Seed idempotente. Se puede correr tantas veces como haga falta.
 *
 * Carga, en este orden:
 *   1. Catálogos de plataforma (funcionalidades, planes, tipos de evento)
 *   2. Component Registry (bloques, variantes, plantillas, temas)
 *   3. La cuenta de plataforma (superadministrador)
 *
 * Corre con el rol DUEÑO, que no está sujeto a RLS. Es el único camino legítimo para escribir el
 * catálogo y la cuenta de plataforma desde un proceso.
 *
 * ## Cero clientes, y no es una carencia
 *
 * `clients`, `events` y todo lo que cuelga de ellos quedan **vacías**, y `users` con una sola fila:
 * la cuenta de plataforma, que no pertenece a ningún cliente. Es el estado correcto de una base
 * recién levantada, y es el estado en el que se queda: aquí no hay un indicador que meta clientes
 * de prueba.
 *
 * La razón es que **no hacen falta para nada de lo que se enseña**. Lo que un visitante ve en
 * `/plantillas` es contenido local —`components/invitation/demo/`, seis composiciones armadas con
 * los mismos `*-samples.ts` que alimentan la previsualización del panel— y se prerenderiza en el
 * build sin abrir una conexión a Postgres. Un cliente sembrado no aparece en ninguna de esas
 * páginas.
 *
 * Lo que sí hacía era ensuciar: dos clientes ficticios en `/admin`, un dueño inventado con correo
 * `.test` que puede pedir un código de acceso, y dos eventos publicados con su URL viva. Nada de
 * eso se distingue de un cliente real mirando la pantalla, y lo primero que hay que hacer antes de
 * dar de alta a alguien de verdad es acordarse de borrarlo.
 *
 * ## Qué se pierde y de dónde sale ahora
 *
 * Dos cosas se ejercitaban con esos datos, y las dos tienen otro sitio:
 *
 *   · **El motor de render sobre datos reales.** Sale de `/plantillas`, que recorre las mismas
 *     variantes por el mismo `TemplateBlock`. Lo que no cubre es la proyección desde el evento
 *     (`domain/invitation/event-content.ts`), y para eso ya no hacen falta datos sembrados: se da
 *     de alta un evento desde `/admin` en dos minutos y se mira el de verdad.
 *   · **El aislamiento entre inquilinos**, que pedía dos clientes para poder comprobarse. Eso ya
 *     no depende de que haya datos: `npm run db:check` lo verifica contra el catálogo de Postgres
 *     —qué tablas tienen RLS, qué políticas, con qué rol se conecta la aplicación— y con la base
 *     vacía da exactamente el mismo veredicto.
 */
import { config as loadDotenv } from 'dotenv';
import { eq, inArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as s from '../src/infrastructure/db/schema/index.js';
import { PLATFORM_ADMIN } from './platform.js';

loadDotenv({ path: ['.env.local', '.env'], quiet: true });

const url = process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL;

if (!url) {
  console.error('Falta DATABASE_MIGRATION_URL (o DATABASE_URL).');
  process.exit(1);
}

const pool = new Pool({ connectionString: url, max: 1 });
const db = drizzle(pool, { schema: s, casing: 'snake_case' });

// ════════════════════════════════════════════════════════════════════════════
// 1. Catálogos de plataforma
// ════════════════════════════════════════════════════════════════════════════

const FEATURES = [
  { key: 'plantilla', name: 'Diseño basado en plantilla', category: 'invitacion' },
  { key: 'pantalla_bienvenida', name: 'Pantalla de bienvenida', category: 'invitacion' },
  { key: 'historia', name: 'Historia del festejado', category: 'invitacion' },
  { key: 'musica', name: 'Música de fondo', category: 'invitacion' },
  { key: 'cuenta_regresiva', name: 'Cuenta regresiva', category: 'invitacion' },
  { key: 'cronograma', name: 'Cronograma', category: 'invitacion' },
  { key: 'codigo_vestimenta', name: 'Código de vestimenta', category: 'invitacion' },
  { key: 'mesa_regalos', name: 'Mesa de regalos', category: 'invitacion' },
  { key: 'galeria', name: 'Galería de fotos', category: 'invitacion' },
  { key: 'ubicacion', name: 'Ubicación con Google Maps', category: 'invitacion' },
  { key: 'compartir_whatsapp', name: 'Compartir por WhatsApp', category: 'invitacion' },
  /* La confirmación **registrada** en la plataforma. El bloque de confirmar —por WhatsApp— va en
     todos los planes y no depende de esta llave: ver `rsvp` en `BLOCKS`. */
  { key: 'rsvp', name: 'Confirmación de asistencia en línea', category: 'gestion' },
  { key: 'panel_confirmaciones', name: 'Panel básico de confirmaciones', category: 'gestion' },
  { key: 'gestion_invitados', name: 'Gestión de invitados por familia', category: 'gestion' },
  { key: 'gestion_mesas', name: 'Gestión de mesas', category: 'gestion' },
  { key: 'panel_administrativo', name: 'Panel administrativo completo', category: 'gestion' },
  { key: 'recordatorios', name: 'Recordatorios automáticos', category: 'automatizacion' },
  /*
   * Las dos que vende Plus. Sin ellas, la tarjeta de Plus en la página de precios no diría
   * lo que de verdad separa a Plus de Esencial: en Esencial el cliente elige plantilla y
   * tema y ahí acaba, mientras que en Plus la plantilla es un punto de partida.
   *
   * El mecanismo no es nuevo —lo hace `minPlanRank` en las variantes—, pero el catálogo de
   * funcionalidades es lo que la página de precios enumera, así que tiene que constar aquí.
   */
  { key: 'variantes_intercambiables', name: 'Intercambiar variantes de cada bloque', category: 'invitacion' },
  /* Reordenar incluye **encender y apagar**: son el mismo gesto sobre la misma lista y se guardan
     juntos, así que separarlos en dos llaves habría creado un plan imposible de explicar —«puedes
     mover las secciones pero no quitarlas»— y dos comprobaciones donde basta una. */
  { key: 'reordenar_secciones', name: 'Reordenar y ocultar secciones', category: 'invitacion' },
  /* El tema va desde Esencial, y no es una concesión: el plan más barato ya se vende como «elige
     plantilla y tema». Lo que faltaba era la llave para poder comprobarlo — sin ella, «¿puede
     este cliente cambiar los colores?» no tenía respuesta en ninguna parte del catálogo. */
  { key: 'tema_intercambiable', name: 'Cambiar el tema de colores', category: 'invitacion' },
  { key: 'libro_firmas', name: 'Libro de firmas', category: 'extras' },
  { key: 'album_colaborativo', name: 'Álbum colaborativo', category: 'extras' },
  { key: 'ia_contenido', name: 'Generación de contenido con IA', category: 'extras' },
] as const;

/**
 * Los tres planes.
 *
 * El `rank` no es decorativo: es lo que compara `minPlanRank` de cada variante, así que
 * insertar un plan intermedio **recorre** a Premium del 2 al 3. Es justo lo que se quería —
 * las variantes marcadas con `minPlanRank: 2` pasan a ser de Plus en adelante en lugar de
 * exclusivas de Premium— pero conviene tenerlo presente antes de tocar estos números.
 */
const PLANS = [
  { key: 'esencial', name: 'Plan Esencial', rank: 1, priceCents: 0 },
  { key: 'plus', name: 'Plan Plus', rank: 2, priceCents: 0 },
  { key: 'premium', name: 'Plan Premium', rank: 3, priceCents: 0 },
] as const;

/**
 * Configuración base de cada plan. `limitValue` null = sin tope.
 *
 * ## La frontera no está donde parece
 *
 * Lo que separa los planes **no** es cuántas secciones bonitas trae la invitación: Esencial ya
 * trae casi todas. La frontera es la **gestión**, y cae entre Plus y Premium.
 *
 * Esencial y Plus reparten **una sola URL**, igual para todos los invitados, y su botón de
 * confirmar —y el de «no podré asistir»— no hace más que abrir WhatsApp con el mensaje escrito.
 * No hay lista de invitados, así que no hay nada que gestionar: por eso ninguno de los dos tiene `rsvp`,
 * `panel_confirmaciones` ni `recordatorios`. Un panel vacío sería peor que no tenerlo.
 *
 * Premium es el único que da acceso al panel, carga invitados por familia y le entrega a cada
 * familia **su propio enlace** `/<slug>/<código>`.
 */
const PLAN_FEATURES: { planKey: string; featureKey: string; limitValue: number | null }[] = [
  /*
   * Esencial: el cliente elige plantilla y tema —`tema_intercambiable` es lo que hace comprobable
   * esa promesa, y por eso está aquí y no solo en los de arriba—, y ahí acaba su intervención.
   *
   * Sin `pantalla_bienvenida`, sin `codigo_vestimenta`, sin `mesa_regalos` y sin `musica`: esas
   * cuatro son exactamente el argumento del salto a Plus.
   *
   * La música tuvo aquí un catálogo de cinco pistas y se retiró: una invitación que suena es de las
   * cosas que más se notan al abrirla, así que sirve mejor de argumento para subir de plan que de
   * cortesía en el más barato. Ahora Esencial es silencio, y eso es una diferencia que se **oye**
   * al comparar dos demos — que es exactamente lo que tiene que hacer un escaparate.
   */
  ...[
    'plantilla',
    'historia',
    'cuenta_regresiva',
    'cronograma',
    'galeria',
    'ubicacion',
    'compartir_whatsapp',
    'tema_intercambiable',
  ].map((featureKey) => ({ planKey: 'esencial', featureKey, limitValue: null })),

  /*
   * Plus: todo lo de Esencial, más las tres secciones reservadas, la música —que en Esencial ya no
   * existe— y, lo que de verdad lo vende, poder intercambiar variantes y reordenar las secciones.
   *
   * Sigue sin panel: misma URL única que Esencial.
   */
  ...[
    'plantilla',
    /* La puerta de bienvenida bajó a Plus el 2026-08-19. Nació como el gancho de Premium, pero
       Premium ya no se vende por una sección bonita sino por la gestión, así que la puerta hace
       de argumento para el salto de Esencial a Plus, que es donde faltaba uno. */
    'pantalla_bienvenida',
    'historia',
    'musica',
    'cuenta_regresiva',
    'cronograma',
    'codigo_vestimenta',
    'mesa_regalos',
    'galeria',
    'ubicacion',
    'compartir_whatsapp',
    'variantes_intercambiables',
    'reordenar_secciones',
    'tema_intercambiable',
  ].map((featureKey) => ({ planKey: 'plus', featureKey, limitValue: null })),

  // Premium: todo lo de Plus sin tope, más la gestión completa, las mesas y los extras.
  ...[
    'plantilla',
    'pantalla_bienvenida',
    'historia',
    'musica',
    'cuenta_regresiva',
    'cronograma',
    'codigo_vestimenta',
    'mesa_regalos',
    'galeria',
    'ubicacion',
    'compartir_whatsapp',
    'variantes_intercambiables',
    'reordenar_secciones',
    'tema_intercambiable',
    'rsvp',
    'panel_confirmaciones',
    'gestion_invitados',
    'gestion_mesas',
    'panel_administrativo',
    'libro_firmas',
    'album_colaborativo',
    'ia_contenido',
  ].map((featureKey) => ({ planKey: 'premium', featureKey, limitValue: null })),
  // Los 3 recordatorios del modelo acordado, contados por familia y no por evento.
  { planKey: 'premium', featureKey: 'recordatorios', limitValue: 3 },
];

/**
 * Los tipos de evento, con clave en inglés.
 *
 * La clave es un identificador del sistema —viaja en `events.event_type_key` y en
 * `templates.event_type_key`— y el inglés la mantiene legible junto al resto del vocabulario
 * técnico, que ya lo es: `hero`, `gallery`, `rsvp`. El nombre que se lee en pantalla va aparte y
 * en español, que es el idioma del producto.
 *
 * «Bautizo» se separa de «Presentación»: son dos celebraciones distintas —una es un sacramento y
 * la otra una presentación en el templo— y fundirlas obligaba a que la plantilla de una sirviera
 * para la otra.
 */
/**
 * Los tipos de evento, y cuáles se pueden dar de alta **hoy**.
 *
 * Los nueve existen en el catálogo y solo dos están activos. No es una lista a medio hacer: es lo
 * que la portada ya venía diciendo —«el catálogo tiene nueve tipos y hoy solo se venden bodas y
 * XV», en `app/page.tsx`— y que hasta ahora no se cumplía en el único sitio donde importa. El
 * formulario de alta ofrecía los nueve, así que se podía crear un bautizo y llegar a la pantalla
 * siguiente para descubrir qué plantillas hay para un bautizo.
 *
 * ## Por qué desactivar y no borrar
 *
 * Porque un tipo no es una opción de un desplegable: es una clave a la que apuntan los eventos ya
 * creados (`events.event_type_key`) y las plantillas (`template_event_types`). Borrar «bautizo»
 * obligaría a decidir qué pasa con las plantillas que lo declaran —`classic`, `storytelling`,
 * `botanical` y `sketch` lo hacen— y a perder ese trabajo. Desactivado, la asociación se queda
 * escrita y volver a venderlo es cambiar un `false` por un `true`.
 *
 * ## Dónde se nota
 *
 * En los dos sitios donde el catálogo se ofrece: el alta de un evento
 * (`LoadNewEventOptions.execute`) y el formulario público de cotización
 * (`browse-showcase`). Los dos filtran ya por `isActive`, así que aquí no hace falta ni una línea
 * de código nueva — solo dejar de mentir en los datos.
 *
 * Lo que **no** cambia es lo que ya existe: un evento dado de alta con un tipo que después se
 * desactiva sigue funcionando. La clave sigue ahí y su invitación también.
 */
const EVENT_TYPES = [
  { key: 'wedding', name: 'Boda', isActive: true },
  { key: 'quince', name: 'XV Años', isActive: true },
  { key: 'baptism', name: 'Bautizo', isActive: false },
  { key: 'presentation', name: 'Presentación', isActive: false },
  { key: 'graduation', name: 'Graduación', isActive: false },
  { key: 'baby_shower', name: 'Baby Shower', isActive: false },
  { key: 'birthday', name: 'Cumpleaños', isActive: false },
  { key: 'gender_reveal', name: 'Revelación de género', isActive: false },
  { key: 'corporate', name: 'Evento empresarial', isActive: false },
] as const;

/**
 * Claves que cambiaron de nombre, y por qué esto no es un `DELETE` seguido de un `INSERT`.
 *
 * `events.event_type_key` y `templates.event_type_key` apuntan a estas claves con
 * `ON UPDATE CASCADE`, así que **renombrar propaga solo**: los eventos ya creados siguen
 * apuntando a su tipo sin tocarlos. Insertar las nuevas y borrar las viejas, en cambio, fallaría
 * —hay eventos referenciándolas— o dejaría dos juegos de tipos conviviendo.
 *
 * Es idempotente: en la segunda ejecución las claves viejas ya no existen y no pasa nada.
 */
const RENAMED_EVENT_TYPES: Readonly<Record<string, string>> = {
  xv_anios: 'quince',
  presentacion: 'presentation',
  boda: 'wedding',
  cumpleanos: 'birthday',
  graduacion: 'graduation',
  revelacion_genero: 'gender_reveal',
  empresarial: 'corporate',
};

/** Lo mismo para los temas: se renombran, no se duplican. */
const RENAMED_THEMES: Readonly<Record<string, string>> = {
  'marfil-oro': 'elegance',
  'jardin-salvia': 'floral',
  medianoche: 'royal',
};

// ════════════════════════════════════════════════════════════════════════════
// 2. Component Registry
// ════════════════════════════════════════════════════════════════════════════

const BLOCKS = [
  { key: 'welcome', name: 'Pantalla de bienvenida', featureKey: 'pantalla_bienvenida' },
  { key: 'hero', name: 'Portada', featureKey: 'plantilla' },
  /* Quién celebra, uno a uno. Nació con `nocturne`; es contenido de la plantilla, así que va en
     los tres planes como la portada. */
  { key: 'protagonists', name: 'Protagonistas', featureKey: 'plantilla' },
  { key: 'story', name: 'Historia', featureKey: 'historia' },
  /*
   * El calendario cuelga de `plantilla` —o sea, lo tienen los tres planes— y no de
   * `cuenta_regresiva`, que es lo que parecía a mano. Son dos cosas distintas: la cuenta regresiva
   * es un reloj que corre y este bloque es una fecha señalada en un mes. Colgarlo de aquella
   * habría atado dos funcionalidades que un cliente puede querer por separado.
   */
  { key: 'calendar', name: 'Calendario', featureKey: 'plantilla' },
  { key: 'details', name: 'Detalles del evento', featureKey: 'plantilla' },
  /* Este sí tiene su funcionalidad propia desde el principio (`codigo_vestimenta`), y desde los
     tres planes es de Plus en adelante: Esencial no lo trae. */
  { key: 'dresscode', name: 'Código de vestimenta', featureKey: 'codigo_vestimenta' },
  { key: 'schedule', name: 'Cronograma', featureKey: 'cronograma' },
  { key: 'gallery', name: 'Galería', featureKey: 'galeria' },
  { key: 'location', name: 'Ubicación', featureKey: 'ubicacion' },
  /*
   * La confirmación cuelga de `plantilla` —la tienen los tres planes— y no de `rsvp`. Estuvo
   * colgada de `rsvp`, que solo tiene Premium, y eso apagaba el bloque al crear cualquier evento
   * de Esencial o Plus: sus invitaciones salían sin botón de confirmar, justo los planes cuyo
   * único camino es el WhatsApp. Que el bloque exista es de todos los planes; `rsvp` decide solo
   * si la confirmación se registra en la plataforma (`destination.kind === 'managed'`).
   */
  /* La mesa de regalos nació con `terracota` y cuelga de su funcionalidad, que ya estaba en el
     catálogo esperando un bloque. */
  { key: 'gifts', name: 'Mesa de regalos', featureKey: 'mesa_regalos' },
  /* El anuncio del álbum de los invitados (el QR de las mesas). Cuelga de la funcionalidad que
     abre la página de fotos: sin ella no hay QR que anunciar. */
  { key: 'album', name: 'Álbum de los invitados', featureKey: 'album_colaborativo' },
  { key: 'rsvp', name: 'Confirmación de asistencia', featureKey: 'plantilla' },
  { key: 'closing', name: 'Mensaje final', featureKey: 'plantilla' },
  { key: 'footer', name: 'Pie de página', featureKey: 'plantilla' },
] as const;

/*
 * `party` y `messages` estuvieron aquí y se dieron de baja.
 *
 * Eran bloques del catálogo **sin componente**: la base los ofrecía, el registro no sabía
 * pintarlos y asignárselos a un evento dejaba un hueco en blanco. `party` además era la fiesta
 * temática de un cliente concreto, que es lo que `docs/PROJECT.md` llama personalización y
 * excluye del núcleo.
 *
 * La tabla `event_messages` se queda en el esquema: las dedicatorias son una idea del producto
 * que volverá con su bloque y sus variantes, y entonces se da de alta otra vez aquí.
 */

/**
 * Variantes registradas. `registry_id` ('hero.classic') lo genera Postgres a partir
 * de block_key y variant_key, así que no se inserta aquí.
 *
 * `minPlanRank` 2 = de Plus en adelante. Es el mecanismo para vender variantes sin tocar código.
 *
 * Ese 2 significaba «solo Premium» cuando había dos planes. Al entrar Plus en el rank 2 y
 * desplazar a Premium al 3, estas variantes pasaron a ser de Plus y Premium sin tocar una línea
 * — que es exactamente lo que se quería, porque intercambiar variantes es lo que Plus vende.
 */
const VARIANTS: {
  blockKey: string;
  variantKey: string;
  name: string;
  /** Lo que se ve y cómo: la línea bajo el nombre en el selector y en el carrusel. */
  description: string;
  minPlanRank?: number;
  isActive?: boolean;
}[] = [
  /*
   * Todas llevan `minPlanRank: 2`. El bloque ya cuelga de una funcionalidad que Esencial no
   * tiene, y aun así se marcan una por una: son dos cierres distintos —qué bloques ofrece el
   * plan y qué variantes ofrece el catálogo— y dejar el segundo abierto haría que la pantalla de
   * componentes las enseñara como disponibles para Esencial.
   */
  { blockKey: 'welcome', variantKey: 'veil', name: 'Papelería', description: 'Bienvenida de papelería', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'envelope', name: 'Sobre lacrado', description: 'Bienvenida en sobre lacrado', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'spotlight', name: 'Telón', description: 'Bienvenida a pantalla completa', minPlanRank: 2 },
  /* Las dos que se abren como un sobre en vez de levantarse como un telón. De Plus en adelante,
     como toda bienvenida. */
  { blockKey: 'welcome', variantKey: 'gatefold', name: 'Díptico', description: 'Bienvenida en sobre que se abre en dos', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'letter', name: 'Carta', description: 'Bienvenida en sobre con tarjeta que te lleva dentro', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'dear', name: 'Querido invitado', description: 'Bienvenida «Querido invitado» con sobre lacrado', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'sidefold', name: 'Puertas', description: 'Bienvenida en dos hojas que se abren a los lados', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'filigree', name: 'Filigrana', description: 'Bienvenida con filigrana grabada', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'monogram', name: 'Monograma', description: 'Bienvenida con monograma', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'luminous', name: 'Neón', description: 'Bienvenida con rótulo luminoso', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'botanical', name: 'Guirnalda', description: 'Bienvenida con guirnalda botánica', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'torn', name: 'Papel rasgado', description: 'Bienvenida con papel rasgado', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'band', name: 'Banda', description: 'Bienvenida con banda de color', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'countdown', name: 'Cuenta regresiva', description: 'Bienvenida con cuenta regresiva', minPlanRank: 2 },
  { blockKey: 'welcome', variantKey: 'crown', name: 'Corona', description: 'Bienvenida con corona (XV)', minPlanRank: 2 },
  /* La duodécima, y la más cargada: doble filete inscrito, guirnaldas en dos esquinas y la tiara
     ilustrada sobre la fotografía en penumbra. Es la participación grabada a dos tintas, que es
     la pieza más vendida en unos XV y no la hacía ninguna. Lleva la corona escrita dentro, así
     que es de ese tipo de evento — como `hero.crown`. */
  { blockKey: 'welcome', variantKey: 'gilded', name: 'Marco dorado', description: 'Bienvenida dorada con marco (XV)', minPlanRank: 2 },
  { blockKey: 'hero', variantKey: 'classic', name: 'Clásica', description: 'Portada clásica' },
  { blockKey: 'hero', variantKey: 'centered', name: 'Centrada', description: 'Portada centrada' },
  { blockKey: 'hero', variantKey: 'split', name: 'Dos columnas', description: 'Portada a dos columnas' },
  { blockKey: 'hero', variantKey: 'portrait', name: 'Retrato', description: 'Portada con retrato difuminado' },
  { blockKey: 'hero', variantKey: 'framed', name: 'Retrato enmarcado', description: 'Portada con retrato enmarcado' },
  /* Las dos primeras variantes pensadas para un tipo de evento concreto. No preguntan por él —
     ningún componente lo hace— pero su composición solo tiene sentido en unos XV, y quien arma la
     plantilla las elige a sabiendas. Es como el catálogo crece para cubrir un tipo nuevo: con
     entradas propias y no con condiciones dentro de los componentes que ya existen. */
  { blockKey: 'hero', variantKey: 'quince', name: 'Cifras XV', description: 'Portada con cifras de XV' },
  /* La séptima, y la que estrena `silk`: la única de dos planos —la fotografía a sangre y una
     tarjeta de papel apoyada encima—. Las seis anteriores estaban repartidas una por plantilla. */
  { blockKey: 'hero', variantKey: 'card', name: 'Tarjeta', description: 'Portada con tarjeta sobre la foto' },
  /* La octava, para `monochrome`: la foto a pantalla completa, los nombres en caligrafía y el año
     en una esquina. Es la única que no dice a qué te invitan: lo deja para la sección siguiente. */
  { blockKey: 'hero', variantKey: 'script', name: 'Caligrafía', description: 'Portada con nombres en caligrafía' },
  /* La novena, para `sketch`, y la única ilustrada: el rótulo vaciado, el retrato dentro de un
     marco dibujado a mano y las alianzas cuando el nombre trae una pareja. */
  { blockKey: 'hero', variantKey: 'frame', name: 'Marco', description: 'Portada con marco dibujado' },
  /* La décima, para `gala`, y la segunda pensada para unos XV. La corona va escrita en el
     componente —como el «XV» de `hero.quince`—, así que es de ese tipo de evento: donde aquella
     hace del número el titular, esta lo hace del nombre. */
  { blockKey: 'hero', variantKey: 'crown', name: 'Corona', description: 'Portada con corona (XV)' },
  { blockKey: 'story', variantKey: 'image-left', name: 'Foto a la izquierda', description: 'Historia con imagen a la izquierda' },
  { blockKey: 'story', variantKey: 'image-right', name: 'Foto a la derecha', description: 'Historia con imagen a la derecha' },
  { blockKey: 'story', variantKey: 'centered', name: 'Centrada', description: 'Historia centrada' },
  { blockKey: 'story', variantKey: 'overlay', name: 'Sobre la foto', description: 'Historia sobre la imagen' },
  /* La quinta, y la que hizo falta para darle historia a `botanical`: las otras cuatro estaban
     repartidas una por plantilla, y la regla de exclusividad no deja reusar ninguna. Es la única
     en que el texto envuelve la fotografía en lugar de ponerse al lado o encima. */
  { blockKey: 'story', variantKey: 'pressed', name: 'Lámina', description: 'Historia con lámina montada al margen' },
  /* La sexta, para `silk`: la copia torcida y con sombra, encabalgada sobre la hoja del relato.
     Es la única en que la fotografía es un objeto encima del papel y no una columna, un fondo o
     una lámina dentro del pliego. */
  { blockKey: 'story', variantKey: 'mounted', name: 'Instantánea', description: 'Historia con instantánea montada' },
  /* La séptima, para `monochrome`: la alocución centrada, con la entradilla en negrita y sin
     fotografía. Es la única que ignora la imagen a propósito — ver su archivo. */
  { blockKey: 'story', variantKey: 'greeting', name: 'Saludo', description: 'Historia como saludo centrado' },
  /* La octava, para `sketch`: el saludo con lazo, la foto de banda con el canto ondulado del tema
     y el texto centrado. */
  { blockKey: 'story', variantKey: 'bow', name: 'Lazo', description: 'Historia con banda ondulada y lazo' },
  { blockKey: 'calendar', variantKey: 'month', name: 'Mes', description: 'Calendario del mes en lámina' },
  /* El segundo calendario, y el primero desde que existe el bloque. Se escribió al saber qué
     cambia de verdad entre dos —la lámina impresa contra la hoja de agenda— y no antes, que es la
     regla que evita que un bloque engorde con variaciones de lo mismo. */
  { blockKey: 'calendar', variantKey: 'sheet', name: 'Tira', description: 'Fecha en tira de siete días' },
  /* La tercera, para `sketch`: la semana real del evento, con las iniciales de los días. Es la
     única que no centra el día del evento, y por eso puede decir en qué día de la semana cae. */
  { blockKey: 'calendar', variantKey: 'week', name: 'Semana', description: 'Semana del evento, con iniciales' },
  /* La cuarta, para `gala`, y la única sin retícula: la fecha compuesta como dato tipográfico,
     con la cifra del día a cuerpo de cartel entre dos filetes. Un calendario sin calendario no es
     una contradicción — el bloque guarda un instante y cada variante decide cómo se enseña. */
  { blockKey: 'calendar', variantKey: 'band', name: 'Banda', description: 'Fecha en banda grabada' },
  /*
   * Las tres siguientes salieron de golpe, y de una carencia concreta: `editorial`, `cinematic` y
   * `silk` eran las tres estructuras del catálogo **sin sección de fecha**, y no por descuido —
   * cuando se compusieron, el bloque tenía una variante o dos y las llevaban otras plantillas—.
   * La regla de exclusividad obligaba entonces a escribir tres, y escribirlas obligó a la
   * pregunta buena: qué puede hacer un calendario que las cuatro que había no hagan. La respuesta
   * no fue otra retícula. Fue dejar de repartir días en casillas.
   */
  /* La quinta, para `editorial`: el mes como una escala graduada —una marca por día, las largas
     cada cinco, folios en los extremos y el día señalado colgando del eje con su pie—. Es el
     recurso con el que una revista cuenta una magnitud, que es el lenguaje de esa estructura. */
  { blockKey: 'calendar', variantKey: 'scale', name: 'Escala', description: 'Escala graduada del mes' },
  /* La sexta, para `cinematic`, y la única circular: el aro con una marca por día, el arco
     recorrido hasta el señalado y la cifra en el centro. Una sola figura por pantalla, que es lo
     que esa plantilla pide de cada sección. */
  { blockKey: 'calendar', variantKey: 'dial', name: 'Esfera', description: 'Esfera del mes con el día señalado' },
  /* La séptima, para `silk`, y la única que es **un objeto**: la hoja de taco sobre su pila, con
     la cabecera de color, la línea de troquel y la sombra del tema. Las otras seis son tinta
     sobre la página; esta compone por planos, como el resto de esa estructura. */
  { blockKey: 'calendar', variantKey: 'pad', name: 'Taco', description: 'Hoja de taco de calendario' },
  { blockKey: 'details', variantKey: 'cards', name: 'Tarjetas', description: 'Detalles en tarjetas' },
  { blockKey: 'details', variantKey: 'list', name: 'Lista', description: 'Detalles en lista' },
  { blockKey: 'details', variantKey: 'split', name: 'Dos columnas', description: 'Detalles a dos columnas' },
  { blockKey: 'details', variantKey: 'panel', name: 'Panel', description: 'Detalles en panel de color' },
  /* La quinta, y la que hizo falta para darle detalles a `botanical`: las otras cuatro estaban
     repartidas una por plantilla y la regla de exclusividad no deja reusar ninguna. */
  { blockKey: 'details', variantKey: 'program', name: 'Programa', description: 'Detalles en programa de mano' },
  /* La sexta, para `silk`. La referencia de esa plantilla no tiene sección de detalles, así que
     se compone con su propio material: una ficha por dato, a ancho completo y con la placa
     cuadrada al margen. Se lee de arriba abajo, mientras que la rejilla de `cards` se abarca de
     un vistazo. */
  { blockKey: 'details', variantKey: 'stack', name: 'Fichas', description: 'Detalles en fichas apiladas' },
  /* La séptima, para `monochrome`, y la única sin ninguna pieza gráfica: icono suelto, rótulo en
     acento y texto sobre el papel. */
  { blockKey: 'details', variantKey: 'notes', name: 'Notas', description: 'Detalles como notas al margen' },
  /* La octava, para `sketch`: cada dato en una pegatina con el icono dentro de una mancha
     irregular, la misma forma que las muestras de su código de vestimenta. */
  { blockKey: 'details', variantKey: 'stickers', name: 'Pegatinas', description: 'Detalles en pegatinas' },
  /* La novena, para `gala`, y la única centrada en un eje: el dibujo arriba, el rótulo en
     versalitas y un filete corto entre un aviso y el siguiente. */
  { blockKey: 'details', variantKey: 'column', name: 'Columna', description: 'Detalles en columna centrada' },
  /*
   * Seis formas de enseñar una paleta, una por plantilla.
   *
   * El bloque tenía una sola —`palette`— y por eso solo `botanical` lo llevaba: darlo a las otras
   * obligaba a que compartieran variante, que es justo lo que la regla de exclusividad impide.
   * Las cinco nuevas no son variaciones de la fila de círculos: cambia qué es una muestra, y con
   * ello qué invita a hacer la sección.
   *
   * Ninguna lleva `minPlanRank`. El bloque ya cuelga de `codigo_vestimenta`, que es de Plus en
   * adelante, y además son la composición de partida de seis plantillas del catálogo: una
   * variante de pago ahí las volvería imposibles de montar.
   */
  { blockKey: 'dresscode', variantKey: 'palette', name: 'Paleta', description: 'Vestimenta con paleta de color' },
  { blockKey: 'dresscode', variantKey: 'cards', name: 'Muestrario', description: 'Vestimenta en fichas de muestrario' },
  { blockKey: 'dresscode', variantKey: 'chart', name: 'Imprenta', description: 'Vestimenta en carta de imprenta' },
  { blockKey: 'dresscode', variantKey: 'thread', name: 'Cuentas', description: 'Vestimenta en hilo de cuentas' },
  { blockKey: 'dresscode', variantKey: 'bands', name: 'Franjas', description: 'Vestimenta en franjas a sangre' },
  /* La sexta, para `silk`: el muestrario de telas, un retal apaisado por renglón. Sin nombres el
     retal se lleva la ficha entera, que es lo que la salva con una paleta sin rotular. */
  { blockKey: 'dresscode', variantKey: 'swatches', name: 'Telas', description: 'Vestimenta en muestrario de telas' },
  /* La séptima, para `monochrome`: los discos grandes como una sola pieza y los nombres corridos
     en un pie. Separa el color de su nombre a propósito — ver su archivo. */
  { blockKey: 'dresscode', variantKey: 'discs', name: 'Discos', description: 'Vestimenta en discos de color' },
  /* La octava, para `sketch`, y la única cuya muestra no es una figura geométrica: manchas de
     contorno irregular, con el candelabro dibujado junto a la instrucción. */
  { blockKey: 'dresscode', variantKey: 'drops', name: 'Manchas', description: 'Vestimenta en manchas de color' },
  /* La novena, para `gala`, y la única donde la paleta no manda: la instrucción a cuerpo de
     rótulo —«FORMAL»— y los tonos en una fila de puntos. Es el caso que faltaba: el evento cuyo
     código de vestimenta es una sola palabra y no una gama. */
  { blockKey: 'dresscode', variantKey: 'label', name: 'Etiqueta', description: 'Vestimenta en etiqueta' },
  { blockKey: 'schedule', variantKey: 'vertical', name: 'Línea de tiempo', description: 'Línea de tiempo alternada' },
  { blockKey: 'schedule', variantKey: 'horizontal', name: 'Cinta', description: 'Cinta horizontal', minPlanRank: 2 },
  { blockKey: 'schedule', variantKey: 'agenda', name: 'Programa', description: 'Programa impreso' },
  { blockKey: 'schedule', variantKey: 'showcase', name: 'Destacados', description: 'Momentos destacados' },
  { blockKey: 'schedule', variantKey: 'ribbon', name: 'Lazos', description: 'Cinta con lazos' },
  { blockKey: 'schedule', variantKey: 'zigzag', name: 'Zigzag', description: 'Momentos en zigzag' },
  { blockKey: 'schedule', variantKey: 'itinerary', name: 'Iconos', description: 'Itinerario con iconos al margen' },
  /* El octavo, para `silk`, y el único sin hilo: una ficha por momento con la hora en un
     medallón. La columna de medallones es lo que hace de secuencia cuando no hay línea que
     seguir. Sin `minPlanRank`: es el cronograma de partida de una plantilla del catálogo. */
  { blockKey: 'schedule', variantKey: 'cards', name: 'Fichas', description: 'Programa en fichas' },
  /* El noveno, para `monochrome`: la cifra al margen y el filete solo bajo el texto. Sin
     `minPlanRank`: es el cronograma de partida de una plantilla del catálogo. */
  { blockKey: 'schedule', variantKey: 'hours', name: 'Por horas', description: 'Programa por horas, sin retícula' },
  /* El décimo, para `gala`: la hora en un margen, el rótulo en el otro y una guía punteada
     cruzando el hilo. Sin `minPlanRank`: es el cronograma de partida de una plantilla. */
  { blockKey: 'schedule', variantKey: 'leaders', name: 'Punteado', description: 'Itinerario con guías punteadas' },
  { blockKey: 'gallery', variantKey: 'parallax', name: 'Parallax', description: 'Galería con parallax' },
  { blockKey: 'gallery', variantKey: 'grid', name: 'Cuadrícula', description: 'Galería en cuadrícula' },
  { blockKey: 'gallery', variantKey: 'carousel', name: 'Pasarela', description: 'Pasarela infinita' },
  { blockKey: 'gallery', variantKey: 'masonry', name: 'Mampostería', description: 'Galería en mampostería', minPlanRank: 2 },
  { blockKey: 'gallery', variantKey: 'mosaic', name: 'Mosaico', description: 'Galería en mosaico' },
  { blockKey: 'gallery', variantKey: 'polaroid', name: 'Polaroid', description: 'Galería polaroid' },
  { blockKey: 'gallery', variantKey: 'editorial', name: 'Editorial', description: 'Galería de pliego editorial' },
  { blockKey: 'gallery', variantKey: 'cinematic', name: 'Cinematográfica', description: 'Galería cinematográfica' },
  /* La novena, por lo mismo que `story.pressed`: de las cuatro que quedaban libres, ninguna era
     papelería —todas son retículas de interfaz— y junto a `hero.framed` se leían como la sección
     de otra invitación. Sin `minPlanRank`: es la galería de partida de una plantilla del catálogo,
     y una variante de Plus ahí la volvería imposible de montar para un cliente de Esencial. */
  { blockKey: 'gallery', variantKey: 'plates', name: 'Láminas', description: 'Galería de láminas montadas' },
  /* La décima, para `silk`: el collage de dos columnas desfasadas con remate a todo el ancho. El
     mosaico que llevaba antes reparte por tamaño —una destacada y el resto—; este reparte por
     altura, y es lo que hace que un puñado de fotos se lea como un montaje y no como una
     cuadrícula. Sin `minPlanRank`: es la galería de partida de una plantilla del catálogo. */
  { blockKey: 'gallery', variantKey: 'offset', name: 'Desfasada', description: 'Galería en columnas desfasadas' },
  { blockKey: 'location', variantKey: 'single', name: 'Pantalla completa', description: 'Sede a pantalla completa' },
  { blockKey: 'location', variantKey: 'single-split', name: 'Foto al lado', description: 'Sede con foto al lado' },
  { blockKey: 'location', variantKey: 'single-card', name: 'Tarjeta', description: 'Sede en tarjeta' },
  { blockKey: 'location', variantKey: 'single-plate', name: 'Lámina', description: 'Sede con lámina fotográfica' },
  { blockKey: 'location', variantKey: 'dual-venue', name: 'Dos columnas', description: 'Dos sedes en columnas' },
  { blockKey: 'location', variantKey: 'dual-journey', name: 'Recorrido', description: 'Dos sedes como recorrido' },
  { blockKey: 'location', variantKey: 'dual-stacked', name: 'Franjas', description: 'Dos sedes en franjas' },
  /* El octavo, para `monochrome`: la sede sin tarjeta, con la foto flotando y los datos sobre el
     papel. Es a `single-card` lo que `calendar.sheet` es a `calendar.month`. */
  { blockKey: 'location', variantKey: 'single-open', name: 'Al aire', description: 'Sede al aire, sin tarjeta' },
  /* La novena, para `sketch`: la mesa puesta dibujada ilustra la sección y la fotografía entra
     debajo si la hay. Es la única donde la foto es opcional de verdad y no deja hueco. */
  { blockKey: 'location', variantKey: 'single-scene', name: 'Escena', description: 'Sede con escena dibujada' },
  /* La décima, para `gala`: la hora abre la ficha y el nombre va entre dos filetes, como una
     placa. */
  { blockKey: 'location', variantKey: 'single-plaque', name: 'Placa', description: 'Sede en placa grabada' },
  /*
   * Las cinco son FORMAS, no mecanismos. A dónde va el botón —al WhatsApp del organizador o a la
   * plataforma— es contenido del evento y lo limita el plan al guardarlo, no el catálogo: por
   * eso no hay una variante «por WhatsApp» y otra «con formulario». Las que existían con esos
   * nombres se retiran en `RETIRED_VARIANTS`.
   */
  { blockKey: 'rsvp', variantKey: 'card', name: 'Tarjeta', description: 'Confirmación en tarjeta' },
  { blockKey: 'rsvp', variantKey: 'panel', name: 'Panel', description: 'Confirmación en panel de color' },
  { blockKey: 'rsvp', variantKey: 'ticket', name: 'Pase', description: 'Confirmación con forma de pase' },
  { blockKey: 'rsvp', variantKey: 'reply-card', name: 'R.S.V.P.', description: 'Tarjeta de respuesta R.S.V.P.' },
  { blockKey: 'rsvp', variantKey: 'postcard', name: 'Postal', description: 'Confirmación en postal' },
  { blockKey: 'rsvp', variantKey: 'torn', name: 'Papel rasgado', description: 'Confirmación en papel rasgado' },
  /* La séptima, para `silk`, y la única de dos planos: la tarjeta encimada en la costura entre el
     papel y la banda del final —la fotografía cuando la hay, el color principal cuando no—. */
  { blockKey: 'rsvp', variantKey: 'raised', name: 'Encimada', description: 'Confirmación en tarjeta encimada' },
  /* La octava, para `monochrome`, y la única que no encierra la petición en ninguna pieza: un
     filete, el rótulo y el botón. */
  { blockKey: 'rsvp', variantKey: 'hairline', name: 'Filete', description: 'Confirmación al aire, con filete' },
  /* La novena, para `gala`: doble filete alrededor y ningún fondo propio. Sobre un papel oscuro,
     una tarjeta clara abre un agujero de luz; un cartucho grabado, no. */
  { blockKey: 'rsvp', variantKey: 'engraved', name: 'Cartucho', description: 'Confirmación en cartucho grabado' },
  { blockKey: 'closing', variantKey: 'split', name: 'Dos columnas', description: 'Cierre a dos columnas' },
  { blockKey: 'closing', variantKey: 'letter', name: 'Carta', description: 'Cierre como carta que se abre' },
  { blockKey: 'closing', variantKey: 'horizon', name: 'Horizonte', description: 'Cierre a pantalla completa' },
  { blockKey: 'closing', variantKey: 'envelope', name: 'Sobre', description: 'Cierre en sobre con tarjeta' },
  { blockKey: 'closing', variantKey: 'album', name: 'Álbum', description: 'Cierre en página de álbum' },
  /* El sexto, para `silk`: la nota apoyada en el papel, con el medallón del icono encabalgado
     sobre la fotografía. No dibuja ningún objeto, al revés que la carta y el sobre. */
  { blockKey: 'closing', variantKey: 'note', name: 'Nota', description: 'Cierre en nota sobre tarjeta' },
  /* El séptimo, para `monochrome`: la despedida entera en caligrafía y la firma en versalitas. Es
     el único que invierte la jerarquía tipográfica del bloque. */
  { blockKey: 'closing', variantKey: 'script', name: 'Caligrafía', description: 'Cierre en caligrafía' },
  /* El octavo, para `sketch`, y el único simétrico: dos ramilletes espejados a los lados de la
     firma. */
  { blockKey: 'closing', variantKey: 'bouquet', name: 'Ramilletes', description: 'Cierre entre ramilletes' },
  /* El noveno, para `gala`, y el único que envuelve el texto: dos ramas enfrentadas cerrando una
     guirnalda alrededor de la despedida. */
  { blockKey: 'closing', variantKey: 'wreath', name: 'Guirnalda', description: 'Cierre en guirnalda' },
  { blockKey: 'footer', variantKey: 'centered', name: 'Centrado', description: 'Pie centrado' },
  { blockKey: 'footer', variantKey: 'ribbon', name: 'Cinta', description: 'Pie en cinta de color' },
  { blockKey: 'footer', variantKey: 'marquee', name: 'Marquesina', description: 'Pie con rótulo en movimiento' },
  /*
   * Sin `minPlanRank`, igual que las otras dos del bloque y a diferencia de las galerías o
   * los cronogramas de pago. No es un descuido: son el pie **por defecto** de dos plantillas
   * del catálogo, y una variante de Plus en la composición de una plantilla base la volvería
   * imposible de montar para un cliente de Esencial.
   */
  { blockKey: 'footer', variantKey: 'colophon', name: 'Colofón', description: 'Pie en colofón editorial' },
  { blockKey: 'footer', variantKey: 'sprig', name: 'Ramitas', description: 'Pie en hoja rasgada con ramitas' },
  /* El sexto, para `silk`, y por lo mismo que los dos de arriba: sin él la plantilla nueva tenía
     que repetir un pie. Es el único que cierra en oscuro y centrado —la lámina del color
     principal con el monograma dentro de un doble cerco—; la cinta de `ribbon` también se tiñe,
     pero es de un solo renglón y reparte el contenido a los dos lados. */
  { blockKey: 'footer', variantKey: 'seal', name: 'Sello', description: 'Pie en lámina con sello' },
  /* El séptimo, para `monochrome`: un filete, el nombre en versalitas y nada más. Sin monograma,
     que es lo que lo separa de `centered`. */
  { blockKey: 'footer', variantKey: 'rule', name: 'Filete', description: 'Pie de un filete' },
  /* El octavo, para `sketch`: la franja del color principal bajo una onda, con el nombre vaciado
     dejando ver el color a través. */
  { blockKey: 'footer', variantKey: 'wave', name: 'Onda', description: 'Pie en franja ondulada' },
  /* El noveno, para `gala`, y el único enmarcado por los cuatro lados: el cartucho de doble
     filete con la corona encabalgada arriba. */
  { blockKey: 'footer', variantKey: 'frame', name: 'Cartucho', description: 'Pie en cartucho grabado' },

  /*
   * Las doce de `arbor`, la décima estructura, juntas y no repartidas por bloque: salen de una
   * misma idea —todo lo que se mira va dentro de un arco y la vegetación lo desborda— y leerlas
   * seguidas es la forma de comprobar que es una sola. Ver la plantilla más abajo.
   *
   * Sin `minPlanRank` salvo la bienvenida, por la razón de siempre: son la composición de partida
   * de una plantilla del catálogo, y una variante de Plus en ella la haría imposible de montar
   * para Esencial.
   */
  { blockKey: 'welcome', variantKey: 'arbor', name: 'Arco botánico', description: 'Bienvenida bajo un arco botánico', minPlanRank: 2 },
  { blockKey: 'hero', variantKey: 'arch', name: 'Arco', description: 'Portada con retrato en arco' },
  { blockKey: 'story', variantKey: 'dedication', name: 'Dedicatoria', description: 'Historia como dedicatoria' },
  { blockKey: 'calendar', variantKey: 'countdown', name: 'Renglón', description: 'Fecha en un renglón con cuenta regresiva' },
  { blockKey: 'location', variantKey: 'arch', name: 'Arco', description: 'Sedes dentro de un arco' },
  { blockKey: 'schedule', variantKey: 'vine', name: 'Tallo', description: 'Itinerario en tallo con hojas alternas' },
  { blockKey: 'gallery', variantKey: 'arch', name: 'Arco', description: 'Galería de una foto en arco' },
  { blockKey: 'details', variantKey: 'script', name: 'Manuscrito', description: 'Detalles con rótulo manuscrito' },
  { blockKey: 'dresscode', variantKey: 'arches', name: 'Arcada', description: 'Vestimenta en arcada de colores' },
  { blockKey: 'rsvp', variantKey: 'arch', name: 'Arco', description: 'Confirmación bajo un arco' },
  { blockKey: 'closing', variantKey: 'canopy', name: 'Ramas', description: 'Cierre bajo ramas colgantes' },
  { blockKey: 'footer', variantKey: 'arch', name: 'Monograma', description: 'Pie con monograma en arco' },
  { blockKey: 'welcome', variantKey: 'ribbon', name: 'Moño', description: 'Bienvenida en tarjeta con moño', minPlanRank: 2 },
  { blockKey: 'hero', variantKey: 'polaroid', name: 'Polaroid', description: 'Portada con retrato en polaroid' },
  { blockKey: 'story', variantKey: 'quote', name: 'Cita', description: 'Historia como cita destacada' },
  { blockKey: 'calendar', variantKey: 'strip', name: 'Franja', description: 'Fecha en franja con cuenta en cuentas' },
  { blockKey: 'location', variantKey: 'polaroid', name: 'Polaroids', description: 'Sedes en polaroids' },
  { blockKey: 'schedule', variantKey: 'bubbles', name: 'Medallones', description: 'Itinerario en medallones rellenos' },
  { blockKey: 'gallery', variantKey: 'stack', name: 'Pila', description: 'Galería en montón de polaroids' },
  { blockKey: 'details', variantKey: 'row', name: 'Pictogramas', description: 'Detalles en fila de pictogramas' },
  { blockKey: 'dresscode', variantKey: 'petals', name: 'Pétalos', description: 'Vestimenta en flor de colores' },
  { blockKey: 'rsvp', variantKey: 'bow', name: 'Moño', description: 'Confirmación «RSVP» con moño' },
  { blockKey: 'closing', variantKey: 'bloom', name: 'Flor', description: 'Cierre con flor de tallo largo' },
  { blockKey: 'footer', variantKey: 'band', name: 'Contactos', description: 'Pie en franja con contactos en círculo' },

  /*
   * Las doce de `coquette`, la duodécima estructura: casi todo va en una tarjeta de dos filetes
   * atada con un moño de línea (`shared/BowCard.tsx`), sobre papel rosado y con rosas de un solo
   * trazo desbordando las esquinas. Ver la plantilla más abajo.
   */
  { blockKey: 'welcome', variantKey: 'keepsake', name: 'Recuerdo', description: 'Bienvenida en tarjeta atada con moño', minPlanRank: 2 },
  { blockKey: 'hero', variantKey: 'tiara', name: 'Tiara', description: 'Portada en tarjeta con rótulo en arco y tiara' },
  { blockKey: 'story', variantKey: 'keepsake', name: 'Recuerdo', description: 'Historia en tarjeta prendida a una foto' },
  { blockKey: 'calendar', variantKey: 'clock', name: 'Reloj', description: 'Fecha con «Faltan» y reloj de dos puntos' },
  { blockKey: 'location', variantKey: 'vignette', name: 'Viñetas', description: 'Sedes en tarjetas con dibujo' },
  { blockKey: 'schedule', variantKey: 'hearts', name: 'Corazones', description: 'Itinerario con la hora en un corazón' },
  { blockKey: 'gallery', variantKey: 'filmstrip', name: 'Fotomatón', description: 'Galería en tira de fotomatón' },
  { blockKey: 'details', variantKey: 'ribbons', name: 'Tarjetas atadas', description: 'Detalles en tarjetas atadas, de dos en dos' },
  { blockKey: 'dresscode', variantKey: 'atelier', name: 'Atelier', description: 'Vestimenta en tarjeta con vestido dibujado' },
  { blockKey: 'rsvp', variantKey: 'envelope', name: 'Sobre atado', description: 'Confirmación con sobre atado' },
  { blockKey: 'closing', variantKey: 'tiara', name: 'Coronado', description: 'Cierre con retrato coronado' },
  { blockKey: 'footer', variantKey: 'numeral', name: 'Quince', description: 'Pie con el nombre sobre un «15»' },
  /*
   * `scrapbook`: el álbum de papel kraft cosido con un hilo rojo. Sin `minPlanRank`, como todas
   * las de composición base: una variante de Plus en la plantilla la haría imposible de montar
   * para Esencial.
   */
  { blockKey: 'hero', variantKey: 'scrapbook', name: 'Álbum', description: 'Portada de álbum con polaroids apiladas' },
  { blockKey: 'story', variantKey: 'taped', name: 'Recorte', description: 'Historia con recorte pegado con cinta' },
  { blockKey: 'calendar', variantKey: 'torn', name: 'Papel rasgado', description: 'Semana en papel rasgado con el día en un corazón' },
  { blockKey: 'schedule', variantKey: 'thread', name: 'Hilo rojo', description: 'Itinerario cosido con hilo rojo y pegatinas' },
  { blockKey: 'location', variantKey: 'snapshot', name: 'Instantáneas', description: 'Sede con su foto en polaroids' },
  { blockKey: 'gallery', variantKey: 'taped', name: 'Pegadas', description: 'Galería de polaroids pegadas con cinta' },
  { blockKey: 'dresscode', variantKey: 'taped', name: 'Muestras', description: 'Vestimenta en muestras pegadas con cinta' },
  { blockKey: 'rsvp', variantKey: 'lined', name: 'Hoja rayada', description: 'Confirmación en hoja rayada' },
  { blockKey: 'closing', variantKey: 'signed', name: 'Firmado', description: 'Cierre firmado a mano' },
  /*
   * `nocturne`: azul medianoche, frambuesa y oro viejo, con flores de acuarela de Redouté (dominio
   * público, `wedding/watercolor`) que no se tiñen con el tema. Sin `minPlanRank` salvo la
   * bienvenida, como todas: es composición base y una variante de Plus la haría imposible de
   * montar para Esencial. La bienvenida sí lo lleva porque la sección entera es de Plus.
   */
  { blockKey: 'welcome', variantKey: 'vow', name: 'Nocturno', description: 'Bienvenida en la noche con ramos que giran', minPlanRank: 2 },
  { blockKey: 'hero', variantKey: 'halfmoon', name: 'Media luna', description: 'Portada en azul con la foto como media luna' },
  { blockKey: 'protagonists', variantKey: 'hexagon', name: 'Hexágono', description: 'Retratos en hexágono dorado con ramos de acuarela' },
  { blockKey: 'story', variantKey: 'ceremony', name: 'Capitulares', description: 'Historia con la dedicatoria en capitulares' },
  { blockKey: 'calendar', variantKey: 'numerals', name: 'Numerales', description: 'Cuenta atrás en numerales grandes' },
  { blockKey: 'location', variantKey: 'crested', name: 'Barroco', description: 'Sedes en tarjetas con remates barrocos' },
  { blockKey: 'schedule', variantKey: 'medallion', name: 'Titulares', description: 'Itinerario con la hora como titular' },
  { blockKey: 'gallery', variantKey: 'inset', name: 'Zoom', description: 'Galería en panel azul con entrada en zoom' },
  { blockKey: 'details', variantKey: 'framed', name: 'Medallón', description: 'Detalles en tarjetas con medallón encabalgado' },
  { blockKey: 'dresscode', variantKey: 'hexagons', name: 'Hexágonos', description: 'Vestimenta en hexágonos con filete dorado' },
  { blockKey: 'rsvp', variantKey: 'celebration', name: 'Celebración', description: 'Confirmación sobre foto con tarjeta encabalgada' },
  { blockKey: 'closing', variantKey: 'watermark', name: 'Marca de agua', description: 'Cierre con la firma como marca de agua' },
  { blockKey: 'footer', variantKey: 'midnight', name: 'Medianoche', description: 'Pie en la noche con el monograma en un corazón' },
  /* terracota: boda boho con manchas de barro, marcos abombados y rotulación a pincel. */
  { blockKey: 'welcome', variantKey: 'bouquet', name: 'Ramo', description: 'Bienvenida en crema con el ramo atado y los nombres en rótulo', minPlanRank: 2 },
  { blockKey: 'hero', variantKey: 'blob', name: 'Orgánica', description: 'Portada con la foto en marco abombado sobre manchas de barro' },
  { blockKey: 'protagonists', variantKey: 'balloons', name: 'Globos', description: 'Novios en marcos abombados con globos de corazón' },
  { blockKey: 'calendar', variantKey: 'doodle', name: 'Garabato', description: 'Mes en tarjeta abombada con el día rodeado por un corazón' },
  { blockKey: 'story', variantKey: 'slides', name: 'Relato', description: 'Historia en tarjeta sobre foto, párrafo a párrafo' },
  { blockKey: 'location', variantKey: 'arches', name: 'Laurel', description: 'Sedes en tarjetas abombadas con laurel' },
  { blockKey: 'schedule', variantKey: 'doodle', name: 'Sendero', description: 'Itinerario en sendero de puntos con manchas de barro' },
  { blockKey: 'gallery', variantKey: 'squircle', name: 'Orgánica', description: 'Galería en rejilla de marcos abombados' },
  { blockKey: 'details', variantKey: 'blobs', name: 'Orgánico', description: 'Detalles en tarjetas abombadas con el icono en una mancha' },
  { blockKey: 'dresscode', variantKey: 'blobs', name: 'Gotas', description: 'Vestimenta en gotas de color' },
  { blockKey: 'gifts', variantKey: 'card', name: 'Tarjeta', description: 'Mesa de regalos en tarjeta sobre foto' },
  { blockKey: 'rsvp', variantKey: 'balloons', name: 'Globos', description: 'Confirmación en tarjeta con globos de corazón' },
  { blockKey: 'closing', variantKey: 'hashtag', name: 'Etiqueta', description: 'Cierre con la etiqueta de la boda y la foto en marco orgánico' },
  { blockKey: 'footer', variantKey: 'bouquet', name: 'Ramo', description: 'Pie en crema con el ramo atado y los nombres en rótulo' },
  /*
   * `mirador`: todos los fondos en parallax. Las fotos se quedan atrás como ventanas y el papel
   * lleva un campo de color y una palabra gigante que se desplazan a otra velocidad. Ver
   * `shared/Parallax.tsx` y `shared/mirador-parts.tsx`. Sin `minPlanRank`: es composición base.
   */
  { blockKey: 'hero', variantKey: 'depth', name: 'Profundidad', description: 'Portada a pantalla completa con la foto en parallax y los nombres en tres planos' },
  { blockKey: 'story', variantKey: 'depth', name: 'Profundidad', description: 'Historia sobre papel con la palabra gigante a la deriva' },
  { blockKey: 'protagonists', variantKey: 'depth', name: 'Profundidad', description: 'Protagonistas a pantalla completa, una foto en parallax por persona' },
  { blockKey: 'calendar', variantKey: 'depth', name: 'Profundidad', description: 'Fecha con el día gigante en parallax y cuenta regresiva' },
  { blockKey: 'location', variantKey: 'depth', name: 'Ventanas', description: 'Sedes como ventanas en parallax con tarjeta flotante' },
  { blockKey: 'schedule', variantKey: 'depth', name: 'Filete', description: 'Itinerario en filete vertical sobre papel en parallax' },
  { blockKey: 'gallery', variantKey: 'depth', name: 'Ventanas', description: 'Galería de ventanas, cada foto con su propio parallax' },
  { blockKey: 'details', variantKey: 'depth', name: 'Profundidad', description: 'Detalles sobre foto en parallax' },
  { blockKey: 'dresscode', variantKey: 'depth', name: 'Flotante', description: 'Vestimenta en discos de color que flotan a distinta velocidad' },
  { blockKey: 'gifts', variantKey: 'depth', name: 'Profundidad', description: 'Mesa de regalos sobre papel en parallax' },
  { blockKey: 'rsvp', variantKey: 'depth', name: 'Profundidad', description: 'Confirmación en tarjeta sobre foto en parallax' },
  { blockKey: 'closing', variantKey: 'depth', name: 'Profundidad', description: 'Cierre a pantalla completa con la foto en parallax' },
  { blockKey: 'footer', variantKey: 'depth', name: 'Deriva', description: 'Pie oscuro con los nombres a la deriva' },
  /*
   * `matine`: la boda como película antigua en blanco y negro —grano, rayones, parpadeo y saltos
   * de cuadro—, con intertítulos de cine mudo, boletos de papel y el contador de proyector. Ver
   * `shared/film-parts.tsx`. La bienvenida pide el plan de las demás bienvenidas.
   */
  { blockKey: 'welcome', variantKey: 'reel', name: 'Función', description: 'Bienvenida de cine: cartel de la función y cuenta 3, 2, 1 de proyector', minPlanRank: 2 },
  { blockKey: 'hero', variantKey: 'reel', name: 'Cine', description: 'Portada proyectada en blanco y negro, en pantalla panorámica con perforaciones' },
  { blockKey: 'story', variantKey: 'reel', name: 'Iris', description: 'Historia en plano anclado que se cierra en iris sobre la cinta' },
  { blockKey: 'protagonists', variantKey: 'reel', name: 'Reparto', description: 'El reparto: una escena proyectada por persona con su crédito' },
  { blockKey: 'calendar', variantKey: 'reel', name: 'Intertítulo', description: 'Fecha en un intertítulo con el contador de proyector' },
  { blockKey: 'location', variantKey: 'reel', name: 'Boleto', description: 'Sedes como escenas, con los datos en un boleto de cine' },
  { blockKey: 'schedule', variantKey: 'reel', name: 'Cartelera', description: 'Itinerario como cartelera, con una tira de película de línea de tiempo' },
  { blockKey: 'gallery', variantKey: 'reel', name: 'Contactos', description: 'Hoja de contactos: fotogramas en blanco y negro que recuperan el color al llegar a ellos' },
  { blockKey: 'dresscode', variantKey: 'reel', name: 'Fotogramas', description: 'Vestimenta en un intertítulo, los tonos en fotogramas de color' },
  { blockKey: 'details', variantKey: 'reel', name: 'Subtítulos', description: 'Detalles en cartones de subtítulo sobre una escena proyectada' },
  { blockKey: 'gifts', variantKey: 'reel', name: 'Boletos', description: 'Mesa de regalos en boletos de cine sobre papel' },
  { blockKey: 'rsvp', variantKey: 'reel', name: 'Admisión', description: 'Confirmación en un boleto de admisión sobre una escena' },
  { blockKey: 'closing', variantKey: 'reel', name: 'Fin', description: 'Cierre «Fin» con el iris cerrándose sobre la última escena' },
  { blockKey: 'footer', variantKey: 'reel', name: 'Créditos', description: 'Créditos finales con la tira de película en los bordes' },
  /*
   * El álbum de los invitados tiene una sola variante y la comparten todas las plantillas (ver
   * `assertTemplateVariantsAreExclusive`): sus instantáneas son ilustraciones que toman el color
   * del tema, así que se ven propias en cualquiera.
   */
  { blockKey: 'album', variantKey: 'polaroids', name: 'Instantáneas', description: 'Anuncio del álbum con tres instantáneas que caen sobre la mesa' },
];

/**
 * Variantes que se dan de baja del catálogo, y por qué cuesta más que borrarlas.
 *
 * `rsvp.whatsapp` y `rsvp.form` no eran dos diseños: eran dos **mecanismos** —a dónde va el
 * botón— disfrazados de entradas del registro. Eso hoy es contenido del evento
 * (`destination`, en `domain/invitation/blocks/rsvp.ts`), así que el catálogo se quedaba con dos
 * opciones que prometían algo que la variante no decide.
 *
 * No se pueden borrar sin más: `event_blocks.variant_id` las referencia con `ON DELETE RESTRICT`
 * —a propósito, para que nadie deje una invitación publicada apuntando a una variante que ya no
 * existe—. Por eso el seed primero **reapunta** los bloques que las usaran a la variante de
 * reemplazo y solo después borra. En ese orden, la baja es segura aunque haya eventos vivos.
 */
const RETIRED_VARIANTS: ReadonlyArray<{ registryIds: readonly string[]; replacedBy: string }> = [
  { registryIds: ['rsvp.whatsapp', 'rsvp.form'], replacedBy: 'rsvp.card' },
  /*
   * `closing.phone` dibujaba un teléfono con la foto publicada como en Instagram. Se leía como
   * captura de pantalla de una red social y no como invitación; `closing.hashtag` dice lo mismo
   * —la etiqueta para las fotos— con la foto en el marco de la plantilla.
   */
  { registryIds: ['closing.phone'], replacedBy: 'closing.hashtag' },
];

/** Composición de la plantilla de presentación, en el orden en que se renderiza hoy. */
/**
 * Las plantillas estructurales del catálogo.
 *
 * Una plantilla **no** es una paleta ni un tipo de evento: es una forma de componer la
 * invitación. Dos cosas la definen, y las dos son estructura:
 *
 *   1. **Qué bloques lleva y en qué orden.** `storytelling` pone la galería antes que los datos
 *      porque narra; `classic` los pone después porque informa.
 *   2. **Qué variante lleva cada bloque.** Es lo que hace que la galería de `cinematic` y la de
 *      `editorial` no se parezcan en nada: una encuadra planos a pantalla completa y la otra
 *      maqueta un pliego con folios y pies de foto.
 *
 * El tema va aparte y encima: cualquiera de las nueve se puede vestir con cualquiera de los once
 * temas. Esa separación es la que evita que el catálogo crezca por multiplicación —nueve
 * estructuras por once temas son noventa y nueve invitaciones distintas, y ni una pieza de código
 * de más—.
 *
 * Cada una declara además el **tema con el que se diseñó** (`defaultThemeKey`). No lo impone: la
 * tipografía, el color y la densidad son del tema, y cualquiera de las nueve se puede vestir con
 * cualquiera de los once. Lo que hace es que al crear un evento el tema llegue ya elegido, y que
 * quien no quiera pensarlo se lleve la combinación que el catálogo enseña.
 */
/**
 * Con qué texto nace cada bloque al crear un evento.
 *
 * Es lo que separa una plantilla **preconstruida** de una lista de huecos. Un rótulo de sección
 * —«Nuestra historia», «Confirma tu asistencia»— no se puede derivar del evento porque no es un
 * dato del evento: es cómo la plantilla lo cuenta. Y sin él el bloque no valida, así que un
 * evento recién creado se quedaría sin esa sección hasta que alguien la escribiera a mano.
 *
 * Aquí están los comunes; cada plantilla sobreescribe los que le dan carácter. El contenido de
 * verdad —nombres, fecha, sedes, fotos— no está ni puede estar aquí: vive en el evento y lo
 * proyecta `domain/invitation/event-content.ts`.
 */
const BASE_BLOCK_CONFIG: Readonly<Record<string, Record<string, unknown>>> = {
  hero: { intro: 'Con mucha alegría te invitamos a celebrar' },
  story: { eyebrow: 'Nuestra historia', title: 'Cómo llegamos hasta aquí' },
  calendar: { eyebrow: 'Reserva la fecha', title: 'El gran día' },
  details: { eyebrow: 'Detalles', title: 'Lo que necesitas saber' },
  dresscode: { eyebrow: 'Código de vestimenta', title: 'Cómo vestir' },
  schedule: { eyebrow: 'Programa', title: 'Cómo será el día', marker: 'icon' },
  gallery: { eyebrow: 'Recuerdos', title: 'Momentos' },
  location: { eyebrow: 'Ubicación', title: 'Dónde nos vemos' },
  rsvp: {
    eyebrow: 'R.S.V.P.',
    title: 'Confirma tu asistencia',
    confirmLabel: 'Confirmar por WhatsApp',
  },
  closing: { eyebrow: 'Con cariño', title: 'Tu presencia hará este día aún más especial.' },
  /* El botón al álbum arranca apagado: publicarlo en la invitación lo decide el anfitrión. */
  album: {
    eyebrow: 'Tus fotos, nuestro álbum',
    title: 'Tú también eres parte de esta historia',
    message:
      'Esa noche encontrarás un código en tu mesa: escanéalo y comparte tus fotos favoritas. Días después, todas juntas se convertirán en nuestro álbum.',
    showAlbumLink: false,
  },
};

const TEMPLATES: {
  key: string;
  name: string;
  description: string;
  /** Para qué tipos de evento se sugiere. Vacío sería «para ninguno». */
  eventTypes: readonly string[];
  /** El tema con el que se diseñó. Preselecciona; no impide ninguna combinación. */
  defaultThemeKey: string;
  isActive: boolean;
  /** Bloques en orden. La posición se deduce del índice: el orden ES la estructura. */
  blocks: readonly {
    blockKey: string;
    variantKey: string;
    isRequired?: boolean;
    /** Lo que esta plantilla dice distinto del resto. Se mezcla sobre `BASE_BLOCK_CONFIG`. */
    config?: Record<string, unknown>;
  }[];
}[] = [
  {
    key: 'classic',
    name: 'Classic',
    description:
      'La estructura completa y en el orden esperado: se presenta, cuenta, informa y despide.',
    eventTypes: [
      'wedding',
      'quince',
      'baptism',
      'presentation',
      'graduation',
      'birthday',
      'baby_shower',
      'gender_reveal',
      'corporate',
    ],
    defaultThemeKey: 'floral',
    isActive: true,
    blocks: [
      /*
       * La portada centrada y no `hero.classic`, aunque los dos nombres inviten a lo contrario.
       * Que la variante se llame «classic» y la plantilla también es una coincidencia de
       * vocabulario, no un vínculo: `hero.classic` es la foto a sangre con el texto apoyado
       * abajo —el registro de un cartel, y por eso es la portada de `cinematic`—, mientras que
       * `hero.centered` es el eje central dentro de un marco de filete, que es la retórica de una
       * participación impresa. Esta estructura es la que se elige cuando no se quiere pensar, y
       * lo que se espera entonces es la participación.
       */
      { blockKey: 'hero', variantKey: 'centered', isRequired: true },
      { blockKey: 'story', variantKey: 'image-left' },
      { blockKey: 'details', variantKey: 'cards' },
      { blockKey: 'dresscode', variantKey: 'cards' },
      { blockKey: 'schedule', variantKey: 'vertical' },
      { blockKey: 'gallery', variantKey: 'grid' },
      /* Iglesia y salón, una al lado de la otra: la composición esperada de una boda, y la que
         hace que esta sea la estructura por defecto. */
      { blockKey: 'location', variantKey: 'dual-venue' },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'card', isRequired: true },
      { blockKey: 'closing', variantKey: 'split' },
      { blockKey: 'footer', variantKey: 'centered', isRequired: true },
    ],
  },
  {
    key: 'editorial',
    name: 'Editorial',
    description:
      'Lenguaje de revista: maqueta de pliego, folios, pies de foto a la vista y papelería impresa.',
    eventTypes: ['wedding', 'quince', 'graduation', 'corporate'],
    defaultThemeKey: 'elegance',
    isActive: true,
    blocks: [
      /* El retrato deshecho en el papel, con la fecha partida entre filetes. Es composición de
         estudio —tipografía y filetes haciendo la retícula—, que es de donde sale el lenguaje de
         esta estructura. La centrada, que estaba aquí, es más participación que revista. */
      { blockKey: 'hero', variantKey: 'portrait', isRequired: true },
      { blockKey: 'story', variantKey: 'image-right' },
      { blockKey: 'gallery', variantKey: 'editorial' },
      /* La fecha abre la parte práctica del pliego: después del reportaje y antes de los datos.
         Va con el rótulo pequeño y **sin título propio**, para que el titular de la sección sea el
         nombre del mes —el rótulo del eje— y no una frase escrita a mano que diría lo mismo. */
      { blockKey: 'calendar', variantKey: 'scale', config: { eyebrow: 'Agenda', title: null } },
      { blockKey: 'details', variantKey: 'list' },
      { blockKey: 'dresscode', variantKey: 'chart' },
      { blockKey: 'schedule', variantKey: 'agenda' },
      { blockKey: 'location', variantKey: 'single-split' },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'reply-card', isRequired: true },
      { blockKey: 'closing', variantKey: 'letter' },
      /* El colofón: doble filete, mancheta y corondeles. `footer.ribbon` —la franja de color— es
         interfaz y no papel impreso, y es el pie que le corresponde a `cinematic`. */
      { blockKey: 'footer', variantKey: 'colophon', isRequired: true },
    ],
  },
  {
    key: 'storytelling',
    name: 'Storytelling',
    description:
      'El orden narra: la historia y las fotos van antes que los datos, y el cierre remata.',
    eventTypes: ['wedding', 'quince', 'baptism', 'presentation', 'baby_shower'],
    defaultThemeKey: 'dreamy',
    isActive: true,
    blocks: [
      { blockKey: 'hero', variantKey: 'split', isRequired: true },
      /* La historia en una columna con la foto de banda, y no sobre la fotografía: en la
         estructura que narra manda la prosa, y `story.overlay` mete el texto en una tarjeta encima
         de la imagen, que acota lo que se puede contar a un párrafo. Aquella es la de `cinematic`,
         donde el límite de texto por vista es la regla. */
      { blockKey: 'story', variantKey: 'centered' },
      { blockKey: 'gallery', variantKey: 'polaroid' },
      /* El zigzag pide etiquetas cortas —ver su archivo— y esta es la estructura que se las puede
         dar: el cronograma llega después del relato y no tiene que explicar nada. */
      { blockKey: 'schedule', variantKey: 'zigzag' },
      { blockKey: 'details', variantKey: 'split' },
      { blockKey: 'dresscode', variantKey: 'thread' },
      /* «Primero aquí, después allá» es literalmente un orden que narra. Las franjas alternas de
         `dual-stacked` dicen lo mismo sin secuencia, y son las que encajan en una estructura que
         reparte por franjas y no por relato. */
      { blockKey: 'location', variantKey: 'dual-journey' },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'postcard', isRequired: true },
      /* La página final del álbum: la foto montada con esquineras y la despedida escrita al pie.
         Es donde termina un relato contado con instantáneas y cerrado con una postal; el cierre a
         pantalla completa cambiaría de registro en la última pantalla. */
      { blockKey: 'closing', variantKey: 'album' },
      { blockKey: 'footer', variantKey: 'marquee', isRequired: true },
    ],
  },
  {
    key: 'cinematic',
    name: 'Cinematic',
    description:
      'Todo a pantalla completa: planos panorámicos, franjas de color y muy poco texto por vista.',
    eventTypes: ['wedding', 'quince', 'gender_reveal'],
    defaultThemeKey: 'royal',
    isActive: true,
    blocks: [
      /* Sin `isRequired`: Esencial no tiene la bienvenida, y un bloque obligatorio que el plan
         del cliente no incluye sería una plantilla que no se puede montar. */
      { blockKey: 'welcome', variantKey: 'spotlight' },
      { blockKey: 'hero', variantKey: 'classic', isRequired: true },
      { blockKey: 'gallery', variantKey: 'cinematic' },
      { blockKey: 'story', variantKey: 'overlay' },
      /* La fecha entre el relato y el programa, y sin rótulo ni título: la esfera es la única
         pieza de esa pantalla —el aro es el mes y la cifra del centro es el día—, que es la regla
         de esta estructura llevada al bloque que más texto suele traer. */
      { blockKey: 'calendar', variantKey: 'dial', config: { eyebrow: null, title: null } },
      /* Muy poco texto por vista es la regla de esta estructura: los momentos se distinguen por
         la hora en cuerpo grande, así que los iconos sobran y estorban. */
      { blockKey: 'schedule', variantKey: 'showcase', config: { marker: 'dot' } },
      { blockKey: 'details', variantKey: 'panel' },
      { blockKey: 'dresscode', variantKey: 'bands' },
      { blockKey: 'location', variantKey: 'single' },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'panel', isRequired: true },
      { blockKey: 'closing', variantKey: 'horizon' },
      { blockKey: 'footer', variantKey: 'ribbon', isRequired: true },
    ],
  },
  {
    key: 'botanical',
    name: 'Botanical',
    description:
      'Papelería de algodón: retrato enmarcado, el mes en una lámina rasgada y la paleta de vestimenta a la vista.',
    /*
     * Los cuatro tipos de evento donde la papelería impresa es la referencia. Se queda fuera lo
     * empresarial —un calendario con un corazón y una paleta de vestimenta no es el registro de
     * una convención— y las fiestas infantiles, que piden color y no papel de algodón.
     */
    eventTypes: ['wedding', 'quince', 'baptism', 'presentation'],
    defaultThemeKey: 'olive',
    isActive: true,
    /*
     * Fue la única estructura **sin historia y sin galería**, y era su argumento: informaba
     * —cuándo, a qué hora, dónde, de qué vestirse— y no contaba nada, así que se leía entera de
     * una pasada.
     *
     * Ya no. Los dos bloques se añadieron a propósito, y con ellos la plantilla deja de ser la
     * corta: es la papelería **completa**, que es lo que de verdad se parece a una invitación
     * impresa de boda —lámina, relato y láminas de la sesión—. Lo que la sigue separando de
     * `storytelling` no es que cuente menos, es el orden: aquí la fecha va antes del relato,
     * porque esta plantilla informa primero y narra después.
     *
     * Las dos variantes que estrenan —`story.pressed` y `gallery.plates`— se escribieron para
     * esto: de las que había libres, ninguna era papelería. Ver sus archivos.
     */
    blocks: [
      /* Sin `isRequired`: la bienvenida es de Plus en adelante, y un bloque obligatorio que el
         plan del cliente no incluye sería una plantilla que no se puede montar.

         `gatefold`: la pantalla entera es un sobre que se abre en dos. Como la guirnalda que
         llevaba antes (`welcome.botanical`, que sigue en el catálogo), **no está atada a un tipo
         de evento**, así que la boda y los XV comparten puerta. Que la misma plantilla abriera de
         dos maneras distintas según se celebrara una cosa u otra sería justo lo contrario de lo
         que una plantilla promete: que solo cambie el tema. */
      { blockKey: 'welcome', variantKey: 'gatefold' },
      { blockKey: 'hero', variantKey: 'framed', isRequired: true },
      /* El registro de esta plantilla son los rótulos grabados de la papelería impresa —cortos,
         en un solo sustantivo—, no las frases de las otras cuatro. */
      { blockKey: 'calendar', variantKey: 'month', config: { eyebrow: 'Save the date', title: null } },
      /* El relato y la sesión van **después del calendario** y no tras la portada. La fecha es lo
         primero que se busca en una invitación, y esta plantilla se organiza por eso: informa y
         luego cuenta. Puestos antes, esto sería `storytelling` con otro papel. */
      { blockKey: 'story', variantKey: 'pressed', config: { eyebrow: 'Nosotros', title: 'La historia' } },
      { blockKey: 'gallery', variantKey: 'plates', config: { eyebrow: 'Recuerdos', title: 'Las fotos' } },
      { blockKey: 'schedule', variantKey: 'itinerary', config: { eyebrow: 'Itinerario', title: 'El día' } },
      { blockKey: 'location', variantKey: 'single-plate', config: { eyebrow: 'Dónde', title: 'La sede' } },
      /* «Dónde → qué hay que saber → cómo voy»: los detalles entran entre la sede y la vestimenta
         porque es el orden en que se preguntan, y porque el estacionamiento o la mesa de regalos
         se consultan junto al lugar y no junto a la fecha. */
      { blockKey: 'details', variantKey: 'program', config: { eyebrow: 'Detalles', title: 'Lo que hay que saber' } },
      { blockKey: 'dresscode', variantKey: 'palette', config: { eyebrow: 'Dress code', title: 'Etiqueta' } },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'torn', isRequired: true },
      { blockKey: 'closing', variantKey: 'envelope' },
      /* La última hoja de la papelería: otra hoja, de un tono distinto y rasgada por el canto de
         arriba, con el monograma grabado entre dos ramitas. Es el mismo material que la
         bienvenida, la franja del calendario y la confirmación de esta plantilla, y por eso
         cierra. El pie centrado, que estaba aquí, es el de `classic`. */
      { blockKey: 'footer', variantKey: 'sprig', isRequired: true },
    ],
  },
  {
    key: 'silk',
    name: 'Silk',
    description:
      'Piezas de papel sobre fondo crema: la portada en una tarjeta encima de la foto, las telas del dress code en fichas y el cierre en una lámina oscura.',
    /*
     * Los cuatro tipos donde una papelería de tarde-noche es la referencia. Fuera lo empresarial
     * —el registro es íntimo— y las fiestas infantiles, que piden color y no marfil y chocolate.
     */
    eventTypes: ['wedding', 'quince', 'graduation', 'presentation'],
    defaultThemeKey: 'silk',
    isActive: true,
    /*
     * La sexta estructura, y la primera que se arma **por planos** en vez de por retícula.
     *
     * Las cinco anteriores se distinguen por cómo reparten el ancho —dos columnas, franjas a
     * sangre, pliego enmarcado, retícula de revista—. Esta se distingue por lo que hay debajo:
     * casi cada sección es una pieza de papel apoyada sobre otra cosa, con su canto y su sombra.
     * La portada es una tarjeta encima de la fotografía, la confirmación es otra encimada sobre la
     * banda del final, la historia es una copia montada sobre la hoja del relato, y el dress code
     * y los detalles son pilas de fichas. Es una decisión de composición y no de color: con
     * cualquiera de los ocho temas se sigue leyendo así.
     *
     * Por eso estrenó ocho variantes de golpe —portada, historia, cronograma, detalles,
     * vestimenta, confirmación, cierre y pie— y una novena más tarde, el calendario. No es que las
     * que había no valieran: es que la regla de exclusividad ya no dejaba ninguna libre en esos
     * bloques para boda ni para XV, y en los pocos casos en que quedaba alguna (`rsvp.ticket`) era
     * de otra familia visual. Ver `docs/COMPONENTES.md`, «Cuando no queda variante libre, se
     * escribe una».
     *
     * El orden es el de la referencia: presenta, cuenta, dice cuándo y dónde, luego lo práctico y
     * cómo vestir, después las fotos, y remata pidiendo la confirmación.
     *
     * El calendario **no entraba** cuando se compuso, y no por el orden: el bloque tenía entonces
     * un solo diseño —la lámina de color de `calendar.month`, que ya llevaba `botanical`— y una
     * franja a sangre habría sido la única de esta invitación. Entra ahora con la novena variante
     * escrita para ella, `calendar.pad`, que es la que compone la fecha como lo que es aquí todo
     * lo demás: una pieza de papel apoyada, con su canto y su sombra.
     */
    blocks: [
      /* Sin `isRequired`, como en las otras dos que la llevan: la bienvenida es de Plus en
         adelante, y un bloque obligatorio que el plan del cliente no incluye sería una plantilla
         imposible de montar.

         `countdown` es la única puerta que enseña el tiempo que falta, y es la sección que la
         referencia remata a pantalla completa: aquí abre en vez de cerrar, que es donde una
         cuenta atrás de verdad se mira. */
      /* «Querido invitado»: la foto fundida con el papel crema y un sobre lacrado en la mano. Es
         la puerta de una plantilla hecha de piezas de papel. Sustituyó a `welcome.countdown`,
         que sigue en el catálogo. */
      { blockKey: 'welcome', variantKey: 'dear' },
      { blockKey: 'hero', variantKey: 'card', isRequired: true },
      { blockKey: 'story', variantKey: 'mounted' },
      /* La fecha antes del programa: primero qué día es y después cómo será ese día. Sin título
         propio —el mes ya está escrito en la cabecera de la hoja— y con el rótulo pequeño encima,
         que es todo el texto que una pieza de papel de este tamaño admite alrededor. */
      { blockKey: 'calendar', variantKey: 'pad', config: { eyebrow: 'Reserva la fecha', title: null } },
      { blockKey: 'schedule', variantKey: 'cards' },
      /* Una sola sede en una tarjeta centrada: el mismo objeto —papel apoyado sobre el fondo— que
         el resto de la plantilla. Las dos columnas de `dual-venue` son de `classic`. */
      { blockKey: 'location', variantKey: 'single-card' },
      { blockKey: 'details', variantKey: 'stack' },
      { blockKey: 'dresscode', variantKey: 'swatches', config: { eyebrow: 'Dress code', title: 'Paleta de la noche' } },
      /* El collage desfasado: dos columnas a distinta altura y una fotografía cruzando el ancho
         al final. Es el mismo principio que el resto de la plantilla —piezas sueltas apoyadas
         sobre el fondo, cada una con su sombra— y por eso sustituyó al mosaico, que repartía en
         una cuadrícula con una foto destacada. */
      { blockKey: 'gallery', variantKey: 'offset' },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'raised', isRequired: true },
      { blockKey: 'closing', variantKey: 'note' },
      { blockKey: 'footer', variantKey: 'seal', isRequired: true },
    ],
  },
  {
    key: 'monochrome',
    name: 'Monochrome',
    description:
      'Papel blanco, fotografía en blanco y negro y la caligrafía como único ornamento. Sin una sola caja en toda la invitación.',
    /*
     * Solo boda y XV, y es la primera que se ofrece para tan pocos tipos. No es un descuido: la
     * fotografía en blanco y negro y la copperplate son el registro de una celebración formal, y
     * un bautizo o un baby shower con ese tratamiento se leen como un obituario. Ofrecer una
     * plantilla donde no encaja no amplía el catálogo, lo emborrona.
     */
    eventTypes: ['wedding', 'quince'],
    defaultThemeKey: 'ink',
    isActive: true,
    /*
     * La séptima estructura, y la que se define **por lo que quita**.
     *
     * Las seis anteriores se distinguen por lo que ponen —franjas de color, tarjetas, pliegos,
     * fichas, láminas—. Esta no tiene ni una caja, ni un medallón, ni un fondo teñido en toda la
     * invitación: el papel es blanco, la tinta es negra, las fotografías van en blanco y negro
     * (lo hace el tema con `photo.filter`, no los componentes) y lo único que adorna son los
     * rótulos en caligrafía y algún filete de un píxel.
     *
     * Eso obliga a nueve variantes nuevas, y no por la regla de exclusividad —que también—: es
     * que casi ninguna de las que había podía usarse aquí sin traicionar la idea. Cada una de las
     * nueve se escribió quitando la pieza gráfica que su bloque daba por supuesta: el medallón de
     * los detalles, la cápsula del plazo en la confirmación, la tarjeta de la sede, el filete
     * completo del cronograma, la franja de color del calendario, el monograma del pie.
     *
     * La única de las nueve que no nace de una supresión es `calendar.sheet`, y es la más
     * importante del lote: el bloque llevaba un solo diseño desde que existe, y aquí se supo por
     * fin qué distingue a dos —el mes entero contra siete días en un renglón—, que era la
     * condición que el registro se había puesto para escribir el segundo.
     *
     * El orden es el de la referencia: la fotografía y los nombres, el saludo, la fecha, las
     * fotos, el programa, dónde, cómo vestir, qué hay que saber y la confirmación.
     */
    blocks: [
      /* Sin `isRequired`, como en las otras tres que la llevan: la bienvenida es de Plus en
         adelante. `monogram` es la puerta que compone las iniciales a cuerpo enorme sobre la
         fotografía, que es el mismo gesto que la portada de esta estructura hace con los nombres:
         la puerta y la primera pantalla riman en vez de contarse dos cosas distintas. */
      { blockKey: 'welcome', variantKey: 'monogram' },
      { blockKey: 'hero', variantKey: 'script', isRequired: true },
      /* El saludo, con el rótulo de la referencia. El bloque se llama «historia» y aquí no cuenta
         una: se dirige a quien lee. Es el mismo contenido —rótulo, entradilla y párrafos— con
         otro papel, y por eso no hace falta un bloque nuevo. */
      { blockKey: 'story', variantKey: 'greeting', config: { eyebrow: null, title: 'Invitación' } },
      /* Sin rótulo propio: el calendario es la segunda mitad del saludo, no una sección aparte, y
         un titular en medio partiría en dos lo que en la referencia se lee de corrido. */
      { blockKey: 'calendar', variantKey: 'sheet', config: { eyebrow: null, title: null } },
      { blockKey: 'gallery', variantKey: 'carousel', config: { eyebrow: null, title: 'Nosotros' } },
      { blockKey: 'schedule', variantKey: 'hours', config: { eyebrow: null, title: 'Programa' } },
      { blockKey: 'location', variantKey: 'single-open', config: { eyebrow: null, title: 'La sede' } },
      { blockKey: 'dresscode', variantKey: 'discs', config: { eyebrow: null, title: 'Dress code' } },
      { blockKey: 'details', variantKey: 'notes', config: { eyebrow: null, title: 'Detalles' } },
      /*
       * Todos los rótulos van sin `eyebrow`, y es la única estructura que lo hace en bloque.
       *
       * El rótulo pequeño en versalitas se compone con un ornamento a cada lado (ver
       * `BlockHeading`), y esas dos piezas son justo lo que esta invitación no tiene. Sin ellos, el
       * título en caligrafía **es** el encabezado, que es como está en la referencia: una palabra
       * escrita a mano y debajo el contenido.
       */
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'hairline', isRequired: true },
      { blockKey: 'closing', variantKey: 'script' },
      { blockKey: 'footer', variantKey: 'rule', isRequired: true },
    ],
  },
  {
    key: 'sketch',
    name: 'Sketch',
    description:
      'Ilustrada a mano: rótulos de letra vaciada, dibujos de línea en cada sección y manchas de color en vez de muestras.',
    /*
     * Los tipos donde una invitación dibujada no desentona. Se queda fuera lo empresarial —un
     * candelabro dibujado no es el registro de una convención— y, al revés que las demás, **sí**
     * entran las fiestas: un cumpleaños o un baby shower ilustrados son exactamente esto, y hasta
     * ahora el catálogo no tenía nada que ofrecerles que no fuera papelería formal.
     */
    eventTypes: ['wedding', 'quince', 'baby_shower', 'birthday', 'baptism'],
    defaultThemeKey: 'cocoa',
    isActive: true,
    /*
     * La octava estructura, y la primera **ilustrada**.
     *
     * Las siete anteriores se componen con tipografía, filetes, fotografías y color. Esta añade
     * una cosa que ninguna tenía: **dibujos**. Un lazo, unas alianzas, un candelabro, dos
     * ramilletes y una mesa puesta, todos de línea y todos del color del tema
     * (`shared/doodle-ornaments.tsx`). Y un segundo recurso que la recorre entera: el rótulo
     * **vaciado**, la letra dibujada con su contorno y el interior en papel —`.inv-outline-text`,
     * en `globals.css`—, que aparece en la portada, en el saludo, en el mes del calendario, en la
     * vestimenta, en los detalles y en el pie.
     *
     * Estrena ocho variantes, y esta vez tres de los doce bloques se reutilizaron enteros:
     * `welcome.band`, `schedule.ribbon` —que ya era el cronograma dibujado del catálogo, con sus
     * lazos y sus ilustraciones— y `gallery.mosaic`, más `rsvp.ticket`, que es papelería
     * troquelada y encaja con el tono. Es la primera estructura desde `silk` que no tiene que
     * escribirlo casi todo, y es porque el catálogo ya tenía piezas de esta familia.
     *
     * El orden es el de la referencia: la portada, el saludo, la fecha, el programa, la sede, la
     * vestimenta, los detalles y la confirmación.
     */
    blocks: [
      /* Las dos hojas con ramas doradas dibujadas a línea: la ilustración a mano de esta
         plantilla, en la puerta. Sin `isRequired`, como toda bienvenida. Sustituyó a
         `welcome.band`, que sigue en el catálogo. */
      { blockKey: 'welcome', variantKey: 'sidefold' },
      { blockKey: 'hero', variantKey: 'frame', isRequired: true },
      { blockKey: 'story', variantKey: 'bow', config: { eyebrow: null, title: 'Queridos invitados' } },
      { blockKey: 'calendar', variantKey: 'week', config: { eyebrow: null, title: null } },
      /* El cronograma que ya era dibujado: cinta con lazos y una ilustración por momento. No hizo
         falta escribir otro —es exactamente el registro de esta plantilla— y estaba libre porque
         ninguna otra estructura lo había reclamado. */
      { blockKey: 'schedule', variantKey: 'ribbon', config: { eyebrow: null, title: 'Programa' } },
      { blockKey: 'gallery', variantKey: 'mosaic', config: { eyebrow: null, title: 'Recuerdos' } },
      { blockKey: 'location', variantKey: 'single-scene', config: { eyebrow: null, title: 'El lugar' } },
      { blockKey: 'dresscode', variantKey: 'drops', config: { eyebrow: null, title: 'Dress code' } },
      { blockKey: 'details', variantKey: 'stickers', config: { eyebrow: null, title: 'Detalles' } },
      /* El pase troquelado: es la única confirmación del catálogo con una forma recortada, y en
         una invitación dibujada se lee como el ticket que acompaña a la tarjeta. */
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'ticket', isRequired: true },
      { blockKey: 'closing', variantKey: 'bouquet' },
      { blockKey: 'footer', variantKey: 'wave', isRequired: true },
    ],
  },
  {
    key: 'gala',
    name: 'Gala',
    description:
      'Verde bosque y oro: la corona, el retrato enmarcado y la fecha grabada, todo en un eje y con guirnaldas de línea en los cantos.',
    /*
     * **Solo XV**, y es la primera plantilla del catálogo con un único tipo de evento.
     *
     * No es una limitación que se pueda quitar cambiando esta lista: `hero.crown` lleva la corona
     * escrita dentro —como el «XV» de `hero.quince`— y ofrecerla para una boda prometería otra
     * celebración, que es justo lo que el catálogo evita separando `welcome.crown` de
     * `welcome.luminous`. La consecuencia buena es que aquí la regla de exclusividad solo se
     * cruza con las otras siete en «quince».
     */
    eventTypes: ['quince'],
    defaultThemeKey: 'emerald',
    isActive: true,
    /*
     * La novena estructura, y la primera **oscura de catálogo**.
     *
     * «cinematic» ya se vestía de oscuro con el tema «royal», pero su composición es de cartel:
     * fotografías a sangre y muy poco texto por vista. Esta es lo contrario —una participación
     * grabada— y eso, sobre un fondo oscuro, cambia todas las reglas: no puede haber tarjetas
     * claras (abren agujeros de luz), ni franjas de color (el papel ya es la franja), ni sombras
     * (no se ven). Lo que queda para separar y destacar es **el filete dorado**, y de ahí salen
     * las nueve variantes: el retrato con su filete al canto, la fecha entre dos filetes, el
     * nombre de la sede entre otros dos, la confirmación en un cartucho de doble filete y el pie
     * dentro de otro.
     *
     * El segundo recurso es la **guirnalda**: la misma rama botánica que ya tenía la biblioteca,
     * recortada por los cantos de la portada y del cierre para que se lea impresa y no pegada.
     *
     * Se reutilizan bloques enteros: `welcome.letter` —el sobre con tarjeta, que antes era
     * `welcome.crown`—, `gallery.parallax` y el tipo de contenido de siempre.
     * Y se **omite la historia**: la referencia no la tiene, porque en una participación de XV lo
     * que iría ahí —los padres, los padrinos, la frase de invitación— va en la portada.
     */
    blocks: [
      /* La noche de gala empieza con un sobre lacrado que se abre y una tarjeta en la que se
         entra. Sustituyó a `welcome.crown`, que sigue en el catálogo para quien quiera cambiarla. */
      { blockKey: 'welcome', variantKey: 'letter' },
      { blockKey: 'hero', variantKey: 'crown', isRequired: true },
      { blockKey: 'calendar', variantKey: 'band', config: { eyebrow: null, title: null } },
      { blockKey: 'location', variantKey: 'single-plaque', config: { eyebrow: null, title: 'Recepción' } },
      { blockKey: 'schedule', variantKey: 'leaders', config: { eyebrow: null, title: 'Itinerario de actividades' } },
      { blockKey: 'gallery', variantKey: 'parallax', config: { eyebrow: null, title: 'Recuerdos' } },
      /* «Qué hay que saber» antes que «cómo voy»: en la referencia, la sugerencia de regalo y la
         barra de bebidas van juntas y antes de la vestimenta. */
      { blockKey: 'details', variantKey: 'column', config: { eyebrow: null, title: 'Detalles' } },
      { blockKey: 'dresscode', variantKey: 'label', config: { eyebrow: null, title: 'Vestimenta' } },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'engraved', isRequired: true },
      { blockKey: 'closing', variantKey: 'wreath' },
      { blockKey: 'footer', variantKey: 'frame', isRequired: true },
    ],
  },
  {
    key: 'arbor',
    name: 'Arbor',
    description:
      'Jardín de salvia y crema: el retrato, las sedes y las fotos dentro de arcos, con ramas que los desbordan y follaje colgando del canto.',
    /*
     * **Solo XV**, como `gala`. La composición serviría para una boda de jardín —ningún componente
     * lleva una corona ni una cifra—, pero la referencia que la trajo es de unos XV, y ofrecerla
     * también para boda la metería en una segunda comparación sin que nadie la haya pensado ahí.
     * Abrirla a otro tipo es añadir una clave a esta lista, cuando se quiera.
     */
    eventTypes: ['quince'],
    defaultThemeKey: 'sage',
    isActive: true,
    /*
     * La décima estructura, y la primera que se define por **una forma**.
     *
     * Las nueve anteriores se distinguen por cómo reparten la página —columnas, franjas, planos,
     * filetes— o por lo que quitan. Esta repite un solo vano de medio punto en casi cada sección:
     * el retrato de la portada, la puerta, las dos sedes, la galería, la confirmación, las
     * muestras de color, el pie. Y un segundo gesto que lo acompaña siempre: las ramas **nacen en
     * los pies del arco y lo desbordan**, o cuelgan desde el canto de arriba, como si la
     * invitación se mirara desde debajo de un árbol.
     *
     * Estrena doce variantes, todas, y no por la regla de exclusividad: ninguna de las que había
     * componía con un arco, y las que quedaban libres en XV (`location.dual-stacked`,
     * `gallery.masonry`, `schedule.horizontal`) son retículas de otra familia. Ver
     * `docs/COMPONENTES.md`.
     *
     * El orden es el de la referencia —el nombre y el retrato, la dedicatoria, aparta la fecha con
     * la cuenta regresiva, la misa y la recepción, el itinerario, las fotos y la confirmación— con
     * los bloques que la referencia no tenía (detalles, vestimenta, cierre y pie) donde los pone el
     * resto del catálogo. Lo que la referencia tenía y el catálogo no —la mesa de regalos y los
     * pases por familia— no entra: ver `docs/COMPONENTES.md`, «Lo que falta».
     */
    blocks: [
      { blockKey: 'welcome', variantKey: 'arbor' },
      /* La cuenta regresiva de esta plantilla está en la fecha, que es donde la referencia la
         pone. Con la de la portada encendida habría dos relojes en tres pantallas. */
      { blockKey: 'hero', variantKey: 'arch', isRequired: true, config: { showCountdown: false } },
      { blockKey: 'story', variantKey: 'dedication', config: { eyebrow: null, title: 'Mis XV años' } },
      { blockKey: 'calendar', variantKey: 'countdown', config: { eyebrow: null, title: '¡Aparta la fecha!', dayMark: 'heart' } },
      { blockKey: 'location', variantKey: 'arch', config: { eyebrow: null, title: 'Dónde celebraremos' } },
      { blockKey: 'schedule', variantKey: 'vine', config: { eyebrow: null, title: 'Itinerario' } },
      { blockKey: 'gallery', variantKey: 'arch', config: { eyebrow: null, title: 'Recuerdos' } },
      { blockKey: 'details', variantKey: 'script', config: { eyebrow: null, title: 'Detalles' } },
      { blockKey: 'dresscode', variantKey: 'arches', config: { eyebrow: null, title: 'Código de vestimenta' } },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'arch', isRequired: true, config: { eyebrow: null, title: '¿Asistirás?' } },
      { blockKey: 'closing', variantKey: 'canopy' },
      { blockKey: 'footer', variantKey: 'arch', isRequired: true },
    ],
  },
  {
    key: 'blush',
    name: 'Blush',
    description:
      'Rosa empolvado y papel claro: el retrato y las fotos en polaroids torcidas, flores a color apoyadas en los marcos y un moño de satín sobre la confirmación.',
    /* Solo XV, como `gala` y `arbor`. La referencia era un cumpleaños, pero con la foto, la flor
       y el moño es una invitación de quinceañera; abrirla a cumpleaños es añadir una clave. */
    eventTypes: ['quince'],
    defaultThemeKey: 'blush',
    isActive: true,
    /*
     * La undécima estructura, y la primera que **no es de línea**.
     *
     * Todas las anteriores dibujan sus adornos con un trazo de un color —el del tema— y por eso
     * cambian de piel con él. Esta lleva tres piezas a color (`quince/florals` en la biblioteca:
     * la flor, el moño y la esquina de acuarela) que conservan su rosa con cualquier tema. Es lo
     * que la hace reconocible, y también su límite: vestida de verde, las flores seguirán rosas.
     *
     * Su forma es la **polaroid**: el retrato, las sedes, la galería y la historia van en
     * instantáneas blancas un poco giradas, y una flor se apoya en la esquina de alguna. El otro
     * gesto son las dos **franjas** de rosa intenso a sangre —la fecha y el pie— que parten la
     * invitación como en la referencia.
     *
     * Doce variantes nuevas. El orden es el de la referencia —portada, fecha y confirmación
     * pronto, el itinerario, la foto y la cita, el pie con los contactos— con los bloques que no
     * tenía (ubicación, detalles, vestimenta, cierre) donde los pone el resto del catálogo.
     */
    blocks: [
      { blockKey: 'welcome', variantKey: 'ribbon' },
      /* La cuenta regresiva va bajo la franja de la fecha, no en la portada. */
      { blockKey: 'hero', variantKey: 'polaroid', isRequired: true, config: { showCountdown: false } },
      { blockKey: 'calendar', variantKey: 'strip', config: { eyebrow: null, title: '¡Aparta la fecha!' } },
      { blockKey: 'location', variantKey: 'polaroid', config: { eyebrow: null, title: 'Dónde celebraremos' } },
      { blockKey: 'schedule', variantKey: 'bubbles', config: { eyebrow: 'Será un día', title: '¡Muy especial!' } },
      { blockKey: 'details', variantKey: 'row', config: { eyebrow: null, title: 'Lo que habrá' } },
      { blockKey: 'story', variantKey: 'quote', config: { eyebrow: null, title: 'Mis XV años' } },
      { blockKey: 'gallery', variantKey: 'stack', config: { eyebrow: null, title: 'Recuerdos' } },
      { blockKey: 'dresscode', variantKey: 'petals', config: { eyebrow: null, title: 'Código de vestimenta' } },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'bow', isRequired: true, config: { eyebrow: 'Por favor', title: '¿Asistirás?' } },
      { blockKey: 'closing', variantKey: 'bloom', config: { eyebrow: null, title: '¡A celebrar!' } },
      { blockKey: 'footer', variantKey: 'band', isRequired: true },
    ],
  },
  {
    key: 'coquette',
    name: 'Coquette',
    description:
      'Rosa pálido, moños y rosas de línea fina: cada sección en una tarjeta atada con un moño, el nombre a pincel y una tiara de filigrana.',
    /* Solo XV, como `gala`, `arbor` y `blush`: la portada y el pie llevan un «15» que no es
       contenido, y la referencia era una invitación de quinceañera. */
    eventTypes: ['quince'],
    defaultThemeKey: 'coquette',
    isActive: true,
    /*
     * La duodécima estructura, y la primera que se define por **un objeto de papelería**.
     *
     * `arbor` repite un arco y `blush` una polaroid; esta repite una **tarjeta atada**: blanca,
     * de cantos redondos, con un filete del principal por fuera, otro dorado por dentro y un moño
     * de cinta dibujado colgando del canto de arriba (`shared/BowCard.tsx`). La historia, cada
     * sede, los detalles, la vestimenta y la confirmación van en una, como fichas sueltas de una
     * caja de recuerdos. Lo demás lo ponen tres gestos que se repiten: el nombre y los títulos a
     * pincel (Ms Madi), un «15» enorme y pálido detrás del rótulo de la portada y del nombre del
     * pie, y rosas de un solo trazo desbordando las esquinas. Todos los dibujos son de línea, así
     * que —al revés que `blush`— cambian de color con el tema.
     *
     * Doce variantes nuevas. El orden es el de la referencia —la tarjeta de la portada, la tira de
     * fotos con la dedicatoria, «Faltan», las sedes, la vestimenta, la confirmación y la firma—, con
     * los bloques que no tenía (bienvenida, itinerario, detalles y cierre) donde los pone el resto
     * del catálogo. La referencia no trae nada que el catálogo no tenga, así que no se descartó
     * ninguna sección.
     */
    blocks: [
      { blockKey: 'welcome', variantKey: 'keepsake' },
      /* La cuenta regresiva va en «Faltan», no en la portada. */
      { blockKey: 'hero', variantKey: 'tiara', isRequired: true, config: { showCountdown: false } },
      { blockKey: 'gallery', variantKey: 'filmstrip', config: { eyebrow: null, title: 'Mis XV años' } },
      { blockKey: 'story', variantKey: 'keepsake', config: { eyebrow: null, title: 'Gracias por estar' } },
      { blockKey: 'calendar', variantKey: 'clock', config: { eyebrow: null, title: 'Faltan' } },
      { blockKey: 'location', variantKey: 'vignette', config: { eyebrow: null, title: 'Detalles' } },
      { blockKey: 'schedule', variantKey: 'hearts', config: { eyebrow: null, title: 'Itinerario' } },
      { blockKey: 'details', variantKey: 'ribbons', config: { eyebrow: null, title: 'Para tomar en cuenta' } },
      { blockKey: 'dresscode', variantKey: 'atelier', config: { eyebrow: null, title: 'Código de vestimenta' } },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'envelope', isRequired: true, config: { eyebrow: null, title: 'Confirmar asistencia' } },
      { blockKey: 'closing', variantKey: 'tiara', config: { eyebrow: null, title: '¡Te espero!' } },
      { blockKey: 'footer', variantKey: 'numeral', isRequired: true },
    ],
  },
  {
    key: 'scrapbook',
    name: 'Scrapbook',
    description:
      'Papel kraft, polaroids y un hilo rojo que cose la invitación de arriba abajo, con pegatinas de recortes, cinta y corazones.',
    /* Solo boda: la referencia era una invitación de boda, y la portada y la firma hablan de una
       pareja. Al ser solo de boda puede llevarse variantes de las plantillas de XV. */
    eventTypes: ['wedding'],
    defaultThemeKey: 'scrapbook',
    isActive: true,
    /*
     * La decimotercera estructura, y la primera que se define por **un recorrido**: un hilo rojo
     * (`shared/RedThread.tsx`) que entra en la portada, cose el itinerario momento a momento y
     * vuelve a asomar en la galería y la despedida, con corazones rellenos ensartados. Lo demás es
     * un álbum de recortes: papel kraft, polaroids un poco torcidas, cinta adhesiva y pegatinas
     * —cámara instantánea, pastel de corazón, beso de carmín, copa— de `wedding/scrapbook`.
     *
     * Nueve variantes nuevas y otras que ya existían. La bienvenida es `welcome.letter`, el sobre
     * lacrado con tarjeta —antes era `welcome.torn`—; `details.column` y `footer.band`
     * son de `gala` y `blush`, que solo se ofrecen para XV, así que en boda no compiten con nadie.
     * La franja del pie repite la cinta corrida de la portada y cierra la invitación con ella.
     *
     * El orden es el de la referencia —portada, «¡Queridos invitados!», la semana en papel rasgado,
     * el itinerario, el lugar y la vestimenta—, con la galería, los detalles, la confirmación y la
     * despedida, que no traía, donde los pone el resto del catálogo.
     */
    blocks: [
      /* El sobre del álbum, lacrado: se rompe el sello, sube la tarjeta y se entra en ella. */
      { blockKey: 'welcome', variantKey: 'letter' },
      /* Sin cuenta regresiva: la referencia escribe la fecha a mano y no lleva reloj. */
      { blockKey: 'hero', variantKey: 'scrapbook', isRequired: true, config: { showCountdown: false } },
      { blockKey: 'story', variantKey: 'taped', config: { eyebrow: null, title: '¡Queridos invitados!' } },
      { blockKey: 'calendar', variantKey: 'torn', config: { eyebrow: null, title: null, weekStartsOn: 'monday' } },
      { blockKey: 'schedule', variantKey: 'thread', config: { eyebrow: null, title: 'Itinerario del día' } },
      { blockKey: 'location', variantKey: 'snapshot', config: { eyebrow: null, title: 'Lugar' } },
      { blockKey: 'dresscode', variantKey: 'taped', config: { eyebrow: null, title: 'Código de vestimenta' } },
      { blockKey: 'gallery', variantKey: 'taped', config: { eyebrow: null, title: 'Nuestros momentos' } },
      { blockKey: 'details', variantKey: 'column', config: { eyebrow: null, title: 'Detalles' } },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'lined', isRequired: true, config: { eyebrow: null, title: 'Confirma tu asistencia' } },
      { blockKey: 'closing', variantKey: 'signed', config: { eyebrow: null, title: 'Con amor' } },
      { blockKey: 'footer', variantKey: 'band', isRequired: true },
    ],
  },
  {
    key: 'nocturne',
    name: 'Nocturne',
    description:
      'Azul medianoche, frambuesa y oro viejo: retratos en hexágonos dorados con ramos de acuarela, tarjetas con remates barrocos y flores que nunca están quietas.',
    /* Boda y XV: nada de la composición nombra la celebración. La portada parte el nombre en dos
       solo si trae dos, y el dibujo de la confirmación es un corazón y no unas alianzas. */
    eventTypes: ['wedding', 'quince'],
    defaultThemeKey: 'nocturne',
    isActive: true,
    /*
     * La decimocuarta estructura, y la primera que se define por **un marco con flores vivas**: el
     * hexágono de filete dorado con dos ramos de acuarela desbordando esquinas opuestas, que
     * enmarca los retratos y reaparece en pequeño en la vestimenta. Lo acompañan el azul
     * medianoche —la portada, la galería y el pie—, el florón frambuesa bajo cada título, los
     * remates barrocos que unen las tarjetas de las sedes y las capitulares romanas (Cinzel) con
     * una inglesa amplia (Great Vibes) para los nombres.
     *
     * Las flores son láminas de Redouté (dominio público) recortadas para la biblioteca, y se
     * mueven: una gira una vuelta cada cien segundos, otras respiran o suben y bajan. Ver
     * `shared/nocturne-ornaments.tsx` y las animaciones `inv-spin-slow`, `inv-breathe` e
     * `inv-sway` de `globals.css`.
     *
     * Doce variantes nuevas, en el orden de su referencia: la portada en la noche con la foto como
     * media luna, «faltan», la ceremonia, las sedes, el itinerario, los recuerdos, los detalles,
     * la vestimenta, la confirmación sobre foto y el cierre. De la referencia se dejaron fuera los
     * socios, Instagram y el boletín, que no son de una invitación.
     */
    blocks: [
      { blockKey: 'welcome', variantKey: 'vow' },
      /* La cuenta regresiva va en su propia sección, como en la referencia. */
      { blockKey: 'hero', variantKey: 'halfmoon', isRequired: true, config: { showCountdown: false } },
      { blockKey: 'calendar', variantKey: 'numerals', config: { eyebrow: null, title: 'Faltan' } },
      /* El bloque nuevo: la novia y el novio, o la quinceañera y los suyos. El título lo pone cada
         evento; aquí va uno que sirve a los dos tipos hasta que lo cambien. */
      { blockKey: 'protagonists', variantKey: 'hexagon', config: { eyebrow: null, title: 'Con mucho cariño' } },
      { blockKey: 'story', variantKey: 'ceremony', config: { eyebrow: 'Bienvenidos', title: 'Un día para recordar' } },
      { blockKey: 'location', variantKey: 'crested', config: { eyebrow: 'Dónde y cuándo', title: 'La celebración' } },
      { blockKey: 'schedule', variantKey: 'medallion', config: { eyebrow: null, title: 'Itinerario' } },
      { blockKey: 'gallery', variantKey: 'inset', config: { eyebrow: 'Galería', title: 'Recuerdos' } },
      { blockKey: 'details', variantKey: 'framed', config: { eyebrow: null, title: 'Para tomar en cuenta' } },
      { blockKey: 'dresscode', variantKey: 'hexagons', config: { eyebrow: null, title: 'Código de vestimenta' } },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'celebration', isRequired: true, config: { eyebrow: '¡Te esperamos!', title: '¿Nos acompañas?' } },
      { blockKey: 'closing', variantKey: 'watermark', config: { eyebrow: 'Gracias', title: 'Gracias por ser parte de este día' } },
      { blockKey: 'footer', variantKey: 'midnight', isRequired: true },
    ],
  },
  {
    key: 'terracotta',
    name: 'Terracota',
    description:
      'Terracota, durazno y crema: fotos en marcos abombados sobre manchas de barro, globos de corazón con las iniciales y rotulación a pincel. Una boda boho, cálida y hecha a mano.',
    /* Solo bodas: los globos llevan la inicial de cada novio, la portada es de pareja y la mesa de
       regalos y el «comparte el amor» son de boda. */
    eventTypes: ['wedding'],
    defaultThemeKey: 'terracotta',
    isActive: true,
    /*
     * La decimoquinta estructura, y la primera **boho**: manchas de barro de contorno libre en las
     * esquinas, un marco de lados abombados —como una pantalla antigua— para cada foto y tarjeta,
     * y una rotulación a pincel (Kaushan Script) que hace de titular entero. Los dibujos son
     * originales y van a dos tintas: la flecha de Cupido bajo cada título, los dos corazones, el
     * laurel, la pluma, el confeti, el ramo atado y los globos de corazón con la inicial de cada
     * novio, que laten. Ver `shared/terracotta-ornaments.tsx`.
     *
     * Trae el bloque nuevo de mesa de regalos. De la referencia se dejó fuera el menú superior y el
     * cortejo (damas y padrinos).
     */
    blocks: [
      { blockKey: 'welcome', variantKey: 'bouquet' },
      /* La frase a pincel de la portada sale de `intro`. */
      { blockKey: 'hero', variantKey: 'blob', isRequired: true, config: { intro: 'Junto a sus familias', showCountdown: false } },
      {
        blockKey: 'protagonists',
        variantKey: 'balloons',
        config: { eyebrow: null, title: 'Los novios', subtitle: 'Un matrimonio feliz es la unión de dos buenos perdonadores.' },
      },
      { blockKey: 'calendar', variantKey: 'doodle', config: { eyebrow: null, title: 'Guarda la fecha' } },
      { blockKey: 'story', variantKey: 'slides', config: { eyebrow: null, title: 'Nuestra historia' } },
      {
        blockKey: 'location',
        variantKey: 'arches',
        config: { eyebrow: null, title: 'La boda', subtitle: 'Si solo tienes una sonrisa, dásela a quien quieres.' },
      },
      { blockKey: 'schedule', variantKey: 'doodle', config: { eyebrow: null, title: 'Itinerario' } },
      {
        blockKey: 'gallery',
        variantKey: 'squircle',
        config: { eyebrow: null, title: 'Galería', subtitle: 'Cada momento a tu lado es un pequeño milagro.' },
      },
      { blockKey: 'details', variantKey: 'blobs', config: { eyebrow: null, title: 'Para tomar en cuenta' } },
      { blockKey: 'dresscode', variantKey: 'blobs', config: { eyebrow: null, title: 'Código de vestimenta' } },
      {
        blockKey: 'gifts',
        variantKey: 'card',
        config: {
          eyebrow: null,
          title: 'Su presencia es nuestro regalo',
          message: 'Lo más importante es que nos acompañen. Si aun así quieren hacernos un regalo, aquí les dejamos nuestra mesa.',
          registries: [],
        },
      },
      { blockKey: 'album', variantKey: 'polaroids' },
      {
        blockKey: 'rsvp',
        variantKey: 'balloons',
        isRequired: true,
        config: { eyebrow: null, title: 'Ven a celebrar con nosotros', subtitle: '¡Nos morimos de ganas de verte!' },
      },
      {
        blockKey: 'closing',
        variantKey: 'hashtag',
        config: {
          eyebrow: null,
          title: 'Comparte el amor',
          message: 'Usa nuestra etiqueta #NuestraBoda en tus fotos para que podamos verlas todas.',
        },
      },
      { blockKey: 'footer', variantKey: 'bouquet', isRequired: true },
    ],
  },
  {
    key: 'mirador',
    name: 'Mirador',
    description:
      'Todos los fondos en parallax: las fotos se quedan atrás como ventanas y el texto sube por delante. Cinematográfica y luminosa, para boda y para XV.',
    eventTypes: ['wedding', 'quince'],
    defaultThemeKey: 'mirador',
    isActive: true,
    /*
     * La decimosexta estructura, y la primera que se define por **el movimiento** y no por un
     * motivo: cada sección tiene un fondo que avanza más despacio que su contenido. Se alternan
     * ventanas —una foto a sangre con velo— y papel —marfil con un campo de color y una palabra
     * gigante en filete que se cruza a otra velocidad—. Ver `shared/Parallax.tsx`.
     *
     * Trece variantes nuevas, todas `depth`, así que no compite con ninguna plantilla de ningún
     * tipo de evento.
     *
     * Nació sin bienvenida —la portada a pantalla completa hacía de entrada— y la ganó el
     * 2026-11-18: sin una pantalla que tocar, la música esperaba al primer toque —deslizar no
     * siempre cuenta como gesto para el navegador— y se podía recorrer la invitación entera en
     * silencio; además se sentía distinta de las demás. `welcome.torn` repite su idea: arriba el
     * papel marfil con los nombres y abajo la foto, y al abrir el papel sube y se entra en la foto
     * —las mismas ventanas y el mismo papel que alternan sus secciones—. `spotlight` encajaba
     * igual, pero es de `cinematic` y una variante no se repite dentro de un tipo de evento.
     */
    blocks: [
      { blockKey: 'welcome', variantKey: 'torn' },
      { blockKey: 'hero', variantKey: 'depth', isRequired: true, config: { showCountdown: false } },
      { blockKey: 'story', variantKey: 'depth', config: { eyebrow: 'Bienvenidos', title: 'Un día para recordar' } },
      { blockKey: 'protagonists', variantKey: 'depth', config: { eyebrow: null } },
      { blockKey: 'calendar', variantKey: 'depth', config: { eyebrow: 'Guarda la fecha', title: 'Faltan' } },
      { blockKey: 'location', variantKey: 'depth', config: { eyebrow: 'Dónde', title: 'La celebración' } },
      { blockKey: 'schedule', variantKey: 'depth', config: { eyebrow: 'El día', title: 'Itinerario' } },
      { blockKey: 'gallery', variantKey: 'depth', config: { eyebrow: 'Galería', title: 'Momentos' } },
      { blockKey: 'dresscode', variantKey: 'depth', config: { eyebrow: null, title: 'Código de vestimenta' } },
      { blockKey: 'details', variantKey: 'depth', config: { eyebrow: null, title: 'Para tomar en cuenta' } },
      { blockKey: 'gifts', variantKey: 'depth', config: { eyebrow: 'Regalos', title: 'Su presencia es nuestro regalo', registries: [] } },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'depth', isRequired: true, config: { eyebrow: 'R. S. V. P.', title: '¿Nos acompañas?' } },
      { blockKey: 'closing', variantKey: 'depth', config: { eyebrow: 'Gracias', title: 'Gracias por ser parte de este día' } },
      { blockKey: 'footer', variantKey: 'depth', isRequired: true },
    ],
  },
  {
    key: 'matine',
    name: 'Matiné',
    description:
      'La boda como una película antigua en blanco y negro: grano, rayones y saltos de cuadro, intertítulos de cine mudo, boletos de papel y una cuenta 3, 2, 1 de proyector para entrar.',
    eventTypes: ['wedding'],
    defaultThemeKey: 'matine',
    isActive: true,
    /*
     * La decimoséptima estructura, y la primera que se define por **un medio**: la invitación es
     * un rollo de película. Se alternan escenas —fotos a sangre en blanco y negro con grano,
     * rayones, parpadeo y el temblor de la ventanilla— e intertítulos, el cartón negro del cine
     * mudo. Lo que el invitado tiene que guardar (sedes, confirmación, regalos) va en boletos de
     * papel. Ver `shared/film-parts.tsx` y la sección «`matine`» de `globals.css`.
     *
     * Catorce variantes nuevas, todas `reel`, así que no compite con ninguna plantilla. Reutiliza
     * el parallax de `mirador` para las escenas, la cuenta regresiva, el visor de fotos y las
     * piezas de cada bloque (sedes, confirmación, vestimenta, pie).
     */
    blocks: [
      { blockKey: 'welcome', variantKey: 'reel', config: { openLabel: 'Comenzar la función' } },
      { blockKey: 'hero', variantKey: 'reel', isRequired: true, config: { showCountdown: false } },
      { blockKey: 'protagonists', variantKey: 'reel', config: { eyebrow: 'Reparto', title: 'Protagonistas' } },
      { blockKey: 'calendar', variantKey: 'reel', config: { eyebrow: 'Estreno', title: 'Guarda la fecha' } },
      { blockKey: 'location', variantKey: 'reel', config: { eyebrow: 'Locaciones', title: 'Dónde se filma' } },
      { blockKey: 'schedule', variantKey: 'reel', config: { eyebrow: 'Cartelera', title: 'El programa del día' } },
      /* A mitad de la función y no tras la portada: el iris arranca a pantalla completa, y entre la
         cartelera y los fotogramas —las dos sin foto a sangre— no se junta con otro plano igual. */
      { blockKey: 'story', variantKey: 'reel', config: { eyebrow: 'La trama', title: 'Nuestra historia' } },
      { blockKey: 'gallery', variantKey: 'reel', config: { eyebrow: 'Fotogramas', title: 'Detrás de cámaras' } },
      { blockKey: 'dresscode', variantKey: 'reel', config: { eyebrow: 'Vestuario', title: 'Código de vestimenta' } },
      { blockKey: 'details', variantKey: 'reel', config: { eyebrow: 'Notas de producción', title: 'Para tomar en cuenta' } },
      { blockKey: 'gifts', variantKey: 'reel', config: { eyebrow: 'Regalos', title: 'Su presencia es nuestro regalo', registries: [] } },
      { blockKey: 'album', variantKey: 'polaroids' },
      { blockKey: 'rsvp', variantKey: 'reel', isRequired: true, config: { eyebrow: 'Taquilla', title: 'Reserva tu lugar' } },
      { blockKey: 'closing', variantKey: 'reel', config: { eyebrow: 'Gracias', title: 'Gracias por ser parte de nuestra película' } },
      { blockKey: 'footer', variantKey: 'reel', isRequired: true },
    ],
  },
];

/**
 * Ninguna plantilla del catálogo repite una variante de otra plantilla **del mismo tipo de
 * evento**.
 *
 * Es la regla que sostiene el plan Esencial. Ahí el cliente no intercambia nada: se lleva la
 * plantilla como está, así que lo único que separa una de otra es su composición. Dos plantillas
 * de boda que comparten el cronograma y el pie son, para quien las compara en el escaparate, la
 * misma invitación con otra foto — y el catálogo aparenta un tamaño que no tiene.
 *
 * ## Por qué el alcance es el tipo de evento y no el catálogo entero
 *
 * Porque nadie compara una plantilla de boda con una de XV: quien entra a elegir ya sabe qué
 * celebra, y solo ve las suyas. Que `botanical` y su hermana de XV compartan el calendario en
 * lámina no le quita nada a ninguna de las dos, y prohibirlo obligaría a duplicar la biblioteca
 * entera por tipo de evento — que es exactamente lo que `docs/PROJECT.md` no quiere.
 *
 * La consecuencia práctica es que una plantilla ofrecida para varios tipos entra en varias
 * comparaciones a la vez: las cinco de aquí se ofrecen todas para boda y para XV, así que en la
 * práctica tienen que ser disjuntas entre sí. Cuando llegue una solo para «corporate», podrá
 * reutilizar lo que quiera de las demás siempre que ningún otro candidato de «corporate» lo use.
 *
 * ## Por qué es una comprobación y no una convención
 *
 * Porque la duplicación no se ve leyendo el archivo. Estas composiciones ya llegaron a repetir
 * seis variantes —`cinematic` compartía cinco con sus vecinas— y nadie lo notó en varias
 * revisiones: hay que cruzar cinco listas de nueve líneas mentalmente. Aquí falla al sembrar, con
 * el nombre de las dos plantillas y la variante, y antes de escribir nada en la base.
 *
 * Esto **no** limita a Plus ni a Premium. Ahí intercambiar variantes es precisamente lo que se
 * vende, y cualquier plantilla puede acabar con cualquier variante del bloque: lo que se protege
 * es la composición **de partida** del catálogo.
 */
/** Los bloques que todas las plantillas comparten a propósito, con una sola variante. */
const SHARED_BLOCKS: ReadonlySet<string> = new Set(['album']);

function assertTemplateVariantsAreExclusive(): void {
  /* Por tipo de evento, qué plantilla reclamó cada `registry_id`. */
  const claimedByEventType = new Map<string, Map<string, string>>();
  const collisions: string[] = [];

  for (const template of TEMPLATES) {
    for (const eventTypeKey of template.eventTypes) {
      let claimed = claimedByEventType.get(eventTypeKey);

      if (!claimed) {
        claimed = new Map<string, string>();
        claimedByEventType.set(eventTypeKey, claimed);
      }

      for (const block of template.blocks) {
        /* El álbum de los invitados es la excepción: una sola variante para todas, que toma el
           color del tema. Ver su entrada en `VARIANTS`. */
        if (SHARED_BLOCKS.has(block.blockKey)) continue;

        const registryId = `${block.blockKey}.${block.variantKey}`;
        const owner = claimed.get(registryId);

        if (owner) {
          collisions.push(
            `${eventTypeKey}: «${owner}» y «${template.key}» comparten ${registryId}`,
          );
          continue;
        }

        claimed.set(registryId, template.key);
      }
    }
  }

  if (collisions.length > 0) {
    throw new Error(
      `Plantillas que repiten variante dentro de un mismo tipo de evento:\n  ${collisions.join('\n  ')}`,
    );
  }
}

/**
 * Los temas de la biblioteca.
 *
 * La forma de los tokens la define `src/domain/invitation/theme.ts`, y es la misma para todos:
 * los colores se nombran por el **papel que cumplen** —`primary`, `ink`, `surface`— y no por
 * lo que son. El tema anterior los nombraba `plum`, `pink`, `blush`, y eso ataba los
 * componentes a un tema concreto: una portada que pinta con `plum` no significa nada en un
 * tema verde. Con papeles, una variante se escribe una vez y sirve para los cuatro de aquí
 * abajo y para los que vengan.
 *
 * Las tipografías apuntan a las variables que publica `app/layout.tsx` con `next/font`, no a
 * nombres de familia sueltos: así el tema usa la fuente ya descargada y servida desde este
 * dominio, en lugar de pedirle al navegador una 'Playfair Display' que no está instalada en
 * ningún teléfono y acaba cayendo en Times New Roman.
 *
 * Los cuatro no son variaciones de lo mismo a propósito. Cubren los cuatro registros que pide
 * el catálogo de eventos —fiesta infantil, formal claro, natural, nocturno— y entre ellos hay
 * un tema oscuro, que es el que destapa los componentes que dan por hecho que el papel es
 * claro.
 */
/**
 * Los temas de la biblioteca: siete direcciones de arte, no siete paletas.
 *
 * La forma de los tokens la define `src/domain/invitation/theme.ts`. Los colores se nombran por
 * el **papel que cumplen** —`primary`, `ink`, `surface`— y no por lo que son, que es lo que
 * permite que una variante escrita una vez sirva para los siete y para los que vengan.
 *
 * ## Qué hace que dos temas se vean distintos de verdad
 *
 * La paleta es lo que menos. Un tema aquí decide además:
 *
 *   · **La tipografía** (`fonts`). Es el cambio que más carácter mueve: la misma portada con un
 *     garalde fino o con una didona de alto contraste son dos productos.
 *   · **La densidad** (`space.block`). Lo que separa a «minimal» de «royal» no es el color, es
 *     cuánto aire hay entre secciones.
 *   · **El tratamiento de las fotografías** (`photo.filter`). La misma foto que sube el cliente
 *     sale cálida y lavada en «elegance» y con contraste de cine en «royal».
 *   · **El ornamento** (`ornament`). Filete a secas, rombo, punto o nada.
 *
 * Los cuatro se aplican en piezas compartidas —`BlockSection`, `BlockImage`, `BlockOrnament`—,
 * así que un tema nuevo no toca ni un componente de bloque.
 *
 * ## Los once son del catálogo, y ninguno de un cliente
 *
 * Hubo otro, `saja-boys`, que era la paleta de la fiesta de un cliente concreto. Se retiró:
 * `docs/PROJECT.md` es explícito en que lo que solo beneficia a un cliente es una personalización
 * y no parte del núcleo, y un catálogo con la paleta de una fiesta dentro deja de ser un catálogo.
 */
const THEMES = [
  {
    key: 'elegance',
    name: 'Elegance',
    description: 'Marfil, champán y oro. Editorial y refinada, para bodas y XV formales.',
    isActive: true,
    tokens: {
      colors: {
        background: '#faf7f2',
        surface: '#fffdf9',
        ink: '#3a332b',
        inkSoft: '#7c7266',
        primary: '#8a7351',
        onPrimary: '#fdfbf6',
        accent: '#b99a63',
        line: '#e8e0d3',
        overlay: 'rgba(40, 33, 24, 0.42)',
      },
      fonts: {
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-sacramento, 'Sacramento'), cursive",
      },
      /* Cantos vivos: en una participación impresa no hay esquinas redondeadas, y el radio es
         justo el detalle que delata que algo se diseñó para una app. */
      radii: { sm: '0px', md: '2px', lg: '2px' },
      shadows: { soft: '0 20px 50px -34px rgba(60, 48, 30, 0.45)' },
      motion: { reveal: '0.9s cubic-bezier(0.22, 1, 0.36, 1)' },
      /* Mucho aire: es la mitad de lo que hace que algo se lea como caro. */
      space: { block: 'clamp(5rem, 11vw, 9rem)' },
      /* Cálida y ligeramente lavada, como una fotografía impresa en papel de algodón. */
      photo: { filter: 'saturate(0.9) contrast(0.97) sepia(0.06)' },
      /* Rombo: el ornamento clásico de la papelería de boda. */
      ornament: { line: '2rem', node: '5px', nodeRadius: '1px', nodeRotate: '45deg', opacity: '0.6' },
      /* Canto recto, por lo mismo que los radios: una participación impresa se corta a guillotina. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'minimal',
    name: 'Minimal',
    description: 'Blanco, negro y beige. Arquitectónica, sin decoración y con mucho aire.',
    isActive: true,
    tokens: {
      colors: {
        background: '#ffffff',
        surface: '#f6f6f4',
        ink: '#111111',
        inkSoft: '#6a6a68',
        primary: '#111111',
        onPrimary: '#ffffff',
        accent: '#8a8a84',
        line: '#e3e3df',
        overlay: 'rgba(0, 0, 0, 0.45)',
      },
      fonts: {
        display: "var(--font-manrope, 'Manrope'), 'Helvetica Neue', Arial, sans-serif",
        body: "var(--font-manrope, 'Manrope'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-manrope, 'Manrope'), 'Helvetica Neue', Arial, sans-serif",
      },
      radii: { sm: '0px', md: '0px', lg: '0px' },
      shadows: { soft: '0 1px 0 0 rgba(17, 17, 17, 0.08)' },
      motion: { reveal: '0.6s cubic-bezier(0.16, 1, 0.3, 1)' },
      space: { block: 'clamp(5.5rem, 12vw, 10rem)' },
      /* Neutra y con un punto de contraste: la foto se defiende sola o no entra. */
      photo: { filter: 'saturate(0.85) contrast(1.06)' },
      /* Sin nodo: el ornamento de este tema es no tener ornamento. */
      ornament: { line: '2.5rem', node: '0px', nodeRadius: '0px', nodeRotate: '0deg', opacity: '0.35' },
      /* Ni radios ni ondas: en este tema una curva decorativa sería el único gesto de la página. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'royal',
    name: 'Royal',
    description: 'Vino, negro y oro sobre fondo oscuro. Dramática y cinematográfica.',
    isActive: true,
    tokens: {
      colors: {
        background: '#140a0d',
        surface: '#1e1116',
        ink: '#f4e9df',
        inkSoft: '#bda69e',
        primary: '#7c1f35',
        onPrimary: '#fbeee2',
        accent: '#c8a45a',
        line: '#3a2129',
        overlay: 'rgba(10, 4, 6, 0.55)',
      },
      fonts: {
        /* Didona de alto contraste, solo para titulares grandes: es donde Playfair brilla y
           donde ninguna otra de las cargadas hace lo mismo. */
        display: "var(--font-playfair, 'Playfair Display'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-sacramento, 'Sacramento'), cursive",
      },
      radii: { sm: '0px', md: '2px', lg: '4px' },
      shadows: { soft: '0 30px 70px -40px rgba(0, 0, 0, 0.9)' },
      motion: { reveal: '1s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.5rem, 10vw, 8rem)' },
      /* Contraste de cine y una pizca de frío: es lo que separa una foto de fiesta de una
         fotografía de boda editorial. */
      photo: { filter: 'saturate(1.05) contrast(1.14) brightness(0.94)' },
      ornament: { line: '2.25rem', node: '6px', nodeRadius: '1px', nodeRotate: '45deg', opacity: '0.75' },
      /* El corte a escuadra es parte del drama: una onda lo volvería amable. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'floral',
    name: 'Floral',
    description: 'Salvia, blush y crema. Romántica y natural, para eventos de día.',
    isActive: true,
    tokens: {
      colors: {
        background: '#f5f3ec',
        surface: '#ffffff',
        ink: '#33402f',
        inkSoft: '#6f7c6b',
        primary: '#5b7355',
        onPrimary: '#f8fbf4',
        accent: '#c98b86',
        line: '#dfe3d6',
        overlay: 'rgba(30, 40, 28, 0.4)',
      },
      fonts: {
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-sacramento, 'Sacramento'), cursive",
      },
      radii: { sm: '6px', md: '14px', lg: '28px' },
      shadows: { soft: '0 22px 50px -32px rgba(45, 60, 42, 0.4)' },
      motion: { reveal: '0.8s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.5rem, 10vw, 8rem)' },
      /* Luz de día: un punto más de saturación y menos contraste, como una foto al aire libre. */
      photo: { filter: 'saturate(1.06) contrast(0.98) brightness(1.02)' },
      /* Punto redondo: forma orgánica, sin aristas. */
      ornament: { line: '1.75rem', node: '5px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.55' },
      /* Cantos ondulados: el mismo criterio que los radios generosos, ahora en las franjas. */
      edge: { height: 'clamp(1.75rem, 5vw, 3.25rem)' },
    },
  },
  {
    key: 'dreamy',
    name: 'Dreamy',
    description: 'Lavanda, azul suave y rosa. Etérea y ligera, para baby shower y revelaciones.',
    isActive: true,
    tokens: {
      colors: {
        background: '#f7f5fc',
        surface: '#ffffff',
        ink: '#3b3550',
        inkSoft: '#7b7492',
        primary: '#8272c0',
        onPrimary: '#fbfaff',
        accent: '#dc9cc2',
        line: '#e6e1f2',
        overlay: 'rgba(50, 44, 80, 0.38)',
      },
      fonts: {
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-sacramento, 'Sacramento'), cursive",
      },
      /* Todo muy redondeado: es lo que hace que un diseño se lea como suave antes de leer nada. */
      radii: { sm: '10px', md: '20px', lg: '34px' },
      shadows: { soft: '0 26px 60px -34px rgba(90, 78, 140, 0.4)' },
      /* La entrada más lenta de las seis: aquí el movimiento es parte del carácter. */
      motion: { reveal: '1.05s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.5rem, 10vw, 8.5rem)' },
      /* Aclarada y con poco contraste: el aire lechoso de una fotografía a contraluz. */
      photo: { filter: 'saturate(0.95) contrast(0.93) brightness(1.06)' },
      ornament: { line: '1.5rem', node: '6px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.45' },
      /* La onda más alta de los siete: aquí nada tiene una arista, ni las franjas. */
      edge: { height: 'clamp(2rem, 6vw, 4rem)' },
    },
  },
  {
    key: 'corporate',
    name: 'Corporate',
    description: 'Azul marino, blanco y gris. Profesional, estructurada y de alta legibilidad.',
    isActive: true,
    tokens: {
      colors: {
        background: '#f7f8fa',
        surface: '#ffffff',
        ink: '#16202e',
        inkSoft: '#5b6675',
        primary: '#16324f',
        onPrimary: '#f6f9fc',
        accent: '#2f7bbf',
        line: '#dde3ea',
        overlay: 'rgba(12, 20, 32, 0.45)',
      },
      fonts: {
        display: "var(--font-manrope, 'Manrope'), 'Helvetica Neue', Arial, sans-serif",
        body: "var(--font-manrope, 'Manrope'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-manrope, 'Manrope'), 'Helvetica Neue', Arial, sans-serif",
      },
      radii: { sm: '4px', md: '8px', lg: '12px' },
      shadows: { soft: '0 18px 40px -30px rgba(16, 32, 52, 0.5)' },
      /* Rápida y sin florituras: en un evento de empresa, la animación no debe hacerse notar. */
      motion: { reveal: '0.5s cubic-bezier(0.16, 1, 0.3, 1)' },
      space: { block: 'clamp(4rem, 8vw, 6.5rem)' },
      photo: { filter: 'saturate(0.95) contrast(1.05)' },
      /* Marca cuadrada: geometría, no adorno. */
      ornament: { line: '2rem', node: '4px', nodeRadius: '0px', nodeRotate: '0deg', opacity: '0.5' },
      /* Geometría, no adorno: las franjas se cortan rectas. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'olive',
    name: 'Olive',
    description: 'Oliva, marfil y oro viejo. Botánica y de papel de algodón, para bodas de jardín.',
    isActive: true,
    tokens: {
      colors: {
        /* Marfil cálido, no blanco: es el papel de algodón, y es lo que hace que el oro de al lado
           se lea como oro viejo y no como amarillo. */
        background: '#f6f1e8',
        surface: '#fffdf8',
        ink: '#3b3a30',
        inkSoft: '#7a7768',
        primary: '#5a6350',
        onPrimary: '#f7f4ec',
        accent: '#b79a63',
        line: '#e2dbcb',
        overlay: 'rgba(34, 38, 28, 0.44)',
      },
      fonts: {
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-sacramento, 'Sacramento'), cursive",
      },
      /* Cantos casi vivos: este tema imita papel troquelado, y el redondeo es justo el detalle que
         delata que algo se diseñó para una app. El 3px del radio medio es para las tarjetas —la del
         sobre del cierre—, donde a cero se ven como recortadas con tijera. */
      radii: { sm: '2px', md: '3px', lg: '4px' },
      shadows: { soft: '0 18px 44px -30px rgba(50, 54, 38, 0.5)' },
      motion: { reveal: '0.85s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.5rem, 10vw, 8rem)' },
      /* Verde de jardín a media tarde: un punto más de calidez y algo lavada, como una fotografía
         impresa en papel de algodón. */
      photo: { filter: 'saturate(0.94) contrast(0.98) sepia(0.05)' },
      /* Punto redondo y muy tenue: la botánica de este tema la ponen las ramitas dibujadas de los
         bloques, y un rombo dorado al lado de cada rótulo sería un ornamento de más. */
      ornament: { line: '2rem', node: '4px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.5' },
      /*
       * Canto recto, y aquí la razón no es la de «elegance».
       *
       * Las franjas de esta plantilla —el calendario y la confirmación— se rompen con un canto
       * **rasgado** que dibuja el propio componente (`shared/paper-ornaments.tsx`), porque el papel
       * roto es la firma de la plantilla y no una opción del tema. Con la onda de `BlockCurve`
       * encima saldrían dos cantos distintos peleándose en el mismo borde, así que la onda se deja
       * a cero: cada franja tiene un solo canto, y es el que su componente eligió.
       */
      edge: { height: '0px' },
    },
  },
  {
    key: 'silk',
    name: 'Silk',
    description: 'Chocolate, marfil y oro. Nocturna y de papel grueso, para bodas de tarde-noche.',
    isActive: true,
    tokens: {
      colors: {
        /*
         * El chocolate va en `primary` y no en el fondo, y esa es la decisión del tema.
         *
         * La referencia de la que sale reparte así: casi toda la invitación sobre un crema cálido,
         * y el marrón muy oscuro reservado a las piezas que rematan —el botón, la lámina del
         * final—. Puesto en el fondo, el tema se convertiría en otro «royal»: dramático y de
         * pantalla completa, que es un producto que el catálogo ya tiene. Guardado para las
         * láminas, el contraste aparece dos o tres veces en toda la lectura, y por eso pesa.
         */
        background: '#f3ede2',
        surface: '#fffcf6',
        ink: '#2f2620',
        inkSoft: '#7c7065',
        primary: '#2c2119',
        onPrimary: '#f6efe3',
        accent: '#a98a55',
        line: '#e3d9c8',
        overlay: 'rgba(30, 22, 16, 0.5)',
      },
      fonts: {
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-sacramento, 'Sacramento'), cursive",
      },
      /* Un pelo de radio, no cero: aquí las piezas son tarjetas apoyadas sobre el fondo —la
         portada, las fichas, la confirmación— y a canto vivo se ven recortadas con guillotina en
         vez de troqueladas. Es lo contrario que en «elegance», donde no hay tarjetas flotando. */
      radii: { sm: '3px', md: '6px', lg: '10px' },
      /* La sombra es el tema. Toda la composición se sostiene sobre piezas que levantan del
         fondo, así que va más larga y más abierta que la de los otros siete: sin ella, las mismas
         tarjetas se leen como recuadros con borde. */
      shadows: { soft: '0 26px 60px -32px rgba(44, 33, 25, 0.55)' },
      motion: { reveal: '0.9s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.75rem, 10vw, 8.5rem)' },
      /* Cálida y con un punto de contraste: la luz de tarde de la referencia, no el lavado de
         «elegance» ni el frío de cine de «royal». */
      photo: { filter: 'saturate(0.92) contrast(1.04) sepia(0.08)' },
      /* Punto redondo pequeño: el filete con su nudo es el separador que esta plantilla usa entre
         piezas, y tiene que leerse a tamaño pequeño dentro de una tarjeta. */
      ornament: { line: '2rem', node: '4px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.6' },
      /* Recto: las láminas de esta plantilla se cortan a escuadra y lo que las separa del fondo es
         la sombra, no el troquel. Una onda encima sería un segundo canto contando otra cosa. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'ink',
    name: 'Ink',
    description:
      'Blanco, tinta y caligrafía inglesa. Las fotografías salen en blanco y negro: es el tema el que las revela.',
    isActive: true,
    tokens: {
      colors: {
        /* Blanco puro, y es el único de los nueve que lo usa. Los demás calientan el papel —marfil,
           crema, hueso— porque imitan un material impreso; aquí el papel no imita nada: es la
           pantalla en blanco contra la que se recorta una fotografía en blanco y negro. */
        background: '#ffffff',
        /* Y por eso `surface` tiene que ser gris y no otro blanco: en un tema donde el fondo ya es
           #fff, una tarjeta blanca sobre fondo blanco desaparece. Esta estructura no usa tarjetas,
           pero el tema se puede poner sobre cualquiera de las otras seis. */
        surface: '#f6f5f3',
        ink: '#14110f',
        inkSoft: '#7c7873',
        primary: '#14110f',
        onPrimary: '#ffffff',
        /* Un pardo cálido y **oscuro**. El acento aquí no adorna filetes: rotula los detalles, y
           tiene que leerse a trece píxeles sobre blanco. Los dorados claros de «elegance» o «silk»
           en ese papel se quedan en una insinuación. */
        accent: '#7a6e5d',
        line: '#e6e3de',
        overlay: 'rgba(10, 9, 8, 0.5)',
      },
      fonts: {
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        /* La copperplate, y no la manuscrita de los otros temas. Es la mitad del carácter de este:
           aquí la caligrafía no firma al pie, **es** el titular de cada sección. Ver la nota de
           `Pinyon_Script` en `app/layout.tsx`. */
        script: "var(--font-pinyon, 'Pinyon Script'), cursive",
      },
      /* El radio grande es para las fotografías —en la referencia todas van con la esquina
         redondeada—, y el medio para el botón, que es la única pieza de interfaz de la
         invitación. El pequeño casi a cero: no hay nada más que redondear. */
      radii: { sm: '2px', md: '10px', lg: '18px' },
      /* Prácticamente no hay sombra, y es coherente: en esta invitación nada levanta del papel.
         Se deja un pelo para las piezas de otras estructuras que la den por supuesta. */
      shadows: { soft: '0 12px 32px -28px rgba(20, 17, 15, 0.5)' },
      motion: { reveal: '0.85s cubic-bezier(0.22, 1, 0.36, 1)' },
      /* Mucho aire, como «elegance»: sin cajas ni filetes, el blanco entre secciones es lo único
         que separa una de otra. */
      space: { block: 'clamp(5rem, 11vw, 9rem)' },
      /*
       * Blanco y negro de verdad, y aquí está el tema entero.
       *
       * Es la primera vez que `photo.filter` hace algo más que matizar: revela **todas** las
       * fotografías de la invitación en gris, y esa decisión no la toma ningún componente ni
       * obliga al cliente a subir las fotos ya convertidas. Cambiar a otro tema devuelve el color
       * al instante, que es exactamente lo que este token existe para poder hacer.
       *
       * El punto de contraste extra compensa lo que el gris se lleva: sin color, una fotografía
       * plana se queda sin ningún plano que la ordene.
       */
      photo: { filter: 'grayscale(1) contrast(1.08)' },
      /* Sin nudo: el ornamento de este tema es un filete y nada más, como en «minimal». Un rombo
         dorado al lado de un rótulo en copperplate son dos adornos discutiendo. */
      ornament: { line: '2.5rem', node: '0px', nodeRadius: '0px', nodeRotate: '0deg', opacity: '0.4' },
      edge: { height: '0px' },
    },
  },
  {
    key: 'cocoa',
    name: 'Cocoa',
    description: 'Crema, tinta cacao y pasteles apagados. Redonda y dibujada a mano, para bodas y fiestas ilustradas.',
    isActive: true,
    tokens: {
      colors: {
        background: '#fdf5e9',
        surface: '#fffaf1',
        /* Cacao y no negro. Toda la invitación está dibujada con un solo trazo de color, y ese
           trazo es el que hace de tinta: un negro puro al lado de un crema cálido corta el papel,
           y lo que se quiere es que el dibujo parezca hecho con el mismo rotulador que el texto. */
        ink: '#6f3a37',
        inkSoft: '#a4736e',
        primary: '#8c4a44',
        onPrimary: '#fff8f0',
        accent: '#c9847c',
        line: '#ecd9c8',
        overlay: 'rgba(70, 35, 33, 0.42)',
      },
      fonts: {
        /* Fredoka: el único palo seco redondo del catálogo, y aquí no es un gusto. Los rótulos de
           esta plantilla van **vaciados** —el contorno hace de letra— y eso solo funciona con una
           letra gorda y de formas cerradas: con un garalde fino, el contorno de una «e» se cruza
           consigo mismo y el hueco desaparece. Ver `.inv-outline-text` en `globals.css`. */
        display: "var(--font-fredoka, 'Fredoka'), 'Trebuchet MS', sans-serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        /* Sacramento y no la copperplate de «ink»: aquí la manuscrita es la de una nota escrita a
           mano con rotulador, no la de una pluma de punta flexible. Es la que rima con el trazo
           de los dibujos. */
        script: "var(--font-sacramento, 'Sacramento'), cursive",
      },
      /* Todo redondeado, como las formas de la plantilla. El radio grande es el de las
         fotografías; el medio, el del botón, que en esta invitación se lee como una pastilla. */
      radii: { sm: '8px', md: '16px', lg: '26px' },
      shadows: { soft: '0 20px 44px -30px rgba(110, 58, 55, 0.4)' },
      motion: { reveal: '0.75s cubic-bezier(0.34, 1.3, 0.64, 1)' },
      space: { block: 'clamp(4.25rem, 9vw, 7.5rem)' },
      /* Cálida y algo lavada: una fotografía impresa y pegada en un cuaderno, no un archivo
         recién salido de la cámara. */
      photo: { filter: 'saturate(0.92) sepia(0.12) contrast(0.97)' },
      /* Punto redondo y bien visible: es el único ornamento de tema que se ve al lado de los
         dibujos, y un rombo o un cuadrado serían la única arista de la página. */
      ornament: { line: '1.75rem', node: '5px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.6' },
      /* Y el canto ondulado, que aquí sí se usa: la banda de la historia y la franja del pie lo
         piden, y es la misma mano que dibuja los ramilletes. */
      edge: { height: 'clamp(1.75rem, 5vw, 3.25rem)' },
    },
  },
  {
    key: 'emerald',
    name: 'Emerald',
    description: 'Verde bosque y oro viejo sobre fondo oscuro. Grabada y formal, para XV y bodas de noche.',
    isActive: true,
    tokens: {
      colors: {
        /*
         * El segundo tema oscuro del catálogo, y hay que decir en qué se diferencia de «royal»
         * para que no sean dos versiones de lo mismo: aquel es vino y negro, de contraste alto y
         * fotografía de cine; este es verde botella y oro, de contraste bajo y todo dorado. Uno es
         * dramático, el otro es formal — y se nota sobre todo en el acento, que allí destaca y
         * aquí **acompaña**: en una participación grabada, el oro es el color del filete.
         */
        background: '#0f2a22',
        surface: '#16382e',
        ink: '#f0e7d4',
        inkSoft: '#b9ac8e',
        primary: '#1c453a',
        onPrimary: '#f6efdd',
        accent: '#c9a961',
        line: '#2c5a4b',
        overlay: 'rgba(6, 22, 17, 0.55)',
      },
      fonts: {
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-pinyon, 'Pinyon Script'), cursive",
      },
      /* Cantos vivos: una participación grabada se corta a guillotina, y el radio es el detalle
         que delata que algo se diseñó para una app. El medio a 2px por el botón, que a cero se ve
         recortado con tijera. */
      radii: { sm: '0px', md: '2px', lg: '2px' },
      /* Casi sin sombra: sobre un fondo oscuro no se ve una sombra, se ve una mancha más oscura.
         Lo que separa las piezas aquí es el filete dorado. */
      shadows: { soft: '0 24px 60px -40px rgba(0, 0, 0, 0.85)' },
      motion: { reveal: '0.95s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.75rem, 10vw, 8.5rem)' },
      /* Cálida y un punto más contrastada: una fotografía clara sobre verde oscuro se ve lavada
         si no se le sube el contraste, y el punto de sepia la reconcilia con el oro. */
      photo: { filter: 'saturate(0.95) contrast(1.08) sepia(0.06)' },
      /* Rombo, el ornamento clásico de la papelería formal, y bien visible: en este tema los
         filetes son la mitad del diseño. */
      ornament: { line: '2.25rem', node: '5px', nodeRadius: '1px', nodeRotate: '45deg', opacity: '0.8' },
      edge: { height: '0px' },
    },
  },
  {
    key: 'sage',
    name: 'Sage',
    description: 'Salvia, crema y oliva claro. Jardín al atardecer, para XV de bosque y de flores blancas.',
    isActive: true,
    tokens: {
      colors: {
        /* Crema y no marfil: más amarillo que el de «olive», que es el papel de algodón. Este es
           la luz de la tarde sobre el papel, y es lo que deja a la salvia leerse verde y no gris. */
        background: '#f6f0e3',
        surface: '#fbf8f0',
        ink: '#4a4838',
        inkSoft: '#7c7964',
        /* La salvia de los botones y de las cifras, un punto más oscura que la de la referencia:
           la de allí da 3,5:1 con el crema, y la reparación de contraste del tema le pondría el
           texto del botón en negro. Esta llega a 4,7:1 y el botón sigue escrito en crema. */
        primary: '#66753f',
        onPrimary: '#fbf8f0',
        /* El oliva claro de los rótulos manuscritos: un punto más cálido y más apagado que el
           principal, para que el nombre y los títulos no compitan con los botones. */
        accent: '#9a915a',
        line: '#e2dac6',
        overlay: 'rgba(40, 44, 30, 0.42)',
      },
      fonts: {
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        /* Pinyon y no Sacramento: la referencia escribe los rótulos con una inglesa de trazo
           contrastado, y la de «olive» es monolineal. */
        script: "var(--font-pinyon, 'Pinyon Script'), cursive",
      },
      /* El radio medio es el de los botones, y aquí son píldoras: con 22px un botón de dos líneas
         de alto ya es un óvalo. Las tarjetas que lo usen salen redondeadas, que en un jardín es lo
         que se espera. */
      radii: { sm: '8px', md: '22px', lg: '30px' },
      shadows: { soft: '0 20px 48px -30px rgba(60, 66, 40, 0.45)' },
      motion: { reveal: '0.95s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.5rem, 10vw, 8rem)' },
      /* Cálida y un poco velada: la hora dorada de las fotos de la referencia. */
      photo: { filter: 'saturate(0.92) contrast(0.96) sepia(0.08) brightness(1.02)' },
      ornament: { line: '1.75rem', node: '5px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.5' },
      /* Sin onda: los cantos de esta plantilla los ponen los arcos y las ramas, y una onda en las
         franjas sería un tercer gesto. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'blush',
    name: 'Blush',
    description: 'Rosa empolvado sobre papel claro, con serif de alto contraste. Para XV románticos, de flores y moños.',
    isActive: true,
    tokens: {
      colors: {
        background: '#fbf1ee',
        surface: '#fff8f6',
        ink: '#5a3f42',
        inkSoft: '#84666a',
        /* El rosa de los botones y de las cuentas, más hondo que el de la referencia: el de allí
           da 3,8:1 con el texto claro y la reparación de contraste lo pondría en negro. Este
           llega a 4,8:1. */
        primary: '#a5566a',
        onPrimary: '#fff8f6',
        /* El rosa claro de los nombres y títulos manuscritos. */
        accent: '#bf7383',
        line: '#efd9d8',
        overlay: 'rgba(70, 36, 44, 0.42)',
      },
      fonts: {
        /* Playfair: la serif de alto contraste de las siglas «RSVP» y del nombre del evento. */
        display: "var(--font-playfair, 'Playfair Display'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-pinyon, 'Pinyon Script'), cursive",
      },
      radii: { sm: '6px', md: '24px', lg: '18px' },
      shadows: { soft: '0 18px 40px -28px rgba(110, 50, 64, 0.5)' },
      motion: { reveal: '0.9s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.5rem, 10vw, 7.5rem)' },
      /* Clara y un poco rosada, como las fotos de estudio de la referencia. */
      photo: { filter: 'saturate(0.95) contrast(0.97) brightness(1.03)' },
      ornament: { line: '1.75rem', node: '5px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.5' },
      /* Sin onda: los cantos los ponen las franjas, que van rectas. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'coquette',
    name: 'Coquette',
    description: 'Rosa pálido, coral y dorado, con manuscrita de pincel. Para XV de moños, rosas y tiara.',
    isActive: true,
    tokens: {
      colors: {
        /* El rosa del papel de la referencia, apenas más claro que el de «blush»: aquí el papel
           es el fondo de tarjetas blancas, y tiene que separarse de ellas sin oscurecerse. */
        background: '#f8e6e5',
        surface: '#fffbfa',
        ink: '#4f3437',
        inkSoft: '#7a5a5d',
        /* El coral rosado del nombre, los botones y los dibujos. Más hondo que el de la
           referencia, por la regla de siempre: con el texto claro del botón da 4,8:1. */
        primary: '#b4505a',
        onPrimary: '#fffbfa',
        /* El dorado viejo de la invitación, el filete de las tarjetas y el reloj. A 3,6:1 con el
           papel: alcanza para lo que escribe, que es siempre grande. */
        accent: '#9a7429',
        line: '#ecd0cd',
        overlay: 'rgba(70, 34, 40, 0.42)',
      },
      fonts: {
        /* Playfair para lo que la referencia escribe en serif de contraste: «CÓDIGO DE
           VESTIMENTA», la fecha, la invitación en dorado. */
        display: "var(--font-playfair, 'Playfair Display'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        /* Ms Madi: el pincel seco del nombre y de los rótulos. Ver `app/layout.tsx`. */
        script: "var(--font-msmadi, 'Ms Madi'), cursive",
      },
      /* Píldoras en los botones, como «VER UBICACIÓN» y «CONFIRMAR» en la referencia. */
      radii: { sm: '8px', md: '999px', lg: '22px' },
      shadows: { soft: '0 18px 40px -28px rgba(120, 50, 60, 0.5)' },
      motion: { reveal: '0.9s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.5rem, 10vw, 7.5rem)' },
      /* Cálida y luminosa, como las fotos de estudio de vestido rosa de la referencia. */
      photo: { filter: 'saturate(0.96) contrast(0.97) brightness(1.03)' },
      ornament: { line: '1.75rem', node: '5px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.5' },
      /* Sin onda: los cantos son los de las tarjetas. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'scrapbook',
    name: 'Scrapbook',
    description: 'Papel kraft claro, tinta casi negra y un rojo vino para el hilo, los corazones y los botones.',
    isActive: true,
    tokens: {
      colors: {
        /* El kraft claro de la referencia: cálido y sin llegar a amarillo, para que las polaroids
           blancas y los recortes de periódico se separen del papel sin sombras duras. */
        background: '#efe9df',
        surface: '#f8f4ec',
        ink: '#2e2626',
        inkSoft: '#5f5450',
        /* El rojo vino del hilo, los corazones, la fecha y el botón «MAPA». Con el texto claro del
           botón da más de 9:1. */
        primary: '#8c1c2b',
        onPrimary: '#fbf7f0',
        /* Un vino más claro para rótulos pequeños: se separa del principal sin salir de la gama. */
        accent: '#a23b46',
        line: '#d8cdbd',
        overlay: 'rgba(46, 24, 26, 0.45)',
      },
      fonts: {
        /* Cormorant en cursiva hace de letra a mano en las horas y la fecha del itinerario. */
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        /* Pinyon: la caligrafía de los nombres y de los títulos de cada sección. */
        script: "var(--font-pinyon, 'Pinyon Script'), cursive",
      },
      /* Píldoras en los botones («MAPA» en la referencia) y cantos casi rectos en el papel. */
      radii: { sm: '4px', md: '999px', lg: '6px' },
      shadows: { soft: '0 16px 32px -22px rgba(60, 30, 30, 0.45)' },
      motion: { reveal: '0.9s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4rem, 9vw, 7rem)' },
      /* Un punto de sepia: fotos reveladas, no de pantalla. */
      photo: { filter: 'saturate(0.92) contrast(0.98) sepia(0.06)' },
      ornament: { line: '1.5rem', node: '5px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.55' },
      /* Sin onda: los cantos los ponen el papel rasgado y las polaroids. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'nocturne',
    name: 'Nocturne',
    description:
      'Azul medianoche, frambuesa y oro viejo, con capitulares romanas y una inglesa amplia. Para bodas y XV de noche, con flores de acuarela.',
    isActive: true,
    tokens: {
      colors: {
        /* El papel es blanco y el azul medianoche hace de tinta: las secciones oscuras de la
           plantilla pintan su fondo con `ink` y su texto con `bg`, así que no hace falta un
           tema oscuro aparte. El celeste pálido de las franjas alternas es `surface`. */
        background: '#ffffff',
        surface: '#eaf4fa',
        ink: '#171c30',
        inkSoft: '#5d6274',
        /* Frambuesa: botones, florones y el filete de las tarjetas. 6,8:1 con el texto blanco. */
        primary: '#b11c41',
        onPrimary: '#ffffff',
        /* El oro viejo de los marcos y de los rótulos («EL NOVIO»). Más hondo que el de la
           referencia para que se lea: 4,0:1 sobre blanco y 4,2:1 sobre el azul, y siempre en
           cuerpo grande o en negrita. */
        accent: '#a8742c',
        line: '#d6e3ea',
        overlay: 'rgba(13, 18, 34, 0.58)',
      },
      fonts: {
        /* Cinzel: los títulos en capitulares grabadas. Ver `app/layout.tsx`. */
        display: "var(--font-cinzel, 'Cinzel'), 'Trajan Pro', Georgia, serif",
        body: "var(--font-manrope, 'Manrope'), 'Helvetica Neue', Arial, sans-serif",
        /* Great Vibes: los nombres de los novios y del cortejo. */
        script: "var(--font-greatvibes, 'Great Vibes'), cursive",
      },
      /* Píldoras en los botones, como «VER MAPA» y «CONFIRMAR» en la referencia; tarjetas rectas. */
      radii: { sm: '2px', md: '999px', lg: '4px' },
      shadows: { soft: '0 22px 44px -30px rgba(23, 28, 48, 0.45)' },
      motion: { reveal: '0.9s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.5rem, 11vw, 7.5rem)' },
      /* Luminosa y un punto cálida, como las fotos de jardín de la referencia. */
      photo: { filter: 'saturate(1.02) contrast(0.98) brightness(1.02)' },
      ornament: { line: '1.75rem', node: '5px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.6' },
      /* Sin onda: los cantos los ponen los marcos y los remates. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'terracotta',
    name: 'Terracota',
    description:
      'Terracota, durazno y crema, con rotulación a pincel y manchas de barro. Una boda boho, cálida y hecha a mano.',
    isActive: true,
    tokens: {
      colors: {
        /* Blanco y crema se alternan por sección; el crema es `surface`. */
        background: '#ffffff',
        surface: '#fbf6f2',
        ink: '#2a2420',
        inkSoft: '#6b605a',
        /* Terracota: los botones, el filete del nombre y los doodles. 4,6:1 con el texto blanco. */
        primary: '#a85f3f',
        onPrimary: '#ffffff',
        /* El durazno de las manchas y los rótulos del cortejo. Solo decorativo o en negrita. */
        accent: '#e09a72',
        line: '#efe2d8',
        overlay: 'rgba(58, 34, 22, 0.42)',
      },
      fonts: {
        /* Kaushan Script hace de titular y de nombre: ver `app/layout.tsx`. */
        display: "var(--font-kaushan, 'Kaushan Script'), 'Brush Script MT', cursive",
        body: "var(--font-poppins, 'Poppins'), 'Helvetica Neue', Arial, sans-serif",
        script: "var(--font-kaushan, 'Kaushan Script'), 'Brush Script MT', cursive",
      },
      /* Botones de canto blando —ni píldora ni recto— y tarjetas muy redondeadas. */
      radii: { sm: '10px', md: '18px', lg: '44px' },
      shadows: { soft: '0 24px 48px -30px rgba(120, 66, 40, 0.35)' },
      motion: { reveal: '0.8s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(4.5rem, 11vw, 7rem)' },
      photo: { filter: 'saturate(1) contrast(1) brightness(1.02)' },
      ornament: { line: '1.5rem', node: '6px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.7' },
      /* Sin onda: los cantos los ponen las manchas. */
      edge: { height: '0px' },
    },
  },
  {
    key: 'mirador',
    name: 'Mirador',
    description:
      'Marfil, carbón y oro champán, con azul petróleo para los botones. Pensado para fotos a sangre con velo oscuro y una didona en cursiva grande.',
    isActive: true,
    tokens: {
      colors: {
        /* El papel de las secciones sin foto. Marfil y no blanco: entre dos fotos veladas, un
           blanco puro deslumbra. */
        background: '#f6f2ec',
        surface: '#ebe4da',
        ink: '#1c1f22',
        inkSoft: '#5b5f63',
        /* Azul petróleo: botones y tarjetas. 9,6:1 con el texto blanco. */
        primary: '#2f4a52',
        onPrimary: '#ffffff',
        /* Oro champán: rótulos, filetes y el «&» de la portada. 3,6:1 sobre el marfil —solo en
           rótulos espaciados o grandes— y de sobra sobre el velo. */
        accent: '#9a7440',
        line: '#ddd3c6',
        /* El velo de las ventanas: frío y hondo, para que la letra clara se lea sobre cualquier foto. */
        overlay: 'rgba(16, 20, 24, 0.55)',
      },
      fonts: {
        /* Playfair en cursiva hace de titular y de nombre: la didona de contraste alto es la que
           aguanta encima de una foto a ese tamaño. */
        display: "var(--font-playfair, 'Playfair Display'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        /* Ms Madi: solo el «&» gigante y los rótulos de XV. */
        script: "var(--font-msmadi, 'Ms Madi'), cursive",
      },
      /* Botones rectos y tarjetas casi rectas: el movimiento ya es el adorno. */
      radii: { sm: '2px', md: '2px', lg: '4px' },
      shadows: { soft: '0 30px 60px -36px rgba(10, 14, 18, 0.55)' },
      motion: { reveal: '1s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(5rem, 13vw, 9rem)' },
      /* Un punto más de contraste: bajo el velo, las fotos planas se apagan. */
      photo: { filter: 'saturate(0.95) contrast(1.05)' },
      ornament: { line: '2rem', node: '4px', nodeRadius: '50%', nodeRotate: '0deg', opacity: '0.6' },
      edge: { height: '0px' },
    },
  },
  {
    key: 'matine',
    name: 'Matiné',
    description:
      'Blanco y negro de película antigua: papel de copia fotográfica, negro de sala y plata. Todas las fotos en blanco y negro, con una garalde fina para los intertítulos.',
    isActive: true,
    tokens: {
      colors: {
        /* El papel de una copia en gelatina de plata: blanco roto, nunca blanco puro, que junto a
           una escena oscura deslumbra. */
        background: '#efebe3',
        /* El cartón de los boletos, un punto más tostado que el papel. */
        surface: '#e3dccf',
        ink: '#151413',
        inkSoft: '#57534d',
        /* Negro de sala: botones y tarjetas. */
        primary: '#1d1c1a',
        onPrimary: '#f4f0e8',
        /* Plata envejecida: rótulos y filetes. 5:1 sobre el papel. */
        accent: '#6b655c',
        line: '#cfc7b9',
        /* El velo de las escenas: casi negro, para que la letra clara se lea sobre cualquier foto. */
        overlay: 'rgba(8, 8, 7, 0.58)',
      },
      fonts: {
        /* Cormorant fina: la garalde de los intertítulos del cine mudo, que a tamaño grande y en
           peso ligero es la que mejor se lee sobre negro. */
        display: "var(--font-cormorant, 'Cormorant Garamond'), Georgia, serif",
        body: "var(--font-jost, 'Jost'), 'Helvetica Neue', Arial, sans-serif",
        /* Pinyon: solo el «&» de la bienvenida y el «Fin». */
        script: "var(--font-pinyon, 'Pinyon Script'), cursive",
      },
      /* Todo a escuadra: cartones, boletos y fotogramas son papel cortado. */
      radii: { sm: '0px', md: '0px', lg: '0px' },
      shadows: { soft: '0 24px 48px -28px rgba(0, 0, 0, 0.6)' },
      motion: { reveal: '0.9s cubic-bezier(0.22, 1, 0.36, 1)' },
      space: { block: 'clamp(5rem, 13vw, 9rem)' },
      /* El blanco y negro de toda la película: sin color, con contraste de copia y un tinte
         mínimo de plata vieja. Las fotos de la galería lo recuperan al tocarlas. */
      photo: { filter: 'grayscale(1) contrast(1.12) brightness(0.97) sepia(0.08)' },
      ornament: { line: '2rem', node: '6px', nodeRadius: '0', nodeRotate: '45deg', opacity: '0.6' },
      edge: { height: '0px' },
    },
  },
] as const;

// ════════════════════════════════════════════════════════════════════════════

/**
 * Aplica los renombres de clave antes de insertar.
 *
 * Tiene que correr ANTES del upsert: si primero se insertan las claves nuevas, el renombre
 * posterior choca con la única de `key` y el catálogo se queda con los dos juegos.
 */
async function applyRenames(): Promise<void> {
  for (const [from, to] of Object.entries(RENAMED_EVENT_TYPES)) {
    await db.update(s.eventTypes).set({ key: to }).where(eq(s.eventTypes.key, from));
  }

  for (const [from, to] of Object.entries(RENAMED_THEMES)) {
    await db.update(s.themes).set({ key: to }).where(eq(s.themes.key, from));
  }
}

async function seedCatalogs(): Promise<void> {
  await applyRenames();

  await db
    .insert(s.features)
    .values(FEATURES.map((f) => ({ ...f })))
    .onConflictDoUpdate({
      target: s.features.key,
      set: { name: sql`excluded.name`, category: sql`excluded.category` },
    });

  await db
    .insert(s.plans)
    .values(PLANS.map((p) => ({ ...p })))
    .onConflictDoUpdate({
      target: s.plans.key,
      set: { name: sql`excluded.name`, rank: sql`excluded.rank` },
    });

  /*
   * Reemplazo completo, no upsert.
   *
   * Un upsert solo sabe añadir y corregir: al **quitarle** una funcionalidad a un plan, la fila
   * vieja se quedaba en la base y el plan seguía anunciándola. Es el fallo más caro que puede
   * tener este script, porque la página de precios lee de aquí — prometería algo que el producto
   * ya no da, que es exactamente lo que esa página existe para evitar.
   *
   * Se notó al pasar de dos planes a tres: Esencial perdió la mesa de regalos, el código de
   * vestimenta y todo el plano de gestión, y sin este borrado los habría conservado.
   *
   * Borrar es seguro: `plan_features` es configuración del catálogo y nada apunta a estas filas
   * con clave ajena. Quien las consulta —`resolvePlanBlocks` y la portada— lee por `plan_key`.
   */
  await db.delete(s.planFeatures);
  await db.insert(s.planFeatures).values(PLAN_FEATURES);

  /* `is_active` también en el `SET`: sin él, un tipo que ya existía se quedaría con el valor que
     tuviera en la base y desactivarlo aquí no serviría de nada en ninguna instalación que ya
     hubiera sembrado. */
  await db
    .insert(s.eventTypes)
    .values(EVENT_TYPES.map((t) => ({ ...t })))
    .onConflictDoUpdate({
      target: s.eventTypes.key,
      set: { name: sql`excluded.name`, isActive: sql`excluded.is_active` },
    });

  const sellable = EVENT_TYPES.filter((type) => type.isActive).length;

  console.log(
    `  ${FEATURES.length} funcionalidades, ${PLANS.length} planes, ${EVENT_TYPES.length} tipos de evento (${sellable} activos)`,
  );
}

async function seedRegistry(): Promise<void> {
  /* Antes de tocar la base: si dos plantillas del mismo tipo de evento comparten una variante, el
     catálogo que se va a sembrar está mal y es mejor no sembrarlo a medias. */
  assertTemplateVariantsAreExclusive();

  await db
    .insert(s.blocks)
    .values(BLOCKS.map((b) => ({ ...b })))
    .onConflictDoUpdate({
      target: s.blocks.key,
      set: { name: sql`excluded.name`, featureKey: sql`excluded.feature_key` },
    });

  await db
    .insert(s.componentVariants)
    .values(VARIANTS.map((v) => ({ ...v, minPlanRank: v.minPlanRank ?? 0 })))
    .onConflictDoUpdate({
      target: [s.componentVariants.blockKey, s.componentVariants.variantKey],
      set: {
        name: sql`excluded.name`,
        description: sql`excluded.description`,
        minPlanRank: sql`excluded.min_plan_rank`,
        isActive: sql`excluded.is_active`,
      },
    });

  await db
    .insert(s.themes)
    .values(THEMES.map((t) => ({ ...t, tokens: t.tokens as Record<string, unknown> })))
    .onConflictDoUpdate({
      target: s.themes.key,
      set: {
        name: sql`excluded.name`,
        description: sql`excluded.description`,
        tokens: sql`excluded.tokens`,
        isActive: sql`excluded.is_active`,
      },
    });

  /*
   * Las plantillas: una fila por estructura, más sus tipos de evento y su composición.
   *
   * Se hace en bucle y no en un solo `insert` porque cada plantilla necesita su id para colgar
   * de él los bloques y los tipos, y `RETURNING` no garantiza el orden de un insert múltiple.
   */
  const variantRows = await db
    .select({ id: s.componentVariants.id, registryId: s.componentVariants.registryId })
    .from(s.componentVariants);
  const variantByRegistryId = new Map(variantRows.map((v) => [v.registryId, v.id]));

  for (const definition of TEMPLATES) {
    const [row] = await db
      .insert(s.templates)
      .values({
        key: definition.key,
        name: definition.name,
        description: definition.description,
        defaultThemeKey: definition.defaultThemeKey,
        isActive: definition.isActive,
      })
      .onConflictDoUpdate({
        target: s.templates.key,
        set: {
          name: sql`excluded.name`,
          description: sql`excluded.description`,
          defaultThemeKey: sql`excluded.default_theme_key`,
          isActive: sql`excluded.is_active`,
        },
      })
      .returning({ id: s.templates.id });

    if (!row) throw new Error(`No se pudo crear la plantilla ${definition.key}`);

    /*
     * Reemplazo completo, igual que la composición: los tipos de una plantilla se corrigen
     * quitando y poniendo, y un upsert dejaría para siempre el tipo que alguien retiró de la
     * lista.
     */
    await db.delete(s.templateEventTypes).where(eq(s.templateEventTypes.templateId, row.id));
    await db
      .insert(s.templateEventTypes)
      .values(definition.eventTypes.map((eventTypeKey) => ({ templateId: row.id, eventTypeKey })));

    await db
      .insert(s.templatePlans)
      .values([
        { templateId: row.id, planKey: 'esencial' },
        { templateId: row.id, planKey: 'plus' },
        { templateId: row.id, planKey: 'premium' },
      ])
      .onConflictDoNothing();

    /*
     * Reemplazo completo en lugar de upsert: template_blocks tiene única en
     * (template_id, position), así que un upsert por block_key fallaría en cuanto se
     * reordenen los bloques. Nada apunta a estas filas con FK —event_blocks copia los valores
     * al crear el evento—, así que borrarlas es seguro.
     */
    await db.delete(s.templateBlocks).where(eq(s.templateBlocks.templateId, row.id));
    await db.insert(s.templateBlocks).values(
      definition.blocks.map((block, index) => {
        const registryId = `${block.blockKey}.${block.variantKey}`;
        const variantId = variantByRegistryId.get(registryId);

        if (!variantId) throw new Error(`Variante no registrada: ${registryId}`);

        return {
          templateId: row.id,
          blockKey: block.blockKey,
          defaultVariantId: variantId,
          // La posición se deduce del orden de la lista: el orden ES la estructura.
          position: index + 1,
          isRequired: block.isRequired ?? false,
          /* Lo común primero y lo de la plantilla encima: así cambiar un rótulo para todas es
             una línea, y una plantilla que quiere el suyo no tiene que repetir los otros once. */
          defaultConfig: { ...BASE_BLOCK_CONFIG[block.blockKey], ...block.config },
        };
      }),
    );
  }

  await retireVariants(variantByRegistryId);

  console.log(
    `  ${BLOCKS.length} bloques, ${VARIANTS.length} variantes, ${TEMPLATES.length} plantillas, ${THEMES.length} temas`,
  );
}

/**
 * Retira del catálogo las variantes de `RETIRED_VARIANTS`.
 *
 * Reapunta antes de borrar, que es el único orden que funciona con la clave ajena `RESTRICT`.
 * Es idempotente: en la segunda ejecución no encuentra nada que retirar y no hace nada.
 */
async function retireVariants(variantByRegistryId: Map<string, string>): Promise<void> {
  for (const retired of RETIRED_VARIANTS) {
    const retiredIds = retired.registryIds
      .map((registryId) => variantByRegistryId.get(registryId))
      .filter((id): id is string => Boolean(id));

    if (retiredIds.length === 0) continue;

    const replacementId = variantByRegistryId.get(retired.replacedBy);

    if (!replacementId) {
      throw new Error(`La variante de reemplazo ${retired.replacedBy} no está registrada`);
    }

    const repointed = await db
      .update(s.eventBlocks)
      .set({ variantId: replacementId })
      .where(inArray(s.eventBlocks.variantId, retiredIds))
      .returning({ id: s.eventBlocks.id });

    await db.delete(s.componentVariants).where(inArray(s.componentVariants.id, retiredIds));

    console.log(
      `  ${retiredIds.length} variantes retiradas (${retired.registryIds.join(', ')})` +
        (repointed.length > 0 ? `, ${repointed.length} bloques reapuntados` : ''),
    );
  }
}

/**
 * La cuenta de plataforma: la **única** fila de `users` que deja este seed.
 *
 * Va **sin ninguna membresía** y es con la que se entra a `/admin`. No se siembra ninguna
 * cuenta de cliente, y por tanto tampoco ningún cliente: ver la nota de cabecera del archivo.
 *
 * Que no tenga membresías no es un detalle: es el invariante que sustituye al CHECK
 * `users_client_xor_platform` y lo que mantiene esta cuenta invisible para el panel de
 * cualquier cliente, porque la política de `users` alcanza solo a quien comparte membresía.
 * `npm run db:check` lo verifica.
 *
 * `platform_role` se escribe aquí, con el rol DUEÑO. La aplicación no puede tocar esa columna
 * —está revocada en `sql/0001_security.sql`— justamente para que conceder ese rol sea una
 * operación deliberada de la plataforma y no algo que salga de una pantalla del panel.
 *
 * Para dar de alta o revocar más cuentas de plataforma sin volver a sembrar está
 * `npm run db:platform-admin`.
 */
async function seedPlatformAccount(): Promise<void> {
  const [platformAdmin] = await db
    .insert(s.users)
    .values({
      email: PLATFORM_ADMIN.email,
      name: PLATFORM_ADMIN.name,
      platformRole: 'superadmin',
    })
    /*
     * El `set` incluye platform_role para que reejecutar el seed restaure el privilegio si
     * alguien lo quitó a mano. No incluye `status`: si una cuenta se desactivó a propósito,
     * el seed no es quien debe volver a activarla.
     */
    .onConflictDoUpdate({
      target: s.users.email,
      set: { name: sql`excluded.name`, platformRole: sql`excluded.platform_role` },
    })
    .returning({ id: s.users.id });

  if (!platformAdmin) throw new Error('No se pudo crear la cuenta de plataforma');

  console.log(`  cuenta de plataforma: ${PLATFORM_ADMIN.email}`);
}

async function main(): Promise<void> {
  console.log('▸ Catálogos de plataforma…');
  await seedCatalogs();

  console.log('▸ Component Registry…');
  await seedRegistry();

  console.log('▸ Cuenta de plataforma…');
  await seedPlatformAccount();

  console.log('\n✓ Seed completo. Catálogo y cuenta de plataforma; cero clientes.');
}

main()
  .catch((error: unknown) => {
    console.error('\n✗ Seed fallido\n');
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
