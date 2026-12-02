import type {
  CartesianData,
  DataHandler,
  DataHandlers,
  DashboardParams,
  GridData,
  GridLink,
  MetricCardData,
  PieData,
  ProgressRow,
  RankedRow,
  RowsData,
  HeatmapRow,
  SummaryRow,
} from './contract';

/*
 * Mock product handlers in place of a backend. Each one waits like a request
 * would, then returns synthetic data shaped for its widget type. A product
 * writes the same functions over its own API; the widgets do not change.
 */

/** How a mock answers: with data, with no data, or with a failure. */
export type MockMode = 'data' | 'empty' | 'loading' | 'error';

const DELAY_MS = 600;

// A small deterministic generator, so every load draws the same synthetic data.
function series(seed: number, count: number, base: number, swing: number): number[] {
  let state = seed;
  return Array.from({ length: count }, (_, index) => {
    state = (state * 9301 + 49297) % 233280;
    const noise = state / 233280 - 0.5;
    return Math.round(base + Math.sin(index / 3) * swing * 0.4 + noise * swing + index * (swing / count));
  });
}

// The last day every dated series ends on: a Wednesday, so a period lines up with the weekday rhythm of the delivery numbers below.
function days(count: number): string[] {
  const end = new Date(Date.UTC(2026, 10, 4));
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(end.getTime() - (count - 1 - index) * 86400000);
    return day.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  });
}

const length = (params: DashboardParams) => (params.period === '7d' ? 7 : 30);

/*
 * Daily totals of a real engineering organisation of about 140 people over
 * 31 days, Monday Oct 5 to Wednesday Nov 4, 2026: quiet weekends, a rise in
 * deploys from late October. Only the counts are kept; the repositories and
 * branches the delivery widgets name are invented.
 */
const COMMITS_DAILY = [54, 51, 57, 132, 78, 3, 11, 44, 64, 74, 58, 33, 30, 7, 62, 53, 42, 45, 48, 6, 6, 50, 93, 98, 76, 56, 11, 4, 43, 60, 83];
const PRS_MERGED_DAILY = [31, 25, 27, 27, 24, 2, 0, 9, 23, 16, 22, 12, 6, 2, 11, 20, 17, 18, 22, 6, 7, 31, 22, 28, 40, 29, 3, 5, 20, 13, 34];
const PRS_OPENED_DAILY = [30, 32, 40, 68, 27, 2, 4, 40, 42, 43, 27, 18, 5, 5, 21, 37, 27, 20, 31, 5, 6, 25, 34, 30, 46, 29, 4, 8, 28, 34, 50];
const DEPLOYS_DAILY = [10, 6, 10, 8, 8, 1, 0, 8, 8, 7, 10, 4, 3, 1, 10, 3, 1, 6, 10, 3, 20, 20, 27, 36, 33, 21, 0, 0, 35, 32, 42];
// CI runs per day by how they ended.
const RUNS_DAILY = {
  passed: [721, 790, 819, 1030, 635, 174, 159, 951, 1043, 1053, 980, 637, 194, 215, 822, 1063, 1197, 867, 964, 297, 577, 999, 903, 890, 972, 930, 255, 349, 1002, 1172, 1525],
  failed: [63, 73, 77, 74, 46, 14, 19, 60, 153, 169, 146, 97, 28, 26, 77, 100, 182, 85, 126, 22, 46, 142, 119, 126, 96, 91, 14, 38, 121, 122, 203],
  cancelled: [77, 57, 82, 316, 49, 6, 3, 116, 329, 184, 219, 72, 3, 8, 92, 271, 371, 182, 295, 16, 89, 162, 156, 147, 92, 138, 10, 22, 91, 310, 321],
  skipped: [56, 77, 58, 77, 37, 14, 22, 92, 145, 140, 120, 50, 17, 21, 73, 132, 166, 114, 183, 30, 52, 138, 163, 124, 106, 107, 13, 20, 152, 250, 305],
};
// Commits by two-hour block of the day, UTC, from 00 to 22.
const COMMITS_BY_BLOCK = [15, 23, 18, 102, 214, 296, 298, 247, 167, 73, 60, 19];
const DATA_FIRST_WEEKDAY = 0; // Oct 5, 2026 is a Monday; weekday 0 is Monday.

