import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import localFont from 'next/font/local';
import './globals.css';
import { BRAND_OG_IMAGE } from '@/lib/og';
import { SITE_NAME, SITE_URL } from '@/lib/site';

/**
 * Las fuentes viven en el repositorio (`./fonts`, subconjunto latino en woff2) y se sirven
 * desde este dominio. Antes las bajaba `next/font/google` durante el build, y el día que Google
 * respondió con URLs sin extensión el despliegue de producción falló; con `next/font/local` el
 * build ya no depende de nadie. Para agregar una, baja su woff2 «latin» de Google Fonts.
 *
 * Antes venían de un `@import url('https://fonts.googleapis.com/...')` en la primera línea
 * de `globals.css`, que es el peor sitio posible para pedirlas: el navegador tiene que bajar
 * la hoja, parsearla, pedir entonces el CSS de Google y solo después los archivos de fuente.
 * Tres viajes encadenados, y mientras tanto la página se pinta con la fuente por defecto del
 * sistema — que es exactamente el "se ve con la tipografía básica".
 *
 * `next/font` resuelve las tres cosas de una vez: empaqueta el archivo, lo sirve desde el
 * mismo origen y **calcula métricas de la fuente de respaldo** para que al cambiar no se
 * mueva el texto. También quita la dependencia de que Google responda para que el panel se
 * vea bien, y de paso el dato de qué usuario abrió qué página deja de salir hacia fuera.
 *
 * Cada una expone una variable CSS en vez de una clase, y eso es lo que permite que las use
 * quien las necesita sin conocerlas: los temas de invitación apuntan a estas variables desde
 * `themes.tokens.fonts`, y el panel las consume desde `dashboard.css` y el token `fontFamily`
 * de antd. Una clase solo serviría para lo segundo.
 */
/**
 * Jost: el palo seco geométrico de la marca.
 *
 * Sustituye a DM Sans. La diferencia no es de gusto: DM Sans es un humanista neutro —el que
 * traen la mitad de los paneles— y Jost es geométrico, de la familia de Futura, que es
 * exactamente el registro de la bajada «invitaciones digitales» del logotipo. Se carga desde
 * el peso 300 porque las etiquetas de la interfaz van en 400 y los rótulos de sección en 500;
 * el 300 se reserva para los textos largos, donde afina la mancha.
 */
const jost = localFont({
  src: './fonts/jost-300-600.woff2',
  weight: '300 600',
  variable: '--font-jost',
  display: 'swap',
});

/**
 * Cormorant Garamond: el serif de los títulos.
 *
 * Sustituye a Playfair Display, y este es el cambio que responde al «parece Times New Roman».
 * Playfair es una didona de mucho peso: en 600, que es como estaba usada, sus astas engordan
 * y a tamaños de interfaz se lee como un serif de sistema en negrita. Cormorant es un
 * garalde de trazo fino y ojo pequeño, pensado para títulos, y aguanta pesos 300-500 sin
 * romperse — que es donde vive la elegancia.
 *
 * Por eso aquí solo se cargan pesos ligeros: si el 600 y el 700 no existen, nadie los puede
 * usar por inercia y la marca no se degrada con el tiempo.
 */
const cormorant = localFont({
  src: [
    { path: './fonts/cormorant-garamond-300-500.woff2', weight: '300 500', style: 'normal' },
    { path: './fonts/cormorant-garamond-300-500-italic.woff2', weight: '300 500', style: 'italic' },
  ],
  adjustFontFallback: 'Times New Roman',
  variable: '--font-cormorant',
  display: 'swap',
});

/*
 * De aquí abajo, todas van sin precarga: solo las pide el tema de una invitación, y precargar en
 * `/admin` una fuente decorativa que esa pantalla no pinta es gastar ancho de banda en la
 * petición que más importa. Se descargan igual, pero cuando hacen falta.
 */
const sacramento = localFont({
  src: './fonts/sacramento-400.woff2',
  weight: '400',
  variable: '--font-sacramento',
  display: 'swap',
  preload: false,
});

