import { useMemo, useState } from 'react';
import { Text, ToggleGroup, ToggleGroupItem } from '@gears-frontx/ui-kit';

import { PRODUCT_ANALYTICS } from './cells';
import type { DashboardConfig, DashboardParams } from './contract';
import { Dashboard } from './Dashboard';
import { MOCK_HANDLERS, mockHandlers, type MockMode } from './mockHandlers';
import styles from './widgets.module.css';

/*
 * Draft widget gallery: one cell per widget type of the #27 catalog, each
 * fed by a mock product handler. The state switch makes every handler answer
 * with data, with nothing, never, or with a failure, to show who owns which
 * state: the widget its empty state, the dashboard root loading and failure.
 */

export const TYPE_OF: Record<string, string> = {
  visits: 'metric_card',
  summary: 'summary_card',
  contributors: 'ranked_list_card',
  goals: 'progress_list_card',
  traffic: 'cartesian_chart · area',
  target: 'cartesian_chart · bar and line',
  mix: 'pie_chart · donut',
  tokens: 'heatmap',
  builds: 'grid',
  note: 'markdown_card',
};

export const GALLERY: DashboardConfig = {
  title: 'Widgets',
  cells: PRODUCT_ANALYTICS.cells
    .filter((cell) => cell.id in TYPE_OF)
    .map((cell) => ({ ...cell, description: `${TYPE_OF[cell.id]} · ${cell.size} · ${cell.height ?? 'low'}` })),
};

export const STATES: { value: MockMode; label: string }[] = [
  { value: 'data', label: 'Data' },
  { value: 'loading', label: 'Loading' },
  { value: 'empty', label: 'Empty' },
  { value: 'error', label: 'Error' },
];

const PARAMS: DashboardParams = { period: '30d' };

export function WidgetsPage() {
  const [mode, setMode] = useState<MockMode>('data');
  const handlers = useMemo(() => mockHandlers(Object.fromEntries(Object.keys(MOCK_HANDLERS).map((key) => [key, mode]))), [mode]);
  return (
    <div className={styles.page}>
      <Text render={<p />} className={styles.note}>
        Draft widgets for FrontX dashboards, one per widget type of the dashboard design (gears-frontx-templates#27). A widget never
        fetches: the product registers a data handler per cell, the dashboard root calls it and hands the result to the widget. Cells
        name a size class and a height on the UI kit Grid. Data comes from mock handlers.
      </Text>
      <div className={styles.toolbar}>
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
      <Dashboard key={mode} config={GALLERY} handlers={handlers} params={PARAMS} />
    </div>
  );
}
