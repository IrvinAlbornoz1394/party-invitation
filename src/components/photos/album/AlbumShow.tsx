'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import gsap from 'gsap';
import { ChevronLeft, ChevronRight, Download, Lock, Music2, Pause, X } from 'lucide-react';
import { useBackgroundMusic } from '@/hooks/useBackgroundMusic';
import { DEFAULT_MUSIC_VOLUME } from '@/domain/media/uploaded-audio';
import './album.css';

/** Una foto publicada del álbum. Sin el nombre de quien la subió: en el álbum solo van las fotos. */
export interface AlbumPhoto {
  readonly id: string;
  readonly thumb: string;
  readonly full: string;
}

/** Lo que subió un invitado: sus fotos publicadas y, si dejó uno, su mensaje. */
export interface AlbumGuest {
  readonly photos: readonly AlbumPhoto[];
  readonly message: string | null;
}

type Mode = 'intro' | 'guests';

/**
 * El álbum compartido.
 *
 * Una portada sobre papel crema con el nombre del festejado y unas fotos del álbum que **entran**
 * —volando, cayendo como una hoja o desenrollándose desde un rollo de papel— y luego se quedan
 * flotando. Un solo botón, «Ver el álbum», lleva a las fotos invitado por invitado: cada uno con
 * sus fotos flotando y su mensaje abajo. De ahí se abre cada una en grande para verla o descargarla.
 *
 * La música es la de la invitación, con el mismo reproductor: intenta sonar desde que carga y se
 * activa con el primer toque.
 *
 * Con «reducir movimiento» las fotos de la portada ya están en su sitio, sin entrada.
 */
