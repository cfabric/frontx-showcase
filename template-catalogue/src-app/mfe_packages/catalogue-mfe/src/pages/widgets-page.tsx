import { useMemo, useState, type CSSProperties } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Text, ToggleGroup, ToggleGroupItem } from '@gears-frontx/ui-kit';

import { Section } from '../shared';
import styles from './grid-page.module.css';
import { ALL_WIDGETS, DASHBOARDS, describe } from './widgets/cells';
import type { DashboardConfig, DashboardParams } from './widgets/contract';
import { MOCK_HANDLERS, mockHandlers, type MockMode } from './widgets/mockHandlers';
import { DashboardStage, FIT, StepScale, WidthPicker, type WidthChoice } from './widgets/stage';
import { STATES } from './widgets/WidgetsPage';
import widgetStyles from './widgets/widgets.module.css';

/*
 * Every draft widget on one page, laid out the way the Grid foundations page
 * shows the Grid: a container width to choose, fixed or flexible spans, and a
 * state switch for the mock handlers, then the widget types and who draws
 * which state.
 */

const PARAMS: DashboardParams = { period: '30d' };

const TYPES: { type: string; example: string; render: string; data: string }[] = [
  { type: 'metric_card', example: 'Visits, Response time (ms), Lead time (h), Revenue pulse', render: 'value_label?', data: '{ value, previous_value?, sparkline? }' },
  { type: 'summary_card', example: 'At a glance, Delivery', render: 'none', data: '{ rows: [{ label, value }] }' },
  { type: 'ranked_list_card', example: 'Top contributors, Top pages', render: 'value_label, secondary_label?', data: '{ rows: [{ label, value, secondary? }] }' },
  { type: 'progress_list_card', example: 'Monthly goals, Monthly target, Release readiness', render: 'none', data: '{ rows: [{ label, current, target, goal?: { value, label } }] }' },
  {
    type: 'cartesian_chart',
    example: 'area, bar and line target, line and dashed target, stacked bars, scatter, bars with a second axis, two lines on two axes, bars with values and tilted ticks',
    render:
      "series[{ name, type, y_axis?, stack_group?, label? }], x_axis{ type, label?, tick_labels?: 'auto' | 'every', tick_angle?: 0 | -45 | -90 }, y_axis_secondary?{ label?, unit? }, legend_position?, value_labels?: 'auto' | 'always' | 'never'",
    data: '{ series: [{ name, points: [{ x, y }] }] }',
  },
  { type: 'pie_chart', example: 'Traffic mix (donut), Channel share and Build results (pie)', render: 'radius?, legend_position?', data: '{ slices: [{ label, value }] }' },
  { type: 'heatmap', example: 'Token activity, Pull requests by hour (with values)', render: 'x_axis_label?, y_axis_label?, show_cell_values?', data: '{ rows: [{ x, y, value }] }' },
  { type: 'grid', example: 'Build activity, Pages (number, duration, percent, links, long text cut to one line)', render: 'columns[{ key, title, align?, format? }], page_size?', data: '{ rows: [[...cells]] }, a cell is a value or { text, href }' },
  { type: 'markdown_card', example: 'About this dashboard', render: 'body', data: 'none' },
];

const OWNERS: { state: string; owner: string; text: string }[] = [
  { state: 'Loading', owner: 'Dashboard root', text: 'Skeleton in the cell while the handler runs' },
  { state: 'Data', owner: 'Widget', text: 'Draws what the handler returned' },
  { state: 'Empty', owner: 'Widget', text: 'No data to show' },
  { state: 'Error', owner: 'Dashboard root', text: 'This widget cannot be shown, with Try again; other cells keep drawing' },
];

const COMPOSITIONS: { value: string; label: string; config: DashboardConfig }[] = [
  { value: 'all', label: 'All widgets', config: ALL_WIDGETS },
  { value: 'product', label: DASHBOARDS.product.title, config: DASHBOARDS.product },
  { value: 'delivery', label: DASHBOARDS.delivery.title, config: DASHBOARDS.delivery },
  { value: 'audience', label: DASHBOARDS.audience.title, config: DASHBOARDS.audience },
];

