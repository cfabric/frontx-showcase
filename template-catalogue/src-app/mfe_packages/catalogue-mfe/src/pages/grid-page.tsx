import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Grid,
  GridItem,
  Slider,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
  ToggleGroup,
  ToggleGroupItem,
  defaultGridConfig,
  type GridItemProps,
  type GridSizeClass,
  type GridStep,
} from '@gears-frontx/ui-kit';

import { Section } from '../shared';
import styles from './grid-page.module.css';

/*
 * The UI kit's Grid: blocks declare a size class and a height class, the kit
 * solves the spans for every container step, and CSS container queries pick
 * the step. The page draws Grids of a chosen container width over their
 * column guides, so every step can be seen on any screen: a stage wider than
 * the page is drawn at its real width and scaled down to fit. The kit does not
 * export its solver, so the spans are read off the guides, and the size class
 * table comes from the published default config.
 */

type Block = Pick<GridItemProps, 'layoutId' | 'size' | 'height'> & {
  title: string;
};

const COMPOSITIONS: Record<string, { label: string; blocks: Block[] }> = {
  dashboard: {
    label: 'Dashboard',
    blocks: [
      { layoutId: 'visits', title: 'Visits', size: 'small' },
      { layoutId: 'conversions', title: 'Conversions', size: 'small' },
      { layoutId: 'rate', title: 'Conversion rate', size: 'small' },
      { layoutId: 'channels', title: 'Channels', size: 'small' },
      { layoutId: 'traffic', title: 'Traffic over time', size: 'medium', height: 'high' },
      { layoutId: 'mix', title: 'Acquisition mix', size: 'small' },
      { layoutId: 'pages', title: 'Top pages', size: 'small' },
      { layoutId: 'retention', title: 'Retention', size: 'small' },
      { layoutId: 'goals', title: 'Goals', size: 'small' },
      { layoutId: 'campaigns', title: 'Campaigns', size: 'large' },
    ],
  },
  pair: {
    label: 'Medium and small',
    blocks: [
      { layoutId: 'summary', title: 'Summary', size: 'medium' },
      { layoutId: 'trend', title: 'Trend', size: 'small' },
    ],
  },
  mixed: {
    label: 'Mixed sizes',
    blocks: [
      { layoutId: 'revenue', title: 'Revenue', size: 'large' },
      { layoutId: 'orders', title: 'Orders', size: 'medium' },
      { layoutId: 'refunds', title: 'Refunds', size: 'small' },
      { layoutId: 'notes', title: 'Notes', size: 'medium', height: 'high' },
      { layoutId: 'queue', title: 'Queue', size: 'small' },
      { layoutId: 'sla', title: 'SLA', size: 'small' },
      { layoutId: 'owners', title: 'Owners', size: 'medium' },
    ],
  },
};

const HIGH_WITH_SMALLS: Block[] = [
  { layoutId: 'overview', title: 'Overview', size: 'medium', height: 'high' },
  { layoutId: 'a', title: 'Small A', size: 'small' },
  { layoutId: 'b', title: 'Small B', size: 'small' },
  { layoutId: 'c', title: 'Small C', size: 'small' },
  { layoutId: 'd', title: 'Small D', size: 'small' },
];

const STEPS = defaultGridConfig.steps;
const COLUMNS = defaultGridConfig.columns;
const SIZES: GridSizeClass[] = ['small', 'medium', 'large'];
const MIN_SCALE = 0.6;

// One preset per step, each wide enough to sit well inside it, and "Fit" for the stage's own width.
const WIDTHS: { value: string; label: string; width: number | null }[] = [
  { value: 'base', label: 'base · 360', width: 360 },
  { value: 'sm', label: 'sm · 600', width: 600 },
  { value: 'md', label: 'md · 960', width: 960 },
  { value: 'lg', label: 'lg · 1280', width: 1280 },
  { value: 'fit', label: 'Fit', width: null },
];

function stepAt(width: number): GridStep {
  return STEPS.reduce((found, step) => (width >= step.minWidth ? step : found), STEPS[0]);
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function useHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setHeight(entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, height] as const;
}

/**
 * A Grid at a given container width over its column guides. A width larger
 * than the stage is laid out at that width and scaled down: container queries
 * read the layout width, so the Grid still takes the step of `width`.
 */
