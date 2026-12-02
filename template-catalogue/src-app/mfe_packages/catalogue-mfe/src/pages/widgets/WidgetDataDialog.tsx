import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize2Icon, Minimize2Icon, XIcon } from 'lucide-react';
import {
  Button,
  DataGrid,
  DataGridOrderPlugin,
  DataGridRowNumberPlugin,
  DataGridTableTreePlugin,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Text,
  useDataGridPluginContext,
} from '@gears-frontx/ui-kit';
import type { DataGridItem, DataGridLoadContext, DataGridTableColumn, DataGridTableTreePluginApi } from '@gears-frontx/ui-kit';

import type { CartesianData, DashboardCell, GridData, MetricCardData, PieData, ProgressRow, RowsData } from './contract';
import { cellValueOf, type PointFilter } from './widgets';
import styles from './widgets.module.css';

/*
 * The data behind a widget, as an analytics product's widget modal shows it: the widget's
 * title, every row the handler returned as a table whose columns are the
 * data fields, a full-screen toggle and a close button, and which widget and
 * handler it is at the bottom.
 */

type Cell = string | number | null;

export interface DataTable {
  columns: string[];
  rows: Cell[][];
}

const fromObjects = (rows: Record<string, unknown>[]): DataTable => {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  return { columns, rows: rows.map((row) => columns.map((column) => (row[column] ?? null) as Cell)) };
};

/** The handler's answer for a cell as a flat table: one column per data field. */
export function dataTableOf(cell: DashboardCell, data: unknown): DataTable | null {
  if (data === null || data === undefined) return null;
  switch (cell.widget) {
    case 'metric_card': {
      const metric = data as MetricCardData;
      const sparkline = metric.sparkline ?? [];
      return {
        columns: ['point', 'sparkline', 'value', 'previous_value'],
        rows: (sparkline.length ? sparkline : [null]).map((point, index) => [
          index + 1,
          point,
          index === 0 ? metric.value : null,
          index === 0 ? (metric.previous_value ?? null) : null,
        ]),
      };
    }
    case 'cartesian_chart': {
      const { series } = data as CartesianData;
      // A scatter's series carry their own x values, so the table lists one row per point of every series; the other kinds share one x axis, so their series join on x. The renderer reads a scatter the same way.
      if (cell.render.series.length > 0 && cell.render.series.every((option) => option.type === 'scatter'))
        return {
          columns: ['series', 'x', 'y'],
          rows: series.flatMap((item) => item.points.map((point) => [item.name, point.x, point.y] as Cell[])),
        };
      // The x axis is the union of every series' x values in first-seen order, so an x only a later series has keeps its row.
      const xs: (string | number)[] = [];
      const seen = new Set<string | number>();
      // Each series is read through one Map from x to y, so joining the series on x walks every point once instead of rescanning each series for every x. The first point of an x wins, as the scan it replaces did.
      const ysOf = series.map((item) => {
        const ys = new Map<string | number, number | null>();
        for (const point of item.points) {
          if (!seen.has(point.x)) {
            seen.add(point.x);
            xs.push(point.x);
          }
          if (!ys.has(point.x)) ys.set(point.x, point.y);
        }
        return ys;
      });
      return { columns: ['x', ...series.map((item) => item.name)], rows: xs.map((x) => [x, ...ysOf.map((ys) => ys.get(x) ?? null)]) };
    }
    case 'pie_chart':
      return fromObjects((data as PieData).slices as unknown as Record<string, unknown>[]);
    case 'grid':
      return { columns: cell.render.columns.map((column) => column.key), rows: (data as GridData).rows.map((row) => row.map(cellValueOf)) };
    case 'progress_list_card': {
      // A row's goal is an object, so the table reads its value and its label into two columns of their own.
      return fromObjects(
        (data as RowsData<ProgressRow>).rows.map((row) => ({
          label: row.label,
          current: row.current,
          target: row.target,
          goal: row.goal?.value ?? null,
          goal_label: row.goal?.label ?? null,
        })),
      );
    }
    case 'markdown_card':
      return null;
    default:
      return fromObjects((data as { rows: Record<string, unknown>[] }).rows);
  }
}

/** The row of a table that holds the picked values (a clicked bar, point or heatmap tile): its index, or -1. */
export function pickedRowOf(table: DataTable, picked: PointFilter): number {
  const checks = Object.entries(picked).map(([column, value]) => [table.columns.indexOf(column), value] as const);
  return table.rows.findIndex((row) => checks.every(([index, value]) => index < 0 || row[index] === value));
}

