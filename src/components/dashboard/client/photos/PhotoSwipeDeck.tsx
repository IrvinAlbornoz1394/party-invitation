'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { Button } from 'antd';
import { Check, Heart, Trash2, Undo2, X } from 'lucide-react';
import type { GuestPhoto, GuestPhotoPile } from '@/domain/photos/guest-photo';
import { formatDate, pluralize } from '../../format';
import { photoUrl } from './photo-urls';

export type DeckMode = 'review' | 'discarded';

type Direction = 'left' | 'right';

/** Lo que pasa con cada lado, según qué se está revisando. */
const SIDES: Record<DeckMode, Record<Direction, { readonly pile: GuestPhotoPile; readonly label: string; readonly stamp: string }>> = {
  review: {
    right: { pile: 'published', label: 'Al álbum', stamp: 'Al álbum' },
    left: { pile: 'discarded', label: 'Descartar', stamp: 'Descartar' },
  },
  discarded: {
    right: { pile: 'published', label: 'Rescatar', stamp: 'Rescatar' },
    left: { pile: 'discarded', label: 'Sigue descartada', stamp: 'Descartada' },
  },
};

/** Cuánto hay que arrastrar (px) o qué tan rápido (px/ms) para que cuente como decisión. */
const DISTANCE = 110;
const FLICK_SPEED = 0.55;
const FLY_MS = 260;

interface Decision {
  readonly photo: GuestPhoto;
  readonly direction: Direction;
}

/**
 * Revisar deslizando, una foto a la vez y a pantalla completa: a la derecha al álbum, a la
 * izquierda a «Descartadas». Descartar no borra —es una preconfirmación—, así que un dedazo no
 * cuesta una foto, y además hay «Deshacer».
 *
 * Con `mode="discarded"` es la segunda vuelta: a la derecha se rescata al álbum, a la izquierda se
 * confirma el descarte, y al final se ofrece borrar para siempre las que quedaron.
 *
 * Cada gesto se guarda al momento (`onDecide`), así que cerrar a la mitad no pierde nada. El mazo
 * trabaja sobre la lista con la que se abrió: lo que el servidor refresque detrás no lo mueve.
 *
 * El arrastre mueve el DOM directamente (no estado de React) para ir a 60 cuadros en el teléfono.
 */
