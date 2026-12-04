import QRCode from 'qrcode';

/**
 * Las imágenes del QR de las mesas, hechas en el navegador: la tarjeta lista para imprimir y el
 * código solo. Las usan el panel del anfitrión y el del administrador, que generan el mismo QR.
 */

/** Solo el código, grande y con margen: para quien quiera montarlo en su propio diseño. */
export async function plainQrCode(url: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  await QRCode.toCanvas(canvas, url, { width: 1200, margin: 2, errorCorrectionLevel: 'M' });

  return toBlob(canvas);
}

/**
 * La tarjeta para las mesas, lista para imprimir: 1240 × 1748 px (A6 a 300 ppp, proporción de
 * media carta). El nombre del festejado, el QR y una instrucción que se entiende sin explicarla.
 */
export async function printableQrCard({
  url,
  celebrantName,
  title,
  perDevice,
}: {
  readonly url: string;
  readonly celebrantName: string;
  readonly title: string;
  readonly perDevice: number;
}): Promise<Blob> {
  const width = 1240;
  const height = 1748;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Sin lienzo');

  const ink = '#2b2230';
  const soft = '#6b6170';
  const serif = 'Georgia, "Times New Roman", serif';
  const sans = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);

  context.strokeStyle = '#d9d2dc';
  context.lineWidth = 4;
  context.strokeRect(48, 48, width - 96, height - 96);

  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';

  context.fillStyle = soft;
  context.font = `500 34px ${sans}`;
  context.fillText(spaced('COMPARTE TUS FOTOS'), width / 2, 200);

  context.fillStyle = ink;
  context.font = `400 ${fitFont(context, celebrantName, serif, 104, width - 240)}px ${serif}`;
  context.fillText(celebrantName, width / 2, 320);

  context.fillStyle = soft;
  context.font = `400 ${fitFont(context, title, sans, 38, width - 240)}px ${sans}`;
  context.fillText(title, width / 2, 390);

  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, url, { width: 760, margin: 1, errorCorrectionLevel: 'M', color: { dark: ink, light: '#ffffff' } });
  context.drawImage(qr, (width - 760) / 2, 470, 760, 760);

  context.fillStyle = ink;
  context.font = `500 44px ${sans}`;
  context.fillText('Escanéalo con la cámara de tu teléfono', width / 2, 1350);

  context.fillStyle = soft;
  context.font = `400 38px ${sans}`;
  context.fillText(`y sube hasta ${perDevice} fotos de la celebración`, width / 2, 1412);

  context.font = `italic 400 42px ${serif}`;
  context.fillText('¡Gracias por compartir este día!', width / 2, 1560);

  return toBlob(canvas);
}

/** Un tamaño de letra que hace caber el texto en `maxWidth`, empezando por `start`. */
function fitFont(context: CanvasRenderingContext2D, text: string, family: string, start: number, maxWidth: number): number {
  let size = start;
  while (size > 24) {
    context.font = `400 ${size}px ${family}`;
    if (context.measureText(text).width <= maxWidth) break;
    size -= 4;
  }
  return size;
}

/** Espaciado entre letras sin `letterSpacing` (que no todos los navegadores aplican en canvas). */
function spaced(text: string): string {
  return text.split('').join(' ');
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo crear la imagen'))), 'image/png'),
  );
}
