'use client';

import { Modal } from 'antd';
import type { FeatureSummary, PlanSummary } from '@/domain/catalog/catalog-repository';
import { formatMoney, pluralize } from '../format';
import { PlanMatrix } from './PlanMatrix';

/**
 * «¿Qué trae cada plan?»: la ayuda del campo Plan en el alta de eventos.
 *
 * Es solo consulta, no elige nada: enseña todos los planes activos lado a lado,
 * independientemente del que esté seleccionado, para decidir cuál ofrecer. Arriba lo que se
 * compara primero —precio, vigencia y para quién es— y debajo la rejilla completa, la misma
 * de la pantalla de Planes.
 */
export function PlanGuideDialog({
  open,
  onClose,
  plans,
  features,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly plans: readonly PlanSummary[];
  readonly features: readonly FeatureSummary[];
}) {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      title="¿Qué trae cada plan?"
      footer={null}
      width={880}
      destroyOnHidden
    >
      <p className="dash-form__help" style={{ marginTop: 0 }}>
        El plan se contrata por evento. La vigencia se cuenta desde la fecha del evento.
      </p>

      <div className="plan-guide__plans">
        {plans.map((plan) => (
          <article key={plan.key} className="plan-guide__plan">
            <h3 className="plan-guide__name">{plan.name}</h3>
            <p className="plan-guide__price">
              {formatMoney(plan.priceCents, plan.currency)}
              <span className="plan-guide__period">
                {' '}
                ·{' '}
                {plan.durationMonths === 12
                  ? '1 año'
                  : pluralize(plan.durationMonths, 'mes', 'meses')}
              </span>
            </p>
            {plan.description && <p className="plan-guide__description">{plan.description}</p>}
          </article>
        ))}
      </div>

      {features.length > 0 && <PlanMatrix plans={plans} features={features} />}
    </Modal>
  );
}
