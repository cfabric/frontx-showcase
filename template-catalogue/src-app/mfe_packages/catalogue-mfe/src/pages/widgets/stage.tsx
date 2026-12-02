import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Badge, Slider, Text, ToggleGroup, ToggleGroupItem, defaultGridConfig } from '@gears-frontx/ui-kit';
import type { GridStep } from '@gears-frontx/ui-kit';

import styles from '../grid-page.module.css';
import type { DashboardConfig, DashboardParams, DataHandlers } from './contract';
import { Dashboard } from './Dashboard';

/*
 * A dashboard at a chosen container width, drawn the way the Grid page draws
 * its Grids: a width larger than the stage is laid out at that width and
 * scaled down, so the Grid still takes the step of the chosen width.
 */

const STEPS = defaultGridConfig.steps;

const WIDTHS: { value: string; label: string; width: number | null }[] = [
  { value: 'base', label: 'base · 360', width: 360 },
  { value: 'sm', label: 'sm · 600', width: 600 },
  { value: 'md', label: 'md · 960', width: 960 },
  { value: 'lg', label: 'lg · 1280', width: 1280 },
  { value: 'fit', label: 'Fit', width: null },
];

// Scaled below 60% a stage is too small to read: it keeps its real width and scrolls instead.
const MIN_SCALE = 0.6;

export function stepAt(width: number): GridStep {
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

/** The chosen container width: a preset, or the slider's own value; `null` fills the stage. */
export interface WidthChoice {
  preset: string;
  width: number;
}

export const FIT: WidthChoice = { preset: 'fit', width: 960 };

export function WidthPicker({ value, onChange, shownWidth }: { value: WidthChoice; onChange: (value: WidthChoice) => void; shownWidth: number }) {
  return (
    <>
      <div className={styles.control}>
        <Text typography="label" render={<span />}>
          Container width
        </Text>
        <ToggleGroup
          aria-label="Container width"
          variant="outline"
          size="sm"
          spacing={0}
          value={[value.preset]}
          onValueChange={(next) => {
            const option = WIDTHS.find((item) => item.value === next[0]);
            if (option) onChange({ preset: option.value, width: option.width ?? value.width });
          }}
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
          value={value.preset === 'fit' && shownWidth > 0 ? Math.min(Math.max(shownWidth, 320), 1440) : value.width}
          onValueChange={(next) => onChange({ preset: 'custom', width: Array.isArray(next) ? next[0] : (next as number) })}
        />
      </div>
    </>
  );
}

export function StepScale({ width }: { width: number }) {
  const current = stepAt(width).name;
  return (
    <div className={styles.steps} role="group" aria-label="Container steps">
      {STEPS.map((item) => (
        <Badge key={item.name} variant={item.name === current ? 'default' : 'outline'}>
          {item.name} · from {item.minWidth}px
        </Badge>
      ))}
    </div>
  );
}

/** A dashboard at the chosen width; reports the width it is laid out at through `onWidth`, for the controls above it. */
export function DashboardStage({
  config,
  handlers,
  params,
  flexible = true,
  choice,
  caption,
  onWidth,
}: {
  config: DashboardConfig;
  handlers: DataHandlers;
  params: DashboardParams;
  flexible?: boolean;
  choice: WidthChoice;
  caption?: string;
  onWidth?: (width: number) => void;
}) {
  const [frameRef, available] = useWidth<HTMLDivElement>();
  const [canvasRef, canvasHeight] = useHeight<HTMLDivElement>();
  const layoutWidth = choice.preset === 'fit' ? available : choice.width;
  const fit = available > 0 && layoutWidth > available ? available / layoutWidth : 1;
  const scrolls = fit < MIN_SCALE;
  const scale = scrolls ? 1 : fit;
  const step = stepAt(layoutWidth);

  useLayoutEffect(() => {
    onWidth?.(layoutWidth);
  }, [layoutWidth, onWidth]);

  return (
    <figure className={styles.figure}>
      <div
        ref={frameRef}
        className={scrolls ? `${styles.frame} ${styles.scrolls}` : styles.frame}
        style={{ height: available > 0 && !scrolls ? canvasHeight * scale : undefined }}
        tabIndex={scrolls ? 0 : undefined}
        role={scrolls ? 'region' : undefined}
        aria-label={scrolls ? `${config.title} at ${layoutWidth}px, scrolls sideways` : undefined}
      >
        <div
          ref={canvasRef}
          className={styles.canvas}
          style={{ width: layoutWidth > 0 ? layoutWidth : undefined, transform: scale < 1 ? `scale(${scale})` : undefined } as CSSProperties}
        >
          <Dashboard config={config} handlers={handlers} params={params} flexible={flexible} />
        </div>
      </div>
      <figcaption className={styles.caption}>
        <Text typography="meta" tone="muted" render={<span />}>
          Container {layoutWidth}px · step <strong>{step.name}</strong> · {flexible ? 'flexible' : 'fixed'} · {config.cells.length} widgets
          {caption ? ` · ${caption}` : ''}
          {scale < 1 ? ` · shown at ${Math.round(scale * 100)}%` : ''}
          {scrolls ? ' · scroll sideways to see all of it' : ''}
        </Text>
      </figcaption>
    </figure>
  );
}