/** The last `count` days of a daily series, the newest last, in step with `days(count)`. */
const lastDays = (values: number[], count: number) => values.slice(-count);
const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

function wait<T>(signal: AbortSignal, value: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    // A request cancelled before the call never starts: it rejects at once, instead of scheduling a timer and computing an answer nobody reads.
    if (signal.aborted) {
      reject(new DOMException('aborted', 'AbortError'));
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException('aborted', 'AbortError'));
    };
    signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => {
      // The listener has nothing left to watch once the answer is here.
      signal.removeEventListener('abort', abort);
      try {
        resolve(value());
      } catch (error) {
        reject(error);
      }
    }, DELAY_MS);
  });
}

const visits: DataHandler<'metric_card'> = (params, signal) =>
  wait(signal, (): MetricCardData => {
    const points = series(7, length(params), 1300, 500);
    const value = points.reduce((sum, point) => sum + point, 0);
    return { value, previous_value: Math.round(value * 0.91), sparkline: points };
  });

const conversionRate: DataHandler<'metric_card'> = (params, signal) =>
  wait(signal, (): MetricCardData => ({ value: params.period === '7d' ? 0.0361 : 0.0353, previous_value: 0.0368, sparkline: series(3, length(params), 35, 8).map((point) => point / 1000) }));

const responseTime: DataHandler<'metric_card'> = (params, signal) =>
  wait(signal, (): MetricCardData => ({ value: params.period === '7d' ? 182 : 205, previous_value: 231, sparkline: series(11, length(params), 210, 60) }));

const traffic: DataHandler<'cartesian_chart'> = (params, signal) =>
  wait(signal, (): CartesianData => {
    const labels = days(length(params));
    const organic = series(5, labels.length, 560, 220);
    const paid = series(9, labels.length, 380, 140);
    return {
      series: [
        { name: 'Organic', points: labels.map((x, index) => ({ x, y: organic[index] })) },
        { name: 'Paid', points: labels.map((x, index) => ({ x, y: paid[index] })) },
      ],
    };
  });

const visitsTarget: DataHandler<'cartesian_chart'> = (params, signal) =>
  wait(signal, (): CartesianData => {
    const labels = days(length(params));
    const actual = series(13, labels.length, 1350, 600);
    return {
      series: [
        { name: 'Visits', points: labels.map((x, index) => ({ x, y: actual[index] })) },
        { name: 'Target', points: labels.map((x) => ({ x, y: 1500 })) },
      ],
    };
  });

const trafficMix: DataHandler<'pie_chart'> = (_params, signal) =>
  wait(signal, (): PieData => ({
    slices: [
      { label: 'Direct', value: 38 },
      { label: 'Organic search', value: 27 },
      { label: 'Paid search', value: 16 },
      { label: 'Referral', value: 11 },
      { label: 'Social', value: 8 },
    ],
  }));

const contributors: DataHandler<'ranked_list_card'> = (_params, signal) =>
  wait(signal, (): RowsData<RankedRow> => ({
    rows: [
      { label: 'Alex M.', value: 1680, secondary: 'Platform' },
      { label: 'Jamie R.', value: 1586, secondary: 'Payments' },
      { label: 'Sam K.', value: 1492, secondary: 'Platform' },
      { label: 'Robin L.', value: 1289, secondary: 'Growth' },
      { label: 'Casey T.', value: 1195, secondary: 'Design' },
    ],
  }));