function GridStage({
  blocks,
  width,
  flexible = false,
  caption,
}: {
  blocks: Block[];
  width?: number | null;
  flexible?: boolean;
  caption?: ReactNode;
}) {
  const [frameRef, available] = useWidth<HTMLDivElement>();
  const [canvasRef, canvasHeight] = useHeight<HTMLDivElement>();
  const layoutWidth = width ?? available;
  // Scaled below 60% a stage is too small to read: it keeps its real width and scrolls instead.
  const fit = available > 0 && layoutWidth > available ? available / layoutWidth : 1;
  const scrolls = fit < MIN_SCALE;
  const scale = scrolls ? 1 : fit;
  const step = stepAt(layoutWidth);
  const gap = `var(${step.gap})`;
  // A scrolling frame is a named region; its own caption names it, so stages of one width on a page keep distinct landmark names.
  const captionId = useId();

  return (
    <figure className={styles.figure}>
      <div
        ref={frameRef}
        className={scrolls ? `${styles.frame} ${styles.scrolls}` : styles.frame}
        style={{ height: available > 0 && !scrolls ? canvasHeight * scale : undefined }}
        tabIndex={scrolls ? 0 : undefined}
        aria-labelledby={scrolls ? captionId : undefined}
        role={scrolls ? 'region' : undefined}
      >
        <div
          ref={canvasRef}
          className={styles.canvas}
          style={{ width: layoutWidth > 0 ? layoutWidth : undefined, transform: scale < 1 ? `scale(${scale})` : undefined }}
        >
            <div className={styles.guides} style={{ columnGap: gap }} aria-hidden="true">
              {Array.from({ length: COLUMNS }, (_, index) => (
                <span key={index} className={styles.guide}>
                  {index + 1}
                </span>
              ))}
            </div>
            <Grid flexible={flexible} className={styles.grid}>
              {blocks.map((block) => (
                <GridItem key={block.layoutId} layoutId={block.layoutId} size={block.size} height={block.height}>
                  <Card size="sm" className={styles.block}>
                    <CardHeader>
                      <CardTitle>{block.title}</CardTitle>
                      <CardDescription>
                        {block.size} · {block.height ?? 'low'}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Badge variant="secondary">{block.height === 'high' ? '2 rows' : '1 row'}</Badge>
                    </CardContent>
                  </Card>
                </GridItem>
              ))}
            </Grid>
        </div>
      </div>
      <figcaption id={captionId} className={styles.caption}>
        <Text typography="meta" tone="muted" render={<span />}>
          Container {layoutWidth}px · step <strong>{step.name}</strong> · {flexible ? 'flexible' : 'fixed'}
          {scale < 1 ? ` · shown at ${Math.round(scale * 100)}%` : ''}
          {scrolls ? ' · scroll sideways to see all of it' : ''}
        </Text>
        {caption ? (
          <Text typography="meta" render={<span />}>
            {caption}
          </Text>
        ) : null}
      </figcaption>
    </figure>
  );
}

function StepScale({ width }: { width: number }) {
  const current = stepAt(width).name;
  return (
    <div className={styles.steps} role="group" aria-label="Container steps">
      {STEPS.map((step) => (
        <Badge key={step.name} variant={step.name === current ? 'default' : 'outline'}>
          {step.name} · from {step.minWidth}px
        </Badge>
      ))}
    </div>
  );
}

