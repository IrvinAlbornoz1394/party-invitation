import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import type { PublicPlan } from '@/application/catalog/browse-showcase';
import { IS_SINGLE_PRODUCT } from '@/domain/catalog/single-product';
import { PlansCarousel } from './PlansCarousel';

const ONLINE_RSVP = 'Confirmación de asistencia en línea';

interface PlanImage {
  readonly url: string;
  readonly alt: string;
}

/**
 * Los planes, como tres salones para elegir: una foto arriba de cada tarjeta y el plan mayor en
 * vino, un poco más alto, al centro de la fila.
 *
 * Cada tarjeta enseña el precio del catálogo; un plan sin precio fijado dice «A medida». Además
 * se dice lo que cambia de verdad entre planes, sacado del catálogo, con la misma lógica que la
 * tabla anterior: cómo confirman los invitados y lo que un plan trae y otro no.
 *
 * Con el producto único (`single-product.ts`) llega un solo plan y no hay nada que comparar: se
 * pinta `SingleProduct`, que lo cuenta como una invitación con todo incluido, sin llamarlo plan.
 */
export function HomePlans({
  plans,
  images,
}: {
  readonly plans: readonly PublicPlan[];
  readonly images: readonly PlanImage[];
}) {
  if (plans.length === 0) {
    return (
      <section id="planes" aria-labelledby="planes-titulo" className="px-5 py-20 text-center sm:py-28">
        <span className="h-eyebrow">Planes</span>
        <h2 id="planes-titulo" className="h-heading mt-5 mb-0">
          Elige tu plan
        </h2>
        <p className="mx-auto mt-5 mb-0 max-w-md text-(--h-muted)">
          Cuéntanos de tu evento y te mandamos los planes con su precio.
        </p>
        <Link href="/cotizar" className="h-button h-button--wine mt-8">
          Cotizar mi evento
        </Link>
      </section>
    );
  }

  const [only] = plans;
  if (IS_SINGLE_PRODUCT && only && plans.length === 1) return <SingleProduct plan={only} image={images[0]} />;

  const common = plans.reduce<readonly string[]>(
    (shared, plan) => shared.filter((feature) => plan.features.includes(feature)),
    plans[0]?.features ?? [],
  );
  const featured = plans.length - 1;
  /* En escritorio el plan mayor va al centro, como la sala destacada de la referencia; en el
     teléfono va primero, que es la tarjeta que se ve entera al llegar. */
  const desktopOrder = (index: number) =>
    plans.length !== 3 ? undefined : index === featured ? 'md:order-2' : index === 0 ? 'md:order-1' : 'md:order-3';

  const mobileOrder = [featured, ...plans.map((_, index) => index).filter((index) => index !== featured)];
  const cardProps = (index: number): Omit<PlanCardProps, 'variant'> => {
    const plan = plans[index] as PublicPlan;
    return {
      plan,
      index,
      isFeatured: index === featured,
      image: images[index % Math.max(images.length, 1)],
      common,
      orderClass: desktopOrder(index),
    };
  };

  return (
    <section id="planes" aria-labelledby="planes-titulo" className="bg-(--h-paper-2) py-20 sm:py-28 md:px-8">
      <header data-reveal className="px-5 text-center md:px-0">
        <span className="h-eyebrow">Planes</span>
        <h2 id="planes-titulo" className="h-heading mt-5 mb-0">
          Elige tu plan
        </h2>
        <p className="mx-auto mt-5 mb-0 max-w-lg text-(--h-muted)">
          {common.length > 0
            ? `Todos incluyen ${common.slice(0, 3).join(', ').toLowerCase()}. Cambia cómo confirman tus invitados y lo que organizas desde tu panel.`
            : 'Cambia cómo confirman tus invitados y lo que organizas desde tu panel.'}
        </p>
      </header>

      {/* En el teléfono, un carrusel que se desliza de lado con el plan mayor primero; en tableta y
          escritorio, la fila de tres de siempre. Son dos listas distintas porque el orden y el
          gesto cambian, no solo el ancho. */}
      <PlansCarousel labels={mobileOrder.map((index) => plans[index]?.name.replace(/^Plan\s+/i, '') ?? '')}>
        {mobileOrder.map((index) => (
          <PlanCard key={plans[index]?.key} {...cardProps(index)} variant="mobile" />
        ))}
      </PlansCarousel>

      <ul className="mx-auto mt-14 hidden max-w-6xl list-none items-end gap-5 p-0 md:grid md:grid-cols-3">
        {plans.map((plan, index) => (
          <PlanCard key={plan.key} {...cardProps(index)} variant="desktop" />
        ))}
      </ul>
    </section>
  );
}