/**
 * Manrope: el palo seco de los temas «minimal» y «corporate».
 *
 * Existe porque esos dos temas no pueden compartir tipografía con los demás sin dejar de ser lo
 * que son: uno es arquitectónico y el otro profesional, y los dos piden un grotesco de caja alta
 * y formas cerradas, no el geométrico de Jost. Se carga en dos pesos —el de lectura y el de
 * titular— porque un tema que solo cambia el color no cambia de carácter.
 */
const manrope = localFont({
  src: './fonts/manrope-300-700.woff2',
  weight: '300 700',
  variable: '--font-manrope',
  display: 'swap',
  preload: false,
});

/**
 * Playfair Display: la didona de «royal».
 *
 * Se descartó en su día como tipografía de interfaz —en peso 600 y a tamaños pequeños se lee
 * como un serif de sistema en negrita— y esa decisión sigue en pie. Aquí vuelve para lo único
 * que hace bien y hace mejor que nadie: titulares grandes con mucho contraste de trazo, que es
 * exactamente lo que un tema dramático necesita. Solo pesos ligeros, y solo para display.
 */
const playfair = localFont({
  src: [
    { path: './fonts/playfair-display-400-500.woff2', weight: '400 500', style: 'normal' },
    { path: './fonts/playfair-display-400-500-italic.woff2', weight: '400 500', style: 'italic' },
  ],
  adjustFontFallback: 'Times New Roman',
  variable: '--font-playfair',
  display: 'swap',
  preload: false,
});

/**
 * Pinyon Script: la caligrafía inglesa de «ink».
 *
 * Sacramento ya cubre lo manuscrito, y no sirve para lo mismo. Es una monoline moderna —trazo de
 * grosor constante, formas redondas, aire de rotulador— y funciona en un tema romántico o de
 * jardín. Lo que pide una papelería de boda formal es una **copperplate**: pluma de punta
 * flexible, mucho contraste entre el grueso y el fino, mayúsculas con rúbrica. Puestas al lado, la
 * diferencia no es de gusto: una firma con rotulador junto a una fotografía en blanco y negro se
 * lee como una nota adhesiva.
 *
 * Va como `script` de un solo tema. Un tema no tiene por qué compartir tipografía con los demás
 * —es la mitad de lo que lo hace un producto distinto—, y por eso `manrope` y `playfair` ya
 * estaban aquí para «minimal» y «royal».
 *
 * Sin precarga, como las demás decorativas: solo la pide la invitación que la usa.
 */
const pinyon = localFont({
  src: './fonts/pinyon-script-400.woff2',
  weight: '400',
  variable: '--font-pinyon',
  display: 'swap',
  preload: false,
});

/**
 * Fredoka: el palo seco **redondo** de «cocoa».
 *
 * Es la única de las siete sin ninguna arista, y por eso está: ese tema viste una invitación
 * dibujada a mano, con ilustraciones de línea y formas orgánicas, y un grotesco de terminales
 * rectas al lado de un lazo dibujado se lee como dos piezas de proyectos distintos.
 *
 * Se carga en cuatro pesos porque aquí el titular no es fino sino **gordo**: los rótulos de esa
 * plantilla se componen vaciados, con el contorno haciendo de letra (ver `.inv-outline-text` en
 * `globals.css`), y un peso ligero vaciado deja un dibujo de alambre que no se lee.
 *
 * Sin precarga, como el resto de las decorativas.
 */
const fredoka = localFont({
  src: './fonts/fredoka-400-700.woff2',
  weight: '400 700',
  variable: '--font-fredoka',
  display: 'swap',
  preload: false,
});

/**
 * Ms Madi: la manuscrita de pincel de «coquette».
 *
 * Ni Sacramento ni Pinyon sirven para ese tema. Sacramento es un rotulador de trazo constante y
 * Pinyon una inglesa de plumilla, ordenada y simétrica. La referencia de «coquette» escribe el
 * nombre y los rótulos con un **pincel seco**: trazo rápido, inclinado, con el fino y el grueso
 * de la cerda y mayúsculas grandes que se salen del renglón. Puesta en su lugar una caligrafía
 * de plumilla, la invitación pasa de carta escrita a mano a papelería de imprenta.
 *
 * Sin precarga, como el resto de las decorativas.
 */
const msMadi = localFont({
  src: './fonts/ms-madi-400.woff2',
  weight: '400',
  variable: '--font-msmadi',
  display: 'swap',
  preload: false,
});