function Playground() {
  const [composition, setComposition] = useState('dashboard');
  const [preset, setPreset] = useState('fit');
  const [customWidth, setCustomWidth] = useState(960);
  const [mode, setMode] = useState('fixed');
  const [stageRef, available] = useWidth<HTMLDivElement>();
  const blocks = COMPOSITIONS[composition]?.blocks ?? [];
  const width = preset === 'fit' ? null : customWidth;
  const shownWidth = width ?? available;
  const flexible = mode === 'flexible';

  const choosePreset = (value: string | undefined) => {
    if (!value) return;
    setPreset(value);
    const chosen = WIDTHS.find((option) => option.value === value)?.width;
    if (chosen) setCustomWidth(chosen);
  };

  return (
    <div className={styles.playground}>
      <div className={styles.controls}>
        <div className={styles.control}>
          <Text typography="label" render={<span />}>
            Composition
          </Text>
          <ToggleGroup
            aria-label="Composition"
            variant="outline"
            size="sm"
            spacing={0}
            value={[composition]}
            onValueChange={(value) => value[0] && setComposition(value[0])}
          >
            {Object.entries(COMPOSITIONS).map(([value, option]) => (
              <ToggleGroupItem key={value} value={value}>
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className={styles.control}>
          <Text typography="label" render={<span />}>
            Spans
          </Text>
          <ToggleGroup
            aria-label="Spans"
            variant="outline"
            size="sm"
            spacing={0}
            value={[mode]}
            onValueChange={(value) => value[0] && setMode(value[0])}
          >
            <ToggleGroupItem value="fixed">Fixed</ToggleGroupItem>
            <ToggleGroupItem value="flexible">Flexible</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className={styles.control}>
          <Text typography="label" render={<span />}>
            Container width
          </Text>
          <ToggleGroup
            aria-label="Container width"
            variant="outline"
            size="sm"
            spacing={0}
            value={[preset]}
            onValueChange={(value) => choosePreset(value[0])}
          >
            {WIDTHS.map((option) => (
              <ToggleGroupItem key={option.value} value={option.value}>
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className={`${styles.control} ${styles.sliderControl}`}>
          <Text typography="label" render={<span />}>
            Width {shownWidth}px
          </Text>
          <Slider
            aria-label="Container width in pixels"
            min={320}
            max={1440}
            step={10}
            value={preset === 'fit' && available > 0 ? Math.min(Math.max(available, 320), 1440) : customWidth}
            onValueChange={(value) => {
              setPreset('custom');
              setCustomWidth(Array.isArray(value) ? value[0] : (value as number));
            }}
          />
        </div>
      </div>
      <StepScale width={shownWidth} />
      <div ref={stageRef}>
        <GridStage blocks={blocks} width={width} flexible={flexible} />
      </div>
    </div>
  );
}

function SizeClassTable() {
  return (
    <div className={styles.tableWrap}>
      <Table aria-label="Spans of each size class in the default config">
        <TableHeader>
          <TableRow>
            <TableHead>Size</TableHead>
            {STEPS.map((step) => (
              <TableHead key={step.name}>
                {step.name} · from {step.minWidth}px
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {SIZES.map((size) => (
            <TableRow key={size}>
              <TableCell>
                <code>{size}</code>
              </TableCell>
              {STEPS.map((step) => {
                const range = defaultGridConfig.sizes[size][step.name];
                return (
                  <TableCell key={step.name}>
                    <strong>{range.preferred}</strong>
                    <span className={styles.range}>
                      {range.min === range.max ? ' · fixed' : ` · flexible ${range.min} to ${range.max}`}
                    </span>
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const NOTE: CSSProperties = { margin: 0, maxWidth: '72ch' };

export function GridPage() {
  const pair = COMPOSITIONS.pair.blocks;
  return (
    <div className={styles.page}>
      <Text render={<p />} style={NOTE}>
        Grid lays out an ordered group of blocks. Each block names a size class (small, medium or large) and a height
        (low or high), never a span: the kit solves the spans for every container step, and the step follows the width
        of the Grid&apos;s own container, not of the window. DOM and focus order stay the order of the blocks.
      </Text>
      <Section title="Playground">
        <Playground />
      </Section>
      <Section title="Size classes">
        <Text render={<p />} style={NOTE}>
          The default config has {COLUMNS} columns, row tracks of {defaultGridConfig.rowHeight} and four steps. Each size
          class has a preferred span per step; a flexible Grid may move it inside its range to fill rows.
        </Text>
        <SizeClassTable />
      </Section>
      <Section title="Fixed and flexible">
        <GridStage
          blocks={pair}
          width={1280}
          caption="Fixed (default): each block takes its preferred span, the row keeps its hole at the end: 6 + 3 of 12."
        />
        <GridStage
          blocks={pair}
          width={1280}
          flexible
          caption="Flexible: spans move inside their ranges to fill the row: 8 + 4 of 12."
        />
      </Section>
      <Section title="Heights">
        <GridStage
          blocks={HIGH_WITH_SMALLS}
          width={1280}
          caption="A high block is two row tracks and the gap between them. Lows pair up in stacks beside it: 6 + 3 + 3."
        />
        <GridStage
          blocks={HIGH_WITH_SMALLS}
          width={600}
          caption="At sm the high medium takes one stack of two smalls beside it; the other two go to the next band."
        />
      </Section>
      <Section title="Container width, not window width">
        <Text render={<p />} style={NOTE}>
          The same Grid in three containers on one page: each picks its own step.
        </Text>
        <div className={styles.side}>
          <GridStage blocks={COMPOSITIONS.mixed.blocks} width={360} />
          <GridStage blocks={COMPOSITIONS.mixed.blocks} width={600} />
        </div>
        <GridStage blocks={COMPOSITIONS.mixed.blocks} width={960} />
      </Section>
    </div>
  );
}
