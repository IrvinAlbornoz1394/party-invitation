import Image from 'next/image';
import Link from 'next/link';

/**
 * La marca en la barra lateral: el logotipo de MiEvento y, si lo hay, el distintivo del panel.
 *
 * Es el mismo logotipo de la landing, en su versión para fondo oscuro (`logo-dark.png`: el oro
 * igual y el vino en crema), porque la barra lateral siempre es oscura y el vino ahí no se lee.
 *
 * El distintivo responde «¿en cuál de los dos paneles estoy?», y va aquí porque la esquina
 * superior izquierda es lo primero que se mira al llegar. En `/admin` dice «Plataforma»; en el
 * panel de un cliente no hay distintivo, porque para él solo existe un panel y etiquetarlo
 * sería nombrar una distinción que no conoce.
 *
 * Es un enlace al inicio del panel, no un `div`. Que el logotipo lleve a casa es una
 * convención tan asentada que la gente lo intenta aunque no parezca pulsable; cumplirla sale
 * gratis.
 */
export function SidebarBrand({ href, badge }: { readonly href: string; readonly badge?: string }) {
  return (
    <Link className="dash__brand" href={href} aria-label="MiEvento, ir al inicio">
      <Image
        src="/brand/logo-dark.png"
        alt=""
        width={2022}
        height={487}
        priority
        sizes="180px"
        className="dash__brand-logo"
      />
      {badge && <span className="dash__brand-badge">{badge}</span>}
    </Link>
  );
}