const goals: DataHandler<'progress_list_card'> = (_params, signal) =>
  wait(signal, (): RowsData<ProgressRow> => ({
    rows: [
      { label: 'Monthly visits', current: 41302, target: 50000 },
      { label: 'Trials started', current: 3920, target: 4000 },
      { label: 'Activated accounts', current: 2180, target: 3500, goal: { value: 2800, label: 'Break-even' } },
    ],
  }));

const summary: DataHandler<'summary_card'> = (params, signal) =>
  wait(signal, (): RowsData<SummaryRow> => ({
    rows: [
      { label: 'Period', value: params.period === '7d' ? 'Last 7 days' : 'Last 30 days' },
      { label: 'Channels', value: 5 },
      { label: 'Open incidents', value: 2 },
      { label: 'Last import', value: 'Nov 4, 09:40' },
    ],
  }));

const tokenActivity: DataHandler<'heatmap'> = (_params, signal) =>
  wait(signal, (): RowsData<HeatmapRow> => {
    const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const values = series(17, 26 * 7, 4, 7);
    return {
      rows: values.map((value, index) => ({
        x: `W${Math.floor(index / 7) + 1}`,
        y: weekdays[index % 7],
        value: index % 7 > 4 ? Math.max(0, Math.round(value / 3)) : Math.max(0, value),
      })),
    };
  });

// A run that links to its CI page, and a page path that links to the page.
const build = (repo: string, number: number): GridLink => ({ text: `${repo} #${number}`, href: `https://example.com/${repo}/runs/${number}` });
const page = (path: string): GridLink => ({ text: path, href: `https://example.com${path}` });

