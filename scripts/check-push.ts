/**
 * Comprueba que los avisos push salen de verdad, con **el mismo emisor que usa la aplicación**.
 *
 *   npm run check:push -- <id-del-evento>
 *
 * Manda un aviso de prueba a todas las suscripciones de quienes llevan ese evento y dice cuántos
 * salieron. Antes, en el panel, alguien con acceso al evento tiene que haber tocado «Activar
 * avisos» en su teléfono o computadora.
 *
 * Igual que `check-email.ts`, va con `--conditions=react-server` para que `server-only` resuelva a
 * su versión vacía, y carga los módulos después del `.env` porque leen el entorno al importarse.
 */
import { config as loadDotenv } from 'dotenv';

loadDotenv({ path: ['.env.local', '.env'], quiet: true });

const [, , eventId] = process.argv;

async function main(): Promise<void> {
  const keys = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const;

  console.log('\n▸ Configuración de avisos push\n');
  for (const key of keys) console.log(`  ${key.padEnd(18)} ${process.env[key] ? 'configurada' : 'FALTA'}`);
  console.log('');

  if (keys.some((key) => !process.env[key])) {
    console.log('  Faltan claves. Genera un par con `npx web-push generate-vapid-keys` y ponlas en .env.local.\n');
    process.exitCode = 1;
    return;
  }

  if (!eventId || !/^[0-9a-f-]{36}$/i.test(eventId)) {
    console.log('  Uso: npm run check:push -- <id-del-evento>\n');
    process.exitCode = 1;
    return;
  }

  const { DrizzlePushRepository } = await import('../src/infrastructure/repositories/drizzle-push-repository');
  const { WebPushSender } = await import('../src/infrastructure/notifications/web-push-sender');

  const repository = new DrizzlePushRepository();
  const subscriptions = await repository.listForEvent(eventId);
  console.log(`  Suscripciones de quienes llevan el evento: ${subscriptions.length}`);

  const sender = new WebPushSender(repository, {
    publicKey: process.env.VAPID_PUBLIC_KEY!,
    privateKey: process.env.VAPID_PRIVATE_KEY!,
    subject: process.env.VAPID_SUBJECT!,
  });

  const sent = await sender.sendToEvent(eventId, {
    title: 'Aviso de prueba',
    body: 'Si ves esto, los avisos de confirmaciones ya llegan a este dispositivo.',
    url: `/panel/eventos/${eventId}/confirmaciones`,
    tag: `check-${eventId}`,
  });

  console.log(`  Avisos entregados: ${sent}\n`);
  process.exit(sent > 0 || subscriptions.length === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
