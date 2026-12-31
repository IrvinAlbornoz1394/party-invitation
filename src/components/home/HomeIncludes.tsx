import Image from 'next/image';

/**
 * Qué trae la invitación, de la portada al último mensaje, y qué trae el panel de quien la manda.
 *
 * La sección es su propio índice: a un lado, una invitación de verdad recorriéndose entera (la
 * captura de `public/plantillas/capturas/recorrido`); al otro, sus secciones en el orden en que
 * aparecen. En pantallas anchas el teléfono se queda fijo y la invitación avanza con el scroll de
 * la página (`h-includes__reel` en `home.css`), así que leer la lista es recorrerla; en el
 * teléfono avanza sola, despacio. Sin movimiento (`prefers-reduced-motion`) se ve la portada.
 *
 * Son listas y no tarjetas a propósito: catorce tarjetas iguales serían una cuadrícula que nadie
 * lee, y aquí lo que importa es el orden.
 *
 * Lo que se enumera es lo que hoy existe: los bloques del catálogo (`scripts/seed.ts`, `BLOCKS`)
 * y lo que el panel hace. Al añadir un bloque o quitar una función, esta lista se toca a mano.
 */
const SECTIONS = [
  ['Portada de bienvenida', 'Se abre con sus nombres, la fecha y la música que eligieron.'],
  ['Protagonistas', 'Quienes celebran y quienes los acompañan, cada quien con su nombre.'],
  ['Su historia', 'Cómo llegaron hasta aquí, contada con sus fotos.'],
  ['Cuenta regresiva', 'Los días, las horas y los minutos que faltan.'],
  ['Calendario', 'La fecha, señalada en su mes.'],
  ['Detalles del evento', 'Dónde y a qué hora es cada momento.'],
  ['Cronograma', 'El orden del día, paso a paso.'],
  ['Código de vestimenta', 'Cómo ir vestidos, para que nadie tenga que preguntar.'],
  ['Galería de fotos', 'Sus mejores fotos, a pantalla completa.'],
  ['Ubicación', 'El mapa del lugar, con el botón para llegar.'],
  ['Mesa de regalos', 'Dónde y cómo hacerles llegar su regalo.'],
  ['Confirmación de asistencia', 'Cada familia dice cuántos van, desde su propio enlace.'],
  ['Álbum de los invitados', 'Todos suben sus fotos de la fiesta desde su teléfono.'],
  ['Mensaje final', 'Su despedida, con sus palabras.'],
] as const;

const PANEL = [
  ['Tu lista de invitados', 'Cada familia con su enlace propio y los lugares que le apartas.'],
  ['Envío por WhatsApp', 'Un toque por familia, con el mensaje ya escrito.'],
  ['Confirmaciones al momento', 'Quién va, cuántos son y quién falta por responder.'],
  ['El álbum de la fiesta', 'Revisas las fotos que llegan y decides cuáles se ven.'],
  ['Recordatorio de fotos', 'Después de la fiesta, les pides sus fotos con otro toque.'],
] as const;

/** La plantilla que se recorre: la misma de muestra que enseña el resto de la portada. */
const REEL = 'mirador';

/** En qué se adapta la invitación. Solo lo que el producto permite hoy. */
const ADAPTS = [
  ['Tú eliges qué se muestra', 'Enciendes las secciones que van con tu fiesta y apagas las que no.'],
  ['Cada sección se intercambia', 'Una misma sección tiene varios diseños: cambias uno por otro sin rehacer nada.'],
  ['Con tu estilo', 'La plantilla y la paleta de colores las eliges tú.'],
] as const;

export function HomeIncludes() {
  return (
    <section id="que-incluye" aria-labelledby="que-incluye-titulo" className="bg-(--h-paper)">
      <div className="h-includes mx-auto max-w-6xl px-5 pt-20 pb-16 sm:pt-28 md:px-8 md:pb-24">
        <header data-reveal className="text-center">
          <span className="h-eyebrow">Qué incluye</span>
          <h2 id="que-incluye-titulo" className="h-heading mx-auto mt-5 mb-0 max-w-[20ch]">
            Todo esto va en tu invitación
          </h2>
          <p className="mx-auto mt-5 mb-0 max-w-[46ch] text-(--h-muted)">
            Catorce secciones, de la portada al último mensaje. No tienes que usarlas todas ni dejarlas como
            vienen: la invitación se adapta a ti.
          </p>
        </header>

        {/* Lo que se puede cambiar, dicho antes de la lista: quien la lee entera sin saberlo cree
            que las catorce son obligatorias. Cada punto es algo que el editor hace hoy. */}
        <ul data-reveal className="mx-auto mt-10 mb-0 grid max-w-4xl list-none gap-6 p-0 sm:grid-cols-3 sm:gap-8">
          {ADAPTS.map(([title, text]) => (
            <li key={title} className="border-t border-(--h-line) pt-4 text-center sm:text-left">
              <span className="block text-[12px] tracking-[0.2em] text-(--h-wine) uppercase">{title}</span>
              <span className="mt-2 block text-[15px] leading-relaxed text-(--h-muted)">{text}</span>
            </li>
          ))}
        </ul>

        <div className="mt-12 grid gap-12 md:mt-16 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:items-start md:gap-16 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-24">
          <div className="mx-auto w-[min(62vw,15rem)] md:sticky md:top-28 md:w-full">
            <div className="relative aspect-[420/874] rounded-[2.6rem] bg-[#170a0f] p-[3.5%] shadow-[0_40px_70px_-30px_rgba(30,8,16,0.6),inset_0_0_0_2px_#3a1a25]">
              <div className="relative h-full w-full overflow-hidden rounded-[2.1rem] bg-(--h-wine)">
                <Image
                  src={`/plantillas/capturas/recorrido/${REEL}.webp`}
                  alt="Una invitación de muestra recorrida de la portada al final"
                  width={600}
                  height={3895}
                  sizes="(min-width: 768px) 19rem, 62vw"
                  className="h-includes__reel block h-auto w-full max-w-none"
                />
              </div>
            </div>
          </div>

          <ol className="m-0 grid list-none gap-x-12 p-0 sm:grid-cols-2">
            {SECTIONS.map(([name, detail]) => (
              <li key={name} data-reveal className="border-t border-(--h-line) py-5">
                <h3 className="m-0 font-[family-name:inherit] text-[17px] leading-snug font-medium text-(--h-wine)">{name}</h3>
                <p className="mt-1.5 mb-0 text-[15px] leading-relaxed text-(--h-muted)">{detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="bg-(--h-wine) text-(--h-wine-ink)">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] md:gap-24 md:px-8 md:py-20">
          <div data-reveal>
            <h3 className="h-display m-0 text-[clamp(1.6rem,3.4vw,2.2rem)] tracking-[0.03em] uppercase">
              Y para ti, tu panel
            </h3>
            <p className="mt-4 mb-0 max-w-[34ch] text-[15px] leading-relaxed text-(--h-wine-ink)/80">
              Lo que tus invitados no ven: desde dónde la mandas y llevas la cuenta.
            </p>
          </div>

          <ul className="m-0 grid list-none gap-x-12 p-0 sm:grid-cols-2">
            {PANEL.map(([name, detail]) => (
              <li key={name} data-reveal className="border-t border-(--h-wine-ink)/20 py-5">
                <h4 className="m-0 text-[17px] leading-snug font-medium text-(--h-gold)">{name}</h4>
                <p className="mt-1.5 mb-0 text-[15px] leading-relaxed text-(--h-wine-ink)/80">{detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
