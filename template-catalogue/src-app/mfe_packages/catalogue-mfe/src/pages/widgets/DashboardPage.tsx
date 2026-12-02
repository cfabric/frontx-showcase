import { useMemo, useState } from 'react';
import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockHeader, CodeBlockTitle, Heading, Text, ToggleGroup, ToggleGroupItem } from '@gears-frontx/ui-kit';

import { DASHBOARDS, PRODUCT_ANALYTICS } from './cells';
import type { DashboardParams } from './contract';
import { mockHandlers, type MockMode } from './mockHandlers';
import { DashboardStage, FIT, StepScale, WidthPicker, type WidthChoice } from './stage';
import gridStyles from '../grid-page.module.css';
import styles from './widgets.module.css';

/*
 * Draft dashboard on the new Grid: a product's dashboard config, its mock
 * handlers and the dashboard root. The period switch passes new params to
 * every handler; the failure switch breaks one handler only. Three dashboards and
 * a container width show how the Grid rearranges cells of every size.
 */

const HANDLER_SAMPLE = `// Product code: one handler per data the dashboard asks for.
// The widget never sees the backend, only what the handler returns.
const handlers: DataHandlers = {
  traffic: async ({ period }, signal) => {
    const response = await api.get(\`/analytics/visits?period=\${period}\`, { signal });
    return {
      series: [
        { name: 'Organic', points: response.days.map((day) => ({ x: day.date, y: day.organic })) },
        { name: 'Paid', points: response.days.map((day) => ({ x: day.date, y: day.paid })) },
      ],
    };
  },
};

// The dashboard: cells name a widget type, a size class and a handler.
const cell: DashboardCell = {
  id: 'traffic',
  title: 'Traffic over time',
  size: 'medium',
  height: 'high',
  widget: 'cartesian_chart',
  render: { series: [{ name: 'Organic', type: 'area' }, { name: 'Paid', type: 'area' }], x_axis: { type: 'time' } },
  handler: 'traffic',
};

<Dashboard config={config} handlers={handlers} params={{ period: '30d' }} />`;

export function DashboardPage() {
  const [dashboard, setDashboard] = useState('product');
  const [period, setPeriod] = useState<DashboardParams['period']>('30d');
  const [builds, setBuilds] = useState<MockMode>('data');
  const [choice, setChoice] = useState<WidthChoice>(FIT);
  const [shownWidth, setShownWidth] = useState(0);
  const params = useMemo<DashboardParams>(() => ({ period }), [period]);
  const handlers = useMemo(() => mockHandlers({ builds }), [builds]);
  const config = DASHBOARDS[dashboard] ?? PRODUCT_ANALYTICS;
  return (
    <div className={styles.page}>
      <div className={styles.dashboardHead}>
        <div>
          <Heading>{config.title}</Heading>
          <Text typography="meta" tone="muted" render={<p />}>
            Synthetic data · Nov 4, 2026 · flexible Grid
          </Text>
        </div>
        <div className={styles.toolbar}>
          <ToggleGroup aria-label="Dashboard" variant="outline" size="sm" spacing={0} value={[dashboard]} onValueChange={(value) => value[0] && setDashboard(value[0])}>
            {Object.entries(DASHBOARDS).map(([value, item]) => (
              <ToggleGroupItem key={value} value={value}>
                {item.title}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup aria-label="Period" variant="outline" size="sm" spacing={0} value={[period]} onValueChange={(value) => value[0] && setPeriod(value[0] as DashboardParams['period'])}>
            <ToggleGroupItem value="7d">Last 7 days</ToggleGroupItem>
            <ToggleGroupItem value="30d">Last 30 days</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup aria-label="Build activity handler" variant="outline" size="sm" spacing={0} value={[builds]} onValueChange={(value) => value[0] && setBuilds(value[0] as MockMode)}>
            <ToggleGroupItem value="data">Builds: data</ToggleGroupItem>
            <ToggleGroupItem value="empty">empty</ToggleGroupItem>
            <ToggleGroupItem value="error">fails</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
      <div className={gridStyles.controls}>
        <WidthPicker value={choice} onChange={setChoice} shownWidth={shownWidth} />
      </div>
      <StepScale width={shownWidth} />
      <DashboardStage key={dashboard} config={config} handlers={handlers} params={params} choice={choice} onWidth={setShownWidth} />
      {/* The kit CodeBlock with a title and a copy button; the height limit of the catalogue's CodeSample block, so a long file scrolls inside its frame. */}
      <div className={styles.handlerSample}>
        <CodeBlock>
          <CodeBlockHeader>
            <CodeBlockTitle>How the product wires it</CodeBlockTitle>
            <CodeBlockActions>
              <CodeBlockCopyButton value={HANDLER_SAMPLE} copyLabel="Copy" copiedLabel="Copied" />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent role="region" aria-label="How the product wires it">
            {HANDLER_SAMPLE}
          </CodeBlockContent>
        </CodeBlock>
      </div>
    </div>
  );
}