type Order = DataGridLoadContext['order'];

// How a column compares: numbers as numbers, dates as dates, the rest as text with digits read as numbers.
function kindOf(values: Cell[]): 'number' | 'date' | 'text' {
  const present = values.filter((value) => value !== null && value !== '');
  if (present.length > 0 && present.every((value) => typeof value === 'number')) return 'number';
  if (present.length > 0 && present.every((value) => typeof value === 'string' && /\d/.test(value) && Number.isFinite(Date.parse(value)))) return 'date';
  return 'text';
}

/** Client-side order of the rows a handler returned: the kit DataGrid asks, the mock answers here as a backend would. */
function sortRows(items: DataGridItem[], order: Order, kinds: Record<string, 'number' | 'date' | 'text'>): DataGridItem[] {
  const first = order?.[0];
  if (!first) return items;
  const kind = kinds[first.column] ?? 'text';
  const sign = first.direction === 'asc' ? 1 : -1;
  const valueOf = (value: Cell) => (kind === 'date' && typeof value === 'string' ? Date.parse(value) : value);
  return [...items].sort((left, right) => {
    const a = valueOf(left[first.column] as Cell);
    const b = valueOf(right[first.column] as Cell);
    if (a === null || a === '') return b === null || b === '' ? 0 : 1;
    if (b === null || b === '') return -1;
    if (typeof a === 'number' && typeof b === 'number') return (a - b) * sign;
    return String(a).localeCompare(String(b), 'en-US', { numeric: true }) * sign;
  });
}

const snake = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'value';

// A detail row under an expanded row: one per field of that row, its name in the first column and its value in the second.
type DetailItem = DataGridItem & { detail_of?: number };

const isDataRow = (item: DataGridItem) => (item as DetailItem).detail_of === undefined;
const formatCell = (value: unknown) => (value === null || value === undefined ? '' : typeof value === 'number' ? value.toLocaleString('en-US') : String(value));

// Marks the table row a cell sits in. The kit grid has no row class or row attribute API, so the picked row and the detail rows are tagged from inside one of their cells.
const tagRow = (attribute: string, scroll: boolean) => (element: HTMLElement | null) => {
  const row = element?.closest('tr');
  if (!row || row.hasAttribute(attribute)) return;
  row.setAttribute(attribute, '');
  // Two frames later, once the rows that arrived with it are laid out and the columns have settled their widths.
  if (scroll) requestAnimationFrame(() => requestAnimationFrame(() => row.scrollIntoView({ block: 'nearest' })));
};

/** Opens the picked row once its record has loaded, through the kit table tree plugin, which then loads its detail rows (a toggle before the record exists marks it open but loads nothing). */
function OpenPicked({ id }: { id: number }) {
  const context = useDataGridPluginContext();
  const loaded = context.useStore((store) => store.visibleRecords.some((record) => record.id === id));
  const opened = useRef<number | null>(null);
  useEffect(() => {
    if (!loaded || opened.current === id) return;
    const tree = context.getPlugin<DataGridTableTreePluginApi>('tableTree');
    if (!tree) return;
    opened.current = id;
    tree.toggle(id);
  }, [context, id, loaded]);
  return null;
}

/**
 * The data of a widget as a sortable kit DataGrid with every row the handler
 * returned. Each row opens (its chevron, from the kit table tree plugin) to
 * show its fields as name and value under it. A picked row (the mark the
 * reader clicked) opens on its own, is highlighted and scrolled into view.
 */
