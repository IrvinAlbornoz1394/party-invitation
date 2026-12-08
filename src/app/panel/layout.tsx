import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AntdRegistry } from '@ant-design/nextjs-registry';

export const metadata: Metadata = {
  title: 'Panel · Invitaciones digitales',
  // El panel administrativo nunca debe aparecer en buscadores.
  robots: { index: false, follow: false, nocache: true },
  /* El panel se instala como app (ícono en el teléfono): es lo que permite los avisos push en
     iPhone y lo que le ahorra al cliente buscar la página cada vez. Solo el panel; la portada y
     las invitaciones no son instalables. */
  manifest: '/panel.webmanifest',
  appleWebApp: { capable: true, title: 'MiEvento', statusBarStyle: 'default' },
  icons: { apple: '/pwa/apple-touch-icon.png' },
};

/**
 * AntdRegistry extrae en el servidor los estilos que antd genera en runtime.
 * Sin él el panel entra sin estilos y se reacomoda a los pocos milisegundos.
 */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return <AntdRegistry>{children}</AntdRegistry>;
}
