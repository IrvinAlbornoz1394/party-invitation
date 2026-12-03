'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import gsap from 'gsap';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  Lock,
  Maximize,
  Minimize,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { planScene, type AlbumPhoto, type PlacedPrint, type Scene, type Viewport } from './album-scenes';
import './album.css';

type Mode = 'intro' | 'show' | 'grid';

/** Cuánto se queda quieta cada escena, ya completa, antes de pasar a la siguiente. */
const HOLD_SECONDS = 4.6;

/**
 * El álbum compartido, presentado como un video de motion graphics.
 *
 * ## Qué pasa en pantalla
 *
 * Una mesa de papel crema vista en perspectiva. Las fotos llegan de tres maneras —volando desde
 * fuera, cayendo como una hoja o **desenrollándose** desde un rollo de papel que corre por uno de
 * sus bordes— y se acomodan en un collage que se sale de la pantalla. La cámara se asienta, se
 * desliza despacio mientras se mira, y luego atraviesa la mesa hacia la siguiente escena con un
 * destello blanco que tapa el cambio. Encima, destellos de luz verde azulada y blanca y polvo
 * suspendido, que es lo que le da el aire de película.
 *
 * Las escenas recorren todas las fotos y vuelven a empezar: sirve igual para verlo en el teléfono
 * que para dejarlo corriendo en una pantalla.
 *
 * ## Cómo está hecho
 *
 * Cada escena es una línea de tiempo de GSAP sobre elementos que React ya pintó: React decide qué
 * fotos y dónde (`album-scenes.ts`, puro y con semilla), GSAP las mueve. Solo se anima `transform`,
 * `opacity` y el recorte del desenrollado, y las imágenes de la escena se cargan antes de empezar
 * para que ninguna entre en blanco.
 *
 * Con «reducir movimiento» activado no hay presentación: se va directo a la cuadrícula.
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
  const [scene, setScene] = useState(0);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [paused, setPaused] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [reduced, setReduced] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  const planeRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const pausedRef = useRef(false);
  /** Si la escena que empieza viene de atravesar la anterior (y el destello debe seguir arriba). */
  const crossing = useRef(false);
  const hideTimer = useRef<number | undefined>(undefined);

  /* El tamaño de la pantalla, y al girar el teléfono, otra vez (la escena se recalcula). */
  useEffect(() => {
    const measure = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight, dpr: Math.min(window.devicePixelRatio || 1, 2) });
    measure();

    let pending: number | undefined;
    const onResize = () => {
      window.clearTimeout(pending);
      pending = window.setTimeout(measure, 250);
    };
    window.addEventListener('resize', onResize);

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(motion.matches);

    const onFullscreen = () => setFullscreen(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', onFullscreen);

    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.clearTimeout(pending);
    };
  }, []);

  const plan = useMemo<Scene | null>(
    () => (viewport && photos.length > 0 ? planScene(scene, photos, viewport) : null),
    [scene, photos, viewport],
  );

  /* ── La escena ───────────────────────────────────────────────────────── */
  useLayoutEffect(() => {
    const plane = planeRef.current;
    if (mode !== 'show' || plan === null || plane === null) return;

    let cancelled = false;

    /* Al pasar de escena, el destello sigue tapando mientras se cargan las fotos nuevas. Va fuera
       del contexto: al revertir la escena anterior se habría apagado de golpe. */
    if (crossing.current && flashRef.current) gsap.set(flashRef.current, { autoAlpha: 0.9 });
    crossing.current = false;

    const ctx = gsap.context(() => {
      gsap.set(plane.querySelectorAll('[data-print]'), { autoAlpha: 0 });
      gsap.set(plane.querySelectorAll('[data-word]'), { autoAlpha: 0 });
    }, plane);

    void preload(plan.prints.map((print) => print.src)).then(() => {
      if (cancelled) return;

      ctx.add(() => {
        const tl = buildScene(plane, flashRef.current, plan, () => {
          crossing.current = true;
          setScene((current) => current + 1);
        });
        timeline.current = tl;
        if (pausedRef.current) tl.pause();
      });
    });

    return () => {
      cancelled = true;
      timeline.current = null;
      ctx.revert();
    };
  }, [mode, plan]);

  /* La siguiente escena se carga mientras se mira esta. */
  useEffect(() => {
    if (mode !== 'show' || viewport === null || photos.length === 0) return;
    void preload(planScene(scene + 1, photos, viewport).prints.map((print) => print.src));
  }, [mode, scene, photos, viewport]);

  const setPausedBoth = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPaused(value);
    if (value) timeline.current?.pause();
    else timeline.current?.resume();
  }, []);

  /* ── Controles que se esconden solos ─────────────────────────────────── */
  const wake = useCallback(() => {
    setChrome(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setChrome(false), 2800);
  }, []);

  useEffect(() => {
    if (mode !== 'show') return;
    wake();
    return () => window.clearTimeout(hideTimer.current);
  }, [mode, wake]);

  /* ── Música ─────────────────────────────────────────────────────────── */
  const startMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = Math.min(1, Math.max(0, (musicVolume ?? 60) / 100));
    void audio.play().then(
      () => setPlaying(true),
      () => setPlaying(false),
    );
  }, [musicVolume]);

  const toggleMusic = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) startMusic();
    else {
      audio.pause();
      setPlaying(false);
    }
  };

  /* ── Empezar ────────────────────────────────────────────────────────── */
  const start = () => {
    if (musicUrl) startMusic();

    if (reduced) {
      setMode('grid');
      return;
    }

    const intro = introRef.current;
    if (!intro) {
      setMode('show');
      return;
    }

    /* La portada se va hacia la cámara y se desvanece: el primer movimiento ya es el del álbum. */
    gsap.to(intro, {
      autoAlpha: 0,
      scale: 1.12,
      duration: 0.9,
      ease: 'power2.in',
      onComplete: () => setMode('show'),
    });
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  const openPhoto = (index: number) => {
    setPausedBoth(true);
    setLightbox(index);
  };

  /* ── Teclado ────────────────────────────────────────────────────────── */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (lightbox !== null) return;
      if (mode === 'show' && event.key === ' ') {
        event.preventDefault();
        setPausedBoth(!pausedRef.current);
      }
      if (mode === 'show' && event.key.toLowerCase() === 'g') setMode('grid');
      if (mode === 'grid' && event.key === 'Escape' && !reduced) setMode('show');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, lightbox, reduced, setPausedBoth]);

  const count = photos.length;

  return (
    <div className="album" onPointerMove={mode === 'show' ? wake : undefined} onTouchStart={mode === 'show' ? wake : undefined}>
      {musicUrl && <audio ref={audioRef} src={musicUrl} loop preload="none" />}

      <Atmosphere />

      {/* La mesa. */}
      <div className="album__camera" aria-hidden={mode !== 'show'}>
        {mode === 'show' && plan && (
          <div
            ref={planeRef}
            className="album__plane"
            style={{ width: plan.plane.width, height: plan.plane.height, left: plan.plane.left, top: plan.plane.top }}
          >
            {plan.prints.map((print) => (
              <Print key={print.key} print={print} onOpen={() => openPhoto(print.photoIndex)} />
            ))}
            {plan.words.map((word) => (
              <span
                key={word.key}
                data-word=""
                className="album-word"
                style={{ left: word.left, top: word.top, fontSize: word.size, rotate: `${word.rotation}deg` }}
              >
                {word.text}
              </span>
            ))}
          </div>
        )}
      </div>

      <div ref={flashRef} className="album__flash" />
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
                  <button type="button" className="album__cta" onClick={start}>
                    <Play size={18} fill="currentColor" aria-hidden="true" />
                    {reduced ? 'Ver las fotos' : 'Ver el álbum'}
                  </button>
                  {!reduced && (
                    <button
                      type="button"
                      className="album__cta album__cta--ghost"
                      onClick={() => {
                        if (musicUrl) startMusic();
                        setMode('grid');
                      }}
                    >
                      <LayoutGrid size={18} aria-hidden="true" />
                      Todas las fotos
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {mode === 'show' && (
        <div className="album__controls" data-hidden={!chrome && !paused} role="toolbar" aria-label="Controles del álbum">
          <button
            type="button"
            className="album__control"
            onClick={() => setPausedBoth(!paused)}
            aria-label={paused ? 'Reanudar' : 'Pausar'}
          >
            {paused ? <Play size={19} fill="currentColor" /> : <Pause size={19} fill="currentColor" />}
          </button>
          <button type="button" className="album__control" onClick={() => setMode('grid')} aria-label="Ver todas las fotos">
            <LayoutGrid size={19} />
          </button>
          {musicUrl && (
            <button
              type="button"
              className="album__control"
              onClick={toggleMusic}
              aria-label={playing ? 'Silenciar la música' : 'Poner música'}
            >
              {playing ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
          )}
          <button
            type="button"
            className="album__control"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
          </button>
        </div>
      )}

      {mode === 'grid' && (
        <AlbumGrid
          celebrantName={celebrantName}
          photos={photos}
          onOpen={(index) => setLightbox(index)}
          onClose={reduced ? null : () => setMode('show')}
        />
      )}

      {lightbox !== null && (
        <Lightbox
          photos={photos}
          index={lightbox}
          onIndex={setLightbox}
          onClose={() => {
            setLightbox(null);
            setPausedBoth(false);
          }}
        />
      )}
    </div>
  );
}

/* ── La línea de tiempo de una escena ─────────────────────────────────── */

function buildScene(
  plane: HTMLElement,
  flash: HTMLElement | null,
  scene: Scene,
  onDone: () => void,
): gsap.core.Timeline {
  const tl = gsap.timeline({ onComplete: onDone });
  const { rx, rz } = scene.tilt;

  /* La cámara llega desde más arriba y más girada, y se asienta sobre la mesa. */
  tl.fromTo(
    plane,
    { rotationX: rx + 10, rotationZ: rz - 5 * Math.sign(rz || 1), scale: 1.22, x: -scene.drift.x, y: -scene.drift.y, autoAlpha: 1 },
    { rotationX: rx, rotationZ: rz, scale: 1, x: 0, y: 0, duration: 3.2, ease: 'power3.out' },
    0,
  );

  if (flash) tl.to(flash, { autoAlpha: 0, duration: 1.1, ease: 'power2.out' }, 0);

  const elements = new Map<string, HTMLElement>();
  plane.querySelectorAll<HTMLElement>('[data-print]').forEach((element) => {
    elements.set(element.dataset.print ?? '', element);
  });

  let last = 0;
  for (const print of scene.prints) {
    const element = elements.get(print.key);
    if (!element) continue;

    const at = 0.25 + print.order * 0.24;
    last = Math.max(last, at);
    tl.add(enter(element, print), at);
  }

  /* Las palabras aparecen ya con el collage casi armado: se abren de muy espaciadas a su sitio. */
  plane.querySelectorAll<HTMLElement>('[data-word]').forEach((word, index) => {
    tl.fromTo(
      word,
      { autoAlpha: 0, letterSpacing: '0.95em', y: 12 },
      { autoAlpha: 0.88, letterSpacing: '0.32em', y: 0, duration: 1.8, ease: 'power3.out' },
      1.2 + index * 0.55,
    );
  });

  const settled = last + 1.6;

  /* Mientras se mira: la cámara se desliza y se acerca un poco. */
  tl.to(
    plane,
    {
      x: scene.drift.x,
      y: scene.drift.y,
      rotationZ: rz + 1.4 * Math.sign(rz || 1),
      scale: 1.06,
      duration: HOLD_SECONDS + 1.2,
      ease: 'sine.inOut',
    },
    settled - 1.2,
  );

  /* Y la atraviesa: se acerca de golpe y el destello tapa el cambio. Sin `filter`: cualquier filtro
     en la mesa la aplana y las fotos perderían su altura. */
  const exitAt = settled + HOLD_SECONDS;
  tl.to(plane, { scale: 1.85, rotationX: rx - 6, autoAlpha: 0, duration: 1.15, ease: 'power2.in' }, exitAt);
  if (flash) tl.to(flash, { autoAlpha: 0.9, duration: 0.55, ease: 'power1.in' }, exitAt + 0.6);

  return tl;
}

/** Cómo llega una foto. Termina siempre en su sitio: giro y altura del hueco. */
function enter(element: HTMLElement, print: PlacedPrint): gsap.core.Timeline {
  const tl = gsap.timeline();
  const rest = { rotation: print.rotation, z: print.z, x: 0, y: 0, rotationX: 0, rotationY: 0 };
  const side = (print.order % 2 === 0 ? 1 : -1) * (Math.abs(Math.sin(print.left)) + 0.6);

  if (print.entrance === 'fly') {
    tl.set(element, { autoAlpha: 0 });
    tl.fromTo(
      element,
      {
        x: side * 700,
        y: -260 + Math.cos(print.top) * 320,
        z: print.z + 650,
        rotation: print.rotation + side * 28,
        rotationY: side * -32,
      },
      { ...rest, duration: 1.7, ease: 'power3.out' },
      0,
    );
    tl.to(element, { autoAlpha: 1, duration: 0.35, ease: 'power1.out' }, 0);
    return tl;
  }

  if (print.entrance === 'drop') {
    tl.set(element, { transformOrigin: '50% 0%' });
    tl.fromTo(
      element,
      { autoAlpha: 0, y: -140, z: print.z + 220, rotationX: -82, rotation: print.rotation - side * 8 },
      { ...rest, autoAlpha: 1, duration: 1.5, ease: 'back.out(1.15)' },
    );
    return tl;
  }

  /* Desenrollar: la foto ya está en el aire sobre su sitio, recortada a nada; un rollo de papel
     aparece en un borde y corre hasta el contrario, destapándola. Al final el rollo se adelgaza y
     desaparece, y la foto baja a la mesa. */
  const paper = element.querySelector<HTMLElement>('.album-print__paper');
  const roll = element.querySelector<HTMLElement>('.album-print__roll');
  if (!paper || !roll) return tl;

  const horizontal = print.from === 'left' || print.from === 'right';
  const forward = print.from === 'left' || print.from === 'top';
  const hidden = {
    left: 'inset(0% 100% 0% 0%)',
    right: 'inset(0% 0% 0% 100%)',
    top: 'inset(0% 0% 100% 0%)',
    bottom: 'inset(100% 0% 0% 0%)',
  }[print.from];
  const edge = horizontal ? 'left' : 'top';
  const tilt = horizontal ? { rotationY: (forward ? 1 : -1) * 22 } : { rotationX: (forward ? -1 : 1) * 22 };
  const duration = 1.55;

  tl.set(element, { autoAlpha: 1, ...rest, z: print.z + 240, rotation: print.rotation + side * 5, ...tilt });
  tl.set(paper, { clipPath: hidden });
  tl.set(roll, { [edge]: forward ? '0%' : '100%', autoAlpha: 0, scale: 0.6 });

  tl.to(roll, { autoAlpha: 1, scale: 1, duration: 0.25, ease: 'power2.out' }, 0);
  tl.to(paper, { clipPath: 'inset(0% 0% 0% 0%)', duration, ease: 'power2.inOut' }, 0.15);
  tl.to(roll, { [edge]: forward ? '100%' : '0%', duration, ease: 'power2.inOut' }, 0.15);
  tl.to(roll, { ...(horizontal ? { scaleX: 0.25 } : { scaleY: 0.25 }), autoAlpha: 0, duration: 0.35, ease: 'power1.in' }, 0.15 + duration - 0.3);
  tl.to(element, { ...rest, duration: duration + 0.5, ease: 'power3.out' }, 0.15);

  return tl;
}

/* ── Piezas ────────────────────────────────────────────────────────────── */

function Print({ print, onOpen }: { readonly print: PlacedPrint; readonly onOpen: () => void }) {
  const frame = Math.max(5, Math.round(print.width * 0.045));
  const style = {
    left: print.left,
    top: print.top,
    width: print.width,
    height: print.height + (print.photo.by ? frame * 2.4 : 0),
    '--frame': `${frame}px`,
    '--frame-bottom': print.photo.by ? `${frame * 0.8}px` : undefined,
    '--roll': `${Math.max(10, Math.round(Math.min(print.width, print.height) * 0.075))}px`,
  } as CSSProperties;
  const horizontal = print.from === 'left' || print.from === 'right';

  return (
    <button
      type="button"
      data-print={print.key}
      className="album-print"
      style={style}
      onClick={onOpen}
      aria-label={print.photo.by ? `Ver la foto de ${print.photo.by}` : 'Ver la foto'}
    >
      <span className="album-print__paper">
        {/* eslint-disable-next-line @next/next/no-img-element -- foto del álbum, ya precargada */}
        <img src={print.src} alt="" draggable={false} />
        {print.photo.by && <span className="album-print__by">{print.photo.by}</span>}
      </span>
      <span className={`album-print__roll album-print__roll--${horizontal ? 'x' : 'y'}`} />
    </button>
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

/** Unas fotos flotando detrás de la portada. */
const FLOATS = [
  { left: '6%', top: '10%', width: 'clamp(110px, 16vw, 230px)', ar: 0.8, r: -8 },
  { left: '74%', top: '8%', width: 'clamp(120px, 18vw, 260px)', ar: 1.25, r: 6 },
  { left: '3%', top: '62%', width: 'clamp(120px, 17vw, 250px)', ar: 1.3, r: 5 },
  { left: '78%', top: '60%', width: 'clamp(100px, 14vw, 210px)', ar: 0.8, r: -5 },
  { left: '40%', top: '78%', width: 'clamp(90px, 12vw, 180px)', ar: 1.2, r: 3 },
  { left: '44%', top: '-3%', width: 'clamp(80px, 10vw, 150px)', ar: 0.85, r: -3 },
] as const;

function FloatingPreview({ photos }: { readonly photos: readonly AlbumPhoto[] }) {
  if (photos.length === 0) return null;

  return (
    <>
      {FLOATS.map((float, index) => {
        const photo = photos[index % photos.length];
        return (
          <span
            key={float.left + float.top}
            className="album__float"
            data-float={index}
            aria-hidden="true"
            style={
              {
                left: float.left,
                top: float.top,
                width: float.width,
                aspectRatio: float.ar,
                '--r': `${float.r}deg`,
                animationDelay: `${-index * 1.7}s`,
              } as CSSProperties
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- miniatura del álbum */}
            <img src={photo.thumb} alt="" />
          </span>
        );
      })}
    </>
  );
}

function AlbumGrid({
  celebrantName,
  photos,
  onOpen,
  onClose,
}: {
  readonly celebrantName: string;
  readonly photos: readonly AlbumPhoto[];
  readonly onOpen: (index: number) => void;
  /** `null`: no hay presentación a la que volver (movimiento reducido). */
  readonly onClose: (() => void) | null;
}) {
  return (
    <section className="album-grid" aria-label="Todas las fotos">
      <header className="album-grid__head">
        <h2 className="album-grid__title">{celebrantName}</h2>
        {onClose && (
          <button type="button" className="album__cta album__cta--ghost" style={{ height: 42, padding: '0 18px' }} onClick={onClose}>
            <Play size={16} fill="currentColor" aria-hidden="true" /> Ver el álbum
          </button>
        )}
      </header>
      <ul className="album-grid__list">
        {photos.map((photo, index) => (
          <li key={photo.id} className="album-grid__item" style={{ animationDelay: `${Math.min(index, 24) * 40}ms` }}>
            <button type="button" onClick={() => onOpen(index)} aria-label={photo.by ? `Foto de ${photo.by}` : 'Ver la foto'}>
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura del álbum */}
              <img src={photo.thumb} alt="" loading="lazy" decoding="async" />
              {photo.by && <span className="album-grid__by">{photo.by}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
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
        <span className="album-lightbox__caption">{photo.by ? `Foto de ${photo.by}` : ''}</span>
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
