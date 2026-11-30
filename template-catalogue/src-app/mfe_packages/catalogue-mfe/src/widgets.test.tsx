import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { defaultGridConfig } from '@gears-frontx/ui-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DASHBOARDS } from './pages/widgets/cells';
import type { CartesianData, DashboardCell, DashboardConfig, DashboardParams, DataHandlers, GridCellValue, GridColumn, MetricCardData, PieData, RowsData, WidgetType } from './pages/widgets/contract';
import { Dashboard } from './pages/widgets/Dashboard';
import { dataTableOf } from './pages/widgets/WidgetDataDialog';
import { MOCK_HANDLERS, mockHandlers } from './pages/widgets/mockHandlers';
import { GridWidget, Heatmap, renderWidget } from './pages/widgets/widgets';
import en from './screens/catalogue/i18n/en.json';
import { renderCatalogueAt } from './test-support/renderCatalogueAt';

afterEach(() => {
  window.history.replaceState(null, '', '/');
  vi.useRealTimers();
});

/** The widget types the contract declares (its `WidgetSpec` union, spelled out because a type gives no runtime list). */
const CONTRACT_TYPES: WidgetType[] = ['metric_card', 'summary_card', 'ranked_list_card', 'progress_list_card', 'cartesian_chart', 'pie_chart', 'heatmap', 'grid', 'markdown_card'];
/** The height classes of the kit's Grid items (the kit declares them as the `GridHeightClass` type only). */
const GRID_HEIGHTS = ['low', 'high'];
/** The demo's params, as the pages send them. */
const PARAMS: DashboardParams = { period: '30d' };
/** The timeout for a wait that rides out the mock handlers' 600 ms delay, with room to spare over the 1000 ms default. */
const ANSWER_TIMEOUT = { timeout: 4000 };

/** The one widget type each named handler feeds: built from the demo dashboards' cells. */
function typeOfHandler(): Map<string, WidgetType> {
  const types = new Map<string, WidgetType>();
  for (const cell of Object.values(DASHBOARDS).flatMap((config) => config.cells)) {
    if (!cell.handler) continue;
    const known = types.get(cell.handler);
    expect(known === undefined || known === cell.widget, `handler ${cell.handler} feeds both a ${known} and a ${cell.widget}`).toBe(true);
    types.set(cell.handler, cell.widget);
  }
  return types;
}

/** Holds `data` to the shape the contract declares for `type`, the shape the widget's renderer reads. */
function expectContractShape(type: WidgetType, data: unknown): void {
  if (type === 'metric_card') {
    const metric = data as MetricCardData;
    expect('value' in metric).toBe(true);
    if (metric.value !== null) expect(typeof metric.value).toBe('number');
    if (metric.sparkline !== undefined) expect(Array.isArray(metric.sparkline)).toBe(true);
  } else if (type === 'cartesian_chart') {
    const chart = data as CartesianData;
    expect(Array.isArray(chart.series)).toBe(true);
    for (const series of chart.series) {
      expect(typeof series.name).toBe('string');
      expect(Array.isArray(series.points)).toBe(true);
    }
  } else if (type === 'pie_chart') {
    expect(Array.isArray((data as PieData).slices)).toBe(true);
  } else {
    expect(Array.isArray((data as RowsData<unknown>).rows)).toBe(true);
  }
}

/** The no-data answer the contract's renderers draw as their empty state, per widget type. */
function emptyAnswerOf(type: WidgetType): unknown {
  if (type === 'metric_card') return { value: null };
  if (type === 'cartesian_chart') return { series: [] };
  if (type === 'pie_chart') return { slices: [] };
  return { rows: [] };
}

