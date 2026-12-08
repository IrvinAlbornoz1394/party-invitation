import 'server-only';
import { weeklySummaryLine, type RsvpWeeklySummary, type WeeklySummaryMailer } from '@/domain/notifications/event-alerts';
import type { EmailClient } from './email-client';

/**
 * El correo del resumen semanal. Misma maqueta que los demás avisos (`event-email.ts`): tabla de
 * 520px, sin imágenes, estilos en línea, en texto y en HTML.
 *
 * Uno por destinatario y no uno para todos: va a clientes, y cada quien no tiene por qué ver los
 * correos de los demás.
 */
export class EmailWeeklySummaryMailer implements WeeklySummaryMailer {
  constructor(private readonly client: EmailClient) {}

  async sendWeeklySummary(to: readonly string[], summary: RsvpWeeklySummary, panelUrl: string): Promise<boolean> {
    try {
      const results = await Promise.all(
        to.map((address) =>
          this.client.sendEmail({
            to: address,
            subject: `Tu semana en confirmaciones · ${summary.eventTitle}`,
            html: summaryHtml(summary, panelUrl),
            text: summaryText(summary, panelUrl),
          }),
        ),
      );
      return results.some((result) => result.outcome === 'sent');
    } catch (error) {
      console.error('[resumen semanal] no salió el correo', summary.eventId, error);
      return false;
    }
  }
}

/** Sin proveedor de correo (desarrollo): por consola. */
export class ConsoleWeeklySummaryMailer implements WeeklySummaryMailer {
  async sendWeeklySummary(to: readonly string[], summary: RsvpWeeklySummary, panelUrl: string): Promise<boolean> {
    console.info(`[resumen semanal] a ${to.length} cuenta(s): ${summary.eventTitle} — ${weeklySummaryLine(summary)} · ${panelUrl}`);
    return true;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function summaryText(summary: RsvpWeeklySummary, panelUrl: string): string {
  return [
    `Así va ${summary.eventTitle} esta semana:`,
    '',
    `· ${summary.attendees} confirmados`,
    `· ${summary.declinedFamilies} familias no asistirán`,
    `· ${summary.pendingFamilies} faltan por responder`,
    '',
    `Ver confirmaciones: ${panelUrl}`,
    '',
    'MiEvento',
  ].join('\n');
}

function summaryHtml(summary: RsvpWeeklySummary, panelUrl: string): string {
  const cell = (value: number, label: string) =>
    `<td align="center" style="padding:12px 8px;"><div style="font-size:28px;font-weight:600;color:#4a1a2c;">${value}</div><div style="font-size:12px;color:#7a6a70;text-transform:uppercase;letter-spacing:1px;">${label}</div></td>`;

  return `<!doctype html><html lang="es"><body style="margin:0;background:#f7f2ee;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;">
<tr><td style="padding:28px 28px 8px;color:#2b1a20;font-size:16px;">Así va <strong>${escapeHtml(summary.eventTitle)}</strong> esta semana:</td></tr>
<tr><td style="padding:8px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
${cell(summary.attendees, 'Confirmados')}${cell(summary.declinedFamilies, 'No asistirán')}${cell(summary.pendingFamilies, 'Faltan')}
</tr></table></td></tr>
<tr><td align="center" style="padding:16px 28px 28px;"><a href="${escapeHtml(panelUrl)}" style="display:inline-block;background:#4a1a2c;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:999px;font-size:14px;">Ver confirmaciones</a></td></tr>
</table>
<p style="color:#7a6a70;font-size:12px;margin:16px 0 0;">MiEvento</p>
</td></tr></table></body></html>`;
}
