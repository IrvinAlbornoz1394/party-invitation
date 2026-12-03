/**
 * Redibuja una foto en JPEG con su lado largo a `maxSide` como mucho.
 *
 * `createImageBitmap` con `imageOrientation: 'from-image'` respeta el giro EXIF —sin él, las fotos
 * verticales de muchos teléfonos salen acostadas— y decodifica fuera del hilo principal. Donde no
 * existe o no entiende el formato, se cae a un `<img>`, que en Safari también abre lo que el
 * teléfono entrega al elegir fotos.
 *
 * Redibujarla además le quita los metadatos: la ubicación GPS de la foto no viaja al servidor.
 */
export async function shrinkImage(file: Blob, maxSide: number, quality: number): Promise<Blob> {
  const source = await decode(file);

  try {
    const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    if (!context) throw new Error('Sin lienzo');

    /* Fondo blanco: un PNG con transparencia saldría con fondo negro en JPEG. */
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(source.image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('No se pudo convertir');

    return blob;
  } finally {
    source.release();
  }
}

interface Decoded {
  readonly image: CanvasImageSource;
  readonly width: number;
  readonly height: number;
  readonly release: () => void;
}

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

      return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      /* Se intenta con `<img>`. */
    }
  }

  const url = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = 'async';
  image.src = url;

  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }

  return {
    image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    release: () => URL.revokeObjectURL(url),
  };
}
