import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { defaultGridConfig } from '@gears-frontx/ui-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DASHBOARDS } from './pages/widgets/cells';
import type { CartesianData, DashboardCell, DashboardConfig, DashboardParams, DataHandlers, MetricCardData, PieData, RowsData, WidgetType } from './pages/widgets/contract';
import { Dashboard } from './pages/widgets/Dashboard';
import { MOCK_HANDLERS, mockHandlers } from './pages/widgets/mockHandlers';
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
    // A handler answered: the delivery summary's period row carries the answer of the 30d params.
    expect(await within(page).findByText('Last 30 days')).toBeTruthy();

    fireEvent.click(within(page).getByRole('button', { name: 'Error' }));
    const alerts = await within(page).findAllByRole('alert');
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0].textContent).toContain('This widget cannot be shown');
    expect(within(page).getByRole('heading', { level: 1, name: en['label.widget-examples'] })).toBeTruthy();
  });

  it('shows the empty state of the widgets when the handlers answer with nothing, the page staying up', async () => {
    renderCatalogueAt('/examples/widgets');
    const page = await screen.findByTestId('catalogue-page');
    expect(await within(page).findByRole('heading', { level: 1, name: en['label.widget-examples'] })).toBeTruthy();

    fireEvent.click(within(page).getByRole('button', { name: 'Empty' }));
    expect((await within(page).findAllByText('No data to show')).length).toBeGreaterThan(0);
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
 * One cell of the demo dashboard fed by a test-local handler, so a test can
 * decide when and how the handler settles: the pages' mock handlers always
 * respect the abort signal and never fail a single refresh.
 */
const PROBE_CELL: DashboardCell = { id: 'probe', title: 'Visits', size: 'small', widget: 'metric_card', render: {}, handler: 'probe' };
const ONE_CELL_CONFIG: DashboardConfig = { title: 'One cell', cells: [PROBE_CELL] };

describe('widget pages', () => {
  it('pairs every point of a scatter series with its own x in the data dialog', async () => {
    renderCatalogueAt('/examples/dashboard');
    const page = await screen.findByTestId('catalogue-page');
    fireEvent.click(within(page).getByRole('button', { name: 'Audience insights' }));
    // The same deterministic answer the cell's handler draws, so the test knows one point of the second series.
    const data = (await MOCK_HANDLERS.accountActivity(PARAMS, new AbortController().signal)) as CartesianData;
    const { x, y } = data.series[1].points[0];
    fireEvent.click(await within(page).findByRole('button', { name: 'Show the data of Account activity' }));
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
    expect(await within(page).findByText('Activated accounts')).toBeTruthy();
    fireEvent.click(within(page).getByRole('button', { name: 'Show the data of Monthly goals' }));
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('Break-even')).toBeTruthy();
    expect(within(dialog).getByText('2,800')).toBeTruthy();
    expect(dialog.textContent).not.toContain('[object Object]');
  });

  it('keeps the pickable heatmap tiles reachable as buttons inside a named group', async () => {
    renderCatalogueAt('/examples/widgets');
    const page = await screen.findByTestId('catalogue-page');
    const grid = await within(page).findByRole('group', { name: 'Day by Week' });
    expect(within(grid).getAllByRole('button').length).toBeGreaterThan(0);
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
    expect(await screen.findByRole('group', { name: 'Container steps' })).toBeTruthy();
  });
});