function Playground() {
  const [mode, setMode] = useState<MockMode>('data');
  const [spans, setSpans] = useState('flexible');
  const [composition, setComposition] = useState('all');
  const [choice, setChoice] = useState<WidthChoice>(FIT);
  const [shownWidth, setShownWidth] = useState(0);
  const handlers = useMemo(() => mockHandlers(Object.fromEntries(Object.keys(MOCK_HANDLERS).map((key) => [key, mode]))), [mode]);
  const config = COMPOSITIONS.find((item) => item.value === composition)?.config ?? ALL_WIDGETS;

  return (
    <div className={styles.playground}>
      <div className={styles.controls}>
        <div className={styles.control}>
          <Text typography="label" render={<span />}>
            Widgets
          </Text>
          <ToggleGroup aria-label="Widgets" variant="outline" size="sm" spacing={0} value={[composition]} onValueChange={(value) => value[0] && setComposition(value[0])}>
            {COMPOSITIONS.map((item) => (
              <ToggleGroupItem key={item.value} value={item.value}>
                {item.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className={styles.control}>
          <Text typography="label" render={<span />}>
            Handler answers with
          </Text>
          <ToggleGroup aria-label="Handler answers with" variant="outline" size="sm" spacing={0} value={[mode]} onValueChange={(value) => value[0] && setMode(value[0] as MockMode)}>
            {STATES.map((state) => (
              <ToggleGroupItem key={state.value} value={state.value}>
                {state.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className={styles.control}>
          <Text typography="label" render={<span />}>
            Spans
          </Text>
          <ToggleGroup aria-label="Spans" variant="outline" size="sm" spacing={0} value={[spans]} onValueChange={(value) => value[0] && setSpans(value[0])}>
            <ToggleGroupItem value="fixed">Fixed</ToggleGroupItem>
            <ToggleGroupItem value="flexible">Flexible</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <WidthPicker value={choice} onChange={setChoice} shownWidth={shownWidth} />
      </div>
      <StepScale width={shownWidth} />
      <DashboardStage
        key={`${composition}-${mode}`}
        config={composition === 'all' ? config : { ...config, cells: config.cells.map((cell) => ({ ...cell, description: describe(cell) })) }}
        handlers={handlers}
        params={PARAMS}
        flexible={spans === 'flexible'}
        choice={choice}
        onWidth={setShownWidth}
      />
    </div>
  );
}

const NOTE: CSSProperties = { margin: 0, maxWidth: '72ch' };

export function WidgetCatalogPage() {
  return (
    <div className={styles.page}>
      <Text render={<p />} style={NOTE}>
        Draft dashboard widgets of the nine widget types of the dashboard design (gears-frontx-templates#27), in several render variants and sizes, built from kit
        components and placed on the kit Grid. A widget never fetches: the product registers a data handler for each cell,
        the dashboard root calls it and hands the result to the widget. Here the handlers are mocks.
      </Text>
      <Section title="All widgets">
        <Playground />
      </Section>
      <Section title="Widget types">
        <div className={styles.tableWrap}>
          <Table aria-label="Widget types" className={widgetStyles.typesTable}>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Example</TableHead>
                <TableHead>render</TableHead>
                <TableHead>Data from the handler</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {TYPES.map((row) => (
                <TableRow key={row.type}>
                  <TableCell>
                    <code>{row.type}</code>
                  </TableCell>
                  <TableCell>{row.example}</TableCell>
                  <TableCell>
                    <code>{row.render}</code>
                  </TableCell>
                  <TableCell>
                    <code>{row.data}</code>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>
      <Section title="Who draws which state">
        <div className={styles.tableWrap}>
          <Table aria-label="Who draws which state">
            <TableHeader>
              <TableRow>
                <TableHead>State</TableHead>
                <TableHead>Drawn by</TableHead>
                <TableHead>What the cell shows</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {OWNERS.map((row) => (
                <TableRow key={row.state}>
                  <TableCell>{row.state}</TableCell>
                  <TableCell>{row.owner}</TableCell>
                  <TableCell>{row.text}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>
    </div>
  );
}
