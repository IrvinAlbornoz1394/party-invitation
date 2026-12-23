/**
 * El producto único: mientras esté puesto, se vende **una sola invitación** —la que equivale a
 * este plan— y no se enseñan ni se eligen planes en ningún lado.
 *
 * Es temporal y a propósito superficial. Los tres planes siguen en el catálogo, cada evento
 * conserva su `plan_key` y todo lo que el plan habilita (`plan_features`) se comprueba igual que
 * antes: aquí solo se decide qué se **muestra** y con qué plan **nace** un evento.
 *
 * - La página pública cuenta un solo producto, con todo lo que este plan incluye, y no lo llama
 *   plan («invitación premium», no «Plan Premium»).
 * - El alta de un evento no pregunta el plan: nace con este.
 * - El panel del cliente no enseña el plan.
 *
 * Para volver a vender los tres planes: `null`.
 */
export const SINGLE_PRODUCT_PLAN_KEY: string | null = 'premium';

/** Si se vende como producto único. */
export const IS_SINGLE_PRODUCT = SINGLE_PRODUCT_PLAN_KEY !== null;