/** A seeded draw in 0..1, the same on every load. */
function draws(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

function pick<T>(next: () => number, weighted: [T, number][]): T {
  let left = next() * total(weighted.map(([, weight]) => weight));
  for (const [item, weight] of weighted) {
    left -= weight;
    if (left < 0) return item;
  }
  return weighted[weighted.length - 1][0];
}

/*
 * Repositories with their 30-day CI runs, runs passed and failed, and run
 * durations (mean and 90th percentile, minutes). The counts are real, the
 * names are invented. `last` is the newest run number.
 */
const REPOS = [
  { name: 'platform-api', runs: 22856, passed: 16324, failed: 2079, mean: 39.5, p90: 218.6, last: 61842 },
  { name: 'web-console', runs: 9226, passed: 5818, failed: 447, mean: 7.7, p90: 88.7, last: 23417 },
  { name: 'billing-service', runs: 986, passed: 552, failed: 88, mean: 17.9, p90: 174.1, last: 3108 },
  { name: 'ui-templates', runs: 487, passed: 461, failed: 26, mean: 43.6, p90: 155.9, last: 1764 },
  { name: 'release-pipeline', runs: 309, passed: 308, failed: 1, mean: 133.6, p90: 133.6, last: 912 },
  { name: 'docs-site', runs: 236, passed: 200, failed: 5, mean: 3.6, p90: 100.2, last: 1385 },
  { name: 'design-system', runs: 219, passed: 172, failed: 47, mean: 35.6, p90: 239.9, last: 2271 },
];

// What starts a run, weighted by the real 30-day counts; the trigger decides the branch.
const TRIGGERS: [string, number][] = [
  ['pull_request', 25720],
  ['other', 3739],
  ['push', 2940],
  ['merge_queue', 1182],
  ['schedule', 978],
  ['manual', 218],
];
const FEATURE_BRANCHES = [
  'feat/usage-export',
  'fix/session-timeout',
  'feat/invoice-pdf',
  'chore/bump-dependencies',
  'fix/flaky-auth-test',
  'refactor/query-cache',
  'feat/tenant-settings-bulk-edit-with-audit-trail-and-rollback',
  'fix/retry-webhook-delivery',
];

function branchOf(trigger: string, next: () => number): string {
  if (trigger === 'pull_request') return FEATURE_BRANCHES[Math.floor(next() * FEATURE_BRANCHES.length)];
  if (trigger === 'merge_queue') return 'merge-queue/main';
  if (trigger === 'manual') return 'release/2.14';
  return 'main';
}

// Most runs end well below the mean, a long tail reaches the 90th percentile.
function durationOf(repo: (typeof REPOS)[number], next: () => number): number {
  const minutes = next() < 0.8 ? repo.mean * (0.25 + 0.9 * next()) : repo.mean + (repo.p90 - repo.mean) * next();
  return Math.max(20, Math.round(minutes * 60));
}

function statusOf(repo: (typeof REPOS)[number], next: () => number): string {
  const draw = next() * repo.runs;
  if (draw < repo.passed) return 'Passed';
  if (draw < repo.passed + repo.failed) return 'Failed';
  return 'Cancelled';
}

const builds: DataHandler<'grid'> = (_params, signal) =>
  wait(signal, (): GridData => {
    const next = draws(4805);
    const numbers = new Map(REPOS.map((repo) => [repo.name, repo.last]));
    return {
      rows: Array.from({ length: 12 }, (_, index) => {
        const repo = pick(next, REPOS.map((item): [(typeof REPOS)[number], number] => [item, item.runs]));
        const number = numbers.get(repo.name) ?? repo.last;
        numbers.set(repo.name, number - 1 - Math.floor(next() * 3));
        const trigger = pick(next, TRIGGERS);
        return [build(repo.name, number), index === 0 ? 'Running' : statusOf(repo, next), branchOf(trigger, next), durationOf(repo, next)];
      }),
    };
  });

const lineWithTarget = (name: string, seed: number, base: number, swing: number, target: number): DataHandler<'cartesian_chart'> => (params, signal) =>
  wait(signal, (): CartesianData => {
    const labels = days(length(params));
    const actual = series(seed, labels.length, base, swing);
    return {
      series: [
        { name, points: labels.map((x, index) => ({ x, y: actual[index] })) },
        { name: 'Target', points: labels.map((x, index) => ({ x, y: target + Math.round(index / 6) })) },
      ],
    };
  });

const conversionTrend = lineWithTarget('Conversions', 21, 46, 14, 50);

const audienceByChannel: DataHandler<'cartesian_chart'> = (_params, signal) =>
  wait(signal, (): CartesianData => {
    const channels = ['Search', 'Social', 'Direct', 'Email', 'Referral'];
    const fresh = [7200, 8400, 3900, 2400, 5800];
    const returning = [2700, 1500, 4800, 6100, 3300];
    return {
      series: [
        { name: 'New', points: channels.map((x, index) => ({ x, y: fresh[index] })) },
        { name: 'Returning', points: channels.map((x, index) => ({ x, y: returning[index] })) },
      ],
    };
  });

const accountActivity: DataHandler<'cartesian_chart'> = (_params, signal) =>
  wait(signal, (): CartesianData => ({
    series: ['New', 'Returning', 'Partner'].map((name, group) => {
      // Spread evenly over 0..100 on both axes: a seeded step of the golden ratio, not the trending series above.
      const points = Array.from({ length: 14 }, (_, index) => {
        const n = index + 1 + group * 14;
        return { x: Math.round(((n * 0.618034) % 1) * 92 + 4), y: Math.round(((n * 0.754877 + group * 0.31) % 1) * 92 + 4) };
      });
      return { name, points };
    }),
  }));

const reachConversion: DataHandler<'cartesian_chart'> = (params, signal) =>
  wait(signal, (): CartesianData => {
    const labels = days(length(params));
    const reach = series(51, labels.length, 1400, 300);
    const rate = series(53, labels.length, 32, 6);
    return {
      series: [
        { name: 'Visits', points: labels.map((x, index) => ({ x, y: reach[index] })) },
        { name: 'Conversion rate', points: labels.map((x, index) => ({ x, y: rate[index] / 10 })) },
      ],
    };
  });

const deployFrequency: DataHandler<'cartesian_chart'> = (params, signal) =>
  wait(signal, (): CartesianData => {
    const labels = days(length(params));
    const deploys = lastDays(DEPLOYS_DAILY, labels.length);
    return { series: [{ name: 'Deploys', points: labels.map((x, index) => ({ x, y: deploys[index] })) }] };
  });

const prsCommits: DataHandler<'cartesian_chart'> = (params, signal) =>
  wait(signal, (): CartesianData => {
    const labels = days(length(params));
    const commits = lastDays(COMMITS_DAILY, labels.length);
    const merged = lastDays(PRS_MERGED_DAILY, labels.length);
    return {
      series: [
        { name: 'Commits', points: labels.map((x, index) => ({ x, y: commits[index] })) },
        { name: 'Merged PRs', points: labels.map((x, index) => ({ x, y: merged[index] })) },
      ],
    };
  });

const channelShare: DataHandler<'pie_chart'> = (_params, signal) =>
  wait(signal, (): PieData => ({
    slices: [
      { label: 'Direct', value: 31 },
      { label: 'Organic search', value: 24 },
      { label: 'Paid search', value: 19 },
      { label: 'Referral', value: 15 },
      { label: 'Social', value: 11 },
    ],
  }));

const buildStatus: DataHandler<'pie_chart'> = (params, signal) =>
  wait(signal, (): PieData => ({
    slices: [
      { label: 'Passed', value: total(lastDays(RUNS_DAILY.passed, length(params))) },
      { label: 'Failed', value: total(lastDays(RUNS_DAILY.failed, length(params))) },
      { label: 'Cancelled', value: total(lastDays(RUNS_DAILY.cancelled, length(params))) },
      { label: 'Skipped', value: total(lastDays(RUNS_DAILY.skipped, length(params))) },
    ],
  }));

const revenuePulse: DataHandler<'metric_card'> = (params, signal) =>
  wait(signal, (): MetricCardData => ({ value: params.period === '7d' ? 17400 : 74000, previous_value: params.period === '7d' ? 16100 : 65980, sparkline: series(71, length(params), 2400, 600) }));

// The median pull request takes 29.5 hours from opening to merge over 30 days.
const leadTime: DataHandler<'metric_card'> = (params, signal) =>
  wait(signal, (): MetricCardData => ({ value: params.period === '7d' ? 27.5 : 29.5, previous_value: 33, sparkline: series(73, length(params), 30, 8) }));

const monthlyTarget: DataHandler<'progress_list_card'> = (_params, signal) =>
  wait(signal, (): RowsData<ProgressRow> => ({ rows: [{ label: 'Monthly growth target', current: 76, target: 100 }] }));

const releaseReadiness: DataHandler<'progress_list_card'> = (_params, signal) =>
  wait(signal, (): RowsData<ProgressRow> => ({
    rows: [
      { label: 'Tests passing', current: 1912, target: 2000 },
      { label: 'Reviews done', current: 495, target: 552 },
      { label: 'Docs updated', current: 6, target: 12 },
      { label: 'Release notes', current: 1, target: 1 },
    ],
  }));

const topPages: DataHandler<'ranked_list_card'> = (_params, signal) =>
  wait(signal, (): RowsData<RankedRow> => ({
    rows: [
      { label: '/pricing', value: 18420, secondary: 'Landing' },
      { label: '/docs/start', value: 12980, secondary: 'Docs' },
      { label: '/templates', value: 9110, secondary: 'Catalogue' },
      { label: '/blog/frontx-0-5', value: 6040, secondary: 'Blog' },
    ],
  }));

const delivery: DataHandler<'summary_card'> = (params, signal) =>
  wait(signal, (): RowsData<SummaryRow> => ({
    rows: [
      { label: 'Deploys', value: total(lastDays(DEPLOYS_DAILY, length(params))) },
      // Failed and errored deploys over all 383 deploys of the month.
      { label: 'Change failure rate', value: '23.5%' },
      { label: 'Time to restore', value: '42 min' },
    ],
  }));

const hourlyLoad: DataHandler<'heatmap'> = (_params, signal) =>
  wait(signal, (): RowsData<HeatmapRow> => {
    const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const hours = ['09', '10', '11', '12', '13', '14', '15', '16', '17'];
    // Pull requests opened on each weekday over the month, spread over the hours as the commits of the day spread.
    const byWeekday = weekdays.map((_, weekday) => total(PRS_OPENED_DAILY.filter((_value, index) => (index + DATA_FIRST_WEEKDAY) % 7 === weekday)));
    const commits = total(COMMITS_BY_BLOCK);
    const next = draws(81);
    return {
      rows: weekdays.flatMap((y, weekday) =>
        hours.map((x) => ({ x, y, value: Math.round((byWeekday[weekday] * COMMITS_BY_BLOCK[Math.floor(Number(x) / 2)]) / 2 / commits * (0.85 + 0.3 * next())) })),
      ),
    };
  });

const pages: DataHandler<'grid'> = (_params, signal) =>
  wait(signal, (): GridData => ({
    rows: [
      [page('/pricing'), 18420, 74, 0.31],
      [page('/docs/start'), 12980, 212, 0.18],
      [page('/templates'), 9110, 131, 0.27],
      [page('/blog/frontx-0-5'), 6040, 248, 0.22],
      [page('/libraries'), 4380, 96, 0.35],
      [page('/docs/grid'), 3110, 187, 0.2],
    ],
  }));

export const MOCK_HANDLERS: DataHandlers = {
  visits,
  conversionRate,
  responseTime,
  traffic,
  visitsTarget,
  trafficMix,
  contributors,
  goals,
  summary,
  tokenActivity,
  builds,
  conversionTrend,
  audienceByChannel,
  accountActivity,
  reachConversion,
  deployFrequency,
  prsCommits,
  channelShare,
  buildStatus,
  revenuePulse,
  leadTime,
  monthlyTarget,
  releaseReadiness,
  topPages,
  delivery,
  hourlyLoad,
  pages,
};

const EMPTY_OF: Record<string, unknown> = {
  metric: { value: null },
  rows: { rows: [] },
  series: { series: [] },
  slices: { slices: [] },
};

const SHAPE_OF: Record<string, keyof typeof EMPTY_OF> = {
  visits: 'metric',
  conversionRate: 'metric',
  responseTime: 'metric',
  revenuePulse: 'metric',
  leadTime: 'metric',
  traffic: 'series',
  visitsTarget: 'series',
  conversionTrend: 'series',
  audienceByChannel: 'series',
  accountActivity: 'series',
  reachConversion: 'series',
  deployFrequency: 'series',
  prsCommits: 'series',
  trafficMix: 'slices',
  channelShare: 'slices',
  buildStatus: 'slices',
};

function emptyFor(key: string): unknown {
  return EMPTY_OF[SHAPE_OF[key] ?? 'rows'];
}

/** The mock handlers with each one switched to answer with data, with nothing, or with a failure. */
export function mockHandlers(modes: Record<string, MockMode>): DataHandlers {
  return Object.fromEntries(
    Object.entries(MOCK_HANDLERS).map(([key, handler]) => {
      const mode = modes[key] ?? 'data';
      if (mode === 'data') return [key, handler];
      const replaced: DataHandlers[string] = (_params, signal) =>
        mode === 'loading'
          ? // The loading mode holds the answer back, but a cell that leaves must not leave its request hanging: the abort settles it.
            new Promise<never>((_resolve, reject) => {
              if (signal.aborted) {
                reject(new DOMException('aborted', 'AbortError'));
                return;
              }
              signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
            })
          : wait(signal, () => {
          if (mode === 'error') throw new Error(`${key}: the service did not answer`);
          return emptyFor(key);
        });
      return [key, replaced];
    }),
  );
}