describe('mock handlers', () => {
  it('feed every widget type that draws data, and every handler they name exists', () => {
    const types = typeOfHandler();
    // Every named handler is a mock handler, and every mock handler feeds a cell.
    for (const cell of Object.values(DASHBOARDS).flatMap((config) => config.cells)) {
      if (cell.widget === 'markdown_card') expect(cell.handler, 'the markdown card draws no data and names no handler').toBeUndefined();
      else expect(MOCK_HANDLERS[cell.handler as string], `handler ${cell.handler} of the ${cell.widget} cell ${cell.id}`).toBeTypeOf('function');
    }
    for (const key of Object.keys(MOCK_HANDLERS)) expect(types.has(key), `mock handler ${key} feeds no cell`).toBe(true);
    // Every type of the contract but the text card is on the dashboard.
    for (const type of CONTRACT_TYPES) {
      if (type === 'markdown_card') continue;
      expect([...types.values()]).toContain(type);
    }
  });

  it('answer in data mode with the shape the contract declares for their widget', async () => {
    vi.useFakeTimers();
    const types = typeOfHandler();
    const answers = Object.entries(MOCK_HANDLERS).map(([key, handler]) => handler(PARAMS, new AbortController().signal).then((data) => [key, data] as const));
    await vi.advanceTimersByTimeAsync(1000);
    for (const [key, data] of await Promise.all(answers)) {
      const type = types.get(key);
      expect(type, `mock handler ${key}`).toBeDefined();
      expectContractShape(type as WidgetType, data);
    }
  });

  it('answer in empty mode with the no-data shape of the same family as their data', async () => {
    vi.useFakeTimers();
    const types = typeOfHandler();
    const handlers = mockHandlers(Object.fromEntries(Object.keys(MOCK_HANDLERS).map((key) => [key, 'empty' as const])));
    const answers = Object.keys(MOCK_HANDLERS).map((key) => handlers[key](PARAMS, new AbortController().signal).then((data) => [key, data] as const));
    await vi.advanceTimersByTimeAsync(1000);
    for (const [key, data] of await Promise.all(answers)) {
      expect(data, `empty answer of ${key}`).toEqual(emptyAnswerOf(types.get(key) as WidgetType));
    }
  });

  it('answer in error mode with a failure that names the handler', async () => {
    vi.useFakeTimers();
    const handlers = mockHandlers(Object.fromEntries(Object.keys(MOCK_HANDLERS).map((key) => [key, 'error' as const])));
    const failures = Object.keys(MOCK_HANDLERS).map((key) => expect(handlers[key](PARAMS, new AbortController().signal)).rejects.toThrow(key));
    await vi.advanceTimersByTimeAsync(1000);
    await Promise.all(failures);
  });

  it('never answer in loading mode', async () => {
    vi.useFakeTimers();
    const handlers = mockHandlers(Object.fromEntries(Object.keys(MOCK_HANDLERS).map((key) => [key, 'loading' as const])));
    const probe = handlers.visits(PARAMS, new AbortController().signal);
    let settled = false;
    probe.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    await vi.advanceTimersByTimeAsync(5000);
    expect(settled).toBe(false);
  });
});

describe('dashboard cells', () => {
  it('name only widget types the contract knows and sizes and heights the Grid accepts', () => {
    const sizes = Object.keys(defaultGridConfig.sizes);
    for (const cell of Object.values(DASHBOARDS).flatMap((config) => config.cells)) {
      expect(CONTRACT_TYPES, `widget of ${cell.id}`).toContain(cell.widget);
      expect(sizes, `size of ${cell.id}`).toContain(cell.size);
      if (cell.height !== undefined) expect(GRID_HEIGHTS, `height of ${cell.id}`).toContain(cell.height);
    }
  });
});

describe('widget examples page', () => {
  it('draws the data the handlers answer with, and shows the failure inside the cells when they answer with an error, the page staying up', async () => {
    renderCatalogueAt('/examples/widgets');
    const page = await screen.findByTestId('catalogue-page');
    expect(await within(page).findByRole('heading', { level: 1, name: en['label.widget-examples'] })).toBeTruthy();
    // A handler answered: the At a glance cell (the product `summary` handler) carries the answer of the 30d params in its period row.
    expect(await within(page).findByText('Last 30 days', {}, ANSWER_TIMEOUT)).toBeTruthy();

    fireEvent.click(within(page).getByRole('button', { name: 'Error' }));
    const alerts = await within(page).findAllByRole('alert', {}, ANSWER_TIMEOUT);
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0].textContent).toContain('This widget cannot be shown');
    expect(within(page).getByRole('heading', { level: 1, name: en['label.widget-examples'] })).toBeTruthy();
  });

  it('shows the empty state of the widgets when the handlers answer with nothing, the page staying up', async () => {
    renderCatalogueAt('/examples/widgets');
    const page = await screen.findByTestId('catalogue-page');
    expect(await within(page).findByRole('heading', { level: 1, name: en['label.widget-examples'] })).toBeTruthy();

    fireEvent.click(within(page).getByRole('button', { name: 'Empty' }));
    expect((await within(page).findAllByText('No data to show', {}, ANSWER_TIMEOUT)).length).toBeGreaterThan(0);
    expect(within(page).queryAllByRole('alert')).toEqual([]);
    expect(within(page).getByRole('heading', { level: 1, name: en['label.widget-examples'] })).toBeTruthy();
  });

  it('renders the not-found page for a slug that names no page of the Examples section', async () => {
    renderCatalogueAt('/examples/no-such-page');
    expect(await screen.findByTestId('catalogue-not-found')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: en.not_found_title })).toBeTruthy();
  });
});