export function WidgetDataGrid({ cell, table, container, picked }: { cell: DashboardCell; table: DataTable; container?: ShadowRoot; picked?: PointFilter | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [order, setOrder] = useState<Order>(undefined);
  const pickedId = picked ? pickedRowOf(table, picked) + 1 : 0;
  const { columns, items, kinds } = useMemo(() => {
    const ids = table.columns.map((column, index) => `${snake(column)}_${index}`);
    const columnList: DataGridTableColumn<DataGridItem>[] = table.columns.map((label, index) => ({
      id: ids[index],
      label,
      render: (item: DataGridItem) => {
        const text = formatCell(item[ids[index]]);
        if (index > 0) return text;
        // The picked row's detail rows arrive after it: each scrolls into view as it comes, so the picked row and its whole detail end up in view.
        if (!isDataRow(item)) return <span ref={tagRow('data-detail', (item as DetailItem).detail_of === pickedId)} className={styles.detailName} title={text}>{text}</span>;
        return item.id === pickedId ? <span ref={tagRow('data-picked', true)}>{text}</span> : text;
      },
    }));
    const rows = table.rows.map((row, index) => Object.fromEntries([['id', index + 1], ...ids.map((id, column) => [id, row[column]])]) as DataGridItem);
    const kindMap = Object.fromEntries(ids.map((id, column) => [id, kindOf(table.rows.map((row) => row[column]))]));
    return { columns: columnList, items: rows, kinds: kindMap };
  }, [table, pickedId]);
  const load = useCallback(
    async (context: DataGridLoadContext) => {
      const parent = context.tree?.parentId;
      // An opened row's detail: one row per field, the field's name under the first column and its value under the second.
      if (parent !== null && parent !== undefined) {
        const row = items.find((item) => item.id === parent);
        const [nameKey, valueKey] = columns.map((column) => column.id);
        const details = columns.map((column, index) => ({ id: `${parent}-${index}`, detail_of: Number(parent), [nameKey]: column.label, [valueKey ?? nameKey]: row?.[column.id] ?? null }) as DetailItem);
        return { results: details, total: details.length };
      }
      setOrder(context.order);
      return { results: sortRows(items, context.order, kinds), total: items.length };
    },
    [items, kinds, columns],
  );

  // The kit grid names the sorted header with an icon only and sets no aria-sort (data-grid.md, Accessibility); this marks it for assistive tech.
  useLayoutEffect(() => {
    const sorted = order?.[0];
    const label = sorted ? columns.find((column) => column.id === sorted.column)?.label : undefined;
    ref.current?.querySelectorAll('th').forEach((header) => {
      const button = header.querySelector('button[aria-label]');
      if (!button) return header.removeAttribute('aria-sort');
      const current = typeof label === 'string' && button.getAttribute('aria-label')?.includes(`'${label}'`);
      header.setAttribute('aria-sort', current && sorted ? (sorted.direction === 'asc' ? 'ascending' : 'descending') : 'none');
    });
  });

  return (
    <div ref={ref} className={styles.dataGrid}>
      <DataGrid<DataGridItem> name={`widget-data-${cell.id}`} label={`Data of ${cell.title}`} load={load} columns={columns} persistent="memory" portalContainer={container}>
        <DataGridRowNumberPlugin />
        <DataGridOrderPlugin />
        <DataGridTableTreePlugin<DataGridItem> expandable={isDataRow} />
        {pickedId > 0 ? <OpenPicked id={pickedId} /> : null}
      </DataGrid>
    </div>
  );
}

export function WidgetDataDialog({
  cell,
  table,
  open,
  onOpenChange,
  container,
  picked,
}: {
  cell: DashboardCell;
  table: DataTable | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  container?: ShadowRoot;
  /** The values of a clicked mark: the table shows every row, with the row that holds them opened and highlighted. */
  picked?: PointFilter | null;
}) {
  const [fullScreen, setFullScreen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" container={container} showCloseButton={false} className={fullScreen ? `${styles.dataDialog} ${styles.dataDialogFull}` : styles.dataDialog}>
        <DialogHeader className={styles.dataHeader}>
          <DialogTitle>{cell.title}</DialogTitle>
          <div className={styles.dataActions}>
            <Button
              variant="ghost"
              size="sm"
              aria-label={fullScreen ? 'Exit full screen' : 'Full screen'}
              icon={fullScreen ? <Minimize2Icon /> : <Maximize2Icon />}
              onClick={() => setFullScreen((value) => !value)}
            />
            <DialogClose render={<Button variant="ghost" size="sm" aria-label="Close" icon={<XIcon />} />} />
          </div>
        </DialogHeader>
        <div className={styles.dataBody}>
          {table && table.rows.length > 0 ? (
            <WidgetDataGrid key={picked ? JSON.stringify(picked) : 'all'} cell={cell} table={table} container={container} picked={picked} />
          ) : (
            <Text tone="muted" render={<p />}>
              No data to show
            </Text>
          )}
        </div>
        <DialogFooter className={styles.dataFooter}>
          <Text typography="meta" tone="muted" render={<span />}>
            Widget <code>{cell.id}</code>
          </Text>
          <Text typography="meta" tone="muted" render={<span />}>
            Type <code>{cell.widget}</code>
          </Text>
          {cell.handler ? (
            <Text typography="meta" tone="muted" render={<span />}>
              Handler <code>{cell.handler}</code>
            </Text>
          ) : null}
          {table ? (
            <Text typography="meta" tone="muted" render={<span />}>
              {table.rows.length} rows
            </Text>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
