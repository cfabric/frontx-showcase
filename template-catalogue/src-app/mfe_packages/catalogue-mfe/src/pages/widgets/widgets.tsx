import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Label,
  LabelList,
  Line,
  Pie,
  PieChart,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
  type LabelProps,
} from 'recharts';
import {
  Badge,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Link,
  Progress,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
  VisuallyHidden,
} from '@gears-frontx/ui-kit';
import type { ChartConfig } from '@gears-frontx/ui-kit';

import type {
  CartesianData,
  CartesianRender,
  GridCellValue,
  GridColumn,
  GridData,
  GridLink,
  HeatmapRow,
  MetricCardData,
  PieData,
  ProgressRow,
  RankedRow,
  RowsData,
  SummaryRow,
  ValueFormat,
  WidgetType,
} from './contract';
import styles from './widgets.module.css';

/*
 * One renderer per widget type of the #27 catalog. A renderer draws what it
 * is handed and owns only its empty state; loading and failures belong to the
 * dashboard root that calls the product's handler.
 */

// The kit's five chart colours in a fixed order that keeps neighbours apart: blue, amber, green, rose, then the steel blue that sits closest to the first.
const PALETTE = ['var(--chart-5)', 'var(--chart-4)', 'var(--chart-2)', 'var(--chart-1)', 'var(--chart-3)'];
const FILL: CSSProperties = { '--chart-aspect-ratio': 'auto', height: '100%', width: '100%' } as CSSProperties;

export function formatValue(value: number | string | null | undefined, format?: ValueFormat): string {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'string') return value;
  if (format?.value_type === 'percent') return `${(value * 100).toFixed(2)}%`;
  if (format?.value_type === 'duration') return `${value.toLocaleString('en-US')} ${format.unit ?? 'ms'}`;
  return value.toLocaleString('en-US', { notation: Math.abs(value) >= 100000 ? 'compact' : 'standard' });
}

