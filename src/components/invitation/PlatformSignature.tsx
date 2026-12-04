import Image from 'next/image';

/**
 * La firma de MiEvento al pie de cada invitación: «Invitación creada con MiEvento».
 *
 * No es el bloque `footer`. Ese es del evento —opcional, con sus variantes, sus contactos y sus
 * créditos— y el cliente lo puede quitar; esta firma es de la plataforma y va siempre, fuera del
 * `<main>`, por debajo de lo que el evento haya puesto.
 *
 * Tiene presencia sin competir con la invitación: el logotipo de la landing (anillos y tiara, que
 * ya hablan de bodas y XV años), flanqueado por dos ramitas y con un filete de corazones y
 * destellos encima. Los adornos van en el `accent` del tema y a media opacidad; el fondo es el del
 * tema apenas teñido de ese acento, para que se lea como un remate y no como un anuncio.
 *
 * El logotipo es un PNG a color con el vino de la marca, que sobre los temas nocturnos no se
 * vería: `dark` cambia a la versión con el vino en crema (`public/brand/logo-dark.png`).
 *
 * Todo lleva a la portada, en otra pestaña para que el invitado no pierda la invitación. El
 * relleno de abajo deja sitio a los mandos flotantes (música y volver arriba).
 */
export function PlatformSignature({ dark = false }: { readonly dark?: boolean }) {
  return (
    <footer
      className="relative overflow-hidden px-6 pt-12 pb-[calc(6rem+env(safe-area-inset-bottom))] text-center text-inv-ink-soft"
      style={{
        background:
          'linear-gradient(180deg, var(--inv-color-background), color-mix(in srgb, var(--inv-color-accent) 9%, var(--inv-color-background)))',
      }}
    >
      <HeartRule />

      <a
        href="/"
        target="_blank"
        rel="noopener"
        aria-label="Invitación creada con MiEvento. Conoce MiEvento"
        className="group mt-8 inline-flex flex-col items-center no-underline"
        style={{ color: 'inherit' }}
      >
        <span className="text-[10.5px] tracking-[0.32em] uppercase">Invitación creada con</span>

        <span className="mt-4 flex items-center gap-3 sm:gap-5">
          <Sprig className="h-12 w-12 text-inv-accent opacity-70 sm:w-16" />
          <Image
            src={dark ? '/brand/logo-dark.png' : '/brand/logo.png'}
            alt=""
            width={2022}
            height={487}
            sizes="220px"
            className="h-auto w-[190px] transition-transform duration-500 group-hover:scale-[1.03] sm:w-[220px]"
          />
          <Sprig className="h-12 w-12 -scale-x-100 text-inv-accent opacity-70 sm:w-16" />
        </span>

        <span className="mt-4 text-[13px] leading-relaxed">Invitaciones digitales para bodas y XV años</span>

        <span className="mt-6 inline-flex items-center gap-2 rounded-full border border-inv-line px-5 py-2 text-[11px] tracking-[0.22em] text-inv-ink uppercase transition-colors group-hover:border-inv-accent">
          Conoce MiEvento
          <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-0.5">
            →
          </span>
        </span>
      </a>
    </footer>
  );
}

/** El filete de arriba: dos líneas que se desvanecen, un destello al centro y un corazón a cada lado. */
function HeartRule() {
  return (
    <div aria-hidden="true" className="mx-auto flex max-w-xs items-center justify-center gap-3 text-inv-accent">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-current opacity-40" />
      <Heart className="size-2.5 opacity-60" />
      <Sparkle className="size-3.5 opacity-80" />
      <Heart className="size-2.5 opacity-60" />
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-current opacity-40" />
    </div>
  );
}

function Heart({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z" />
    </svg>
  );
}

/** El destello de cuatro puntas: la gema de la tiara, en línea. */
function Sparkle({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 1.5c.6 5.2 2.3 8 10.5 10.5C14.3 14.5 12.6 17.3 12 22.5c-.6-5.2-2.3-8-10.5-10.5C9.7 9.5 11.4 6.7 12 1.5Z" />
    </svg>
  );
}

/**
 * Una ramita de hojas finas, la del ramo de novia y la del arreglo de mesa. Apunta a la izquierda;
 * la de la derecha es la misma en espejo.
 */
function Sprig({ className }: { readonly className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 48" className={className} fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
      <path d="M62 24C48 24 30 22 4 14" />
      <path d="M50 24c-3-5-8-7-13-6 3 4 8 6 13 6Z" />
      <path d="M50 24c-3 4-8 6-13 5 3-4 8-5 13-5Z" />
      <path d="M36 21.5c-3-5-8-7-13-6 3 4 8 6 13 6Z" />
      <path d="M36 21.5c-2.5 4-7 6.5-12 6 2.5-4 7-6 12-6Z" />
      <path d="M22 18c-2.5-4.5-7-6.5-11.5-6 2.5 4 7 6 11.5 6Z" />
      <path d="M22 18c-2 3.8-6 6-10.5 5.8 2.2-3.6 6.2-5.6 10.5-5.8Z" />
      <circle cx="6" cy="14.6" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  );
}
