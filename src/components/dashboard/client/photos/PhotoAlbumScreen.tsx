'use client';

import { useCallback, useMemo, useRef, useState, useTransition, type CSSProperties } from 'react';
import { Alert, Button, Modal } from 'antd';
import {
  Camera,
  Check,
  CheckCheck,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderDown,
  Heart,
  Images,
  Inbox,
  ListChecks,
  QrCode,
  RotateCcw,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type { ActionState } from '@/app/action-state';
import { IDLE_ACTION_STATE } from '@/app/action-state';
import { deleteGuestPhotosAction, reviewGuestPhotosAction } from '@/app/panel/(event)/eventos/[id]/fotos/actions';
import { photoPile, type GuestPhoto, type GuestPhotoAlbum, type GuestPhotoPile } from '@/domain/photos/guest-photo';
import { formatDate, pluralize } from '../../format';
import { EmptyState } from '../../primitives/EmptyState';
import { PageHeader } from '../../primitives/PageHeader';
import { shortDay } from './photo-dates';
import { photoUrl } from './photo-urls';
import { PhotoSwipeDeck, type DeckMode } from './PhotoSwipeDeck';
import './photos.css';

type Tab = 'review' | 'published' | 'discarded';

/**
 * «Álbum de fotos»: las fotos que mandaron los invitados.
 *
 * Arriba, la portada del álbum: cuántas hay, el estado del álbum, las descargas en ZIP y el acceso
 * al álbum tal como lo ven los invitados. Debajo, tres montones:
 *
 * - **Por revisar**: lo que llega cae aquí y nadie lo ve. Se revisa deslizando
 *   (`PhotoSwipeDeck`): a la derecha al álbum, a la izquierda a «Descartadas».
 * - **En el álbum**: las únicas que ven los invitados.
 * - **Descartadas**: una preconfirmación. Nadie las ve; se les da otro vistazo (otra vez
 *   deslizando) para rescatar alguna, y solo desde aquí se borran para siempre.
 *
 * Para actuar sobre varias se entra en modo «Seleccionar»: tocar la foto la elige y las acciones
 * viven en una barra pegada abajo, al alcance del pulgar.
 *
 * El nombre que el invitado deja al subir se ve aquí —para saber de quién es— y nunca en el
 * álbum compartido.
 */
export function PhotoAlbumScreen({
  album,
  galleryUrl,
  canEdit,
}: {
  readonly album: GuestPhotoAlbum;
  readonly galleryUrl: string | null;
  readonly canEdit: boolean;
}) {
  const [feedback, setFeedback] = useState<ActionState>(IDLE_ACTION_STATE);
  const [viewing, setViewing] = useState<GuestPhoto | null>(null);
  const [deck, setDeck] = useState<{ readonly mode: DeckMode; readonly photos: readonly GuestPhoto[] } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [modal, modalHolder] = Modal.useModal();
  const container = () => document.querySelector<HTMLElement>('.dash') ?? document.body;

  const piles = useMemo(() => {
    const result: Record<GuestPhotoPile, GuestPhoto[]> = { pending: [], published: [], discarded: [] };
    for (const photo of album.photos) result[photoPile(photo)].push(photo);
    return result;
  }, [album.photos]);

  const [tab, setTab] = useState<Tab>(piles.pending.length > 0 || piles.published.length === 0 ? 'review' : 'published');

  /** Mueve fotos de montón. No se pregunta: todo se deshace con un toque. */
  const move = (ids: readonly string[], pile: GuestPhotoPile, after?: () => void) =>
    startTransition(async () => {
      setFeedback(await reviewGuestPhotosAction(album.eventId, [...ids], pile));
      after?.();
    });

  /*
   * Los gestos del mazo se guardan uno tras otro, en orden (deslizar y deshacer rápido no deben
   * cruzarse), y sin avisos: el mazo ya enseña cada decisión. Solo un error se dice.
   */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const decide = useCallback(
    (photo: GuestPhoto, pile: GuestPhotoPile) => {
      queue.current = queue.current.then(async () => {
        try {
          const result = await reviewGuestPhotosAction(album.eventId, [photo.id], pile);
          if (result.status === 'error') setFeedback(result);
        } catch {
          setFeedback({ status: 'error', message: 'No pudimos guardar una de tus decisiones. Revisa tu conexión y vuelve a intentarlo.' });
        }
      });
    },
    [album.eventId],
  );

  /** Borrar es lo único que no se deshace: siempre se pregunta, y solo desde «Descartadas». */
  const confirmDelete = (ids: readonly string[], after?: () => void) =>
    void modal.confirm({
      title: ids.length === 1 ? '¿Borrar esta foto para siempre?' : `¿Borrar ${ids.length} fotos para siempre?`,
      content: 'Ya no se podrán recuperar ni descargar.',
      okText: 'Borrar para siempre',
      okButtonProps: { danger: true },
      cancelText: 'Cancelar',
      getContainer: container,
      onOk: async () => {
        await queue.current;
        setFeedback(await deleteGuestPhotosAction(album.eventId, [...ids]));
        after?.();
      },
    });

  const closeDeck = () => {
    if (deck) setTab(deck.mode === 'review' ? (piles.pending.length > 0 ? 'review' : 'published') : 'discarded');
    setDeck(null);
  };

  return (
    <>
      {modalHolder}
      <PageHeader
        title="Álbum de fotos"
        description="Las fotos que te mandan tus invitados con el QR. Revísalas, elige cuáles se ven en el álbum y descárgalas cuando quieras."
      />

      <div role="status" aria-live="polite">
        {feedback.message && (
          <Alert
            className="dash-page-alert"
            type={feedback.status === 'error' ? 'error' : 'success'}
            showIcon
            closable
            message={feedback.message}
            onClose={() => setFeedback(IDLE_ACTION_STATE)}
          />
        )}
      </div>

      <div className="photo-album">
        <AlbumHero
          album={album}
          galleryUrl={galleryUrl}
          kept={[...piles.pending, ...piles.published]}
          pending={piles.pending.length}
          published={piles.published.length}
        />

        <PhotoReview
          eventId={album.eventId}
          piles={piles}
          tab={tab}
          onTab={setTab}
          canEdit={canEdit}
          busy={isPending}
          onView={setViewing}
          onSwipe={(mode) => setDeck({ mode, photos: mode === 'review' ? piles.pending : piles.discarded })}
          onMove={move}
          onDelete={confirmDelete}
        />
      </div>

      <PhotoViewer
        eventId={album.eventId}
        photo={viewing}
        canEdit={canEdit}
        busy={isPending}
        container={container}
        onClose={() => setViewing(null)}
        onMove={(photo, pile) => move([photo.id], pile, () => setViewing(null))}
        onDelete={(photo) => confirmDelete([photo.id], () => setViewing(null))}
      />

      {deck && (
        <PhotoSwipeDeck
          key={deck.mode}
          eventId={album.eventId}
          mode={deck.mode}
          photos={deck.photos}
          onDecide={decide}
          onClose={closeDeck}
          onReviewDiscarded={(justDiscarded) => {
            const seen = new Set(justDiscarded.map((photo) => photo.id));
            /* Las de antes y las de esta vuelta, aunque el servidor no haya refrescado todavía. */
            setDeck({ mode: 'discarded', photos: [...justDiscarded, ...piles.discarded.filter((photo) => !seen.has(photo.id))] });
          }}
          onPurge={(ids) =>
            confirmDelete(ids, () => {
              setDeck(null);
              setTab('discarded');
            })
          }
        />
      )}
    </>
  );
}

/* ── La portada del álbum ──────────────────────────────────────────────── */

function AlbumHero({
  album,
  galleryUrl,
  kept,
  pending,
  published,
}: {
  readonly album: GuestPhotoAlbum;
  readonly galleryUrl: string | null;
  /** Las que no están descartadas, de la más nueva a la más vieja. */
  readonly kept: readonly GuestPhoto[];
  readonly pending: number;
  readonly published: number;
}) {
  const total = pending + published;
  const fan = [...kept].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, FAN_SIZE);
  const zip = `/panel/eventos/${album.eventId}/fotos/zip`;
  const status = albumStatus(album);

  return (
    <section className="photo-hero" aria-labelledby="photo-hero-title">
      <div
        className={`photo-hero__fan${fan.length === 0 ? ' is-empty' : ''}`}
        style={{ '--n': fan.length || FAN_SIZE } as CSSProperties}
        aria-hidden="true"
      >
        {fan.length === 0
          ? Array.from({ length: FAN_SIZE }, (_, index) => (
              <span key={index} className="photo-hero__card" style={fanSpot(index, fan.length || FAN_SIZE)}>
                <Camera size={24} strokeWidth={1.25} />
              </span>
            ))
          : fan.map((photo, index) => (
              <span key={photo.id} className="photo-hero__card" style={fanSpot(index, fan.length || FAN_SIZE)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
                <img src={photoUrl(album.eventId, photo.id, 'thumb')} alt="" />
              </span>
            ))}
      </div>

      <div className="photo-hero__copy">
        <p className="photo-hero__eyebrow">{album.celebrantName}</p>
        <h2 className="photo-hero__title" id="photo-hero-title">
          {total === 0 ? 'Tu álbum te espera' : pluralize(total, 'foto', 'fotos')}
        </h2>
        {total === 0 ? (
          <p className="photo-hero__lead">
            {album.photoCode
              ? 'Cuando tus invitados escaneen el QR y suban sus fotos, aparecerán aquí.'
              : 'Genera el QR para las mesas y aquí irán llegando las fotos de tus invitados.'}
          </p>
        ) : (
          <p className={`photo-hero__status photo-hero__status--${status.tone}`}>
            <span className="photo-hero__dot" aria-hidden="true" />
            {status.text}
          </p>
        )}
      </div>

      <div className="photo-hero__actions">
        {total > 0 ? (
          <>
            <a className="photo-hero__download" href={zip} download>
              <span className="photo-hero__download-icon" aria-hidden="true">
                <Download size={20} />
              </span>
              <span className="photo-hero__download-text">
                <strong>Descargar todas</strong>
                <small>{pluralize(total, 'foto', 'fotos')} · archivo ZIP</small>
              </span>
            </a>
            {published > 0 && published < total && (
              <a className="photo-hero__download is-soft" href={`${zip}?cuales=publicadas`} download>
                <span className="photo-hero__download-icon" aria-hidden="true">
                  <FolderDown size={20} />
                </span>
                <span className="photo-hero__download-text">
                  <strong>Solo las del álbum</strong>
                  <small>{pluralize(published, 'foto', 'fotos')} · archivo ZIP</small>
                </span>
              </a>
            )}
          </>
        ) : (
          <Button type="primary" size="large" href={`/panel/eventos/${album.eventId}/fotos/compartir`} icon={<QrCode size={17} aria-hidden="true" />}>
            Ir al QR y enlace
          </Button>
        )}
        {galleryUrl && (
          <Button
            className="photo-hero__guest"
            type="text"
            href={galleryUrl}
            target="_blank"
            rel="noopener noreferrer"
            icon={<ExternalLink size={15} aria-hidden="true" />}
          >
            Ver el álbum como invitado
          </Button>
        )}
      </div>
    </section>
  );
}

/** Cuántas fotos caben en el abanico de la portada. */
const FAN_SIZE = 5;

/**
 * El lugar de cada foto en el abanico: la más nueva al centro y las demás alternando a los lados
 * (0, −1, +1, −2, +2), encimadas de modo que la del centro quede arriba. La separación la pone el
 * CSS según el ancho disponible, así que no se desborda con ninguna cantidad.
 */
function fanSpot(rank: number, count: number): CSSProperties {
  const side = rank === 0 ? 0 : rank % 2 === 1 ? -Math.ceil(rank / 2) : rank / 2;
  /* Con un número par no hay centro: se recorren medio paso para que el abanico quede al medio. */
  const shift = count % 2 === 0 ? 0.5 : 0;
  return { '--i': rank, '--o': side + shift, zIndex: FAN_SIZE - Math.abs(side) } as CSSProperties;
}

function albumStatus(album: GuestPhotoAlbum): { readonly tone: 'on' | 'wait' | 'off'; readonly text: string } {
  if (album.galleryMode === 'closed') return { tone: 'off', text: 'Álbum cerrado: nadie lo ve' };
  if (album.galleryIsOpen) return { tone: 'on', text: 'Álbum abierto: tus invitados ya lo ven' };
  if (album.galleryOpensOn) return { tone: 'wait', text: `El álbum se abre el ${shortDay(album.galleryOpensOn)}` };
  return { tone: 'wait', text: 'El álbum todavía no se abre' };
}

/* ── Revisar: tres montones ────────────────────────────────────────────── */

const TABS: readonly {
  readonly value: Tab;
  readonly label: string;
  readonly hint: string;
  readonly icon: typeof Inbox;
}[] = [
  { value: 'review', label: 'Por revisar', hint: 'Aún sin decidir', icon: Inbox },
  { value: 'published', label: 'En el álbum', hint: 'Las ven tus invitados', icon: Eye },
  { value: 'discarded', label: 'Descartadas', hint: 'Nadie las ve', icon: Trash2 },
];

const HELP: Record<Tab, string> = {
  review: 'Toca una foto para verla en grande.',
  published: 'Estas son las fotos que ven tus invitados en el álbum.',
  discarded: 'Toca una foto para verla en grande, rescatarla o borrarla.',
};

function PhotoReview({
  eventId,
  piles,
  tab,
  onTab,
  canEdit,
  busy,
  onView,
  onSwipe,
  onMove,
  onDelete,
}: {
  readonly eventId: string;
  readonly piles: Readonly<Record<GuestPhotoPile, readonly GuestPhoto[]>>;
  readonly tab: Tab;
  readonly onTab: (tab: Tab) => void;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly onView: (photo: GuestPhoto) => void;
  readonly onSwipe: (mode: DeckMode) => void;
  readonly onMove: (ids: readonly string[], pile: GuestPhotoPile, after?: () => void) => void;
  readonly onDelete: (ids: readonly string[], after?: () => void) => void;
}) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const photos = tab === 'review' ? piles.pending : tab === 'published' ? piles.published : piles.discarded;
  const chosen = photos.filter((photo) => selected.has(photo.id)).map((photo) => photo.id);
  const allChosen = photos.length > 0 && chosen.length === photos.length;
  const total = piles.pending.length + piles.published.length + piles.discarded.length;

  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const changeTab = (value: Tab) => {
    onTab(value);
    stopSelecting();
  };

  if (total === 0) {
    return (
      <section className="dash-card photo-review">
        <EmptyState
          icon={Camera}
          title="Todavía no llegan fotos"
          description="Cuando tus invitados escaneen el QR y suban sus fotos, aparecerán aquí para que las revises."
        />
      </section>
    );
  }

  return (
    <section className="dash-card photo-review" aria-label="Fotos">
      <div className="photo-tabs" role="tablist" aria-label="Montones de fotos">
        {TABS.map(({ value, label, hint, icon: Icon }) => {
          const count = value === 'review' ? piles.pending.length : value === 'published' ? piles.published.length : piles.discarded.length;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              id={`photo-tab-${value}`}
              aria-controls="photo-tab-panel"
              aria-selected={tab === value}
              className={`photo-tab photo-tab--${value}${tab === value ? ' is-active' : ''}${count > 0 ? ' is-hot' : ''}`}
              onClick={() => changeTab(value)}
            >
              <span className="photo-tab__top">
                <span className="photo-tab__icon" aria-hidden="true">
                  <Icon size={16} />
                </span>
                <span className="photo-tab__count">{count}</span>
              </span>
              <span className="photo-tab__label">{label}</span>
              <span className="photo-tab__hint">{hint}</span>
            </button>
          );
        })}
      </div>

      <div id="photo-tab-panel" role="tabpanel" aria-labelledby={`photo-tab-${tab}`}>
        {canEdit && !selecting && photos.length > 0 && tab !== 'published' && (
          <SwipeInvite
            eventId={eventId}
            tab={tab}
            photos={photos}
            busy={busy}
            onSwipe={() => onSwipe(tab === 'review' ? 'review' : 'discarded')}
            onAll={() => (tab === 'review' ? onMove(photos.map((photo) => photo.id), 'published') : onDelete(photos.map((photo) => photo.id)))}
          />
        )}

        {photos.length > 0 && (
          <div className="photo-review__bar">
            <p className="photo-review__help">{selecting ? 'Toca las fotos que quieras elegir.' : HELP[tab]}</p>
            {canEdit && !selecting && (
              <Button className="photo-review__select" icon={<ListChecks size={16} aria-hidden="true" />} onClick={() => setSelecting(true)}>
                Seleccionar
              </Button>
            )}
          </div>
        )}

        {photos.length === 0 ? (
          <EmptyState
            icon={tab === 'review' ? CheckCheck : tab === 'published' ? Images : Trash2}
            title={tab === 'review' ? 'Todo revisado' : tab === 'published' ? 'El álbum está vacío' : 'No hay descartadas'}
            description={
              tab === 'review'
                ? 'Si alguien sube más fotos, aparecerán aquí y no saldrán en el álbum hasta que las revises.'
                : tab === 'published'
                  ? 'Revisa las que llegaron en «Por revisar»: desliza a la derecha las que quieras que vean tus invitados.'
                  : 'Las fotos que descartes al revisar esperan aquí antes de borrarse, por si cambias de opinión.'
            }
          />
        ) : (
          <ul className={`photo-review__grid${selecting ? ' is-selecting' : ''}${tab === 'discarded' ? ' is-discarded' : ''}`} key={tab}>
            {photos.map((photo, index) => {
              const isChosen = selected.has(photo.id);
              return (
                <li key={photo.id} className={isChosen ? 'is-selected' : undefined} style={{ '--i': Math.min(index, 20) } as CSSProperties}>
                  <button
                    type="button"
                    className="photo-review__tile"
                    onClick={() => (selecting ? toggle(photo.id) : onView(photo))}
                    aria-pressed={selecting ? isChosen : undefined}
                    aria-label={`${selecting ? 'Elegir' : 'Ver'} la foto${photo.uploaderName ? ` de ${photo.uploaderName}` : ''}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
                    <img src={photoUrl(eventId, photo.id, 'thumb')} alt="" loading="lazy" decoding="async" />
                    <span className="photo-review__meta">
                      <span>{photo.guestMessage ? `“${photo.guestMessage}”` : (photo.uploaderName ?? '')}</span>
                      <span>{formatDate(photo.createdAt)}</span>
                    </span>
                    {selecting && (
                      <span className="photo-review__check" aria-hidden="true">
                        <Check size={15} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {selecting && (
        <div className="photo-review__selbar" role="region" aria-label="Fotos elegidas">
          <div className="photo-review__selinfo">
            <button type="button" className="photo-review__selclose" onClick={stopSelecting} aria-label="Terminar de seleccionar">
              <X size={18} />
            </button>
            <span className="photo-review__selcount">{chosen.length === 0 ? 'Elige fotos' : pluralize(chosen.length, 'elegida', 'elegidas')}</span>
            <button
              type="button"
              className="photo-review__selall"
              onClick={() => setSelected(allChosen ? new Set() : new Set(photos.map((photo) => photo.id)))}
            >
              {allChosen ? 'Ninguna' : 'Todas'}
            </button>
          </div>
          <div className="photo-review__selactions">
            {tab === 'published' ? (
              <Button loading={busy} disabled={chosen.length === 0} icon={<EyeOff size={16} aria-hidden="true" />} onClick={() => onMove(chosen, 'pending', stopSelecting)}>
                Sacar del álbum
              </Button>
            ) : (
              <Button type="primary" loading={busy} disabled={chosen.length === 0} icon={<Upload size={16} aria-hidden="true" />} onClick={() => onMove(chosen, 'published', stopSelecting)}>
                {tab === 'review' ? 'Al álbum' : 'Rescatar'}
              </Button>
            )}
            {tab === 'discarded' ? (
              <Button danger disabled={chosen.length === 0} icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => onDelete(chosen, stopSelecting)}>
                Borrar
              </Button>
            ) : (
              <Button danger disabled={chosen.length === 0} icon={<X size={16} aria-hidden="true" />} onClick={() => onMove(chosen, 'discarded', stopSelecting)}>
                Descartar
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * La invitación a revisar deslizando: un mazo con las primeras fotos y qué hace cada lado. En
 * «Descartadas» es la segunda vuelta, con el borrado para siempre al lado.
 */
function SwipeInvite({
  eventId,
  tab,
  photos,
  busy,
  onSwipe,
  onAll,
}: {
  readonly eventId: string;
  readonly tab: Tab;
  readonly photos: readonly GuestPhoto[];
  readonly busy: boolean;
  readonly onSwipe: () => void;
  readonly onAll: () => void;
}) {
  const review = tab === 'review';
  return (
    <div className={`photo-invite${review ? '' : ' photo-invite--discarded'}`}>
      <div className="photo-invite__stack" aria-hidden="true">
        {photos.slice(0, 3).map((photo, index) => (
          <span key={photo.id} style={{ '--i': index } as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
            <img src={photoUrl(eventId, photo.id, 'thumb')} alt="" />
          </span>
        ))}
      </div>
      <div className="photo-invite__copy">
        <p className="photo-invite__title">
          {review
            ? `${pluralize(photos.length, 'foto espera', 'fotos esperan')} tu revisión`
            : `${pluralize(photos.length, 'foto descartada', 'fotos descartadas')}`}
        </p>
        <p className="photo-invite__legend">
          {review ? (
            <>
              <span className="is-left">
                <X size={13} strokeWidth={3} aria-hidden="true" /> descartar
              </span>
              <span className="is-right">
                al álbum <Heart size={12} strokeWidth={3} aria-hidden="true" />
              </span>
            </>
          ) : (
            'Dales otro vistazo antes de borrarlas para siempre.'
          )}
        </p>
      </div>
      <div className="photo-invite__actions">
        <Button type="primary" size="large" icon={review ? <Heart size={17} aria-hidden="true" /> : <RotateCcw size={17} aria-hidden="true" />} onClick={onSwipe}>
          {review ? 'Revisar deslizando' : 'Revisar otra vez'}
        </Button>
        <Button
          type="text"
          danger={!review}
          loading={review && busy}
          icon={review ? <CheckCheck size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
          onClick={onAll}
        >
          {review ? 'Agregar todas al álbum' : 'Borrar todas para siempre'}
        </Button>
      </div>
    </div>
  );
}

function PhotoViewer({
  eventId,
  photo,
  canEdit,
  busy,
  container,
  onClose,
  onMove,
  onDelete,
}: {
  readonly eventId: string;
  readonly photo: GuestPhoto | null;
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly container: () => HTMLElement;
  readonly onClose: () => void;
  readonly onMove: (photo: GuestPhoto, pile: GuestPhotoPile) => void;
  readonly onDelete: (photo: GuestPhoto) => void;
}) {
  const pile = photo ? photoPile(photo) : 'pending';
  return (
    <Modal
      open={photo !== null}
      onCancel={onClose}
      footer={null}
      width={880}
      centered
      destroyOnHidden
      getContainer={container}
      title={photo?.uploaderName ? `Foto de ${photo.uploaderName}` : 'Foto'}
    >
      {photo && (
        <div className="photo-viewer">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto privada servida por el panel */}
          <img src={photoUrl(eventId, photo.id, 'full')} alt="" />
          {photo.guestMessage && (
            <p className="photo-viewer__message">
              <span>Su mensaje, que sale en el álbum con sus fotos</span>“{photo.guestMessage}”
            </p>
          )}
          <div className="photo-viewer__bar">
            <span className="photo-viewer__info">
              Llegó el {formatDate(photo.createdAt)} · {pile === 'published' ? 'en el álbum' : pile === 'discarded' ? 'descartada' : 'por revisar'}
            </span>
            <div className="photo-viewer__actions">
              <Button href={`${photoUrl(eventId, photo.id, 'full')}?descargar=1`} icon={<Download size={16} aria-hidden="true" />}>
                Descargar
              </Button>
              {canEdit && pile === 'published' && (
                <Button loading={busy} icon={<EyeOff size={16} aria-hidden="true" />} onClick={() => onMove(photo, 'pending')}>
                  Sacar del álbum
                </Button>
              )}
              {canEdit && pile !== 'published' && (
                <Button type="primary" loading={busy} icon={<Upload size={16} aria-hidden="true" />} onClick={() => onMove(photo, 'published')}>
                  {pile === 'discarded' ? 'Rescatar al álbum' : 'Agregar al álbum'}
                </Button>
              )}
              {canEdit && pile === 'discarded' && (
                <Button loading={busy} icon={<Undo2 size={16} aria-hidden="true" />} onClick={() => onMove(photo, 'pending')}>
                  Regresar a «Por revisar»
                </Button>
              )}
              {canEdit &&
                (pile === 'discarded' ? (
                  <Button danger icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => onDelete(photo)}>
                    Borrar para siempre
                  </Button>
                ) : (
                  <Button danger icon={<X size={16} aria-hidden="true" />} onClick={() => onMove(photo, 'discarded')}>
                    Descartar
                  </Button>
                ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