function WidgetEmpty() {
  return (
    <Empty className={styles.empty}>
      <EmptyHeader>
        <EmptyTitle>No data to show</EmptyTitle>
        <EmptyDescription>Nothing came back for this period.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function configOf(names: string[]): ChartConfig {
  return Object.fromEntries(names.map((name, index) => [key(name), { label: name, color: PALETTE[index % PALETTE.length] }]));
}

function key(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

/** What a click on a chart mark picks: the data columns of the clicked mark and their values (x, and y for a heatmap tile). */
export type PointFilter = Record<string, string | number>;

/** How the dashboard asks a widget to draw beyond its cell's `render`. */
export interface WidgetOptions {
  /** Overrides `render.value_labels` of a cartesian chart; the larger view asks for 'auto'. */
  valueLabels?: CartesianRender['value_labels'];
  /** Called when the reader clicks a bar, a point or a heatmap tile; a widget without it draws no clickable marks. */
  onPick?: (filter: PointFilter) => void;
  /** The widget's name (its cell's title), for a list that scrolls inside its cell. */
  label?: string;
}

// The width of an element, kept current by a ResizeObserver; 0 until it is laid out.
function useElementWidth<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [setElement, width] as const;
}

// Whether an element's content outgrows its box, kept current by a ResizeObserver on the box and its content.
function useOverflows<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => setOverflows(element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of Array.from(element.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [element]);
  return [setElement, overflows] as const;
}

/**
 * A list that outgrows its cell (a phone gives a small cell little width, so
 * rows wrap) scrolls inside the cell instead of running past its edge. While it
 * scrolls it is a named region in the tab order, so a keyboard reaches what is
 * below its fold; while everything fits it adds no tab stop.
 */
function CellScroll({ label, children }: { label: string; children: ReactNode }) {
  const [measure, overflows] = useOverflows<HTMLDivElement>();
  return (
    <div ref={measure} className={styles.cellScroll} {...(overflows ? { role: 'region', 'aria-label': label, tabIndex: 0 } : {})}>
      {children}
    </div>
  );
}

export function MetricCard({ render, data, value_format }: { render: { value_label?: string }; data: MetricCardData; value_format?: ValueFormat }) {
  if (data.value === null) return <WidgetEmpty />;
  const change = data.previous_value ? (data.value - data.previous_value) / data.previous_value : null;
  const points = (data.sparkline ?? []).map((y, index) => ({ index, y }));
  return (
    <div className={styles.metric}>
      <div className={styles.metricHead}>
        <Text typography="kpi" render={<strong />}>
          {formatValue(data.value, value_format)}
        </Text>
        <div className={styles.metricMeta}>
          {change === null ? null : (
            <Badge variant={change >= 0 ? 'success' : 'destructive'}>
              {change >= 0 ? '+' : ''}
              {(change * 100).toFixed(1)}%
            </Badge>
          )}
          <Text typography="meta" tone="muted" render={<span />} className={styles.metricCaption}>
            {render.value_label ?? 'vs previous period'}
          </Text>
        </div>
      </div>
      {points.length > 1 ? (
        <ChartContainer config={{ y: { label: 'Value', color: 'var(--chart-5)' } }} style={FILL} className={styles.spark}>
          <AreaChart data={points} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <Area dataKey="y" type="monotone" stroke="var(--color-y)" fill="var(--color-y)" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />
          </AreaChart>
        </ChartContainer>
      ) : null}
    </div>
  );
}

export function SummaryCard({ data, value_format, label = 'Summary' }: { data: RowsData<SummaryRow>; value_format?: ValueFormat; label?: string }) {
  if (data.rows.length === 0) return <WidgetEmpty />;
  return (
    <CellScroll label={label}>
      <dl className={styles.summary}>
        {data.rows.map((row) => (
          <div key={row.label} className={styles.summaryRow}>
            <Text typography="meta" tone="muted" render={<dt />}>
              {row.label}
            </Text>
            <Text typography="label" render={<dd />}>
              {formatValue(row.value, value_format)}
            </Text>
          </div>
        ))}
      </dl>
    </CellScroll>
  );
}

export function RankedListCard({
  render,
  data,
  value_format,
  label = render.value_label,
}: {
  render: { value_label: string; secondary_label?: string };
  data: RowsData<RankedRow>;
  value_format?: ValueFormat;
  label?: string;
}) {
  if (data.rows.length === 0) return <WidgetEmpty />;
  const max = Math.max(...data.rows.map((row) => row.value ?? 0), 1);
  return (
    <CellScroll label={label}>
      <ol className={styles.ranked} aria-label={render.value_label}>
        {data.rows.map((row, index) => (
          <li key={row.label} className={styles.rankedRow}>
            <Text typography="mono" tone="muted" render={<span />}>
              {index + 1}
            </Text>
            <div className={styles.rankedBody}>
              <div className={styles.rankedLine}>
                <Text typography="label" render={<span />} className={styles.rankedName}>
                  {row.label}
                </Text>
                <Text typography="label" render={<span />} className={styles.rankedValue}>
                  {formatValue(row.value, value_format)}
                </Text>
              </div>
              <div className={styles.rankedBar} style={{ inlineSize: `${((row.value ?? 0) / max) * 100}%` }} />
              {row.secondary ? (
                <Text typography="meta" tone="muted" render={<span />}>
                  {row.secondary}
                </Text>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </CellScroll>
  );
}

// Where a row's goal sits on its bar, in percent of the target.
const goalAt = (row: ProgressRow) => (row.goal ? Math.min(100, Math.max(0, (row.goal.value / row.target) * 100)) : 0);

export function ProgressListCard({ data, value_format, label = 'Progress' }: { data: RowsData<ProgressRow>; value_format?: ValueFormat; label?: string }) {
  if (data.rows.length === 0) return <WidgetEmpty />;
  return (
    <CellScroll label={label}>
      <div className={styles.progressList}>
        {data.rows.map((row) => {
          const share = row.current === null ? 0 : Math.min(100, Math.round((row.current / row.target) * 100));
          return (
            <div key={row.label} className={styles.progressRow}>
              <div className={styles.rankedLine}>
                <Text typography="label" render={<span />}>
                  {row.label}
                </Text>
                <Text typography="meta" tone="muted" render={<span />}>
                  {formatValue(row.current, value_format)} of {formatValue(row.target, value_format)} · {share}%
                </Text>
              </div>
              {row.goal ? (
                <div className={styles.goalBar}>
                  <Progress value={share} aria-label={row.label} />
                  <span className={styles.goalMark} style={{ insetInlineStart: `${goalAt(row)}%` }} aria-hidden="true" />
                  <Text typography="micro" tone="muted" render={<span />} className={styles.goalLabel} style={{ insetInlineStart: `${goalAt(row)}%` }}>
                    {row.goal.label} {formatValue(row.goal.value, value_format)}
                  </Text>
                </div>
              ) : (
                <Progress value={share} aria-label={row.label} />
              )}
            </div>
          );
        })}
      </div>
    </CellScroll>
  );
}

const compact = (value: number) => value.toLocaleString('en-US', { notation: 'compact' });

// A bar gets its value written above it from this width up, in 'auto' mode.
const MIN_LABELLED_BAR = 28;
// About the width of one tick character at the kit chart's tick size, to size a tilted axis.
const TICK_CHAR_WIDTH = 6.5;
// The height of a tick label line plus a small gap, so tilted neighbours never touch.
const TICK_TEXT_HEIGHT = 15;
const PRIMARY_AXIS_WIDTH = 44;
const SECONDARY_AXIS_WIDTH = 40;

// The name of a line at its right end: drawn by a LabelList on the line's last point, so it follows a target that changes over the period too.
const endLabel = (text: string, last: number, color: string) =>
  function EndLabel(props: LabelProps) {
    if (props.index !== last) return null;
    return (
      <text x={Number(props.x)} y={Number(props.y) - 8} textAnchor="end" fill={color} className={styles.lineLabel}>
        {text}
      </text>
    );
  };

export function CartesianChart({ render, data, valueFormat, options }: { render: CartesianRender; data: CartesianData; valueFormat?: ValueFormat; options?: WidgetOptions }) {
  const [measure, width] = useElementWidth<HTMLDivElement>();
  if (data.series.length === 0 || data.series.every((series) => series.points.length === 0)) return <WidgetEmpty />;
  const names = data.series.map((series) => series.name);
  const config = configOf(names);
  const optionOf = (name: string) => render.series.find((series) => series.name === name);
  const legend = render.legend_position === 'none' ? null : <ChartLegend verticalAlign={render.legend_position ?? 'bottom'} content={<ChartLegendContent className={styles.wrapLegend} />} />;

  // Scatter series carry numeric x and y per point, so they draw on two value axes of their own.
  if (names.every((name) => optionOf(name)?.type === 'scatter')) {
    return (
      <ChartContainer config={config} style={FILL}>
        <ScatterChart margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid />
          <XAxis type="number" dataKey="x" tickLine={false} axisLine={false} name={render.x_axis.label} />
          <YAxis type="number" dataKey="y" tickLine={false} axisLine={false} width={36} name={render.y_axis?.label} />
          <ChartTooltip content={<ChartTooltipContent />} />
          {legend}
          {data.series.map((series) => (
            <Scatter key={series.name} name={key(series.name)} data={series.points} fill={`var(--color-${key(series.name)})`} isAnimationActive={false} />
          ))}
        </ScatterChart>
      </ChartContainer>
    );
  }

  // The x axis is the union of every series' x values in first-seen order, so an x only a later series has keeps its slot; each series is read by x through its own Map, as the data table joins, so a gap reads as null and a point never lands under a neighbour's x.
  const xs: (string | number)[] = [];
  const seen = new Set<string | number>();
  const ysOf = data.series.map((series) => {
    const ys = new Map<string | number, number | null>();
    for (const point of series.points) {
      if (!seen.has(point.x)) {
        seen.add(point.x);
        xs.push(point.x);
      }
      if (!ys.has(point.x)) ys.set(point.x, point.y);
    }
    return ys;
  });
  const rows = xs.map((x) => {
    const row: Record<string, string | number | null> = { x };
    data.series.forEach((series, index) => {
      row[key(series.name)] = ysOf[index]?.get(x) ?? null;
    });
    return row;
  });
  const secondary = render.series.some((series) => series.y_axis === 'secondary');
  const unit = render.y_axis_secondary?.unit ?? '';

  // Value labels: 'auto' writes them when each bar is wide enough. Bars of one stack share a slot; recharts gives the slots 80% of a category.
  const barSlots = new Set(names.filter((name) => optionOf(name)?.type === 'bar').map((name) => optionOf(name)?.stack_group ?? name)).size;
  const plotWidth = width - PRIMARY_AXIS_WIDTH - (secondary ? SECONDARY_AXIS_WIDTH : 8);
  const barWidth = barSlots > 0 && rows.length > 0 ? (plotWidth * 0.8) / rows.length / barSlots : 0;
  const labelMode = options?.valueLabels ?? render.value_labels ?? 'never';
  const showValues = barSlots > 0 && (labelMode === 'always' || (labelMode === 'auto' && barWidth >= MIN_LABELLED_BAR));

  // Tick labels: 'every' labels each category; a tilted label is anchored at its end and the axis grows by the label's rotated length.
  const every = render.x_axis.tick_labels === 'every';
  const angle = render.x_axis.tick_angle ?? 0;
  const longest = Math.max(0, ...rows.map((row) => String(row.x).length));
  // 'every' thins out to every 2nd, 3rd... label when a category is narrower than a label needs: the text height across a tilted label, its length for a flat one.
  const slot = rows.length > 0 ? plotWidth / rows.length : 0;
  const needed = angle === 0 ? longest * TICK_CHAR_WIDTH + 8 : TICK_TEXT_HEIGHT / Math.sin((Math.abs(angle) * Math.PI) / 180);
  const tickStep = slot > 0 ? Math.max(1, Math.ceil(needed / slot)) : 1;
  const axisHeight = angle === 0 ? 30 : Math.ceil(longest * TICK_CHAR_WIDTH * Math.sin((Math.abs(angle) * Math.PI) / 180)) + 16;

  const pick = options?.onPick;
  return (
    <ChartContainer ref={measure} config={config} style={FILL} className={pick ? styles.clickable : undefined}>
      <ComposedChart
        data={rows}
        margin={{ top: showValues || render.series.some((series) => series.label) ? 20 : 8, right: secondary ? 0 : 8, bottom: 0, left: 0 }}
        onClick={
          pick
            ? (state) => {
                if (state.activeLabel !== undefined) pick({ x: state.activeLabel });
              }
            : undefined
        }
      >
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="x"
          tickLine={false}
          axisLine={false}
          minTickGap={every ? 0 : 24}
          interval={every ? tickStep - 1 : undefined}
          angle={angle}
          textAnchor={angle === 0 ? 'middle' : 'end'}
          height={axisHeight}
        />
        <YAxis yAxisId="primary" tickLine={false} axisLine={false} width={PRIMARY_AXIS_WIDTH} tickFormatter={compact} />
        {secondary ? <YAxis yAxisId="secondary" orientation="right" tickLine={false} axisLine={false} width={SECONDARY_AXIS_WIDTH} tickFormatter={(value: number) => `${value}${unit}`} /> : null}
        <ChartTooltip content={<ChartTooltipContent />} />
        {legend}
        {names.map((name) => {
          const id = key(name);
          const option = optionOf(name);
          const axis = option?.y_axis === 'secondary' ? 'secondary' : 'primary';
          const stack = option?.stack_group;
          if (option?.type === 'bar')
            return (
              <Bar key={id} yAxisId={axis} dataKey={id} stackId={stack} fill={`var(--color-${id})`} radius={stack ? 0 : [3, 3, 0, 0]} isAnimationActive={false}>
                {showValues ? <LabelList dataKey={id} position="top" offset={4} className={styles.valueLabel} formatter={(value) => (typeof value === 'number' ? formatValue(value, valueFormat) : value)} /> : null}
              </Bar>
            );
          if (option?.type === 'area')
            return <Area key={id} yAxisId={axis} dataKey={id} stackId={stack} type="monotone" stroke={`var(--color-${id})`} fill={`var(--color-${id})`} fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />;
          return (
            <Line key={id} yAxisId={axis} dataKey={id} type="monotone" stroke={`var(--color-${id})`} strokeWidth={2} strokeDasharray={name === 'Target' ? '4 4' : undefined} dot={false} isAnimationActive={false}>
              {option?.label ? <LabelList dataKey={id} content={endLabel(option.label, rows.length - 1, `var(--color-${id})`)} /> : null}
            </Line>
          );
        })}
      </ComposedChart>
    </ChartContainer>
  );
}

export function PieChartWidget({ render, data }: { render: { radius?: 'pie' | 'donut'; legend_position?: 'right' | 'bottom' | 'none' }; data: PieData }) {
  const slices = data.slices.filter((slice) => (slice.value ?? 0) > 0);
  if (slices.length === 0) return <WidgetEmpty />;
  const config = configOf(slices.map((slice) => slice.label));
  const total = slices.reduce((sum, slice) => sum + (slice.value ?? 0), 0);
  return (
    <ChartContainer config={config} style={FILL}>
      <PieChart>
        <ChartTooltip content={<ChartTooltipContent nameKey="key" hideLabel />} />
        <Pie
          data={slices.map((slice) => ({ key: key(slice.label), label: slice.label, value: slice.value }))}
          dataKey="value"
          nameKey="key"
          innerRadius={render.radius === 'pie' ? 0 : '58%'}
          outerRadius="88%"
          paddingAngle={render.radius === 'pie' ? 0 : 2}
          isAnimationActive={false}
        >
          {slices.map((slice) => (
            <Cell key={slice.label} fill={`var(--color-${key(slice.label)})`} />
          ))}
          {/* The total sits at the ring's own centre, which the legend moves away from the middle of the chart. */}
          {render.radius === 'pie' ? null : <Label position="center" value={`${total}%`} className={styles.pieTotal} />}
        </Pie>
        {render.legend_position === 'none' ? null : <ChartLegend content={<ChartLegendContent nameKey="key" className={styles.wrapLegend} />} />}
      </PieChart>
    </ChartContainer>
  );
}

// The heatmap draws one tile per distinct x and y pair: past these bounds of distinct x (columns) and y (rows) it shows its note instead of tiles.
const MAX_HEATMAP_COLUMNS = 100;
const MAX_HEATMAP_ROWS = 60;

export function Heatmap({ render, data, options }: { render: { x_axis_label?: string; y_axis_label?: string; show_cell_values?: boolean }; data: RowsData<HeatmapRow>; options?: WidgetOptions }) {
  if (data.rows.length === 0) return <WidgetEmpty />;
  const xs = [...new Set(data.rows.map((row) => row.x))];
  const ys = [...new Set(data.rows.map((row) => row.y))];
  // The heatmap draws one tile per distinct x and y pair, so an answer with more distinct columns or rows than a cell can draw shows the note instead of tiles.
  if (xs.length > MAX_HEATMAP_COLUMNS || ys.length > MAX_HEATMAP_ROWS)
    return (
      <Empty className={styles.empty}>
        <EmptyHeader>
          <EmptyTitle>Too much data to draw</EmptyTitle>
          <EmptyDescription>The data has too many columns or rows to draw.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  // The largest value over every row, walked instead of spread: a long answer with repeated coordinates must not become one call with a row per argument.
  let max = 1;
  for (const row of data.rows) {
    const value = row.value ?? 0;
    if (value > max) max = value;
  }
  // A pair is keyed by a nested Map (x, then y): a flat `${x}|${y}` key lets coordinates that carry a | collide ('a|b', 'c' and 'a', 'b|c').
  const at = new Map<string, Map<string, number | null>>();
  for (const row of data.rows) {
    const column = at.get(row.x) ?? new Map<string, number | null>();
    column.set(row.y, row.value);
    at.set(row.x, column);
  }
  const pick = options?.onPick;
  // Pickable tiles are real buttons, so the grid reads as a named group and not as one picture; without both axis labels the name keeps the one label there is, or falls back to the widget's own name.
  const name = [render.y_axis_label, render.x_axis_label].filter(Boolean).join(' by ') || 'Heatmap';
  return (
    <div className={styles.heatmap}>
      <div className={render.show_cell_values ? `${styles.heatGrid} ${styles.heatValues}` : styles.heatGrid} style={{ gridTemplateColumns: `auto repeat(${xs.length}, minmax(0, 1fr))` }} role={pick ? 'group' : 'img'} aria-label={name}>
        {ys.map((y, index) => (
          // Every other day is labelled, as GitHub's activity tiles do: seven labels would not fit a low cell.
          <Row key={y} label={index % 2 === 0 ? y : ''}>
            {xs.map((x) => {
              const value = at.get(x)?.get(y) ?? null;
              const level = value === null ? 0 : Math.ceil((value / max) * 4);
              const text = `${y} ${x}: ${value ?? 'no data'}`;
              // The value is drawn at the kit's label size and only in a tile wide enough for it (see .heatValue); the title and the button's name always carry it.
              const shown = render.show_cell_values && value !== null ? <span className={styles.heatValue}>{value}</span> : null;
              return pick ? (
                <button key={x} type="button" className={`${styles.heatCell} ${styles.heatButton}`} data-level={level} title={text} aria-label={`Show the data of ${text}`} onClick={() => pick({ x, y })}>
                  {shown}
                </button>
              ) : (
                <span key={x} className={styles.heatCell} data-level={level} title={text}>
                  {shown}
                </span>
              );
            })}
          </Row>
        ))}
      </div>
      <div className={styles.heatLegend}>
        <Text typography="micro" tone="muted" render={<span />}>
          Less
        </Text>
        {[0, 1, 2, 3, 4].map((level) => (
          <span key={level} className={styles.heatCell} data-level={level} aria-hidden="true" />
        ))}
        <Text typography="micro" tone="muted" render={<span />}>
          More
        </Text>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <Text typography="micro" tone="muted" render={<span />} className={styles.heatLabel}>
        {label}
      </Text>
      {children}
    </>
  );
}

const STATUS_VARIANT: Record<string, 'success' | 'destructive' | 'secondary'> = { Passed: 'success', Failed: 'destructive' };

// A status is any string the handler sent, so the variant is read only when the table has an entry of its own for it: a name like 'constructor' would otherwise pick up the key every object inherits and hand the badge something that is no variant. Everything else gets the default look.
function statusVariantOf(status: string): 'success' | 'destructive' | 'secondary' {
  return Object.prototype.hasOwnProperty.call(STATUS_VARIANT, status) ? STATUS_VARIANT[status] : 'secondary';
}

const isLink = (value: GridCellValue): value is GridLink => typeof value === 'object' && value !== null;

// The addresses a grid link may follow: http, https and the page's relative ones, resolved against the page's own address. Handler data is untrusted, so any other scheme (a data: or javascript: address) or an address that resolves to nothing draws as the cell's text without a link.
function linkIsFollowable(href: string): boolean {
  try {
    const url = new URL(href, window.location.href);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** A grid cell's value as plain text or number: a link gives its text. */
export function cellValueOf(value: GridCellValue): string | number | null {
  return isLink(value) ? value.text : value;
}

function GridValue({ value, column }: { value: GridCellValue; column: GridColumn }) {
  if (column.format === 'status')
    return (
      <Badge variant={statusVariantOf(String(cellValueOf(value)))} dot>
        {String(cellValueOf(value))}
      </Badge>
    );
  if (isLink(value) && linkIsFollowable(value.href))
    return (
      <Link href={value.href} external rel="noreferrer">
        <span className={styles.cellText} title={value.text}>
          {value.text}
        </span>
        <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
      </Link>
    );
  // A link whose address the page may not follow draws as its text.
  const text = isLink(value)
    ? String(value.text)
    : column.format === 'percent' && typeof value === 'number'
      ? `${(value * 100).toFixed(1)}%`
      : column.format === 'duration' && typeof value === 'number'
        ? `${Math.floor(value / 60)}m ${value % 60}s`
        : formatValue(value);
  // One line per cell: a long value ends in an ellipsis and keeps its full text in the title.
  return (
    <span className={styles.cellText} title={text}>
      {text}
    </span>
  );
}

export function GridWidget({ render, data }: { render: { columns: GridColumn[]; page_size?: number }; data: GridData }) {
  if (data.rows.length === 0) return <WidgetEmpty />;
  const rows = data.rows.slice(0, render.page_size ?? 10);
  return (
    <div className={styles.table}>
      <Table>
        {/* The table fits its cell: a status badge and a number keep the width they need, the text columns share the rest and end in an ellipsis. */}
        <colgroup>
          {render.columns.map((column) => (
            <col key={column.key} className={column.format === 'status' ? styles.statusColumn : column.align === 'end' ? styles.numberColumn : undefined} />
          ))}
        </colgroup>
        <TableHeader>
          <TableRow>
            {render.columns.map((column) => (
              <TableHead key={column.key} style={{ textAlign: column.align === 'end' ? 'end' : undefined }}>
                {column.title}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, rowIndex) => (
            <TableRow key={`${rowIndex}-${String(cellValueOf(row[0] ?? null))}`}>
              {render.columns.map((column, index) => (
                <TableCell key={column.key} style={{ textAlign: column.align === 'end' ? 'end' : undefined }}>
                  <GridValue value={row[index] ?? null} column={column} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function MarkdownCard({ render, label = 'Note' }: { render: { body: string }; label?: string }) {
  return (
    <CellScroll label={label}>
      <div className={styles.markdown}>
        {render.body.split(/\n{2,}/).map((paragraph) => (
          <Text key={paragraph} render={<p />}>
            {paragraph}
          </Text>
        ))}
      </div>
    </CellScroll>
  );
}

/** Draw one widget from its type, `render` options and data. */
export function renderWidget(type: WidgetType, render: unknown, data: unknown, valueFormat?: ValueFormat, options?: WidgetOptions): ReactNode {
  const r = render as never;
  const d = data as never;
  switch (type) {
    case 'metric_card':
      return <MetricCard render={r} data={d} value_format={valueFormat} />;
    case 'summary_card':
      return <SummaryCard data={d} value_format={valueFormat} label={options?.label} />;
    case 'ranked_list_card':
      return <RankedListCard render={r} data={d} value_format={valueFormat} label={options?.label} />;
    case 'progress_list_card':
      return <ProgressListCard data={d} value_format={valueFormat} label={options?.label} />;
    case 'cartesian_chart':
      return <CartesianChart render={r} data={d} valueFormat={valueFormat} options={options} />;
    case 'pie_chart':
      return <PieChartWidget render={r} data={d} />;
    case 'heatmap':
      return <Heatmap render={r} data={d} options={options} />;
    case 'grid':
      return <GridWidget render={r} data={d} />;
    case 'markdown_card':
      return <MarkdownCard render={r} label={options?.label} />;
  }
}
