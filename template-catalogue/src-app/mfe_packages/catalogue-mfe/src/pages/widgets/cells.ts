import type { DashboardCell, DashboardConfig } from './contract';

/** The demo dashboard as a product would describe it: cells name a widget type, a size class and the handler that feeds them. */
export const PRODUCT_ANALYTICS: DashboardConfig = {
  title: 'Product analytics',
  cells: [
    { id: 'visits', title: 'Visits', size: 'small', widget: 'metric_card', render: { value_label: 'vs previous period' }, handler: 'visits' },
    { id: 'rate', title: 'Conversion rate', size: 'small', widget: 'metric_card', render: {}, value_format: { value_type: 'percent' }, handler: 'conversionRate' },
    { id: 'latency', title: 'Response time', description: 'Median, API', size: 'small', widget: 'metric_card', render: {}, value_format: { value_type: 'duration', unit: 'ms' }, handler: 'responseTime' },
    { id: 'summary', title: 'At a glance', size: 'small', widget: 'summary_card', render: {}, handler: 'summary' },
    {
      id: 'traffic',
      title: 'Traffic over time',
      description: 'Organic and paid visits',
      size: 'medium',
      height: 'high',
      widget: 'cartesian_chart',
      render: { series: [{ name: 'Organic', type: 'area' }, { name: 'Paid', type: 'area' }], x_axis: { type: 'time' } },
      handler: 'traffic',
    },
    { id: 'mix', title: 'Traffic mix', description: 'Share of visits by channel', size: 'small', height: 'high', widget: 'pie_chart', render: { radius: 'donut' }, handler: 'trafficMix' },
    { id: 'contributors', title: 'Top contributors', size: 'small', height: 'high', widget: 'ranked_list_card', render: { value_label: 'Events', secondary_label: 'Team' }, handler: 'contributors' },
    {
      id: 'target',
      title: 'Visits and target',
      size: 'medium',
      height: 'high',
      widget: 'cartesian_chart',
      render: { series: [{ name: 'Visits', type: 'bar' }, { name: 'Target', type: 'line', label: 'Goal' }], x_axis: { type: 'time' }, value_labels: 'auto' },
      handler: 'visitsTarget',
    },
    { id: 'goals', title: 'Monthly goals', size: 'medium', height: 'high', widget: 'progress_list_card', render: {}, handler: 'goals' },
    { id: 'tokens', title: 'Token activity · last 26 weeks', size: 'large', widget: 'heatmap', render: { x_axis_label: 'Week', y_axis_label: 'Day' }, handler: 'tokenActivity' },
    {
      id: 'builds',
      title: 'Build activity',
      size: 'medium',
      height: 'high',
      widget: 'grid',
      render: {
        columns: [
          { key: 'build', title: 'Build' },
          { key: 'status', title: 'Status', format: 'status' },
          { key: 'branch', title: 'Branch' },
          { key: 'duration', title: 'Duration', align: 'end', format: 'duration' },
        ],
      },
      handler: 'builds',
    },
    {
      id: 'note',
      title: 'About this dashboard',
      size: 'medium',
      height: 'high',
      widget: 'markdown_card',
      render: {
        body: 'Synthetic data. Every cell asks the product for its data through a named handler; the widgets only draw what they are given.\n\nSwitch the period above to call every handler again, or make a handler fail to see a failure stay inside its own cell.',
      },
    },
  ],
};

/** Delivery overview: lead time and delivery numbers, build results, deploys per day, the hours the team works in and the release checklist. */
export const DELIVERY_OVERVIEW: DashboardConfig = {
  title: 'Delivery overview',
  cells: [
    { id: 'lead_time', title: 'Lead time', description: 'Commit to production', size: 'small', widget: 'metric_card', render: { value_label: 'vs previous period' }, value_format: { value_type: 'duration', unit: 'h' }, handler: 'leadTime' },
    { id: 'delivery', title: 'Delivery', size: 'small', widget: 'summary_card', render: {}, handler: 'delivery' },
    { id: 'build_status', title: 'Build results', size: 'small', height: 'high', widget: 'pie_chart', render: { radius: 'pie' }, handler: 'buildStatus' },
    {
      id: 'deploys',
      title: 'Deploys per day',
      size: 'medium',
      height: 'high',
      widget: 'cartesian_chart',
      render: { series: [{ name: 'Deploys', type: 'bar' }], x_axis: { type: 'time', tick_labels: 'every', tick_angle: -45 }, legend_position: 'none', value_labels: 'always' },
      handler: 'deployFrequency',
    },
    {
      id: 'prs_commits',
      title: 'Merged PRs and commits',
      description: 'Commits on the left scale, merged pull requests on the right',
      size: 'medium',
      height: 'high',
      widget: 'cartesian_chart',
      render: { series: [{ name: 'Commits', type: 'line' }, { name: 'Merged PRs', type: 'line', y_axis: 'secondary' }], x_axis: { type: 'time' }, y_axis: { label: 'Commits' }, y_axis_secondary: { label: 'Merged PRs' } },
      handler: 'prsCommits',
    },
    { id: 'readiness', title: 'Release readiness', size: 'medium', height: 'high', widget: 'progress_list_card', render: {}, handler: 'releaseReadiness' },
    { id: 'hours', title: 'Pull requests by hour', description: 'Opened, weekdays', size: 'medium', height: 'high', widget: 'heatmap', render: { x_axis_label: 'Hour', y_axis_label: 'Day', show_cell_values: true }, handler: 'hourlyLoad' },
    { id: 'delivery_tokens', title: 'Token activity · last 26 weeks', size: 'large', widget: 'heatmap', render: { x_axis_label: 'Week', y_axis_label: 'Day' }, handler: 'tokenActivity' },
    {
      id: 'delivery_builds',
      title: 'Build activity',
      size: 'large',
      height: 'high',
      widget: 'grid',
      render: {
        columns: [
          { key: 'build', title: 'Build' },
          { key: 'status', title: 'Status', format: 'status' },
          { key: 'branch', title: 'Branch' },
          { key: 'duration', title: 'Duration', align: 'end', format: 'duration' },
        ],
      },
      handler: 'builds',
    },
  ],
};

