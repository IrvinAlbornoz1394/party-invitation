/**
 * Un ZIP que se va escribiendo mientras se envía, sin compresión («stored»).
 *
 * Para fotos JPEG es lo correcto y no un atajo: ya vienen comprimidas, así que comprimirlas otra
 * vez cuesta CPU y no ahorra casi nada. Cada archivo se escribe entero —cabecera, datos— en cuanto
 * llega, y el índice central va al final; en memoria solo queda ese índice, no las fotos.
 *
 * Sin ZIP64: el total debe quedar por debajo de 4 GB y de 65 535 archivos. Un álbum de evento
 * queda muy lejos de los dos (ver `MAX_EVENT_PHOTOS`); si se pasara, el flujo falla en lugar de
 * entregar un ZIP roto.
 */
export interface ZipEntry {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly date: Date;
}

const LIMIT = 0xffffffff;

export function zipStream(entries: AsyncIterable<ZipEntry>): ReadableStream<Uint8Array> {
  const iterator = entries[Symbol.asyncIterator]();
  const central: Uint8Array[] = [];
  let offset = 0;
  let count = 0;
  let finished = false;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (finished) return;

      const next = await iterator.next();

      if (!next.done) {
        const entry = next.value;
        const name = new TextEncoder().encode(entry.name);
        const crc = crc32(entry.bytes);
        const size = entry.bytes.length;
        const { time, date } = dosDateTime(entry.date);

        if (offset + 30 + name.length + size > LIMIT || count >= 0xffff) {
          controller.error(new Error('El ZIP pasa del tamaño que admite sin ZIP64.'));
          return;
        }

        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true); // versión necesaria
        local.setUint16(6, 0x0800, true); // nombres en UTF-8
        local.setUint16(8, 0, true); // sin compresión
        local.setUint16(10, time, true);
        local.setUint16(12, date, true);
        local.setUint32(14, crc, true);
        local.setUint32(18, size, true);
        local.setUint32(22, size, true);
        local.setUint16(26, name.length, true);
        local.setUint16(28, 0, true);

        const header = new DataView(new ArrayBuffer(46));
        header.setUint32(0, 0x02014b50, true);
        header.setUint16(4, 20, true);
        header.setUint16(6, 20, true);
        header.setUint16(8, 0x0800, true);
        header.setUint16(10, 0, true);
        header.setUint16(12, time, true);
        header.setUint16(14, date, true);
        header.setUint32(16, crc, true);
        header.setUint32(20, size, true);
        header.setUint32(24, size, true);
        header.setUint16(28, name.length, true);
        header.setUint32(42, offset, true);
        central.push(new Uint8Array(header.buffer), name);

        controller.enqueue(new Uint8Array(local.buffer));
        controller.enqueue(name);
        controller.enqueue(entry.bytes);
        offset += 30 + name.length + size;
        count++;
        return;
      }

      const centralSize = central.reduce((total, part) => total + part.length, 0);
      for (const part of central) controller.enqueue(part);

      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true);
      end.setUint16(8, count, true);
      end.setUint16(10, count, true);
      end.setUint32(12, centralSize, true);
      end.setUint32(16, offset, true);
      controller.enqueue(new Uint8Array(end.buffer));

      finished = true;
      controller.close();
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}

/** Fecha y hora en el formato de MS-DOS que usa el ZIP (hora local del servidor, sin zona). */
function dosDateTime(value: Date): { time: number; date: number } {
  const year = Math.max(1980, value.getFullYear());
  return {
    time: (value.getHours() << 11) | (value.getMinutes() << 5) | Math.floor(value.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((value.getMonth() + 1) << 5) | value.getDate(),
  };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index++) crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
