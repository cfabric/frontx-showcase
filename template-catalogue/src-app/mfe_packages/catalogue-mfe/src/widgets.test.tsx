import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('reject a request whose signal was already aborted at once, and schedule no timer for it', async () => {
    vi.useFakeTimers();
    const handlers = mockHandlers({ visits: 'empty' });
    const controller = new AbortController();
    controller.abort();
    const add = vi.spyOn(controller.signal, 'addEventListener');
    let outcome: 'pending' | 'data' | 'aborted' = 'pending';
    handlers.visits(PARAMS, controller.signal).then(
      () => {
        outcome = 'data';
      },
      (error: unknown) => {
        // A DOMException is no Error instance in the runtime, so the name is read off it directly.
        outcome = (error as { name?: string }).name === 'AbortError' ? 'aborted' : 'data';
      },
    );
    // No timer may sit under a request that was never alive, and no listener may be attached to a signal that is already done.
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(outcome).toBe('aborted');
    expect(add).not.toHaveBeenCalled();
  });

  it('detach the abort listener when the wait finishes normally', async () => {
    vi.useFakeTimers();
    const handlers = mockHandlers({ visits: 'empty' });
    const controller = new AbortController();
    const add = vi.spyOn(controller.signal, 'addEventListener');
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    const probe = handlers.visits(PARAMS, controller.signal);
    expect(add).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(probe).resolves.toEqual({ value: null });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove.mock.calls[0]?.slice(0, 2)).toEqual(['abort', expect.any(Function)]);
  });

  it('settle a loading-mode request when its cell aborts it, so nothing is left pending', async () => {
    vi.useFakeTimers();
    const handlers = mockHandlers({ visits: 'loading' });
    const controller = new AbortController();
    let outcome: 'pending' | 'data' | 'aborted' = 'pending';
    handlers.visits(PARAMS, controller.signal).then(
      () => {
        outcome = 'data';
      },
      (error: unknown) => {
        // A DOMException is no Error instance in the runtime, so the name is read off it directly.
        outcome = (error as { name?: string }).name === 'AbortError' ? 'aborted' : 'data';
      },
    );
    await Promise.resolve();
    expect(outcome).toBe('pending');
    controller.abort();
    await Promise.resolve();
    expect(outcome).toBe('aborted');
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

  it('resets a caught failure when the request parameters change, so a valid answer draws after a misshapen one', async () => {
    // One period answers with no metric at all (the metric card throws reading `value` off it), the other with a valid one.
    const handlers: DataHandlers = {
      ...GOOD_HANDLERS,
      probe: (params) => (params.period === '30d' ? Promise.resolve(null as unknown as MetricCardData) : Promise.resolve<MetricCardData>({ value: 5 })),
    };
    const view = render(<Dashboard config={ONE_CELL_CONFIG} handlers={handlers} params={PARAMS} />);
    expect(await screen.findByRole('alert', {}, ANSWER_TIMEOUT)).toBeTruthy();
    view.rerender(<Dashboard config={ONE_CELL_CONFIG} handlers={handlers} params={{ period: '7d' }} />);
    expect(await screen.findByText('5', {}, ANSWER_TIMEOUT)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the failure of a refresh that fails while the larger view shows the data table', async () => {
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
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show data' }));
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
    // The newer request answers first and draws its value while the older request is still pending.
    expect(await screen.findByText('222')).toBeTruthy();
    // Now the stale answer arrives. The flush rides out the promise chain the cell reads its answer through and the timer queue, so the stale update has every chance to land before the assertions read the cell.
    settleFirst[0]({ value: 111 });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // The cell still shows the newer value: the stale answer never draws, and the cell never falls back to its loading frame either.
    expect(screen.getByText('222')).toBeTruthy();
    expect(screen.queryByText('111')).toBeNull();
    expect(screen.queryByLabelText('Loading')).toBeNull();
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
    // The x axis is the union of every series' x values: an x only a later series has keeps its row, and a gap reads as null.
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
        ['Thu', null, 40],
      ],
    });
  });

  it('draws the chart over the union of the series x values, so each series reads by x', () => {
    // The chart draws from the same join the table builds: a bar of a later series sits under its own x, not under a neighbour's, and an x only a later series has keeps its slot on the axis.
    const data: CartesianData = {
      series: [
        { name: 'Orders', points: [{ x: 'Mon', y: 1 }, { x: 'Tue', y: 2 }] },
        { name: 'Visits', points: [{ x: 'Tue', y: 20 }, { x: 'Thu', y: 40 }] },
      ],
    };
    // The chart's own rows are a local step of the CartesianChart render and never leave it, and recharts draws nothing in jsdom (its container has no layout, so it warns of a width(0) and height(0) chart and paints no axis ticks), so the pairing is asserted through the data dialog's table, the surface the larger view and the data dialog build from the same answer.
    expect(dataTableOf({ ...joinCell, render: { ...joinCell.render, x_axis: { type: 'category', tick_labels: 'every' } } }, data)).toEqual({
      columns: ['x', 'Orders', 'Visits'],
      rows: [
        ['Mon', 1, null],
        ['Tue', 2, 20],
        ['Thu', null, 40],
      ],
    });
  });

  it('joins many series with reads that grow with the number of points, not with their square', () => {
    // Points that count their own reads, a getter for `x`, show how often the join touches them: a join that rescanned every series for every x would read the points a square number of times, a join that reads every series once a linear one. Twenty series share their x values, so the union keeps one row per distinct x.
    const SERIES = 20;
    const readsOf = (points: number) => {
      let reads = 0;
      const series = Array.from({ length: SERIES }, (_, seriesIndex) => ({
        name: `Series ${seriesIndex}`,
        points: Array.from({ length: points }, (_, index) => {
          const x = seriesIndex === 0 ? index : index + 0.5;
          return { get x() { reads += 1; return x; }, y: x % 7 };
        }),
      }));
      const table = dataTableOf(joinCell, { series });
      expect(table?.columns).toHaveLength(SERIES + 1);
      expect(table?.rows).toHaveLength(points * 2);
      expect(table?.rows[points - 1]).toEqual([points - 1, (points - 1) % 7, ...Array.from({ length: SERIES - 1 }, () => null)]);
      return reads;
    };
    const small = readsOf(5000);
    const large = readsOf(20000);
    expect(small).toBeGreaterThan(0);
    // Four times the points of every series read about four times as often; a square join would read about sixteen times as often.
    expect(large).toBeGreaterThanOrEqual(small * 3);
    expect(large).toBeLessThanOrEqual(small * 5);
  });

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

  it('renders 200000 rows over a 2 x 2 grid without tripping the maximum of its tile levels', () => {
    // Many rows over a few coordinates: the bounds on distinct columns and rows hold, so only the largest value over the rows must survive, and without spreading the rows into a call.
    const rows = Array.from({ length: 200000 }, (_, index) => ({
      x: index % 2 === 0 ? 'a' : 'b',
      y: index % 4 < 2 ? 'Mon' : 'Tue',
      value: (index % 5) + 1,
    }));
    render(<Heatmap render={{ x_axis_label: 'Hour', y_axis_label: 'Day' }} data={{ rows }} />);
    const grid = screen.getByRole('img');
    expect(grid.querySelectorAll('[data-level]')).toHaveLength(4);
  });

  it('keeps coordinates that carry the pair separator apart', () => {
    // 'a|b' then 'c' and 'a' then 'b|c' built the same flat key once; each pair must find its own value.
    const rows = [
      { x: 'a|b', y: 'c', value: 10 },
      { x: 'a', y: 'b|c', value: 20 },
    ];
    render(<Heatmap render={{ x_axis_label: 'Hour', y_axis_label: 'Day' }} data={{ rows }} />);
    expect(screen.getByTitle('c a|b: 10')).toBeTruthy();
    expect(screen.getByTitle('b|c a: 20')).toBeTruthy();
  });
});
