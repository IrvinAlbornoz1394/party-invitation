'use client';

import { Check, Minus } from 'lucide-react';
import type { FeatureSummary, PlanSummary } from '@/domain/catalog/catalog-repository';

/**
 * La rejilla de «qué incluye cada plan»: funcionalidades en filas, planes en columnas.
 *
 * La pregunta es comparativa —«¿qué me da Premium que no me dé Esencial?»— y así la diferencia
 * se ve recorriendo una línea. La usan la pantalla de Planes y la ayuda del alta de eventos.
 *
 * Las marcas nunca son solo un icono de color: cada celda lleva su texto para lector de
 * pantalla, y el límite —«hasta 200»— se escribe cuando existe. Un tic verde y un tic verde
 * con un número al lado se distinguen; dos tics verdes de distinto tono, no.
 */
export function PlanMatrix({
  plans,
  features,
}: {
  readonly plans: readonly PlanSummary[];
  readonly features: readonly FeatureSummary[];
}) {
  // Las funcionalidades se agrupan por categoría, que es el agrupador que la propia tabla
  // `features` define para la interfaz.
  const categories = [...new Set(features.map((feature) => feature.category))];

  return (
    /*
     * El desbordamiento lo gestiona este contenedor y no la página. Con cinco planes
     * la rejilla no cabe en un teléfono, y sin este envoltorio sería el `body` el
     * que se desplazaría en horizontal — el fallo que hace que toda la interfaz se
     * mueva al arrastrar, no solo la tabla.
     */
    <div className="dash-matrix__scroll">
      <table className="dash-matrix">
        <caption className="dash-sr-only">
          Funcionalidades incluidas en cada plan, agrupadas por categoría
        </caption>
        <thead>
          <tr>
            <th scope="col">Funcionalidad</th>
            {plans.map((plan) => (
              <th scope="col" key={plan.key}>
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        {categories.map((category) => (
          <tbody key={category}>
            <tr className="dash-matrix__group">
              {/* `colSpan` sobre todas las columnas: es un rótulo de sección dentro
                  de la tabla, no una fila de datos. */}
              <th scope="colgroup" colSpan={plans.length + 1}>
                {categoryLabel(category)}
              </th>
            </tr>
            {features
              .filter((feature) => feature.category === category)
              .map((feature) => (
                <tr key={feature.key}>
                  <th scope="row">
                    <span className="dash-cell__primary">{feature.name}</span>
                    {feature.description && (
                      <span className="dash-cell__secondary">{feature.description}</span>
                    )}
                  </th>
                  {plans.map((plan) => {
                    const link = plan.features.find(
                      (candidate) => candidate.featureKey === feature.key,
                    );
                    const included = link?.isIncluded ?? false;

                    return (
                      <td key={plan.key}>
                        {included ? (
                          <span className="dash-matrix__yes">
                            <Check size={15} strokeWidth={2.5} aria-hidden="true" />
                            {link?.limitValue !== null && link?.limitValue !== undefined && (
                              <span className="dash-matrix__limit">
                                hasta {link.limitValue}
                              </span>
                            )}
                            <span className="dash-sr-only">
                              {feature.name} incluido en {plan.name}
                              {link?.limitValue !== null && link?.limitValue !== undefined
                                ? `, hasta ${link.limitValue}`
                                : ''}
                            </span>
                          </span>
                        ) : (
                          <span className="dash-matrix__no">
                            <Minus size={15} strokeWidth={2.5} aria-hidden="true" />
                            <span className="dash-sr-only">
                              {feature.name} no incluido en {plan.name}
                            </span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

/**
 * Las categorías vienen de la base de datos como claves en minúscula. Se traducen aquí y no
 * en la consulta porque son una etiqueta de interfaz, no un dato: si mañana el panel fuera
 * bilingüe, este es el único sitio que cambiaría.
 */
const CATEGORY_LABEL: Record<string, string> = {
  invitacion: 'Invitación',
  gestion: 'Gestión',
  automatizacion: 'Automatización',
  extras: 'Extras',
};

function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category] ?? category;
}
