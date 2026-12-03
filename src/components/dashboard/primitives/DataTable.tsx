'use client';

import type { ReactNode } from 'react';
import { Table } from 'antd';
import type { TableColumnType, TableProps } from 'antd';
import { useRouter } from 'next/navigation';
import { EmptyState } from './EmptyState';

interface DataTableProps<T> {
  readonly rows: readonly T[];
  readonly columns: TableProps<T>['columns'];
  readonly rowKey: keyof T & string;
  /** Ancho mínimo antes de desplazar en horizontal. Sin él, las columnas se aplastan. */
  readonly minWidth?: number;
  readonly empty: { readonly title: string; readonly description?: string };
  /**
   * A dónde lleva una fila. Devolver `null` la deja sin destino, que es lo correcto para las
   * tablas de catálogo: no todo lo que se lista tiene una pantalla detrás.
   */
  readonly rowHref?: (row: T) => string | null;
  readonly pageSize?: number;
  /**
   * Seleccionar una fila **sin salir de la pantalla**: la tabla es un índice y lo que hay al
   * lado cambia con lo que se elige.
   *
   * Es la alternativa a `rowHref`, no un añadido: una fila que navega y además selecciona haría
   * dos cosas con el mismo clic. Quien pase las dos se queda con la navegación, que es la que
   * cambia de página y por tanto la que manda.
   */
  readonly onRowSelect?: (row: T) => void;
  /** Cuál está seleccionada, para pintarla. Se compara contra el valor de `rowKey`. */
  readonly activeRowKey?: string | number | null;
  /**
   * En el teléfono, una tarjeta por fila en vez de la tabla (por defecto). `false` para las
   * pantallas que ya dibujan sus propias tarjetas en el teléfono y esconden la tabla.
   */
  readonly mobileCards?: boolean;
}

/**
 * La tabla del panel: `Table` de antd con las decisiones ya tomadas.
 *
 * Existe para que ninguna pantalla vuelva a decidir por su cuenta cómo pagina, qué enseña
 * cuando está vacía o cómo se abre una fila. Cuando cada tabla lo resolvía sola, unas
 * paginaban a 10 y otras no paginaban, y el estado vacío iba del «No data» de fábrica a un
 * texto escrito a mano según quién la hubiera hecho.
 *
 * ## La fila entera es el objetivo
 *
 * Y no solo un enlace al final. En una tabla de tres filas, obligar a apuntar a un botón
 * pequeño es fricción sin motivo — y en el móvil, donde el panel se consulta a menudo, es
 * peor.
 *
 * Eso obliga a resolver el teclado a mano: un `<tr>` con `onClick` no es alcanzable ni
 * accionable sin ratón. `tabIndex` lo mete en el orden de tabulación y el manejador de
 * teclas responde a Enter y Espacio, que es lo que hace un enlace de verdad. La alternativa
 * honesta —envolver cada celda en un `<a>`— la descarta antd, que controla el marcado de la
 * fila.
 *
 * ## En el teléfono, tarjetas
 *
 * Una tabla de cinco columnas en 375px solo cabe desplazándola de lado, y así la mitad de cada
 * fila queda fuera de la vista. Por debajo de 768px se dibuja otra cosa con las **mismas
 * columnas**: la primera hace de título de la tarjeta, las que tienen título van como pares
 * «etiqueta: valor» y las de título vacío (las acciones) van al pie. Así ninguna pantalla tiene
 * que escribir su versión móvil, y lo que cambie en una columna cambia en las dos vistas.
 * Las dos se pintan y el CSS elige: decidirlo en JavaScript haría que el servidor y el
 * navegador pintaran cosas distintas.
 *
 * `router.push` y no `window.location`: la navegación del lado del cliente conserva el
 * estado del armazón y no vuelve a pedir la barra lateral entera.
 */