/**
 * Two cells fed by test-local handlers, so a test can decide when and how each
 * handler settles and can break one cell while the other keeps its answer: the
 * pages' mock handlers always respect the abort signal and never fail a single
 * refresh.
 */
const PROBE_CELL: DashboardCell = { id: 'probe', title: 'Visits', size: 'small', widget: 'metric_card', render: {}, handler: 'probe' };
const ONE_CELL_CONFIG: DashboardConfig = { title: 'One cell', cells: [PROBE_CELL] };
/** The cell next to a failing one: a summary card whose answer arrives at once. */
const OK_CELL: DashboardCell = { id: 'ok', title: 'Answered', size: 'small', widget: 'summary_card', render: {}, handler: 'good' };
const GOOD_HANDLERS: DataHandlers = { good: () => Promise.resolve({ rows: [{ label: 'Period', value: 'Last 7 days' }] }) };
/** A chart cell whose renderer reads `series` off the answer. */
const CHART_CELL: DashboardCell = {
  id: 'chart',
  title: 'Chart',
  size: 'medium',
  widget: 'cartesian_chart',
  render: { series: [{ name: 'Visits', type: 'bar' }], x_axis: { type: 'category' } },
  handler: 'chart',
};

describe('widget pages', () => {
  it('pairs every point of a scatter series with its own x in the data dialog', async () => {
    renderCatalogueAt('/examples/dashboard');
    const page = await screen.findByTestId('catalogue-page');
    fireEvent.click(await within(page).findByRole('button', { name: 'Audience insights' }, ANSWER_TIMEOUT));
    // The same deterministic answer the cell's handler draws, so the test knows one point of the second series.
    const data = (await MOCK_HANDLERS.accountActivity(PARAMS, new AbortController().signal)) as CartesianData;
    const { x, y } = data.series[1].points[0];
    fireEvent.click(await within(page).findByRole('button', { name: 'Show the data of Account activity' }, ANSWER_TIMEOUT));
    const dialog = screen.getByRole('dialog');
    await waitFor(
      () => {
        const match = within(dialog)
          .getAllByRole('row')
          .find((row) => {
            const text = row.textContent ?? '';
            return text.includes('Returning') && text.includes(String(x)) && text.includes(String(y));
          });
        expect(match, `no dialog row holds the Returning point ${x}, ${y}`).toBeTruthy();
      },
      { timeout: 4000 },
    );
  });

  it('shows a progress row goal as its value and its label, and no cell as an object', async () => {
    renderCatalogueAt('/examples/widgets');
    const page = await screen.findByTestId('catalogue-page');
    expect(await within(page).findByText('Activated accounts', {}, ANSWER_TIMEOUT)).toBeTruthy();
    fireEvent.click(within(page).getByRole('button', { name: 'Show the data of Monthly goals' }));
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('Break-even')).toBeTruthy();
    expect(within(dialog).getByText('2,800')).toBeTruthy();
    expect(dialog.textContent).not.toContain('[object Object]');
  });

  it('keeps the pickable heatmap tiles reachable as buttons inside a named group', async () => {
    renderCatalogueAt('/examples/widgets');
    const page = await screen.findByTestId('catalogue-page');
    const grid = await within(page).findByRole('group', { name: 'Day by Week' }, ANSWER_TIMEOUT);
    expect(within(grid).getAllByRole('button').length).toBeGreaterThan(0);
  });

  it('names every pickable heatmap tile with its value and draws the value, when asked for, apart from the tile itself', () => {
    const rows = [
      { x: '09', y: 'Mon', value: 14 },
      { x: '10', y: 'Mon', value: null },
    ];
    const { rerender } = render(<Heatmap render={{ x_axis_label: 'Hour', y_axis_label: 'Day', show_cell_values: true }} data={{ rows }} options={{ onPick: () => {} }} />);
    const grid = screen.getByRole('group', { name: 'Day by Hour' });
    const valued = within(grid).getByRole('button', { name: 'Show the data of Mon 09: 14' });
    // The value sits in an element of its own, which the stylesheet sizes and hides in a tile too narrow for it; the tile's name keeps it either way.
    expect(valued.textContent).toBe('14');
    expect(valued.firstElementChild?.textContent).toBe('14');
    expect([...valued.childNodes].some((node) => node.nodeType === Node.TEXT_NODE)).toBe(false);
    expect(within(grid).getByRole('button', { name: 'Show the data of Mon 10: no data' }).textContent).toBe('');
    // Without show_cell_values no tile carries text.
    rerender(<Heatmap render={{ x_axis_label: 'Hour', y_axis_label: 'Day' }} data={{ rows }} options={{ onPick: () => {} }} />);
    for (const tile of within(screen.getByRole('group', { name: 'Day by Hour' })).getAllByRole('button')) expect(tile.textContent).toBe('');
  });

  it('makes a list that scrolls inside its cell a named region in the tab order, and leaves a list that fits alone', () => {
    const cell: DashboardCell = { id: 'glance', title: 'At a glance', size: 'small', widget: 'summary_card', render: {}, handler: 'glance' };
    const data = { rows: [{ label: 'Period', value: 'Last 30 days' }] };
    // jsdom lays nothing out, so the box's scroll and client heights are set by hand: first a list taller than its box, then one that fits.
    const scrollHeight = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(400);
    const clientHeight = vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(120);
    try {
      const view = render(<>{renderWidget(cell.widget, cell.render, data, undefined, { label: cell.title })}</>);
      const region = screen.getByRole('region', { name: 'At a glance' });
      expect(region.tabIndex).toBe(0);
      expect(within(region).getByText('Last 30 days')).toBeTruthy();
      view.unmount();
      scrollHeight.mockReturnValue(120);
      render(<>{renderWidget(cell.widget, cell.render, data, undefined, { label: cell.title })}</>);
      expect(screen.queryByRole('region')).toBeNull();
      expect(screen.getByText('Last 30 days').closest('[tabindex]')).toBeNull();
    } finally {
      scrollHeight.mockRestore();
      clientHeight.mockRestore();
    }
  });

  it('shows the cell failure and a retry in the larger view when a refresh fails while it is open', async () => {
    let calls = 0;
    const handlers: DataHandlers = {
      probe: () => {
        calls += 1;
        return calls === 1 ? Promise.resolve<MetricCardData>({ value: 111 }) : Promise.reject(new Error('probe: the service did not answer'));
      },
    };
    render(<Dashboard config={ONE_CELL_CONFIG} handlers={handlers} params={PARAMS} />);
    expect(await screen.findByText('111')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Visits larger' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Refresh Visits' }));
    expect(await within(dialog).findByText('This widget cannot be shown')).toBeTruthy();
    expect(within(dialog).getByText('probe: the service did not answer')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('keeps the newer answer when a handler that ignores the abort signal settles an older request late', async () => {
    const settleFirst: ((data: MetricCardData) => void)[] = [];
    let calls = 0;
    const handlers: DataHandlers = {
      probe: () => {
        calls += 1;
        // The first request never reads the abort signal and resolves only when the test lets it, after the second one has answered.
        if (calls === 1) return new Promise<MetricCardData>((resolve) => settleFirst.push(resolve));
        return Promise.resolve<MetricCardData>({ value: 222 });
      },
    };
    const view = render(<Dashboard config={ONE_CELL_CONFIG} handlers={handlers} params={PARAMS} />);
    await waitFor(() => expect(calls).toBe(1));
    view.rerender(<Dashboard config={ONE_CELL_CONFIG} handlers={handlers} params={{ period: '7d' }} />);
    expect(await screen.findByText('222')).toBeTruthy();
    settleFirst[0]({ value: 111 });
    await waitFor(() => expect(screen.queryByLabelText('Loading')).toBeNull());
    expect(screen.getByText('222')).toBeTruthy();
  });

  it('names the container steps a group on the dashboard page', async () => {
    renderCatalogueAt('/examples/dashboard');
    expect(await screen.findByRole('group', { name: 'Container steps' }, ANSWER_TIMEOUT)).toBeTruthy();
  });

  it('keeps a handler that throws the moment it is called inside its own cell, the other cells drawing on', async () => {
    const handlers: DataHandlers = {
      ...GOOD_HANDLERS,
      probe: () => {
        throw new Error('probe: the handler threw at once');
      },
    };
    render(<Dashboard config={{ title: 'Two cells', cells: [PROBE_CELL, OK_CELL] }} handlers={handlers} params={PARAMS} />);
    const failure = await screen.findByRole('alert');
    expect(failure.textContent).toContain('This widget cannot be shown');
    expect(failure.textContent).toContain('probe: the handler threw at once');
    // The cell beside the failed one keeps its answer; the page does not fall over.
    expect(screen.getByText('Last 7 days')).toBeTruthy();
  });

  it('keeps an answer of the wrong shape inside its own cell, the other cells drawing on', async () => {
    let chartCalls = 0;
    const handlers: DataHandlers = {
      ...GOOD_HANDLERS,
      // An empty object is no chart answer: the renderer and the data table read `series` off it. The second call answers well.
      chart: () => {
        chartCalls += 1;
        return Promise.resolve(chartCalls === 1 ? ({} as unknown as MetricCardData) : { series: [{ name: 'Visits', points: [{ x: 'Mon', y: 3 }] }] });
      },
      // No metric at all: the metric card reads `value` off its answer.
      probe: () => Promise.resolve(null as unknown as MetricCardData),
    };
    render(<Dashboard config={{ title: 'Three cells', cells: [CHART_CELL, PROBE_CELL, OK_CELL] }} handlers={handlers} params={PARAMS} />);
    const failures = await screen.findAllByRole('alert', {}, ANSWER_TIMEOUT);
    expect(failures).toHaveLength(2);
    for (const failure of failures) expect(failure.textContent).toContain('This widget cannot be shown');
    expect(screen.getByText('Last 7 days')).toBeTruthy();
    // Try again in the chart cell clears the caught failure, mounts the cell anew and calls its handler again; the metric cell stays failed.
    fireEvent.click(within(failures[0]!).getByRole('button', { name: 'Try again' }));
    // The call starts one tick in, so the second call is counted once its answer has drawn. The chart draws again; recharts lays nothing out in jsdom, so the recovered body, not the drawing, is the proof.
    await waitFor(() => expect(within(screen.getByText('Chart').closest('[data-fx-grid-item]') as HTMLElement).queryByRole('alert')).toBeNull(), ANSWER_TIMEOUT);
    expect(chartCalls).toBe(2);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('recovers a cell whose handler rejected once when that cell tries again, the other cells never failing', async () => {
    let calls = 0;
    const handlers: DataHandlers = {
      ...GOOD_HANDLERS,
      probe: () => {
        calls += 1;
        return calls === 1 ? Promise.reject(new Error('probe: the service did not answer')) : Promise.resolve<MetricCardData>({ value: 9 });
      },
    };
    render(<Dashboard config={{ title: 'Two cells', cells: [PROBE_CELL, OK_CELL] }} handlers={handlers} params={PARAMS} />);
    const failure = await screen.findByRole('alert');
    expect(failure.textContent).toContain('probe: the service did not answer');
    expect(screen.getByText('Last 7 days')).toBeTruthy();
    fireEvent.click(within(failure).getByRole('button', { name: 'Try again' }));
    // The call starts one tick in, so the second call is counted once its answer has drawn.
    expect(await screen.findByText('9', {}, ANSWER_TIMEOUT)).toBeTruthy();
    expect(calls).toBe(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Last 7 days')).toBeTruthy();
  });
});

/**
 * The handler's answer is untrusted input: a chart with more points than a
 * page can afford to join by scanning, a link whose address the reader's page
 * must not follow, a status string that collides with an inherited key of an
 * ordinary object, and a heatmap whose distinct columns or rows outgrow what
 * its cell can draw.
 */
describe('widget pages, untrusted handler data', () => {
  const joinCell: DashboardCell = {
    id: 'join',
    title: 'Join',
    size: 'medium',
    widget: 'cartesian_chart',
    render: { series: [{ name: 'Orders', type: 'bar' }, { name: 'Visits', type: 'line' }], x_axis: { type: 'category' } },
    handler: 'join',
  };

  it('joins the series of a cartesian chart on x and puts a null where a series has no point', () => {
    // The rows follow the x values of the first series: an x only a later series has draws no row of its own.
    const data: CartesianData = {
      series: [
        { name: 'Orders', points: [{ x: 'Mon', y: 1 }, { x: 'Tue', y: 2 }, { x: 'Wed', y: 3 }] },
        { name: 'Visits', points: [{ x: 'Tue', y: 20 }, { x: 'Thu', y: 40 }] },
      ],
    };
    expect(dataTableOf(joinCell, data)).toEqual({
      columns: ['x', 'Orders', 'Visits'],
      rows: [
        ['Mon', 1, null],
        ['Tue', 2, 20],
        ['Wed', 3, null],
      ],
    });
  });

  it('builds the data table of series of 20000 points without a test timeout', () => {
    // The MFE suite's own test timeout is 120 s (a cold start budget), so this test pins a tighter one: a join that rescans every series for every x of the first blows past it, a join that reads each series once does not.
    const left = Array.from({ length: 20000 }, (_, index) => ({ x: index, y: index % 7 }));
    const rest = Array.from({ length: 19 }, (_, seriesIndex) => ({
      name: `Series ${seriesIndex}`,
      points: Array.from({ length: 20000 }, (_, index) => ({ x: index + seriesIndex + 0.5, y: index % 5 })),
    }));
    const table = dataTableOf(joinCell, { series: [{ name: 'Orders', points: left }, ...rest] });
    expect(table?.columns).toHaveLength(21);
    expect(table?.rows).toHaveLength(20000);
    expect(table?.rows[19999]).toEqual([19999, 19999 % 7, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null]);
  }, 2000);

  it('renders a grid link cell whose address the page may follow as a link and the rest as text', () => {
    const columns: GridColumn[] = [{ key: 'name', title: 'Name' }, { key: 'report', title: 'Report' }];
    const rows: GridCellValue[][] = [
      ['data address', { text: 'Data report', href: 'data:text/html,hi' }],
      ['script address', { text: 'Script report', href: 'javascript:alert(1)' }],
      ['web address', { text: 'Web report', href: 'https://example.com/runs/1' }],
      ['relative address', { text: 'Relative report', href: 'reports/monthly' }],
    ];
    render(<GridWidget render={{ columns }} data={{ rows }} />);
    expect(screen.getByText('Data report').closest('a')).toBeNull();
    expect(screen.getByText('Script report').closest('a')).toBeNull();
    expect(screen.getByRole('link', { name: /Web report/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Relative report/ })).toBeTruthy();
  });

  it('renders a status that names an inherited key with the default badge look and no error', () => {
    render(<GridWidget render={{ columns: [{ key: 'check', title: 'Check', format: 'status' }] }} data={{ rows: [['constructor'], ['Skipped']] }} />);
    const constructed = screen.getByText('constructor');
    // The default look is what a status with no entry of its own gets (secondary), and no class of another look leaks in.
    expect(constructed.className).toBe(screen.getByText('Skipped').className);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('draws a note instead of tiles when the heatmap has more distinct x or y values than the bound', () => {
    const columns = Array.from({ length: 101 }, (_, index) => `x${index}`);
    const rows = columns.map((x) => ({ x, y: 'Mon', value: 1 }));
    const { unmount } = render(<Heatmap render={{ x_axis_label: 'Hour', y_axis_label: 'Day' }} data={{ rows }} />);
    expect(screen.getByText('The data has too many columns or rows to draw.')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(document.querySelectorAll('[data-level]')).toHaveLength(0);
    unmount();

    const lines = Array.from({ length: 61 }, (_, index) => `y${index}`);
    render(<Heatmap render={{ x_axis_label: 'Hour', y_axis_label: 'Day' }} data={{ rows: lines.map((y) => ({ x: '09', y, value: 1 })) }} />);
    expect(screen.getByText('The data has too many columns or rows to draw.')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(document.querySelectorAll('[data-level]')).toHaveLength(0);
  });
});