export function PhotoSwipeDeck({
  eventId,
  mode,
  photos,
  onDecide,
  onPurge,
  onReviewDiscarded,
  onClose,
}: {
  readonly eventId: string;
  readonly mode: DeckMode;
  readonly photos: readonly GuestPhoto[];
  readonly onDecide: (photo: GuestPhoto, pile: GuestPhotoPile) => void;
  /** Borrar para siempre las que siguen descartadas al terminar la segunda vuelta. */
  readonly onPurge: (ids: readonly string[]) => void;
  /** Al terminar la primera vuelta: pasar a revisar las descartadas. */
  readonly onReviewDiscarded: (justDiscarded: readonly GuestPhoto[]) => void;
  readonly onClose: () => void;
}) {
  const [history, setHistory] = useState<readonly Decision[]>([]);
  const [returning, setReturning] = useState<Direction | null>(null);
  const [flying, setFlying] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; t: number; vx: number } | null>(null);

  const index = history.length;
  const current = photos[index] ?? null;
  const next = photos[index + 1] ?? null;
  const sides = SIDES[mode];
  const done = current === null;

  /* Se cargan antes las que siguen: una foto que entra en blanco rompe el ritmo. */
  useEffect(() => {
    for (const photo of photos.slice(index + 1, index + 3)) {
      const image = new Image();
      image.src = photoUrl(eventId, photo.id, 'full');
    }
  }, [eventId, photos, index]);

  /* Detrás del mazo la página no se mueve. */
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  const setSwipe = (value: number) => rootRef.current?.style.setProperty('--swipe', String(Math.max(-1, Math.min(1, value))));

  const commit = useCallback(
    (direction: Direction) => {
      if (!current) return;
      const pile = SIDES[mode][direction].pile;
      /* En la segunda vuelta, dejarla descartada no cambia nada en el servidor. */
      if (!(mode === 'discarded' && pile === 'discarded')) onDecide(current, pile);
      setHistory((list) => [...list, { photo: current, direction }]);
      setReturning(null);
      setFlying(false);
      setSwipe(0);
    },
    [current, mode, onDecide],
  );

  const fly = useCallback(
    (direction: Direction) => {
      const card = cardRef.current;
      if (!card || flying || !current) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        commit(direction);
        return;
      }
      setFlying(true);
      const sign = direction === 'right' ? 1 : -1;
      const dy = drag.current?.dy ?? 0;
      setSwipe(sign);
      card.style.transition = `transform ${FLY_MS}ms cubic-bezier(0.4, 0, 1, 1)`;
      card.style.transform = `translate(${sign * window.innerWidth * 1.1}px, ${dy * 0.4}px) rotate(${sign * 22}deg)`;
      window.setTimeout(() => commit(direction), FLY_MS);
    },
    [commit, current, flying],
  );

  const undo = useCallback(() => {
    const last = history.at(-1);
    if (!last || flying) return;
    const pile = SIDES[mode][last.direction].pile;
    const previous: GuestPhotoPile = mode === 'review' ? 'pending' : 'discarded';
    if (pile !== previous) onDecide(last.photo, previous);
    setHistory((list) => list.slice(0, -1));
    setReturning(last.direction);
  }, [flying, history, mode, onDecide]);

  /* Teclado: flechas para decidir, retroceso para deshacer, Esc para salir. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (done) return;
      else if (event.key === 'ArrowRight') fly('right');
      else if (event.key === 'ArrowLeft') fly('left');
      else if (event.key === 'Backspace' || (event.key === 'z' && (event.metaKey || event.ctrlKey))) undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, fly, onClose, undo]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (flying || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.style.transition = 'none';
    drag.current = { x: event.clientX, y: event.clientY, dx: 0, dy: 0, t: event.timeStamp, vx: 0 };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    const dt = Math.max(1, event.timeStamp - state.t);
    state.vx = (dx - state.dx) / dt;
    state.dx = dx;
    state.dy = dy;
    state.t = event.timeStamp;
    event.currentTarget.style.transform = `translate(${dx}px, ${dy * 0.35}px) rotate(${dx / 16}deg)`;
    setSwipe(dx / DISTANCE);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    const decided = Math.abs(state.dx) > DISTANCE || (Math.abs(state.vx) > FLICK_SPEED && Math.abs(state.dx) > 30);
    if (decided) {
      fly(state.dx > 0 ? 'right' : 'left');
    } else {
      const card = event.currentTarget;
      card.style.transition = 'transform 380ms cubic-bezier(0.2, 1.4, 0.4, 1)';
      card.style.transform = '';
      setSwipe(0);
    }
    drag.current = null;
  };

  const rescued = history.filter((decision) => SIDES[mode][decision.direction].pile === 'published');
  const discarded = history.filter((decision) => SIDES[mode][decision.direction].pile === 'discarded');

  const deck = (
    <div ref={rootRef} className={`photo-deck photo-deck--${mode}`} role="dialog" aria-modal="true" aria-label={mode === 'review' ? 'Revisar fotos' : 'Revisar descartadas'}>
      <header className="photo-deck__head">
        <button type="button" className="photo-deck__round" onClick={onClose} aria-label="Cerrar">
          <X size={20} />
        </button>
        <div className="photo-deck__progress">
          <span className="photo-deck__title">{mode === 'review' ? 'Revisar fotos' : 'Descartadas'}</span>
          <span className="photo-deck__count" aria-live="polite">
            {done ? 'Terminaste' : `${index + 1} de ${photos.length}`}
          </span>
          <span className="photo-deck__bar" aria-hidden="true">
            <span style={{ width: `${(index / Math.max(1, photos.length)) * 100}%` }} />
          </span>
        </div>
        <button type="button" className="photo-deck__round" onClick={undo} disabled={history.length === 0 || flying} aria-label="Deshacer la última">
          <Undo2 size={19} />
        </button>
      </header>

      {done ? (
        <DeckSummary
          mode={mode}
          total={photos.length}
          rescued={rescued.length}
          discarded={discarded.map((decision) => decision.photo)}
          onPurge={onPurge}
          onReviewDiscarded={onReviewDiscarded}
          onUndo={undo}
          onClose={onClose}
        />
      ) : (
        <>
          <div className="photo-deck__stage">
            {next && <DeckCard key={next.id} eventId={eventId} photo={next} behind />}
            <DeckCard
              key={current.id}
              ref={cardRef}
              eventId={eventId}
              photo={current}
              returning={returning}
              stamps={{ right: sides.right.stamp, left: sides.left.stamp }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />
          </div>

          <div className="photo-deck__controls">
            <button type="button" className="photo-deck__choice photo-deck__choice--left" onClick={() => fly('left')} disabled={flying}>
              <span className="photo-deck__choice-icon" aria-hidden="true">
                <X size={28} strokeWidth={2.5} />
              </span>
              <span>{sides.left.label}</span>
            </button>
            <p className="photo-deck__hint">
              {mode === 'review' ? 'Desliza la foto o usa los botones' : 'Última revisión antes de borrar'}
              <span className="photo-deck__keys"> · también con las flechas ← →</span>
            </p>
            <button type="button" className="photo-deck__choice photo-deck__choice--right" onClick={() => fly('right')} disabled={flying}>
              <span className="photo-deck__choice-icon" aria-hidden="true">
                {mode === 'review' ? <Heart size={26} strokeWidth={2.5} /> : <Check size={28} strokeWidth={2.5} />}
              </span>
              <span>{sides.right.label}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );

  return createPortal(deck, document.querySelector('.dash') ?? document.body);
}

function DeckCard({
  ref,
  eventId,
  photo,
  behind = false,
  returning = null,
  stamps,
  ...handlers
}: {
  readonly ref?: Ref<HTMLDivElement>;
  readonly eventId: string;
  readonly photo: GuestPhoto;
  readonly behind?: boolean;
  readonly returning?: Direction | null;
  readonly stamps?: { readonly left: string; readonly right: string };
  readonly onPointerDown?: (event: ReactPointerEvent<HTMLDivElement>) => void;
  readonly onPointerMove?: (event: ReactPointerEvent<HTMLDivElement>) => void;
  readonly onPointerUp?: (event: ReactPointerEvent<HTMLDivElement>) => void;
  readonly onPointerCancel?: (event: ReactPointerEvent<HTMLDivElement>) => void;
}) {
  const thumb = photoUrl(eventId, photo.id, 'thumb');
  return (
    <div
      ref={ref}
      className={`photo-deck__card${behind ? ' is-behind' : ''}${returning ? ` is-returning-${returning}` : ''}`}
      aria-hidden={behind || undefined}
      {...handlers}
    >
      <span className="photo-deck__backdrop" style={{ backgroundImage: `url("${thumb}")` } as CSSProperties} aria-hidden="true" />
      {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
      <img
        src={photoUrl(eventId, photo.id, 'full')}
        alt={photo.uploaderName ? `Foto de ${photo.uploaderName}` : 'Foto de un invitado'}
        draggable={false}
        decoding="async"
      />
      {stamps && (
        <>
          <span className="photo-deck__stamp photo-deck__stamp--right" aria-hidden="true">
            {stamps.right}
          </span>
          <span className="photo-deck__stamp photo-deck__stamp--left" aria-hidden="true">
            {stamps.left}
          </span>
        </>
      )}
      <span className="photo-deck__caption">
        {photo.guestMessage ? (
          /* Sale en el álbum con sus fotos: el anfitrión lo lee al decidir. */
          <strong className="photo-deck__message">“{photo.guestMessage}”</strong>
        ) : (
          <strong>{photo.uploaderName ?? 'Sin mensaje'}</strong>
        )}
        <span>{formatDate(photo.createdAt)}</span>
      </span>
    </div>
  );
}

