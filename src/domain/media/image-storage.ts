/**
 * Dónde viven los archivos de las fotos subidas.
 *
 * Es un puerto y no una clase porque la respuesta cambia con el despliegue: en desarrollo, una
 * carpeta del disco; en producción, un bucket. El resto del sistema solo conoce la clave
 * (`events/<evento>/<foto>.jpg`) y la ruta pública que la sirve (ver `uploaded-image.ts`), así que
 * cambiar de uno a otro es escribir una implementación nueva y conectarla en el contenedor.
 */
export interface StoredImage {
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

export interface ImageStorage {
  /** Guarda el archivo. Las claves son únicas: nunca se sobrescribe una foto. */
  save(key: string, image: StoredImage): Promise<void>;
  /** El archivo de una clave, o `null` si no existe. */
  read(key: string): Promise<StoredImage | null>;

  /*
   * Lo que necesita la música, que no cabe por el servidor (ver `uploaded-audio.ts`). Opcional:
   * un almacenamiento que no sabe firmar —el disco, en desarrollo— no lo implementa, y entonces
   * la canción pasa por la acción del servidor como una foto.
   */

  /** Una URL a la que el navegador sube el archivo con `PUT`, válida un rato. */
  signUpload?(key: string, contentType: string): Promise<string>;
  /** Una URL de lectura directa, válida `seconds`. */
  signRead?(key: string, seconds: number): Promise<string>;
  /** Los primeros `length` bytes, para comprobar qué se subió. `null` si no existe. */
  readHead?(key: string, length: number): Promise<Uint8Array | null>;
  /** Borra un archivo. No falla si no existe. */
  remove?(key: string): Promise<void>;
}
