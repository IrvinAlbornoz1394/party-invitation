import localFont from 'next/font/local';

/**
 * La didona de la portada: titulares en versales y la palabra gigante del arco.
 *
 * Es de contraste alto y remates firmes, la que aguanta a 20rem sobre una foto sin que los
 * filetes se rompan. El texto corrido usa Jost, que ya carga `app/layout.tsx` para las
 * invitaciones, y la caligrafía de los rótulos, Great Vibes, también de allí.
 */
export const homeDisplay = localFont({
  src: [
    { path: '../../app/fonts/dm-serif-display-400.woff2', weight: '400', style: 'normal' },
    { path: '../../app/fonts/dm-serif-display-400-italic.woff2', weight: '400', style: 'italic' },
  ],
  adjustFontFallback: 'Times New Roman',
  variable: '--font-home-display',
  display: 'swap',
});