export function AlbumShow({
  celebrantName,
  subtitle,
  musicUrl,
  musicVolume,
  guests,
}: {
  readonly celebrantName: string;
  readonly subtitle: string;
  readonly musicUrl: string | null;
  readonly musicVolume: number | null;
  readonly guests: readonly AlbumGuest[];
}) {
  /* La portada y la foto en grande recorren todas las fotos seguidas, invitado tras invitado. */
  const photos = useMemo(() => guests.flatMap((guest) => guest.photos), [guests]);
  const [mode, setMode] = useState<Mode>('intro');
  const [lightbox, setLightbox] = useState<number | null>(null);
  const introRef = useRef<HTMLDivElement>(null);

  const open = () => {
    const intro = introRef.current;
    if (!intro || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMode('guests');
      return;
    }

    /* La portada se va hacia la cámara y se desvanece mientras suben los invitados. */
    gsap.to(intro, {
      autoAlpha: 0,
      scale: 1.12,
      duration: 0.7,
      ease: 'power2.in',
      onComplete: () => setMode('guests'),
    });
  };

  const count = photos.length;

  return (
    <div className="album">
      <Atmosphere />
      <div className="album__vignette" />

      {mode === 'intro' && (
        <div ref={introRef} className="album__intro">
          <FloatingPreview photos={photos} />
          <div className="album__intro-veil" />
          <div className="album__intro-content">
            <p className="album__eyebrow">Álbum de la celebración</p>
            <h1 className="album__name">{celebrantName}</h1>
            <p className="album__subtitle">{subtitle}</p>
            {count === 0 ? (
              <p className="album__count">Todavía no hay fotos. Vuelve pronto.</p>
            ) : (
              <>
                <p className="album__count">
                  {count === 1 ? '1 foto de los invitados' : `${count} fotos de los invitados`}
                </p>
                <div className="album__intro-actions">
                  <button type="button" className="album__cta" onClick={open}>
                    Ver el álbum
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {mode === 'guests' && (
        <AlbumGuests
          celebrantName={celebrantName}
          subtitle={subtitle}
          guests={guests}
          photos={photos}
          active={lightbox} onOpen={(index) => setLightbox(index)} />
      )}

      {musicUrl && (
        <AlbumMusic src={musicUrl} volume={(musicVolume ?? DEFAULT_MUSIC_VOLUME) / 100} />
      )}

      {lightbox !== null && (
        <Lightbox
          photos={photos}
          index={lightbox}
          onIndex={setLightbox}
          onClose={() => setLightbox(null)}
          findPrint={(index) => document.querySelector<HTMLImageElement>(`[data-photo="${index}"] img`)}
        />
      )}
    </div>
  );
}

/** El botón de la música, en la esquina: el mismo reproductor y los mismos estados que la invitación. */
function AlbumMusic({ src, volume }: { readonly src: string; readonly volume: number }) {
  const { playing, blocked, toggle } = useBackgroundMusic(src, volume);
  const label = playing ? 'Pausar la música' : blocked ? 'Activar la música' : 'Reproducir la música';

  return (
    <button type="button" className="album__music" onClick={toggle} aria-label={label} title={label}>
      {playing ? <Pause size={17} aria-hidden /> : <Music2 size={17} aria-hidden />}
    </button>
  );
}

/**
 * Las fotos de la portada. Cada una entra a su manera y en su turno, y ya en su sitio se queda
 * flotando: la entrada la mueve GSAP sobre el contenedor y el vaivén es CSS sobre el papel, así
 * que no se pisan.
 */
type Entrance =
  | { readonly kind: 'fly' }
  | { readonly kind: 'drop' }
  | { readonly kind: 'unroll'; readonly from: 'left' | 'right' | 'top' | 'bottom' };

const FLOATS: readonly {
  readonly left: string;
  readonly top: string;
  readonly width: string;
  readonly ar: number;
  readonly r: number;
  readonly entrance: Entrance;
}[] = [
  { left: '6%', top: '10%', width: 'clamp(110px, 16vw, 230px)', ar: 0.8, r: -8, entrance: { kind: 'unroll', from: 'left' } },
  { left: '74%', top: '8%', width: 'clamp(120px, 18vw, 260px)', ar: 1.25, r: 6, entrance: { kind: 'fly' } },
  { left: '40%', top: '78%', width: 'clamp(90px, 12vw, 180px)', ar: 1.2, r: 3, entrance: { kind: 'unroll', from: 'bottom' } },
  { left: '3%', top: '62%', width: 'clamp(120px, 17vw, 250px)', ar: 1.3, r: 5, entrance: { kind: 'drop' } },
  { left: '78%', top: '60%', width: 'clamp(100px, 14vw, 210px)', ar: 0.8, r: -5, entrance: { kind: 'unroll', from: 'right' } },
  { left: '44%', top: '-3%', width: 'clamp(80px, 10vw, 150px)', ar: 0.85, r: -3, entrance: { kind: 'unroll', from: 'top' } },
];

function FloatingPreview({ photos }: { readonly photos: readonly AlbumPhoto[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  /* Por contenido y no por referencia: si el servidor vuelve a mandar la misma lista como un
     arreglo nuevo, la entrada no debe empezar otra vez. */
  const thumbs = photos.slice(0, FLOATS.length).map((photo) => photo.thumb).join('\n');

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const floats = Array.from(root.querySelectorAll<HTMLElement>('[data-float]'));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      gsap.set(floats, { autoAlpha: 1 });
      return;
    }

    let cancelled = false;
    const ctx = gsap.context(() => undefined, root);

    /* Primero se cargan: una foto que entra en blanco arruina la entrada. */
    void preload(thumbs.split('\n')).then(() => {
      if (cancelled) return;
      ctx.add(() => {
        const tl = gsap.timeline({ delay: 0.25 });
        floats.forEach((element, index) => {
          tl.add(enter(element, FLOATS[index].entrance, parseFloat(FLOATS[index].left) < 40 ? -1 : 1), index * 0.32);
        });
      });
    });

    return () => {
      cancelled = true;
      ctx.revert();
    };
  }, [thumbs]);

  if (photos.length === 0) return null;

  return (
    <div ref={rootRef} className="album__floats" aria-hidden="true">
      {FLOATS.map((float, index) => {
        const photo = photos[index % photos.length];
        const horizontal = float.entrance.kind === 'unroll' && (float.entrance.from === 'left' || float.entrance.from === 'right');
        return (
          <span
            key={float.left + float.top}
            className="album__float"
            data-float={index}
            style={{ left: float.left, top: float.top, width: float.width, aspectRatio: float.ar }}
          >
            <span
              className="album__float-paper"
              style={{ '--r': `${float.r}deg`, animationDelay: `${-index * 1.7}s` } as CSSProperties}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura del álbum */}
              <img src={photo.thumb} alt="" draggable={false} />
            </span>
            {float.entrance.kind === 'unroll' && (
              <span className={`album-print__roll album-print__roll--${horizontal ? 'x' : 'y'}`} />
            )}
          </span>
        );
      })}
    </div>
  );
}

/** Cómo entra una foto de la portada. Termina siempre en su sitio, plana y sin desplazar. */
function enter(element: HTMLElement, entrance: Entrance, side: number): gsap.core.Timeline {
  const tl = gsap.timeline();
  const rest = { x: 0, y: 0, z: 0, rotation: 0, rotationX: 0, rotationY: 0 };

  if (entrance.kind === 'fly') {
    tl.fromTo(
      element,
      { x: side * 700, y: -220, z: 650, rotation: side * 28, rotationY: side * -32 },
      { ...rest, duration: 1.7, ease: 'power3.out' },
      0,
    );
    tl.to(element, { autoAlpha: 1, duration: 0.35, ease: 'power1.out' }, 0);
    return tl;
  }

  if (entrance.kind === 'drop') {
    tl.set(element, { transformOrigin: '50% 0%' });
    tl.fromTo(
      element,
      { autoAlpha: 0, y: -140, z: 220, rotationX: -82, rotation: -side * 8 },
      { ...rest, autoAlpha: 1, duration: 1.5, ease: 'back.out(1.15)' },
    );
    return tl;
  }

  /* Desenrollar: la foto ya está en el aire sobre su sitio, recortada a nada; un rollo de papel
     aparece en un borde y corre hasta el contrario, destapándola. Al final el rollo se adelgaza y
     desaparece, y la foto baja a su sitio. */
  const paper = element.querySelector<HTMLElement>('.album__float-paper');
  const roll = element.querySelector<HTMLElement>('.album-print__roll');
  if (!paper || !roll) return tl.set(element, { autoAlpha: 1 });

  const { from } = entrance;
  const horizontal = from === 'left' || from === 'right';
  const forward = from === 'left' || from === 'top';
  const hidden = {
    left: 'inset(0% 100% 0% 0%)',
    right: 'inset(0% 0% 0% 100%)',
    top: 'inset(0% 0% 100% 0%)',
    bottom: 'inset(100% 0% 0% 0%)',
  }[from];
  const edge = horizontal ? 'left' : 'top';
  const tilt = horizontal ? { rotationY: (forward ? 1 : -1) * 22 } : { rotationX: (forward ? -1 : 1) * 22 };
  const duration = 1.55;

  tl.set(element, { autoAlpha: 1, z: 240, rotation: side * 5, ...tilt });
  tl.set(paper, { clipPath: hidden });
  tl.set(roll, { [edge]: forward ? '0%' : '100%', autoAlpha: 0, scale: 0.6 });

  tl.to(roll, { autoAlpha: 1, scale: 1, duration: 0.25, ease: 'power2.out' }, 0);
  tl.to(paper, { clipPath: 'inset(0% 0% 0% 0%)', duration, ease: 'power2.inOut' }, 0.15);
  tl.to(roll, { [edge]: forward ? '100%' : '0%', duration, ease: 'power2.inOut' }, 0.15);
  tl.to(roll, { ...(horizontal ? { scaleX: 0.25 } : { scaleY: 0.25 }), autoAlpha: 0, duration: 0.35, ease: 'power1.in' }, 0.15 + duration - 0.3);
  tl.to(element, { ...rest, duration: duration + 0.5, ease: 'power3.out' }, 0.15);
  /* Ya destapada, sin recorte: el recorte se comería la sombra de la foto. */
  tl.set(paper, { clearProps: 'clipPath' });

  return tl;
}

/**
 * El álbum, invitado por invitado, en un solo recorrido continuo: las fotos de cada uno en un
 * collage de marcos cuadrados (ver `GuestScene`) y debajo su mensaje escrito a mano. Sin nombres:
 * solo las fotos y lo que escribió. Cada foto y cada mensaje entran cuando aparecen al bajar.
 */
function AlbumGuests({
  celebrantName,
  subtitle,
  guests,
  photos,
  active,
  onOpen,
}: {
  /** El titular de la invitación, igual que en su bienvenida: la ocasión y, en grande, el nombre. */
  readonly celebrantName: string;
  readonly subtitle: string;
  readonly guests: readonly AlbumGuest[];
  readonly photos: readonly AlbumPhoto[];
  /** La que está en grande: su lugar queda vacío mientras tanto, como si se hubiera levantado. */
  readonly active: number | null;
  readonly onOpen: (index: number) => void;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const items = root.querySelectorAll<HTMLElement>('[data-reveal]');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      items.forEach((item) => item.classList.add('is-shown'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-shown');
          observer.unobserve(entry.target);
        }
      },
      { root, rootMargin: '0px 0px -12% 0px', threshold: 0.15 },
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [guests]);

  /* El lugar de cada foto en la lista completa: decide su lado del zigzag y es el que recorre la
     foto en grande. */
  let offset = 0;

  return (
    <>
      <AlbumBackdrop photos={photos} />
      <section ref={ref} className="album-guests" aria-label="Las fotos de los invitados">
        <header className="album-guests__title">
          {subtitle && <p className="album-guests__occasion">{subtitle}</p>}
          <h1 className="album-guests__name">{celebrantName}</h1>
        </header>
        {guests.map((guest, g) => {
          const first = offset;
          offset += guest.photos.length;
          return <GuestScene key={guest.photos[0]?.id ?? g} guest={guest} first={first} active={active} onOpen={onOpen} />;
        })}
      </section>
    </>
  );
}

/**
 * El desorden del collage, en ciclo: cuánto se ladea cada foto, cuánto se corre de su lugar (en %
 * de su propio ancho) y si queda un poco más grande que las vecinas. Fijo y no al azar: el mismo
 * álbum se ve igual cada vez que se abre, y en el servidor igual que en el teléfono.
 */
const MESS: readonly { readonly r: number; readonly x: number; readonly y: number; readonly s: number }[] = [
  { r: -6, x: 4, y: 6, s: 1.06 },
  { r: 4, x: -3, y: -4, s: 1 },
  { r: -2, x: 2, y: 9, s: 1.1 },
  { r: 7, x: -5, y: 2, s: 1.02 },
  { r: -4, x: 6, y: -6, s: 1.08 },
  { r: 3, x: -2, y: 5, s: 1 },
  { r: -7, x: 3, y: -2, s: 1.04 },
  { r: 5, x: -6, y: 7, s: 1.1 },
  { r: -3, x: 5, y: 0, s: 1.02 },
  { r: 6, x: 0, y: -5, s: 1.06 },
  { r: -5, x: -4, y: 4, s: 1 },
  { r: 2, x: 6, y: 8, s: 1.08 },
];

/**
 * Las fotos de un invitado como un collage: marcos cuadrados del mismo tamaño, ladeados, corridos
 * y encimados un poco, como fotos impresas regadas en una mesa. La foto llena su marco aunque no
 * se vea entera; al abrirla en grande se ve completa.
 */
function GuestScene({
  guest,
  first,
  active,
  onOpen,
}: {
  readonly guest: AlbumGuest;
  readonly first: number;
  readonly active: number | null;
  readonly onOpen: (index: number) => void;
}) {
  const size = guest.photos.length === 1 ? ' is-one' : guest.photos.length === 2 ? ' is-two' : '';

  return (
    <article className="album-scene">
      <ul className={`album-scene__prints${size}`}>
        {guest.photos.map((photo, i) => {
          const index = first + i;
          const mess = MESS[index % MESS.length];
          return (
            <li
              key={photo.id}
              data-reveal
              data-photo={index}
              /* Como atributo y no como clase: la clase de entrada (`is-shown`) la pone el observador
                 directo en el DOM, y cambiar `className` aquí se la borraría. */
              data-away={index === active || undefined}
              className={`album-scene__print${index % 2 === 1 ? ' is-right' : ''}`}
              style={
                {
                  '--r': `${mess.r}deg`,
                  '--jx': `${mess.x}%`,
                  '--jy': `${mess.y}%`,
                  '--s': mess.s,
                  '--z': (index * 7) % 5,
                  '--float': `${7 + (index % 3) * 1.5}s`,
                  '--float-delay': `${-index * 1.7}s`,
                  '--enter-delay': `${(i % 4) * 90}ms`,
                } as CSSProperties
              }
            >
              <button type="button" onClick={() => onOpen(index)} aria-label={`Ver la foto ${index + 1}`}>
                <span className="album-scene__paper">
                  {/* eslint-disable-next-line @next/next/no-img-element -- foto del álbum */}
                  <img src={photo.thumb} alt="" loading="lazy" decoding="async" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {guest.message && (
        <p data-reveal className="album-scene__message">
          {guest.message}
        </p>
      )}
    </article>
  );
}

/** Destellos de luz y polvo: corren siempre, también en la portada y entre los invitados. */
function Atmosphere() {
  const [motes, setMotes] = useState<readonly CSSProperties[]>([]);

  /* Después de montar: el azar no puede ir en el HTML del servidor sin descuadrar la hidratación. */
  useEffect(() => {
    setMotes(
      Array.from({ length: 34 }, (_, index) => {
        const light = index % 3 === 0;
        const size = light ? 2 + Math.random() * 3 : 1 + Math.random() * 2.2;
        return {
          left: `${Math.random() * 100}%`,
          top: `${Math.random() * 100}%`,
          width: size,
          height: size,
          animationDuration: `${14 + Math.random() * 18}s`,
          animationDelay: `${-Math.random() * 20}s`,
          '--dx': `${(Math.random() - 0.5) * 160}px`,
          '--dy': `${-40 - Math.random() * 160}px`,
          '--light': light ? 1 : 0,
        } as CSSProperties;
      }),
    );
  }, []);

  return (
    <>
      <div className="album__dust" aria-hidden="true">
        {motes.map((style, index) => (
          <span key={index} className={`album__mote${index % 3 === 0 ? ' album__mote--light' : ''}`} style={style} />
        ))}
      </div>
      <div className="album__leaks" aria-hidden="true">
        <span className="album__leak album__leak--teal" />
        <span className="album__leak album__leak--white" />
        <span className="album__leak album__leak--warm" />
      </div>
    </>
  );
}

/**
 * El álbum antes de su fecha: la misma portada, sin fotos, con el día en que se abre. Quien recibe
 * el enlace antes de tiempo sabe que es aquí y cuándo volver.
 */
export function AlbumLocked({
  celebrantName,
  subtitle,
  opensOn,
  daysLeft,
}: {
  readonly celebrantName: string;
  readonly subtitle: string;
  /** «AAAA-MM-DD» en la hora del evento, o `null` si el evento aún no tiene fecha. */
  readonly opensOn: string | null;
  readonly daysLeft: number | null;
}) {
  const day = opensOn
    ? new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
        .format(new Date(`${opensOn}T12:00:00Z`))
        .replace(',', '')
    : null;
  const left =
    daysLeft === null || daysLeft <= 0 ? null : daysLeft === 1 ? 'Mañana' : `Faltan ${daysLeft} días`;

  return (
    <div className="album">
      <Atmosphere />
      <div className="album__vignette" />
      <div className="album__intro">
        <div className="album-locked__frames" aria-hidden="true">
          <span className="album-locked__frame" />
          <span className="album-locked__frame" />
          <span className="album-locked__frame" />
        </div>
        <div className="album__intro-veil" />
        <div className="album__intro-content">
          <p className="album__eyebrow">Álbum de la celebración</p>
          <h1 className="album__name">{celebrantName}</h1>
          <p className="album__subtitle">{subtitle}</p>
          <p className="album-locked__badge">
            <Lock size={16} aria-hidden="true" />
            {day ? `Se abre el ${day}` : 'Se abre muy pronto'}
          </p>
          {left && <p className="album__count">{left}</p>}
          <p className="album-locked__note">
            Los anfitriones están reuniendo las fotos de los invitados. Guarda este enlace: aquí las verás.
          </p>
        </div>
      </div>
    </div>
  );
}

/** Lo que tarda la foto en volar de su lugar a la pantalla completa, y de regreso. */
const FLIGHT_S = 0.55;
/** Cuánto hay que arrastrar (fracción del ancho) para pasar de foto; menos regresa a su lugar. */
const SWIPE_FRACTION = 0.18;
/** Un arrastre rápido pasa de foto aunque sea corto (px por ms). */
const SWIPE_VELOCITY = 0.5;

type Phase = 'opening' | 'open' | 'closing';

/**
 * Una foto en grande, como carrusel.
 *
 * - **Entra volando**: la foto sale de su lugar en el álbum —con su inclinación— y crece hasta la
 *   pantalla completa mientras el fondo se oscurece. Al cerrar regresa a su lugar.
 * - **Se arrastra**: la foto sigue al dedo, asomando la anterior o la siguiente. Al soltar, si se
 *   arrastró lo suficiente (o rápido), pasa a esa; si no, vuelve a su sitio. Las flechas y el
 *   teclado hacen el mismo deslizamiento.
 *
 * Mientras carga la foto completa se ve su miniatura, así que nunca queda un hueco negro.
 */
function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
  findPrint,
}: {
  readonly photos: readonly AlbumPhoto[];
  readonly index: number;
  readonly onIndex: (index: number) => void;
  readonly onClose: () => void;
  /** La foto impresa en el álbum, para volar desde ella y regresar a ella. */
  readonly findPrint: (index: number) => HTMLImageElement | null;
}) {
  const count = photos.length;
  const photo = photos[index];
  const [phase, setPhase] = useState<Phase>('opening');
  const [dx, setDx] = useState(0);
  /* Hacia dónde se está deslizando con animación: -1 a la siguiente, 1 a la anterior, 0 de regreso. */
  const [settling, setSettling] = useState<null | -1 | 0 | 1>(null);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const flyer = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; at: number; id: number } | null>(null);

  const wrap = useCallback((i: number) => (i + count) % count, [count]);

  /* El lugar exacto donde se ve la foto completa: ajustada al escenario sin deformarse. */
  const target = useCallback(
    (ratio: number) => {
      const box = stage.current?.getBoundingClientRect();
      if (!box) return null;
      const width = box.width - 24;
      const height = box.height;
      const w = Math.min(width, height * ratio);
      const h = w / ratio;
      return { left: box.left + 12 + (width - w) / 2, top: box.top + (height - h) / 2, width: w, height: h };
    },
    [],
  );

  /* Vuela de un rectángulo (con inclinación) a otro. El volador mide lo que mide el destino y se
     escala desde el origen: solo transform, nada de layout por cuadro. */
  const fly = useCallback(
    (
      src: string,
      from: { cx: number; cy: number; width: number; height: number; rotation: number },
      to: { left: number; top: number; width: number; height: number },
      reverse: boolean,
      onDone: () => void,
    ) => {
      const el = flyer.current;
      if (!el) return onDone();
      el.src = src;
      Object.assign(el.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, display: 'block' });
      /* En el álbum la foto llena un marco cuadrado y se ve recortada: el volador sale con ese
         mismo recorte (cubriendo el marco) y se va destapando hasta verse completa. */
      const scale = Math.max(from.width / to.width, from.height / to.height);
      const insetX = Math.max(0, (to.width - from.width / scale) / 2);
      const insetY = Math.max(0, (to.height - from.height / scale) / 2);
      const away = {
        x: from.cx - (to.left + to.width / 2),
        y: from.cy - (to.top + to.height / 2),
        scale,
        rotation: from.rotation,
        clipPath: `inset(${insetY}px ${insetX}px ${insetY}px ${insetX}px)`,
      };
      const home = { x: 0, y: 0, scale: 1, rotation: 0, clipPath: 'inset(0px 0px 0px 0px)' };
      gsap.fromTo(el, reverse ? home : away, {
        ...(reverse ? away : home),
        duration: FLIGHT_S,
        ease: reverse ? 'power3.inOut' : 'power3.out',
        onComplete: () => {
          el.style.display = 'none';
          el.style.clipPath = '';
          onDone();
        },
      });
    },
    [],
  );

  const measure = (print: HTMLImageElement) => {
    const box = print.getBoundingClientRect();
    const tilt = Number.parseFloat(print.closest<HTMLElement>('[data-photo]')?.style.getPropertyValue('--r') ?? '0') || 0;
    return {
      cx: box.left + box.width / 2,
      cy: box.top + box.height / 2,
      width: print.offsetWidth,
      height: print.offsetHeight,
      rotation: tilt,
    };
  };

  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* La entrada: de la foto impresa a la pantalla completa. */
  useLayoutEffect(() => {
    const print = findPrint(index);
    const ratio = print && print.naturalWidth ? print.naturalWidth / print.naturalHeight : 0;
    const to = ratio ? target(ratio) : null;
    gsap.fromTo(root.current, { '--veil': 0 }, { '--veil': 1, duration: reduced() ? 0 : 0.4, ease: 'power1.out' });
    if (!print || !to || reduced()) {
      setPhase('open');
      return;
    }
    fly(print.currentSrc || print.src, measure(print), to, false, () => setPhase('open'));
    // Solo al abrir: después, la foto cambia por el carrusel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => {
    if (phase !== 'open') return;
    const current = photos[index];
    let print = findPrint(index);
    /* Si su foto impresa quedó fuera de la vista (se pasó a otras), la lista se recorre para que
       regrese a ella. Solo la lista: `scrollIntoView` movería también el álbum, que no se desplaza. */
    const list = print?.closest<HTMLElement>('.album-guests');
    if (print && list) {
      const box = print.getBoundingClientRect();
      const view = list.getBoundingClientRect();
      if (box.bottom < view.top || box.top > view.bottom) {
        list.scrollTop += box.top + box.height / 2 - (view.top + view.height / 2);
        print = findPrint(index);
      }
    }
    const ratio = print && print.naturalWidth ? print.naturalWidth / print.naturalHeight : 0;
    const from = ratio ? target(ratio) : null;
    gsap.to(root.current, { '--veil': 0, duration: reduced() ? 0 : FLIGHT_S, ease: 'power2.inOut' });
    if (!print || !from || !current || reduced()) {
      onClose();
      return;
    }
    setPhase('closing');
    fly(current.thumb, measure(print), from, true, onClose);
  }, [phase, photos, index, findPrint, target, fly, onClose]);

  /* Deslizar con animación a la anterior (1) o la siguiente (-1). */
  const slide = useCallback(
    (direction: -1 | 1) => {
      if (count < 2 || settling !== null || phase !== 'open') return;
      if (reduced()) {
        onIndex(wrap(index - direction));
        return;
      }
      setSettling(direction);
    },
    [count, settling, phase, onIndex, wrap, index],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight') slide(-1);
      if (event.key === 'ArrowLeft') slide(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, slide]);

  /* Las vecinas, cargadas de antemano: deslizar no deja un hueco. */
  useEffect(() => {
    if (count > 1) void preload([photos[wrap(index + 1)].full, photos[wrap(index - 1)].full]);
  }, [index, photos, count, wrap]);

  if (!photo) return null;

  const width = stage.current?.clientWidth ?? 1;
  const offset = settling === null ? dx : settling * width;
  const slides = count > 1 ? [-1, 0, 1] : [0];

  return (
    <div
      ref={root}
      className={`album-lightbox is-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-label="Foto"
    >
      <div className="album-lightbox__bar">
        <span className="album-lightbox__caption" />
        <div style={{ display: 'flex', gap: 4 }}>
          <a className="album__control" href={`${photo.full}${photo.full.includes('?') ? '&' : '?'}descargar=1`} aria-label="Descargar la foto">
            <Download size={20} />
          </a>
          <button type="button" className="album__control" onClick={close} aria-label="Cerrar">
            <X size={22} />
          </button>
        </div>
      </div>

      <div
        ref={stage}
        className="album-lightbox__stage"
        onPointerDown={(event) => {
          if (phase !== 'open' || settling !== null || count < 2) return;
          drag.current = { x: event.clientX, at: performance.now(), id: event.pointerId };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (drag.current?.id !== event.pointerId) return;
          setDx(event.clientX - drag.current.x);
        }}
        onPointerUp={(event) => {
          const start = drag.current;
          if (start?.id !== event.pointerId) return;
          drag.current = null;
          const moved = event.clientX - start.x;
          /* Un toque sin arrastre no mueve nada: no hay transición que esperar. */
          if (Math.abs(moved) < 3) {
            setDx(0);
            return;
          }
          const speed = Math.abs(moved) / Math.max(1, performance.now() - start.at);
          const passes = Math.abs(moved) > width * SWIPE_FRACTION || (speed > SWIPE_VELOCITY && Math.abs(moved) > 20);
          setSettling(passes ? (moved < 0 ? -1 : 1) : 0);
        }}
        onPointerCancel={() => {
          drag.current = null;
          if (dx !== 0) setSettling(0);
        }}
      >
        <div
          className={`album-lightbox__track${settling !== null ? ' is-settling' : ''}`}
          style={{ transform: `translate3d(${offset}px, 0, 0)` }}
          onTransitionEnd={(event) => {
            if (event.target !== event.currentTarget || settling === null) return;
            if (settling !== 0) onIndex(wrap(index - settling));
            setSettling(null);
            setDx(0);
          }}
        >
          {slides.map((slot) => {
            const item = photos[wrap(index + slot)];
            return (
              /* Con tres o más, la clave es la foto: al pasar de una a otra no se vuelve a montar. */
              <div key={count > 2 ? item.id : `${slot}-${item.id}`} className="album-lightbox__slide" style={{ left: `${slot * 100}%` }} aria-hidden={slot !== 0}>
                {/* La miniatura debajo, la completa encima en cuanto carga. */}
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de respaldo */}
                <img className="album-lightbox__thumb" src={item.thumb} alt="" draggable={false} />
                {/* eslint-disable-next-line @next/next/no-img-element -- foto del álbum */}
                <img className="album-lightbox__full" src={item.full} alt="" draggable={false} />
              </div>
            );
          })}
        </div>

        {count > 1 && (
          <>
            <button type="button" className="album-lightbox__nav album-lightbox__nav--prev" onPointerDown={(event) => event.stopPropagation()} onClick={() => slide(1)} aria-label="Anterior">
              <ChevronLeft size={24} />
            </button>
            <button type="button" className="album-lightbox__nav album-lightbox__nav--next" onPointerDown={(event) => event.stopPropagation()} onClick={() => slide(-1)} aria-label="Siguiente">
              <ChevronRight size={24} />
            </button>
          </>
        )}
      </div>

      <p className="album-lightbox__count">
        {index + 1} de {count}
      </p>

      {/* eslint-disable-next-line @next/next/no-img-element -- la foto en vuelo */}
      <img ref={flyer} className="album-lightbox__flyer" alt="" aria-hidden />
    </div>
  );
}

/** Cada cuánto cambia el fondo del álbum. */
const BACKDROP_MS = 7000;

/**
 * El fondo del álbum: una foto oscurecida que cada tanto se funde con otra, en orden aleatorio y
 * sin repetir hasta haberlas pasado todas. La que llega entra desenfocada y se aclara; la que se va
 * se desenfoca y se apaga. Va quieto detrás de todo el recorrido.
 */
function AlbumBackdrop({ photos }: { readonly photos: readonly AlbumPhoto[] }) {
  const [layers, setLayers] = useState<[string | null, string | null]>(() => [photos[0]?.thumb ?? null, null]);
  const [front, setFront] = useState<0 | 1>(0);
  const frontRef = useRef<0 | 1>(0);

  useEffect(() => {
    if (photos.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let bag: number[] = [];
    let last = 0;
    let alive = true;
    /* Una bolsa barajada: salen todas antes de repetir, y nunca la misma dos veces seguidas. */
    const next = () => {
      if (bag.length === 0) {
        bag = photos.map((_, i) => i).filter((i) => i !== last);
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      }
      last = bag.pop() ?? 0;
      return photos[last];
    };

    const timer = window.setInterval(() => {
      const photo = next();
      if (!photo) return;
      /* Se cambia hasta que la nueva ya cargó: el fundido nunca va a un hueco. */
      void preload([photo.thumb]).then(() => {
        if (!alive) return;
        const incoming = frontRef.current === 0 ? 1 : 0;
        frontRef.current = incoming;
        setLayers((now) => (incoming === 0 ? [photo.thumb, now[1]] : [now[0], photo.thumb]));
        setFront(incoming);
      });
    }, BACKDROP_MS);

    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [photos]);

  return (
    <div className="album-backdrop" aria-hidden>
      {layers.map((src, i) =>
        src ? (
          // eslint-disable-next-line @next/next/no-img-element -- fondo del álbum
          <img key={i} src={src} alt="" className={i === front ? 'is-front' : undefined} />
        ) : null,
      )}
    </div>
  );
}

/** Carga las imágenes antes de usarlas, con un tope de espera: una lenta no detiene la escena. */
const loaded = new Set<string>();

function preload(urls: readonly string[]): Promise<void> {
  const pending = urls.filter((url) => !loaded.has(url));
  if (pending.length === 0) return Promise.resolve();

  const all = Promise.all(
    pending.map(
      (url) =>
        new Promise<void>((resolve) => {
          const image = new Image();
          image.decoding = 'async';
          image.onload = () => {
            loaded.add(url);
            void image.decode?.().catch(() => undefined).finally(() => resolve());
          };
          image.onerror = () => resolve();
          image.src = url;
        }),
    ),
  ).then(() => undefined);

  return Promise.race([all, new Promise<void>((resolve) => window.setTimeout(resolve, 6000))]);
}
