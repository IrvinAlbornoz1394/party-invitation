'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Input, Progress, Slider } from 'antd';
import { Music2, Trash2 } from 'lucide-react';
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
 * sino escuchándola. El reproductor de aquí suena **al volumen elegido**, el mismo que tendrá la
 * invitación, así que mover la barra se oye al momento.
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
}: {
  readonly initialUrl: string | null;
  readonly initialVolume: number | null;
  readonly error?: string;
  readonly upload: UploadMusic;
  readonly onEdit: () => void;
}) {
  const [url, setUrl] = useState(initialUrl ?? '');
  const [volume, setVolume] = useState<number | null>(initialVolume);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pasting, setPasting] = useState(() => (initialUrl ?? '') !== '' && audioKeyOfUrl(initialUrl ?? '') === null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const heard = volume ?? DEFAULT_MUSIC_VOLUME;
  const uploaded = audioKeyOfUrl(url) !== null;

  /* El reproductor suena al volumen de la invitación. */
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = heard / 100;
  }, [heard, url]);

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

      {url !== '' && (
        // Se oye aquí lo que se oirá en la invitación, al volumen elegido.
        <audio ref={audioRef} className="music-field__player" src={url} controls preload="metadata" />
      )}

      <div className="image-upload__actions">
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
              onChange={(value) => {
                setVolume(value);
                onEdit();
              }}
            />
            {volume !== null && (
              <Button
                size="small"
                type="link"
                onClick={() => {
                  setVolume(null);
                  onEdit();
                }}
              >
                Volver al de siempre
              </Button>
            )}
          </div>
          <p className="dash-form__help">
            Dale play arriba y muévelo: así sonará en la invitación. Un volumen bajo acompaña sin tapar
            a quien la está leyendo en voz alta.
          </p>
        </div>
      )}
    </div>
  );
}
