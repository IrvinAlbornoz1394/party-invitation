import { isAudioKey } from '@/domain/media/uploaded-audio';
import { eventMusic, readEventImage } from '@/infrastructure/container';

/**
 * Sirve las fotos subidas —`/media/events/<evento>/<foto>.jpg`— y la música (`.mp3`).
 *
 * Es la dirección que se guarda en el contenido, y por eso no apunta al almacenamiento sino aquí:
 * cambiar el disco por un bucket no cambia ninguna URL guardada. Ver
 * `domain/media/uploaded-image.ts`.
 *
 * Se cachea para siempre porque una clave nunca cambia de contenido: lleva un uuid nuevo por
 * archivo, y reemplazar una foto es subir otra con otra clave.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string[] }> },
): Promise<Response> {
  const { key } = await params;
  const joined = key.join('/');

  if (isAudioKey(joined)) return music(request, joined);

  const image = await readEventImage.execute(joined);

  if (image === null) return new Response('No encontrado', { status: 404 });

  return new Response(Buffer.from(image.bytes), {
    headers: {
      'Content-Type': image.contentType,
      /* `s-maxage` para que la CDN de Vercel la guarde: con Supabase cada lectura es una petición
         a Storage, y una foto no cambia nunca (su clave lleva un uuid). */
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    },
  });
}

/**
 * La música no se sirve desde aquí sino que se **redirige** a una URL firmada del almacenamiento:
 * un mp3 pasa del límite de respuesta de una función en Vercel (4.5 MB), y el `<audio>` pide el
 * archivo por rangos, que el almacenamiento ya sabe atender. La redirección se cachea un día; la
 * firma dura siete (`MUSIC_READ_SECONDS`), así que nunca se entrega una vencida.
 *
 * En desarrollo, sin almacenamiento que firme, se sirven los bytes con soporte de rangos: Safari no
 * reproduce un audio que no los acepte.
 */
async function music(request: Request, key: string): Promise<Response> {
  const found = await eventMusic.read(key);

  if (found === null) return new Response('No encontrado', { status: 404 });

  if (found.kind === 'redirect') {
    return new Response(null, {
      status: 302,
      headers: { Location: found.url, 'Cache-Control': 'public, max-age=86400, s-maxage=86400' },
    });
  }

  const total = found.bytes.byteLength;
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  const headers = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes' };

  if (!range) {
    return new Response(Buffer.from(found.bytes), { headers: { ...headers, 'Content-Length': String(total) } });
  }

  const start = range[1] ? Number(range[1]) : Math.max(total - Number(range[2]), 0);
  const end = range[1] && range[2] ? Math.min(Number(range[2]), total - 1) : total - 1;

  if (start >= total || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
  }

  return new Response(Buffer.from(found.bytes.subarray(start, end + 1)), {
    status: 206,
    headers: {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(end - start + 1),
    },
  });
}
