'use client';

import { Button, Modal } from 'antd';
import { BellRing, Share, Smartphone, SquarePlus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { isAndroid, usePush } from './usePush';

/**
 * La bienvenida de los avisos al entrar al panel.
 *
 * - Android y computadora: primero «Activa los avisos» y, en cuanto los acepta, «Instala tu panel».
 * - iPhone: primero «Agrégalo a tu pantalla de inicio» —sin eso iOS no tiene avisos—, y al abrirlo
 *   desde el ícono, «Activa los avisos».
 *
 * Si la cierra sin aceptar no vuelve en cada visita: cada paso descansa una semana. Siempre quedan
 * los controles en Ajustes (`PushSettingsCard`).
 */

type Step = 'notify' | 'install' | 'ios-install';

const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const snoozeKey = (step: Step) => `mievento.push.snoozed.${step}`;

function snoozed(step: Step): boolean {
  try {
    const at = Number(localStorage.getItem(snoozeKey(step)) ?? 0);
    return Date.now() - at < SNOOZE_MS;
  } catch {
    return false;
  }
}

function snooze(step: Step): void {
  try {
    localStorage.setItem(snoozeKey(step), String(Date.now()));
  } catch {
    /* Sin almacenamiento: volverá a salir, nada más. */
  }
}

export function PushOnboarding({ vapidKey }: { readonly vapidKey: string | null }) {
  const push = usePush(vapidKey);
  const [step, setStep] = useState<Step | null>(null);

  useEffect(() => {
    if (!push.ready || !vapidKey) return;
    const next = (): Step | null => {
      if (push.ios && !push.standalone) return snoozed('ios-install') ? null : 'ios-install';
      /* Por la suscripción y no solo por el permiso: con el permiso ya dado pero sin suscripción
         (cerró sesión, o el navegador la borró) también hay que volver a activarlos. */
      if (push.supported && push.permission !== 'denied' && !push.subscribed) {
        return snoozed('notify') ? null : 'notify';
      }
      if (push.subscribed && !push.standalone && !push.ios && (push.canPromptInstall || isAndroid())) {
        return snoozed('install') ? null : 'install';
      }
      return null;
    };
    setStep(next());
  }, [push.ready, push.ios, push.standalone, push.supported, push.permission, push.subscribed, push.canPromptInstall, vapidKey]);

  if (!step) return null;

  const later = () => {
    snooze(step);
    setStep(null);
  };

  if (step === 'notify') {
    return (
      <Sheet
        icon={<BellRing size={26} strokeWidth={1.7} />}
        title="Entérate de cada confirmación"
        onClose={later}
        footer={
          <>
            <Button onClick={later}>Ahora no</Button>
            <Button
              type="primary"
              loading={push.busy}
              onClick={async () => {
                /* Si no acepta, no se insiste: el navegador ya recuerda su respuesta. */
                if (!(await push.enable())) snooze('notify');
              }}
            >
              Activar avisos
            </Button>
          </>
        }
      >
        <p>
          Te avisamos en este teléfono cada vez que una familia confirme o avise que no va, y cada
          semana te mandamos cómo va la cuenta.
        </p>
      </Sheet>
    );
  }

  if (step === 'install') {
    return (
      <Sheet
        icon={<Smartphone size={26} strokeWidth={1.7} />}
        title="Avisos activados. Ahora ten tu panel a un toque"
        onClose={later}
        footer={
          push.canPromptInstall ? (
            <>
              <Button onClick={later}>Ahora no</Button>
              <Button
                type="primary"
                onClick={async () => {
                  if (!(await push.install())) snooze('install');
                  setStep(null);
                }}
              >
                Instalar
              </Button>
            </>
          ) : (
            <Button type="primary" onClick={later}>
              Entendido
            </Button>
          )
        }
      >
        <p>Instálalo en tu teléfono y entra directo desde su ícono, sin buscar la página.</p>
        {!push.canPromptInstall && (
          <ol className="push-steps">
            <li>Abre el menú del navegador (los tres puntos ⋮).</li>
            <li>Toca «Instalar aplicación» o «Agregar a pantalla de inicio».</li>
          </ol>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet
      icon={<SquarePlus size={26} strokeWidth={1.7} />}
      title="Agrega tu panel a la pantalla de inicio"
      onClose={later}
      footer={
        <Button type="primary" onClick={later}>
          Entendido
        </Button>
      }
    >
      <p>
        En iPhone, los avisos de cada confirmación solo llegan con el panel en tu pantalla de inicio.
        Es un minuto:
      </p>
      <ol className="push-steps">
        <li>
          En Safari, toca Compartir <Share size={15} strokeWidth={2} aria-label="(el cuadro con la flecha hacia arriba)" />.
        </li>
        <li>Elige «Agregar a inicio».</li>
        <li>Abre MiEvento desde su ícono y activa los avisos.</li>
      </ol>
    </Sheet>
  );
}

function Sheet({
  icon,
  title,
  onClose,
  footer,
  children,
}: {
  readonly icon: ReactNode;
  readonly title: string;
  readonly onClose: () => void;
  readonly footer: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <Modal open centered width={420} onCancel={onClose} footer={<div className="push-sheet__footer">{footer}</div>} title={null}>
      <div className="push-sheet">
        <span className="push-sheet__icon" aria-hidden="true">
          {icon}
        </span>
        <h2 className="push-sheet__title">{title}</h2>
        <div className="push-sheet__body">{children}</div>
      </div>
    </Modal>
  );
}
