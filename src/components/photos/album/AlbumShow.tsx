'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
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

type Mode = 'intro' | 'grid';

/**
 * El álbum compartido.
 *
 * Una portada sobre papel crema con el nombre del festejado y unas fotos del álbum que **entran**
 * —volando, cayendo como una hoja o desenrollándose desde un rollo de papel— y luego se quedan
 * flotando. Un solo botón, «Ver el álbum», lleva a todas las fotos en una cuadrícula desfasada;
 * de ahí se abre cada una en grande para verla o descargarla.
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
  photos,
}: {
  readonly celebrantName: string;
  readonly subtitle: string;
  readonly musicUrl: string | null;
  readonly musicVolume: number | null;
  readonly photos: readonly AlbumPhoto[];
}) {
  const [mode, setMode] = useState<Mode>('intro');
  const [lightbox, setLightbox] = useState<number | null>(null);
  const introRef = useRef<HTMLDivElement>(null);

  const open = () => {
    const intro = introRef.current;
    if (!intro || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMode('grid');
      return;
    }

    /* La portada se va hacia la cámara y se desvanece mientras sube la cuadrícula. */
    gsap.to(intro, {
      autoAlpha: 0,
      scale: 1.12,
      duration: 0.7,
      ease: 'power2.in',
      onComplete: () => setMode('grid'),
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

      {mode === 'grid' && (
        <AlbumGrid celebrantName={celebrantName} photos={photos} onOpen={(index) => setLightbox(index)} />
      )}

      {musicUrl && (
        <AlbumMusic src={musicUrl} volume={(musicVolume ?? DEFAULT_MUSIC_VOLUME) / 100} />
      )}

      {lightbox !== null && (
        <Lightbox photos={photos} index={lightbox} onIndex={setLightbox} onClose={() => setLightbox(null)} />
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

/** Todas las fotos, en columnas desfasadas. Solo las fotos: sin nombres. */
function AlbumGrid({
  celebrantName,
  photos,
  onOpen,
}: {
  readonly celebrantName: string;
  readonly photos: readonly AlbumPhoto[];
  readonly onOpen: (index: number) => void;
}) {
  return (
    <section className="album-grid" aria-label="Todas las fotos">
      <header className="album-grid__head">
        <h2 className="album-grid__title">{celebrantName}</h2>
      </header>
      <ul className="album-grid__list">
        {photos.map((photo, index) => (
          <li key={photo.id} className="album-grid__item" style={{ animationDelay: `${Math.min(index, 24) * 40}ms` }}>
            <button type="button" onClick={() => onOpen(index)} aria-label={`Ver la foto ${index + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura del álbum */}
              <img src={photo.thumb} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Destellos de luz y polvo: corren siempre, también en la portada y en la cuadrícula. */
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

function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
}: {
  readonly photos: readonly AlbumPhoto[];
  readonly index: number;
  readonly onIndex: (index: number) => void;
  readonly onClose: () => void;
}) {
  const photo = photos[index];
  const touch = useRef<number | null>(null);
  const go = useCallback(
    (delta: number) => onIndex((index + delta + photos.length) % photos.length),
    [index, onIndex, photos.length],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  /* Las vecinas, cargadas de antemano: deslizar no deja una pantalla negra. */
  useEffect(() => {
    void preload([photos[(index + 1) % photos.length].full, photos[(index - 1 + photos.length) % photos.length].full]);
  }, [index, photos]);

  if (!photo) return null;

  return (
    <div
      className="album-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Foto"
      onPointerDown={(event) => {
        touch.current = event.clientX;
      }}
      onPointerUp={(event) => {
        if (touch.current === null) return;
        const delta = event.clientX - touch.current;
        touch.current = null;
        if (Math.abs(delta) > 50) go(delta < 0 ? 1 : -1);
      }}
    >
      <div className="album-lightbox__bar">
        <span className="album-lightbox__caption" />
        <div style={{ display: 'flex', gap: 4 }}>
          <a className="album__control" href={`${photo.full}${photo.full.includes('?') ? '&' : '?'}descargar=1`} aria-label="Descargar la foto">
            <Download size={20} />
          </a>
          <button type="button" className="album__control" onClick={onClose} aria-label="Cerrar">
            <X size={22} />
          </button>
        </div>
      </div>
      <div className="album-lightbox__stage">
        {/* eslint-disable-next-line @next/next/no-img-element -- foto del álbum */}
        <img key={photo.id} src={photo.full} alt="" draggable={false} />
        {photos.length > 1 && (
          <>
            <button type="button" className="album-lightbox__nav album-lightbox__nav--prev" onClick={() => go(-1)} aria-label="Anterior">
              <ChevronLeft size={24} />
            </button>
            <button type="button" className="album-lightbox__nav album-lightbox__nav--next" onClick={() => go(1)} aria-label="Siguiente">
              <ChevronRight size={24} />
            </button>
          </>
        )}
      </div>
      <p className="album-lightbox__count">
        {index + 1} de {photos.length}
      </p>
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
