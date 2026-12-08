'use client';

import { Button } from 'antd';
import { SectionCard } from '../primitives/SectionCard';
import { usePush } from './usePush';

/**
 * Los avisos en este teléfono, siempre a la mano: activarlos si los dejó para después, apagarlos,
 * o saber por qué no se puede.
 */
export function PushSettingsCard({ vapidKey }: { readonly vapidKey: string | null }) {
  const push = usePush(vapidKey);

  if (!vapidKey || !push.ready) return null;

  let status: string;
  let action: React.ReactNode = null;

  if (push.ios && !push.standalone) {
    status =
      'En iPhone los avisos llegan con el panel en tu pantalla de inicio: en Safari toca Compartir y luego «Agregar a inicio». Ábrelo desde el ícono y actívalos aquí.';
  } else if (!push.supported) {
    status = 'Este navegador no puede recibir avisos. Prueba desde Chrome, Edge, Firefox o Safari.';
  } else if (push.permission === 'denied') {
    status =
      'Bloqueaste los avisos para esta página. Para recibirlos, permítelos en los ajustes del navegador (el candado junto a la dirección) y vuelve aquí.';
  } else if (push.subscribed) {
    status = 'Activados: te avisamos de cada confirmación y del resumen de cada semana.';
    action = (
      <Button loading={push.busy} onClick={() => void push.disable()}>
        Desactivar
      </Button>
    );
  } else {
    status = 'Recibe un aviso cada vez que una familia confirme o avise que no va.';
    action = (
      <Button type="primary" loading={push.busy} onClick={() => void push.enable()}>
        Activar avisos
      </Button>
    );
  }

  return (
    <SectionCard title="Avisos en este teléfono">
      <p className="dash-block__description">{status}</p>
      {action && <div style={{ marginTop: 'var(--dash-gap)' }}>{action}</div>}
      {push.canPromptInstall && !push.standalone && (
        <div style={{ marginTop: 'var(--dash-gap)' }}>
          <Button onClick={() => void push.install()}>Instalar el panel en este dispositivo</Button>
        </div>
      )}
    </SectionCard>
  );
}
