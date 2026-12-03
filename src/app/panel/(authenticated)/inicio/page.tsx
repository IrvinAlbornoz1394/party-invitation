import { ClientOverviewScreen } from '@/components/dashboard/client/ClientOverviewScreen';
import { redirect } from 'next/navigation';
import { listClientEvents } from '@/infrastructure/container';
import { requireClientScope } from '@/lib/auth/current-session';

/**
 * Inicio del panel de un cliente.
 *
 * `requireClientScope()` se repite aunque el layout ya lo haya llamado, y no cuesta una
 * consulta más: `cache()` de React deduplica dentro de la misma petición. Lo que compra es
 * que esta página no dependa de que alguien recuerde que su layout la protege.
 */
export default async function ClientOverviewPage() {
  const actor = await requireClientScope();
  const events = await listClientEvents.execute(actor);

  /* Con un solo evento no hay panel de cliente: su panel es el del evento. Ver `/panel`. */
  const only = events.length === 1 ? events.at(0) : undefined;
  if (only) redirect(`/panel/eventos/${only.id}`);

  return <ClientOverviewScreen events={events} />;
}