function DeckSummary({
  mode,
  total,
  rescued,
  discarded,
  onPurge,
  onReviewDiscarded,
  onUndo,
  onClose,
}: {
  readonly mode: DeckMode;
  readonly total: number;
  readonly rescued: number;
  readonly discarded: readonly GuestPhoto[];
  readonly onPurge: (ids: readonly string[]) => void;
  readonly onReviewDiscarded: (justDiscarded: readonly GuestPhoto[]) => void;
  readonly onUndo: () => void;
  readonly onClose: () => void;
}) {
  if (mode === 'review') {
    return (
      <div className="photo-deck__summary">
        <span className="photo-deck__summary-icon" aria-hidden="true">
          <Check size={34} strokeWidth={2.5} />
        </span>
        <h2>¡Listo! Revisaste {pluralize(total, 'foto', 'fotos')}</h2>
        <div className="photo-deck__tally">
          <span className="is-right">
            <strong>{rescued}</strong> al álbum
          </span>
          <span className="is-left">
            <strong>{discarded.length}</strong> {discarded.length === 1 ? 'descartada' : 'descartadas'}
          </span>
        </div>
        {discarded.length > 0 && (
          <p>
            Las descartadas no se borran todavía: esperan en «Descartadas» por si quieres rescatar alguna. Dales otro vistazo y
            luego bórralas para siempre.
          </p>
        )}
        <div className="photo-deck__summary-actions">
          {discarded.length > 0 && (
            <Button size="large" type="primary" block onClick={() => onReviewDiscarded(discarded)}>
              Revisar las descartadas
            </Button>
          )}
          <Button size="large" block type={discarded.length > 0 ? 'default' : 'primary'} onClick={onClose}>
            Terminar
          </Button>
          <Button type="text" icon={<Undo2 size={15} aria-hidden="true" />} onClick={onUndo}>
            Deshacer la última
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="photo-deck__summary">
      <span className={`photo-deck__summary-icon${discarded.length > 0 ? ' is-warning' : ''}`} aria-hidden="true">
        {discarded.length > 0 ? <Trash2 size={30} /> : <Check size={34} strokeWidth={2.5} />}
      </span>
      <h2>{discarded.length > 0 ? `¿Borramos ${pluralize(discarded.length, 'foto', 'fotos')} para siempre?` : 'Rescataste todas'}</h2>
      {rescued > 0 && (
        <div className="photo-deck__tally">
          <span className="is-right">
            <strong>{rescued}</strong> {rescued === 1 ? 'rescatada' : 'rescatadas'} al álbum
          </span>
        </div>
      )}
      {discarded.length > 0 ? (
        <p>Confirmaste que no las quieres. Si las borras ya no se pueden recuperar; si prefieres, déjalas en «Descartadas»: nadie las ve.</p>
      ) : (
        <p>No queda ninguna descartada.</p>
      )}
      <div className="photo-deck__summary-actions">
        {discarded.length > 0 && (
          <Button size="large" danger type="primary" block icon={<Trash2 size={17} aria-hidden="true" />} onClick={() => onPurge(discarded.map((photo) => photo.id))}>
            Borrar {pluralize(discarded.length, 'foto', 'fotos')} para siempre
          </Button>
        )}
        <Button size="large" block onClick={onClose}>
          {discarded.length > 0 ? 'Dejarlas en «Descartadas»' : 'Terminar'}
        </Button>
        <Button type="text" icon={<Undo2 size={15} aria-hidden="true" />} onClick={onUndo}>
          Deshacer la última
        </Button>
      </div>
    </div>
  );
}
