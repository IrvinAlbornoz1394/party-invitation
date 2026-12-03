/**
 * La cookie que reconoce al teléfono en la página de fotos: un uuid aleatorio, sin nada de quien
 * lo usa. Es lo que cuenta el tope de fotos por teléfono (`PHOTOS_PER_DEVICE`).
 *
 * `httpOnly`: la página no necesita leerla, y así un script no puede cambiarla para empezar de cero.
 */
export const PHOTO_DEVICE_COOKIE = 'mev_photo_device';

export const PHOTO_DEVICE_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 60 * 60 * 24 * 365,
} as const;
