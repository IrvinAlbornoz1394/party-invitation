import type { Metadata } from 'next';
import { ClientEventsScreen } from '@/components/dashboard/client/ClientEventsScreen';
import { redirect } from 'next/navigation';
import { listClientEvents } from '@/infrastructure/container';
import { requireClientScope } from '@/lib/auth/current-session';

export const metadata: Metadata = {
  title: 'Eventos · Panel',
  robots: { index: false, follow: false, nocache: true },
};

/** Todos los eventos del cliente. Es el destino de «Eventos» en el menú. */
export default async function ClientEventsPage() {
  const actor = await requireClientScope();
  const events = await listClientEvents.execute(actor);

  /* Con un solo evento no hay panel de cliente: su panel es el del evento. Ver `/panel`. */
  const only = events.length === 1 ? events.at(0) : undefined;
  if (only) redirect(`/panel/eventos/${only.id}`);

  return <ClientEventsScreen events={events} />;
}
