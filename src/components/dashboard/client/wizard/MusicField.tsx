'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Input, Progress, Slider } from 'antd';
import { Music2, Pause, Play, Trash2 } from 'lucide-react';
import { readFromPreview, tellPreview } from '@/components/invitation/preview-music';
import {
  AUDIO_ACCEPT,
  DEFAULT_MUSIC_VOLUME,
  MAX_AUDIO_BYTES,
  audioKeyOfUrl,
  type AudioUploadResult,
} from '@/domain/media/uploaded-audio';

/**
 * La música de fondo: subir el mp3, oírlo y elegir a qué volumen suena.
 *
 * Va en el último paso, con la invitación entera al lado: el volumen no se decide en abstracto
 * sino escuchándola.
 *
 * ## Una sola canción sonando, y sin recargar
 *
 * En el editor la vista previa no arranca la música sola (ver `preview-music.ts`). Se escucha con
 * el botón «Escuchar» de aquí, que la toca desde el propio formulario: tiene que ser así porque
 * Safari solo deja empezar un audio dentro del toque que lo pide, y un mensaje al marco no lo es.
 * Si en cambio se pulsa el botón flotante de la vista previa, este se calla; y al revés. Mover el
 * volumen se oye al momento en los dos sitios y se guarda **sin recargar** la vista previa
 * (`onQuietEdit`).
 *
 * Los dos valores viajan en campos ocultos (`musicUrl`, `musicVolume`) como el resto del
 * formulario. El volumen vacío es «el de siempre» y no se guarda como número: ver `musicVolume`
 * en `event-content-draft.ts`.
 *
 * Pegar un enlace sigue valiendo para los eventos que ya lo tenían, pero queda como segunda
 * opción: la gente pega enlaces de YouTube o Spotify, que no suenan.
 */

/** Sube una canción y contesta su URL `/media/...`. `onProgress` va de 0 a 100. */
export type UploadMusic = (file: File, onProgress: (percent: number) => void) => Promise<AudioUploadResult>;

