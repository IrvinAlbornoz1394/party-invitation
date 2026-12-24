'use client';

import { IS_SINGLE_PRODUCT } from '@/domain/catalog/single-product';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import clsx from 'clsx';

/* Con la ruta delante (`/#…`) para que sirvan también desde `/cotizar`; en la portada el
   navegador lo trata como un salto dentro de la misma página. */
const LINKS_LEFT = [
  ['/#plantillas', 'Plantillas'],
  ['/#como-funciona', 'Así funciona'],
  /* Producto único: la sección de planes es la del precio (`HomePlans`). */
  IS_SINGLE_PRODUCT ? ['/#precio', 'Precio'] : ['/#planes', 'Planes'],
] as const;

/**
 * La cabecera fija. Sobre la portada es transparente, con el logotipo en blanco; en cuanto la
 * portada se va, se vuelve papel con el logotipo a color. Así el logo nunca queda vino sobre
 * una foto oscura ni blanco sobre el papel.
 *
 * En las páginas sin portada de foto (`/cotizar`) va `alwaysSolid`: papel desde el principio.
 */
export function HomeHeader({ alwaysSolid = false }: { readonly alwaysSolid?: boolean } = {}) {
  const [scrolled, setScrolled] = useState(false);
  const solid = alwaysSolid || scrolled;

  useEffect(() => {
    if (alwaysSolid) return;
    const update = () => setScrolled(window.scrollY > window.innerHeight * 0.75);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [alwaysSolid]);

  return (
    <header
      className={clsx(
        'fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,color] duration-500 ease-(--h-ease)',
        solid
          ? 'bg-(--h-paper)/95 text-(--h-ink) shadow-[0_1px_0_var(--h-line)] backdrop-blur-sm'
          : 'bg-transparent text-white',
      )}
    >
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto] items-center gap-4 md:grid-cols-[1fr_auto_1fr] px-4 sm:h-20 sm:px-8">
        <nav aria-label="Principal" className="hidden items-center gap-7 text-[12px] tracking-[0.18em] uppercase md:flex">
          {LINKS_LEFT.map(([href, label]) => (
            <a key={href} href={href} className="whitespace-nowrap underline-offset-[6px] hover:underline">
              {label}
            </a>
          ))}
        </nav>

        <Link
          href="/"
          aria-label="MiEvento, inicio"
          className="col-start-1 justify-self-start md:col-start-2 md:justify-self-center"
        >
          <Image
            src="/brand/logo.png"
            alt=""
            width={2022}
            height={487}
            priority
            sizes="180px"
            className={clsx('h-7 w-auto transition-[filter] duration-500 min-[360px]:h-8 sm:h-10', !solid && 'h-mark-light')}
          />
        </Link>

        <div className="col-start-2 flex items-center md:col-start-3 justify-self-end gap-3 text-[12px] tracking-[0.1em] uppercase sm:gap-5 sm:tracking-[0.18em]">
          {/* `/acceso` y no `/panel`: decide a dónde va cada sesión (`/panel` o `/admin`). Una
              cuenta de plataforma que entra a `/panel` recibe un 404 a propósito. */}
          <Link href="/acceso" className="inline-flex min-h-10 items-center underline-offset-[6px] hover:underline">
            Entrar
          </Link>
          <Link
            href="/cotizar"
            className={clsx('h-button min-h-10 px-3.5 sm:px-5', solid ? 'h-button--wine' : 'h-button--ghost')}
          >
            {IS_SINGLE_PRODUCT ? 'Contratar' : 'Cotizar'}
          </Link>
        </div>
      </div>
    </header>
  );
}