/**
 * Cinzel y Great Vibes: las dos de «nocturne».
 *
 * Cinzel es una romana de capitulares grabadas —solo mayúsculas y versalitas—, y es la que da a
 * esa plantilla su registro de lápida clásica en los títulos («CEREMONIA», los nombres de cada
 * sede). Great Vibes es su contrapunto: una inglesa de trazo amplio para los nombres de los
 * novios y del cortejo. Ninguna de las que ya había sirve para lo mismo: Playfair es una didona y
 * Pinyon una plumilla mucho más ceñida.
 *
 * Sin precarga, como el resto de las decorativas: solo las pide la invitación que las usa.
 */
const cinzel = localFont({
  src: './fonts/cinzel-400-700.woff2',
  weight: '400 700',
  adjustFontFallback: 'Times New Roman',
  variable: '--font-cinzel',
  display: 'swap',
  preload: false,
});

const greatVibes = localFont({
  src: './fonts/great-vibes-400.woff2',
  weight: '400',
  variable: '--font-greatvibes',
  display: 'swap',
  preload: false,
});

/**
 * Kaushan Script y Poppins: las dos de «terracota».
 *
 * Kaushan es una rotulación a pincel seco, gruesa y con inclinación, que hace de titular entero
 * —no solo de nombre— y le da a esa plantilla su tono boho hecho a mano. Ninguna de las inglesas
 * que ya había aguanta un titular de seis palabras: todas son de trazo fino. Poppins es la
 * geométrica redonda que la acompaña en el texto.
 */
const kaushan = localFont({
  src: './fonts/kaushan-script-400.woff2',
  weight: '400',
  variable: '--font-kaushan',
  display: 'swap',
  preload: false,
});

const poppins = localFont({
  src: [
    { path: './fonts/poppins-300.woff2', weight: '300', style: 'normal' },
    { path: './fonts/poppins-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/poppins-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/poppins-600.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-poppins',
  display: 'swap',
  preload: false,
});

const bebas = localFont({
  src: './fonts/bebas-neue-400.woff2',
  weight: '400',
  variable: '--font-bebas',
  display: 'swap',
  preload: false,
});

const fontVariables = [
  jost,
  cormorant,
  sacramento,
  pinyon,
  msMadi,
  fredoka,
  bebas,
  manrope,
  playfair,
  cinzel,
  greatVibes,
  kaushan,
  poppins,
]
  .map((font) => font.variable)
  .join(' ');

export const metadata: Metadata = {
  // Base de las URLs absolutas que exigen Open Graph y la URL canónica.
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  /*
   * La comprobación de propiedad de Google Search Console: el código que da Google al elegir
   * «etiqueta HTML» va en la variable `GOOGLE_SITE_VERIFICATION`. Sin ella no se pinta nada.
   */
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
  title: {
    default: 'Invitaciones digitales para bodas y XV años · MiEvento',
    // Cada invitación define su propio título; esto solo da el sufijo de marca.
    template: '%s',
  },
  /*
   * La vista previa por defecto de cualquier enlace del sitio. Una página que declara su propio
   * `openGraph` reemplaza este entero (Next no los mezcla), así que debe volver a poner la imagen.
   */
  openGraph: {
    type: 'website',
    locale: 'es_MX',
    siteName: SITE_NAME,
    title: 'MiEvento · Invitaciones digitales',
    description: 'Invitaciones digitales para bodas y XV años.',
    url: '/',
    images: [BRAND_OG_IMAGE],
  },
  twitter: { card: 'summary_large_image', images: [BRAND_OG_IMAGE.url] },
  formatDetection: {
    // Evita que iOS convierta fechas y direcciones en enlaces azules dentro del diseño.
    telephone: false,
    date: false,
    address: false,
  },
  /*
   * Solo el `.ico`: si se declara también un SVG, el navegador se queda con el primero que
   * sepa leer y el `.ico` nunca se usa.
   */
  icons: {
    icon: [{ url: '/favicon.ico', sizes: '256x256' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // La invitación se ve casi siempre en móvil; el color de la barra la integra visualmente.
  themeColor: '#6b2d7b',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
