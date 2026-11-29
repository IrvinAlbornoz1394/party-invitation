'use client';

import type { PlanCatalog, PlanSummary } from '@/domain/catalog/catalog-repository';
import { formatMoney, pluralize } from '../format';
import { CodeCell } from '../primitives/Cell';
import { EmptyState } from '../primitives/EmptyState';
import { PageHeader } from '../primitives/PageHeader';
import { SectionCard } from '../primitives/SectionCard';
import { StatusPill } from '../primitives/StatusPill';
import { activeStatus } from '../primitives/status-display';
import { PlanMatrix } from './PlanMatrix';

/**
 * Los planes y qué incluye cada uno.
 *
 * El plan se vende **por evento**, no por cliente: un mismo cliente puede tener una boda
 * Premium y unos XV Esencial. Se dice en la pantalla porque es la confusión más fácil de
 * cometer al mirar una lista de planes junto a una de clientes.
 *
 * ## Por qué una rejilla y no una tabla por plan
 *
 * La pregunta que se trae aquí es comparativa —«¿qué me da Premium que no me dé Esencial?»—
 * y una tabla por plan obliga a recordar la columna anterior mientras se lee la siguiente.
 * Con las funcionalidades en filas y los planes en columnas, la diferencia se ve recorriendo
 * una línea.
 *
 * La rejilla vive en `PlanMatrix`: la usa también la ayuda del alta de eventos.
 */
export function PlansScreen({ catalog }: { readonly catalog: PlanCatalog }) {
  const { plans, features } = catalog;

  if (plans.length === 0) {
    return (
      <>
        <PageHeader title="Planes" description="Qué incluye cada plan de la plataforma." />
        <SectionCard>
          <EmptyState
            title="No hay planes registrados"
            description="Los planes se cargan con el seed o se dan de alta con el rol dueño de la base de datos."
          />
        </SectionCard>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Planes"
        description="El plan se contrata por evento, no por cliente: la misma familia puede tener una boda Premium y unos XV Esencial al mismo tiempo."
      />

      <div className="dash-grid dash-grid--wide">
        {plans.map((plan) => (
          <PlanCard key={plan.key} plan={plan} />
        ))}
      </div>

      <SectionCard
        title="Qué incluye cada plan"
        subtitle={pluralize(features.length, 'funcionalidad', 'funcionalidades')}
        flush
      >
        {features.length === 0 ? (
          <EmptyState
            title="No hay funcionalidades registradas"
            description="Sin funcionalidades no hay nada que asignar a los planes."
          />
        ) : (
          <PlanMatrix plans={plans} features={features} />
        )}
      </SectionCard>
    </>
  );
}

function PlanCard({ plan }: { readonly plan: PlanSummary }) {
  const included = plan.features.filter((feature) => feature.isIncluded).length;

  return (
    <article className="dash-card dash-plan">
      <div className="dash-plan__head">
        <div>
          <h2 className="dash-card__title">{plan.name}</h2>
          <CodeCell>{plan.key}</CodeCell>
        </div>
        <StatusPill appearance={activeStatus(plan.isActive)} />
      </div>

      <p className="dash-plan__price">
        {formatMoney(plan.priceCents, plan.currency)}
        <span className="dash-plan__period">
          {plan.durationMonths === 12
            ? '/ año'
            : `/ ${pluralize(plan.durationMonths, 'mes', 'meses')}`}
        </span>
      </p>

      {plan.description && <p className="dash-card__subtitle">{plan.description}</p>}

      <p className="dash-plan__meta">
        {pluralize(included, 'funcionalidad incluida', 'funcionalidades incluidas')} · rango{' '}
        {plan.rank}
      </p>
    </article>
  );
}