/** Audience insights: revenue, the monthly target, channels, accounts and the pages people read. */
export const AUDIENCE_INSIGHTS: DashboardConfig = {
  title: 'Audience insights',
  cells: [
    { id: 'revenue', title: 'Revenue pulse', description: 'Revenue run rate, USD', size: 'medium', widget: 'metric_card', render: { value_label: 'vs previous period' }, handler: 'revenuePulse' },
    { id: 'monthly_target', title: 'Monthly target', size: 'small', widget: 'progress_list_card', render: {}, value_format: { value_type: 'number' }, handler: 'monthlyTarget' },
    { id: 'channel_share', title: 'Channel share', size: 'small', height: 'high', widget: 'pie_chart', render: { radius: 'pie' }, handler: 'channelShare' },
    {
      id: 'audience',
      title: 'Audience by channel',
      description: 'New and returning visitors',
      size: 'medium',
      height: 'high',
      widget: 'cartesian_chart',
      render: { series: [{ name: 'New', type: 'bar', stack_group: 'visitors' }, { name: 'Returning', type: 'bar', stack_group: 'visitors' }], x_axis: { type: 'category' } },
      handler: 'audienceByChannel',
    },
    { id: 'top_pages', title: 'Top pages', size: 'small', height: 'high', widget: 'ranked_list_card', render: { value_label: 'Views', secondary_label: 'Section' }, handler: 'topPages' },
    {
      id: 'accounts',
      title: 'Account activity',
      description: 'Activity against engagement score',
      size: 'medium',
      height: 'high',
      widget: 'cartesian_chart',
      render: { series: [{ name: 'New', type: 'scatter' }, { name: 'Returning', type: 'scatter' }, { name: 'Partner', type: 'scatter' }], x_axis: { type: 'value', label: 'Activity' }, y_axis: { label: 'Engagement' } },
      handler: 'accountActivity',
    },
    {
      id: 'reach',
      title: 'Reach and conversion',
      description: 'Visits with conversion rate on a second scale',
      size: 'large',
      height: 'high',
      widget: 'cartesian_chart',
      render: { series: [{ name: 'Visits', type: 'bar' }, { name: 'Conversion rate', type: 'line', y_axis: 'secondary' }], x_axis: { type: 'time' }, y_axis_secondary: { unit: '%' } },
      handler: 'reachConversion',
    },
    {
      id: 'conversion_trend',
      title: 'Conversion trend',
      description: 'Daily conversions against the expected target',
      size: 'medium',
      height: 'high',
      widget: 'cartesian_chart',
      render: { series: [{ name: 'Conversions', type: 'line' }, { name: 'Target', type: 'line', label: 'Goal' }], x_axis: { type: 'time' } },
      handler: 'conversionTrend',
    },
    {
      id: 'pages',
      title: 'Pages',
      size: 'medium',
      height: 'high',
      widget: 'grid',
      render: {
        columns: [
          { key: 'page', title: 'Page' },
          { key: 'views', title: 'Views', align: 'end', format: 'number' },
          { key: 'avg_time', title: 'Avg. time', align: 'end', format: 'duration' },
          { key: 'bounce', title: 'Bounce', align: 'end', format: 'percent' },
        ],
      },
      handler: 'pages',
    },
  ],
};

export const DASHBOARDS: Record<string, DashboardConfig> = {
  product: PRODUCT_ANALYTICS,
  delivery: DELIVERY_OVERVIEW,
  audience: AUDIENCE_INSIGHTS,
};

function variantOf(cell: DashboardCell): string {
  if (cell.widget === 'cartesian_chart') {
    const types = [...new Set(cell.render.series.map((series) => series.type))].join(' and ');
    const extras = [
      cell.render.series.some((series) => series.stack_group) ? 'stacked' : '',
      cell.render.series.some((series) => series.y_axis === 'secondary') ? 'second axis' : '',
      cell.render.series.some((series) => series.label) ? 'named line' : '',
      cell.render.value_labels && cell.render.value_labels !== 'never' ? `value labels ${cell.render.value_labels}` : '',
      cell.render.x_axis.tick_angle ? 'tilted ticks' : '',
    ].filter(Boolean);
    return [types, ...extras].join(', ');
  }
  if (cell.widget === 'pie_chart') return cell.render.radius ?? 'donut';
  if (cell.value_format) return cell.value_format.value_type + (cell.value_format.unit ? ` ${cell.value_format.unit}` : '');
  if (cell.widget === 'heatmap' && cell.render.show_cell_values) return 'values';
  return '';
}

/** Each cell described by its type, render variant and size, for the gallery. */
export function describe(cell: DashboardCell): string {
  const variant = variantOf(cell);
  return [cell.widget + (variant ? ` · ${variant}` : ''), cell.size, cell.height ?? 'low'].join(' · ');
}

/** Every distinct cell of every dashboard, each described, for the page that shows all the widgets. */
export const ALL_WIDGETS: DashboardConfig = {
  title: 'All widgets',
  cells: Object.values(DASHBOARDS)
    .flatMap((dashboard) => dashboard.cells)
    .filter((cell, index, cells) => cells.findIndex((other) => other.handler === cell.handler && other.widget === cell.widget) === index)
    .map((cell) => ({ ...cell, description: describe(cell) })),
};