export function DataTable<T extends object>({
  rows,
  columns,
  rowKey,
  minWidth = 640,
  empty,
  rowHref,
  pageSize = 25,
  onRowSelect,
  activeRowKey,
  mobileCards = true,
}: DataTableProps<T>) {
  const router = useRouter();

  const activation = (row: T) => {
    const href = rowHref?.(row) ?? null;
    /* Navegar gana sobre seleccionar: es la acción que se lleva al usuario a otra pantalla,
       y dos comportamientos en el mismo clic no se pueden repartir. */
    const activate = href !== null ? () => router.push(href) : onRowSelect?.bind(null, row);
    const active = activeRowKey !== undefined && activeRowKey === row[rowKey];

    return { href, activate, active };
  };

  const table = (
    <Table<T>
      rowKey={rowKey}
      dataSource={[...rows]}
      columns={columns}
      size="middle"
      /*
       * Se pagina solo a partir del umbral. Una paginación bajo una tabla de cuatro filas es
       * un control que no hace nada, y ocupa el sitio de la siguiente tarjeta.
       */
      pagination={
        rows.length > pageSize
          ? { pageSize, size: 'small', showSizeChanger: false, hideOnSinglePage: true }
          : false
      }
      scroll={{ x: minWidth }}
      locale={{
        emptyText: <EmptyState title={empty.title} description={empty.description} />,
      }}
      onRow={(row) => {
        const { href, activate, active } = activation(row);

        if (!activate) return {};

        return {
          className: active
            ? 'dash-table__row--clickable dash-table__row--active'
            : 'dash-table__row--clickable',
          tabIndex: 0,
          /* `aria-current` y no `aria-selected`: aquella es válida en cualquier elemento, y esta
             solo dentro de un `grid` o un `treegrid` —una tabla de datos normal no lo es—. Lo que
             hay que comunicar es «esta es la fila que se está mirando», que es justo lo que
             `aria-current` dice. Con navegación no se pone: ahí la fila es un enlace, no una
             elección que se queda hecha. */
          'aria-current': href === null && active ? true : undefined,
          onClick: activate,
          onKeyDown: (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;

            // Espacio desplaza la página por defecto; sin esto, abrir una fila con la barra
            // espaciadora salta además media pantalla hacia abajo.
            event.preventDefault();
            activate();
          },
        };
      }}
    />
  );

  if (!mobileCards) return table;

  return (
    <>
      <div className="dash-table-wide">{table}</div>
      <div className="dash-table-cards">
        {rows.length === 0 ? (
          <EmptyState title={empty.title} description={empty.description} />
        ) : (
          <ul className="dash-row-cards">
            {rows.map((row, index) => {
              const { href, activate, active } = activation(row);

              return (
                <li key={String(row[rowKey])}>
                  <RowCard
                    row={row}
                    index={index}
                    columns={columns ?? []}
                    active={active}
                    current={href === null && active}
                    activate={activate}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

/** Una fila de la tabla dibujada como tarjeta: ver «En el teléfono, tarjetas». */
function RowCard<T extends object>({
  row,
  index,
  columns,
  active,
  current,
  activate,
}: {
  readonly row: T;
  readonly index: number;
  readonly columns: NonNullable<TableProps<T>['columns']>;
  readonly active: boolean;
  readonly current: boolean;
  readonly activate: (() => void) | undefined;
}) {
  const [first, ...rest] = columns.map((column, position) => ({
    key: String(column.key ?? ('dataIndex' in column ? column.dataIndex : undefined) ?? position),
    title: typeof column.title === 'function' ? null : (column.title as ReactNode),
    content: cellOf(column as TableColumnType<T>, row, index),
  }));
  const fields = rest.filter((cell) => cell.title);
  const footer = rest.filter((cell) => !cell.title);

  return (
    <article
      className={`dash-row-card${activate ? ' dash-row-card--clickable' : ''}${active ? ' dash-row-card--active' : ''}`}
      tabIndex={activate ? 0 : undefined}
      aria-current={current ? true : undefined}
      onClick={activate}
      onKeyDown={
        activate
          ? (event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              activate();
            }
          : undefined
      }
    >
      {first && <div className="dash-row-card__head">{first.content}</div>}
      {fields.length > 0 && (
        <dl className="dash-row-card__fields">
          {fields.map((cell) => (
            <div key={cell.key}>
              <dt>{cell.title}</dt>
              <dd>{cell.content}</dd>
            </div>
          ))}
        </dl>
      )}
      {footer.length > 0 && (
        <div className="dash-row-card__footer">
          {footer.map((cell) => (
            <div key={cell.key}>{cell.content}</div>
          ))}
        </div>
      )}
    </article>
  );
}

/** Lo que antd pondría en la celda: `render` con el valor de `dataIndex`, o el valor a secas. */
function cellOf<T extends object>(column: TableColumnType<T>, row: T, index: number): ReactNode {
  const path = column.dataIndex;
  const keys = path === undefined ? [] : Array.isArray(path) ? path : [path];
  const value = keys.reduce<unknown>(
    (current, key) => (current == null ? undefined : (current as Record<string, unknown>)[String(key)]),
    keys.length === 0 ? undefined : row,
  );

  if (column.render) {
    const rendered = column.render(value, row, index);

    /* antd deja que `render` devuelva `{ children, props }` para celdas combinadas. */
    if (rendered && typeof rendered === 'object' && 'children' in rendered && 'props' in rendered && !('type' in rendered)) {
      return (rendered as { children: ReactNode }).children;
    }
    return rendered as ReactNode;
  }

  return value == null ? null : String(value);
}