export function MusicField({
  initialUrl,
  initialVolume,
  error,
  upload,
  onEdit,
  onQuietEdit,
}: {
  readonly initialUrl: string | null;
  readonly initialVolume: number | null;
  readonly error?: string;
  readonly upload: UploadMusic;
  readonly onEdit: () => void;
  /** Guarda sin recargar la vista previa. Para el volumen. */
  readonly onQuietEdit: () => void;
}) {
  const [url, setUrl] = useState(initialUrl ?? '');
  const [volume, setVolume] = useState<number | null>(initialVolume);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pasting, setPasting] = useState(() => (initialUrl ?? '') !== '' && audioKeyOfUrl(initialUrl ?? '') === null);
  const [playing, setPlaying] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const heard = volume ?? DEFAULT_MUSIC_VOLUME;
  const uploaded = audioKeyOfUrl(url) !== null;
  /* El volumen vigente, para el efecto de los mensajes sin volver a suscribirse en cada cambio. */
  const heardRef = useRef(heard);
  heardRef.current = heard;

  /* La canción del formulario: sin controles a la vista, solo el botón «Escuchar». */
  useEffect(() => {
    if (url === '') return;

    const audio = new Audio(url);
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = heardRef.current / 100;
    audioRef.current = audio;

    const sync = () => setPlaying(!audio.paused);
    audio.addEventListener('play', sync);
    audio.addEventListener('pause', sync);

    return () => {
      audio.pause();
      audio.removeEventListener('play', sync);
      audio.removeEventListener('pause', sync);
      audio.src = '';
      audioRef.current = null;
      setPlaying(false);
    };
  }, [url]);

  /* La vista previa: al montarse —también tras cada recarga— recibe el volumen elegido; si empieza
     a sonar por su cuenta, el formulario se calla. */
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const message = readFromPreview(event);
      if (!message) return;
      if (message.kind === 'ready') tellPreview({ volume: heardRef.current / 100 });
      if (message.kind === 'state' && message.playing) audioRef.current?.pause();
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  function setHeard(next: number | null) {
    setVolume(next);
    const level = (next ?? DEFAULT_MUSIC_VOLUME) / 100;
    if (audioRef.current) audioRef.current.volume = level;
    tellPreview({ volume: level });
    onQuietEdit();
  }

  function listen() {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audio.paused) {
      audio.pause();
      return;
    }

    tellPreview({ play: false });
    audio.play().catch(() => setProblem('No se pudo reproducir la canción. Revisa que el enlace sea a un archivo mp3.'));
  }

  function change(next: string) {
    setUrl(next);
    onEdit();
  }

  async function send(file: File) {
    setProblem(null);

    if (file.size > MAX_AUDIO_BYTES) {
      setProblem('La canción pesa más de 20 MB. Prueba con otra versión del mp3 (128 o 192 kbps).');
      return;
    }

    setProgress(0);

    try {
      const result = await upload(file, setProgress);

      if (result.status === 'success') {
        setPasting(false);
        change(result.url);
      } else {
        setProblem(result.message);
      }
    } catch {
      setProblem('No se pudo subir la canción. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setProgress(null);
    }
  }

  const note = problem ?? error;

  return (
    <div className="dash-form__field music-field">
      <input type="hidden" name="musicUrl" value={url} />
      <input type="hidden" name="musicVolume" value={volume === null ? '' : String(volume)} />

      <span className="dash-form__label">Música de fondo</span>

      <div className="image-upload__actions">
        {url !== '' && (
          <Button
            type={playing ? 'default' : 'primary'}
            icon={
              playing ? (
                <Pause size={15} strokeWidth={1.9} aria-hidden="true" />
              ) : (
                <Play size={15} strokeWidth={1.9} aria-hidden="true" />
              )
            }
            onClick={listen}
          >
            {playing ? 'Pausar' : 'Escuchar'}
          </Button>
        )}

        <Button
          icon={<Music2 size={15} strokeWidth={1.9} aria-hidden="true" />}
          loading={progress !== null}
          onClick={() => fileRef.current?.click()}
        >
          {url === '' ? 'Subir canción (mp3)' : 'Cambiar canción'}
        </Button>

        {url !== '' && (
          <Button
            type="text"
            icon={<Trash2 size={15} strokeWidth={1.9} aria-hidden="true" />}
            onClick={() => {
              setProblem(null);
              change('');
            }}
          >
            Quitar
          </Button>
        )}

        {!pasting && !uploaded && (
          <Button type="link" onClick={() => setPasting(true)}>
            Tengo un enlace directo al mp3
          </Button>
        )}
      </div>

      {progress !== null && <Progress percent={progress} size="small" status="active" />}

      {pasting && !uploaded && (
        <Input
          className="image-upload__link"
          value={url}
          placeholder="https://…/cancion.mp3"
          aria-label="Enlace directo al archivo mp3"
          onChange={(event) => change(event.target.value.trim())}
        />
      )}

      {/* Sin `name`: el archivo no viaja con el formulario, se sube por su cuenta. */}
      <input
        ref={fileRef}
        type="file"
        accept={AUDIO_ACCEPT}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void send(file);
        }}
      />

      <p className={note ? 'dash-form__error' : 'dash-form__help'} role={problem ? 'alert' : undefined}>
        {note ??
          'Un archivo mp3 de hasta 20 MB. Suena en bucle desde que se abre la invitación. Los enlaces de YouTube, Spotify o Drive no sirven.'}
      </p>

      {url !== '' && (
        <div className="music-field__volume">
          <span className="dash-form__label">
            Volumen: {heard}%{volume === null ? ' (el de siempre)' : ''}
          </span>
          <div className="block-setting">
            <Slider
              className="block-setting__slider"
              min={5}
              max={100}
              step={5}
              value={heard}
              tooltip={{ formatter: (value) => `${value}%` }}
              aria-label="Volumen de la música"
              onChange={(value) => setHeard(value)}
            />
            {volume !== null && (
              <Button
                size="small"
                type="link"
                onClick={() => setHeard(null)}
              >
                Volver al de siempre
              </Button>
            )}
          </div>
          <p className="dash-form__help">
            Dale a «Escuchar» y muévelo: así sonará en la invitación. Un volumen bajo acompaña sin tapar
            a quien la está leyendo.
          </p>
        </div>
      )}
    </div>
  );
}
