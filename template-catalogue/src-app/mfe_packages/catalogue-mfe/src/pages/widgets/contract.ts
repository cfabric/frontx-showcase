import type { GridItemProps } from '@gears-frontx/ui-kit';

/** The kit's Grid block classes, read off its item props (the kit exports no names for them). */
type SizeClass = NonNullable<GridItemProps['size']>;
type HeightClass = NonNullable<GridItemProps['height']>;

/*
 * Draft widget contract for the dashboard demo. Widget types, `render`
 * fields and data shapes follow the dashboard widget catalog. Two points
 * follow the widgets topic instead: a cell names a size class and a height
 * class for the ui-kit Grid (no 60-column x/y/w/h), and the data comes from
 * a handler the product registers (no binding the dashboard root runs).
 * Widgets are plain React components here, not one microfrontend per type.
 */

export interface ValueFormat {
  value_type: 'number' | 'percent' | 'duration';
  unit?: 'ms' | 's' | 'min' | 'h' | 'd';
}

export interface MetricCardData {
  value: number | null;
  previous_value?: number | null;
  sparkline?: (number | null)[];
}

export interface RowsData<Row> {
  rows: Row[];
}

export interface SummaryRow {
  label: string;
  value: number | string | null;
}

export interface RankedRow {
  label: string;
  value: number | null;
  secondary?: string;
}

export interface ProgressRow {
  label: string;
  current: number | null;
  target: number;
  /** A mark on the bar at this value, with its name next to it (for example "Break-even"). */
  goal?: { value: number; label: string };
}

export interface CartesianSeries {
  name: string;
  points: { x: string | number; y: number | null }[];
}

export interface CartesianData {
  series: CartesianSeries[];
}

export interface PieData {
  slices: { label: string; value: number | null }[];
}

/**
 * One tile of a heatmap. The heatmap draws at most 100 distinct x values by 60
 * distinct y values; an answer with more than that shows a note instead of
 * tiles.
 */
export interface HeatmapRow {
  x: string;
  y: string;
  value: number | null;
}

/**
 * A grid cell drawn as a link that opens in a new tab. Only an http or https
 * address is followed, and the page's relative ones resolved against the
 * page's own address; any other address renders as the cell's text without a
 * link.
 */
export interface GridLink {
  text: string;
  href: string;
}

export type GridCellValue = string | number | null | GridLink;

export interface GridData {
  rows: GridCellValue[][];
}

export interface CartesianSeriesOption {
  name: string;
  type: 'bar' | 'line' | 'area' | 'scatter';
  y_axis?: 'primary' | 'secondary';
  stack_group?: string;
  /** A line only: a name written at the right end of the line (for example "Goal"). */
  label?: string;
}

export interface CartesianRender {
  series: CartesianSeriesOption[];
  x_axis: {
    type: 'category' | 'value' | 'time';
    label?: string;
    /** 'auto' lets the chart skip labels that would collide; 'every' labels every bar. Default 'auto'. */
    tick_labels?: 'auto' | 'every';
    /** Rotation of the tick labels in degrees; a tilted axis grows to fit them. Default 0. */
    tick_angle?: 0 | -45 | -90;
  };
  y_axis?: { label?: string };
  y_axis_secondary?: {
    label?: string;
    /** Written after every tick value of the second axis, for example '%'. Default none. */
    unit?: string;
  };
  legend_position?: 'top' | 'bottom' | 'none';
  /** Values above the bars: 'always', 'never', or 'auto' when every bar is at least about 28px wide. Default 'never'. */
  value_labels?: 'auto' | 'always' | 'never';
}

export interface GridColumn {
  key: string;
  title: string;
  align?: 'start' | 'end';
  format?: 'status' | 'number' | 'text' | 'duration' | 'percent';
}

/** One widget type: its `render` options and the data it draws. */
export type WidgetSpec =
  | { type: 'metric_card'; render: { value_label?: string }; data: MetricCardData }
  | { type: 'summary_card'; render: Record<string, never>; data: RowsData<SummaryRow> }
  | { type: 'ranked_list_card'; render: { value_label: string; secondary_label?: string }; data: RowsData<RankedRow> }
  | { type: 'progress_list_card'; render: Record<string, never>; data: RowsData<ProgressRow> }
  | { type: 'cartesian_chart'; render: CartesianRender; data: CartesianData }
  | { type: 'pie_chart'; render: { radius?: 'pie' | 'donut'; legend_position?: 'right' | 'bottom' | 'none' }; data: PieData }
  | { type: 'heatmap'; render: { x_axis_label?: string; y_axis_label?: string; show_cell_values?: boolean }; data: RowsData<HeatmapRow> }
  | { type: 'grid'; render: { columns: GridColumn[]; page_size?: number }; data: GridData }
  | { type: 'markdown_card'; render: { body: string }; data: null };

export type WidgetType = WidgetSpec['type'];

/**
 * The product's data handler for one cell: the dashboard root calls it with
 * the dashboard's params and hands the result to the widget. Backend calls,
 * mapping and auth live here, in product code. A handler's error message is
 * shown to the reader as text in the cell, so a product passes a message fit
 * for its users and keeps its internals out of it.
 */
export type DataHandler<T extends WidgetType = WidgetType> = (
  params: DashboardParams,
  signal: AbortSignal,
) => Promise<Extract<WidgetSpec, { type: T }>['data']>;

export interface DashboardParams {
  period: '7d' | '30d';
}

/** One cell of a dashboard: the widget, its frame title, its place on the Grid and the handler that feeds it. */
export type DashboardCell = {
  [T in WidgetType]: {
    id: string;
    title: string;
    description?: string;
    size: SizeClass;
    height?: HeightClass;
    widget: T;
    render: Extract<WidgetSpec, { type: T }>['render'];
    value_format?: ValueFormat;
    /** Key of the product handler; a cell without one (text) draws no data. */
    handler?: string;
  };
}[WidgetType];

export interface DashboardConfig {
  title: string;
  cells: DashboardCell[];
}

export type DataHandlers = Record<string, (params: DashboardParams, signal: AbortSignal) => Promise<unknown>>;