/**
 * El producto único: una sola tarjeta en vino, con la foto a un lado y todo lo que incluye.
 *
 * No hay comparación ni nombre de plan: se dice «invitación premium» como calidad, no como nivel.
 * La lista es la del catálogo, completa, porque aquí «qué incluye» es todo el argumento.
 */
/** Lo que se lleva quien contrata, en cuatro líneas. El detalle está en `HomeIncludes`. */
const SUMMARY = [
  'Tu invitación con todas sus secciones, en la plantilla y los colores que elijas',
  'Un enlace propio para cada familia, que mandas por WhatsApp',
  'Confirmaciones en tu panel: quién va y cuántos son',
  'El álbum con las fotos que suben tus invitados',
] as const;

function SingleProduct({ plan, image }: { readonly plan: PublicPlan; readonly image: PlanImage | undefined }) {
  return (
    <section id="precio" aria-labelledby="precio-titulo" className="bg-(--h-paper-2) px-5 py-20 sm:py-28 md:px-8">
      <header data-reveal className="text-center">
        <span className="h-eyebrow">Todo incluido</span>
        <h2 id="precio-titulo" className="h-heading mt-5 mb-0">
          Una invitación premium, completa
        </h2>
        <p className="mx-auto mt-5 mb-0 max-w-lg text-(--h-muted)">
          Un solo precio por evento, sin niveles ni extras: la invitación completa y tu panel para mandarla y
          llevar la cuenta.
        </p>
      </header>

      <article
        data-reveal
        className="mx-auto mt-12 grid max-w-5xl overflow-hidden rounded-[6px] bg-(--h-wine) text-(--h-wine-ink) shadow-[0_30px_60px_-30px_rgba(74,26,44,0.55)] md:grid-cols-[5fr_6fr]"
      >
        {image && (
          <div data-curtain className="relative aspect-[16/10] w-full overflow-hidden md:aspect-auto md:min-h-full">
            <Image src={image.url} alt={image.alt} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
          </div>
        )}

        <div className="flex flex-col p-6 sm:p-9">
          <h3 className="h-display m-0 text-[2rem]">Tu invitación</h3>
          <p className="mt-1 mb-0 text-[13px] tracking-[0.18em] text-(--h-gold) uppercase">
            {planPrice(plan)}
            {plan.priceCents > 0 && ' por evento'}
          </p>

          {/* Lo que incluye ya se contó, entero, en la sección de arriba (`HomeIncludes`): aquí
              va el resumen y el camino de vuelta, no la lista otra vez. */}
          <ul className="mt-6 mb-0 grid list-none gap-2.5 border-t border-current/15 p-0 pt-6 text-[15px]">
            {SUMMARY.map((line) => (
              <li key={line} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-[0.55em] size-1.5 shrink-0 rotate-45 bg-(--h-gold)" />
                {line}
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href="/cotizar" className="h-button h-button--gold">
              Cotizar mi evento
            </Link>
            <a href="#que-incluye" className="text-[14px] underline underline-offset-[6px] hover:text-(--h-gold)">
              Ver todo lo que incluye
            </a>
          </div>
        </div>
      </article>
    </section>
  );
}

interface PlanCardProps {
  readonly plan: PublicPlan;
  readonly index: number;
  readonly isFeatured: boolean;
  readonly image: PlanImage | undefined;
  readonly common: readonly string[];
  readonly orderClass: string | undefined;
  readonly variant: 'mobile' | 'desktop';
}

/** El precio en pesos cerrados («$590 MXN»), o «A medida» si el plan aún no tiene precio. */
function planPrice(plan: PublicPlan): string {
  if (plan.priceCents <= 0) return 'A medida';
  const amount = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: plan.currency,
    maximumFractionDigits: 0,
  }).format(plan.priceCents / 100);
  return `${amount} ${plan.currency}`;
}

/** Una tarjeta de plan. La misma en las dos listas; en el teléfono sin inclinación 3D. */
function PlanCard({ plan, index, isFeatured, image, common, orderClass, variant }: PlanCardProps) {
  const online = plan.features.includes(ONLINE_RSVP);
  const extras = plan.features.filter((feature) => !common.includes(feature) && feature !== ONLINE_RSVP);

  return (
    <li
      {...(variant === 'desktop' ? { 'data-tilt': '' } : {})}
      data-reveal
      style={{ ['--reveal-delay' as string]: `${index * 0.1}s` }}
      className={clsx(
        'flex flex-col overflow-hidden rounded-[6px]',
        variant === 'desktop' ? orderClass : 'h-full',
        isFeatured
          ? 'bg-(--h-wine) text-(--h-wine-ink) shadow-[0_30px_60px_-30px_rgba(74,26,44,0.55)]'
          : 'bg-(--h-white) text-(--h-ink) shadow-[0_0_0_1px_var(--h-line)]',
      )}
    >
      {image && (
        <div
          data-curtain
          className={clsx(
            'relative w-full shrink-0 overflow-hidden',
            variant === 'mobile' ? 'aspect-[16/10]' : isFeatured ? 'aspect-[4/3.6]' : 'aspect-[4/3]',
          )}
        >
          <Image src={image.url} alt={image.alt} fill sizes="(min-width: 768px) 30vw, 82vw" className="object-cover" />
        </div>
      )}

      <div className={clsx('flex flex-1 flex-col', variant === 'mobile' ? 'p-6' : 'p-7')}>
        {isFeatured && (
          <span className="mb-3 self-start rounded-full bg-(--h-gold) px-3 py-1 text-[10px] tracking-[0.22em] text-(--h-wine) uppercase">
            El más completo
          </span>
        )}
        <h3 className="h-display m-0 text-[2rem]">{plan.name.replace(/^Plan\s+/i, '')}</h3>
        <p className={clsx('mt-1 mb-0 text-[13px] tracking-[0.18em] uppercase', isFeatured ? 'text-(--h-gold)' : 'text-(--h-gold-deep)')}>
          {planPrice(plan)}
        </p>
        {plan.description && (
          <p className={clsx('mt-4 mb-0 text-[15px]', isFeatured ? 'text-(--h-wine-ink)/85' : 'text-(--h-muted)')}>
            {plan.description}
          </p>
        )}

        <dl className="mt-6 mb-0 border-t border-current/15 pt-5 text-[15px]">
          <dt className={clsx('text-[11px] tracking-[0.2em] uppercase', isFeatured ? 'text-(--h-wine-ink)/70' : 'text-(--h-muted)')}>
            Cómo confirman
          </dt>
          <dd className="m-0 mt-1">{online ? 'En su enlace, y lo ves en tu panel' : 'Por WhatsApp'}</dd>
        </dl>

        {extras.length > 0 && (
          <ul className="mt-5 mb-0 grid list-none gap-2 p-0 text-[15px]">
            {extras.map((feature) => (
              <li key={feature} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-[0.55em] size-1.5 shrink-0 rotate-45 bg-(--h-rose)" />
                {feature}
              </li>
            ))}
          </ul>
        )}

        {/* En el carrusel las tarjetas miden lo mismo: el botón baja al fondo de cada una. */}
        {variant === 'mobile' && <div aria-hidden="true" className="min-h-8 flex-1" />}
        <Link
          href="/cotizar"
          className={clsx('h-button self-start', variant === 'desktop' && 'mt-8', isFeatured ? 'h-button--gold' : 'h-button--wine')}
        >
          Cotizar
          <span className="sr-only"> el plan {plan.name.replace(/^Plan\s+/i, '')}</span>
        </Link>
      </div>
    </li>
  );
}
