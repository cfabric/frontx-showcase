import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ExpandIcon, RotateCwIcon, Table2Icon, XIcon } from 'lucide-react';
import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Grid,
  GridItem,
  Skeleton,
  Text,
} from '@gears-frontx/ui-kit';

import type { DashboardCell, DashboardConfig, DashboardParams, DataHandlers } from './contract';
import { WidgetDataDialog, WidgetDataGrid, dataTableOf, type DataTable } from './WidgetDataDialog';
import { renderWidget, type PointFilter, type WidgetOptions } from './widgets';
import styles from './widgets.module.css';

/*
 * The dashboard root: lays the cells out on the ui-kit Grid, calls the
 * product's handler for each cell, and owns each cell's frame, loading and
 * failure. A failure stays in its own cell; the other cells keep drawing. A
 * rejected answer, a handler that throws the moment it is called and a throw
 * while the cell draws its answer each stay inside the cell.
 */

type CellState = { status: 'loading' } | { status: 'ready'; data: unknown } | { status: 'error'; message: string };

/** The failure a cell shows in its own frame; the larger view shows the same text and the same retry while it is open. */
function CellFailure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={styles.failure} role="alert">
      <Text typography="label" render={<p />}>
        This widget cannot be shown
      </Text>
      <Text typography="meta" tone="muted" render={<p />}>
        {message}
      </Text>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/**
 * The fence around one cell's widget: an answer of the wrong shape can throw
 * while the cell draws (in the widget's renderer or in the table behind its
 * data dialog), and without a fence of its own the throw would reach the
 * page-level boundary and replace the whole page. The fence shows the cell's
 * failure frame in the cell's place; Try again clears the caught failure, which
 * mounts the cell anew and calls its handler again. New request parameters are
 * a new request: the fence clears a failure it holds when the cell's `resetKey`
 * changes, so a valid answer draws after a misshapen one without remounting the
 * cell on every render.
 */
class CellBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: unknown): { error: Error } {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
  componentDidUpdate(previous: { resetKey?: string }) {
    if (previous.resetKey !== this.props.resetKey && this.state.error !== null) this.setState({ error: null });
  }
  render() {
    return this.state.error ? (
      <CellFailure message={this.state.error.message} onRetry={() => this.setState({ error: null })} />
    ) : (
      this.props.children
    );
  }
}

function useCellData(cell: DashboardCell, handlers: DataHandlers, params: DashboardParams, attempt: number): CellState {
  const handler = cell.handler ? handlers[cell.handler] : undefined;
  // The answer is kept with the request it answers; a newer request (another handler, period or attempt) reads as loading until its own answer arrives.
  const [answer, setAnswer] = useState<{ handler: DataHandlers[string]; params: DashboardParams; attempt: number; state: CellState } | null>(null);

  useEffect(() => {
    if (!handler) return;
    const controller = new AbortController();
    const settle = (state: CellState) => setAnswer({ handler, params, attempt, state });
    // A handler may ignore the abort signal and settle late: an answer that belongs to a request the cell has left is never kept, or it would overwrite the newer one.
    // The call starts one tick in, so a handler that throws the moment it is called (before it returns a promise) reads as a rejected answer too, and stays in the cell's own failure.
    Promise.resolve()
      .then(() => handler(params, controller.signal))
      .then(
        (data) => {
          if (controller.signal.aborted) return;
          settle({ status: 'ready', data });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          settle({ status: 'error', message: error instanceof Error ? error.message : String(error) });
        },
      );
    return () => controller.abort();
  }, [handler, params, attempt]);

  if (!cell.handler) return { status: 'ready', data: null };
  if (!handler) return { status: 'error', message: `No handler named ${cell.handler}` };
  return answer && answer.handler === handler && answer.params === params && answer.attempt === attempt ? answer.state : { status: 'loading' };
}

/**
 * The header of every widget cell, on every page: the title and description,
 * then a refresh button that calls the handler again, a table button that
 * opens the data behind the widget and a button that opens the widget larger.
 * A cell with no handler (text) has none of them.
 */
export function WidgetHeader({
  cell,
  loading,
  onRefresh,
  onShowData,
  onExpand,
}: {
  cell: DashboardCell;
  loading: boolean;
  onRefresh: () => void;
  onShowData: () => void;
  onExpand: () => void;
}) {
  return (
    <CardHeader>
      <CardTitle>{cell.title}</CardTitle>
      {cell.description ? (
        <CardDescription className={styles.cellDescription} title={cell.description}>
          {cell.description}
        </CardDescription>
      ) : null}
      {cell.handler ? (
        <CardAction className={styles.cellActions}>
          {/* A narrow cell keeps only the larger-view button; the larger view has refresh and the data table too. */}
          <Button variant="ghost" size="sm" aria-label={`Refresh ${cell.title}`} icon={<RotateCwIcon />} disabled={loading} onClick={onRefresh} className={styles.wideOnly} />
          <Button variant="ghost" size="sm" aria-label={`Show the data of ${cell.title}`} icon={<Table2Icon />} onClick={onShowData} className={styles.wideOnly} />
          {cell.widget === 'markdown_card' ? null : <Button variant="ghost" size="sm" aria-label={`Open ${cell.title} larger`} icon={<ExpandIcon />} onClick={onExpand} />}
        </CardAction>
      ) : null}
    </CardHeader>
  );
}

/**
 * The larger view of a cell: nearly the whole viewport, the same widget drawn
 * large from the data the cell already holds (no second handler call), and a
 * toggle to its data table. A click on a mark switches to the table, narrowed
 * to the rows of that mark. Bars write their values when they are wide enough.
 */
function WidgetExpandDialog({
  cell,
  state,
  data,
  table,
  open,
  onOpenChange,
  container,
  loading,
  onRefresh,
}: {
  cell: DashboardCell;
  state: CellState;
  data: unknown;
  table: DataTable | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  container?: ShadowRoot;
  loading: boolean;
  onRefresh: () => void;
}) {
  const [showData, setShowData] = useState(false);
  const [picked, setPicked] = useState<PointFilter | null>(null);
  const options: WidgetOptions = {
    label: cell.title,
    valueLabels: cell.widget === 'cartesian_chart' && cell.render.value_labels === 'always' ? 'always' : 'auto',
    onPick: (mark) => {
      setPicked(mark);
      setShowData(true);
    },
  };
  const change = (next: boolean) => {
    if (!next) {
      setShowData(false);
      setPicked(null);
    }
    onOpenChange(next);
  };
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent size="lg" container={container} showCloseButton={false} className={styles.expandDialog}>
        <DialogHeader className={styles.dataHeader}>
          <DialogTitle>{cell.title}</DialogTitle>
          <div className={styles.dataActions}>
            <Button variant="ghost" size="sm" aria-label={`Refresh ${cell.title}`} icon={<RotateCwIcon />} disabled={loading} onClick={onRefresh} />
            <Button
              variant="outline"
              size="sm"
              icon={<Table2Icon />}
              aria-pressed={showData}
              onClick={() => {
                setShowData((value) => !value);
                setPicked(null);
              }}
            >
              {showData ? 'Show chart' : 'Show data'}
            </Button>
            <DialogClose render={<Button variant="ghost" size="sm" aria-label="Close" icon={<XIcon />} />} />
          </div>
        </DialogHeader>
        <div className={styles.expandBody}>
          {/* The failure leads in both views of the dialog: a refresh that fails while the table shows would otherwise print its empty state over the failure and its retry. */}
          {state.status === 'error' ? (
            <CellFailure message={state.message} onRetry={onRefresh} />
          ) : showData ? (
            table && table.rows.length > 0 ? (
              <WidgetDataGrid key={picked ? JSON.stringify(picked) : 'all'} cell={cell} table={table} container={container} picked={picked} />
            ) : (
              <Text tone="muted" render={<p />}>
                No data to show
              </Text>
            )
          ) : data === undefined ? (
            <Text tone="muted" render={<p />}>
              The data has not arrived yet
            </Text>
          ) : (
            renderWidget(cell.widget, cell.render, data, cell.value_format, options)
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function WidgetCell({ cell, handlers, params }: { cell: DashboardCell; handlers: DataHandlers; params: DashboardParams }) {
  const [attempt, setAttempt] = useState(0);
  const [dataOpen, setDataOpen] = useState(false);
  const [expandOpen, setExpandOpen] = useState(false);
  // The values of the mark the reader clicked in the cell: the data dialog opens narrowed to its rows.
  const [picked, setPicked] = useState<PointFilter | null>(null);
  // The dialog portals next to the cell's own root: inside the catalogue's shadow root the kit styles and theme reach it, on <body> they do not.
  const [portalRoot, setPortalRoot] = useState<ShadowRoot | undefined>(undefined);
  const state = useCellData(cell, handlers, params, attempt);
  // The table behind the data dialogs, built once per answer instead of on every render. A throw while it builds still lands in this cell's own failure frame: the cell's boundary sits in Dashboard around the whole WidgetCell, so anything this component throws while it draws, the table build included, is caught there and shown in the cell's place.
  const table = useMemo(() => (state.status === 'ready' ? dataTableOf(cell, state.data) : null), [cell, state]);
  const findRoot = (element: HTMLDivElement | null) => {
    const root = element?.getRootNode();
    if (root instanceof ShadowRoot && root !== portalRoot) setPortalRoot(root);
  };
  return (
    <Card ref={findRoot} size="sm" className={styles.cell} aria-busy={state.status === 'loading' || undefined}>
      <WidgetHeader
        cell={cell}
        loading={state.status === 'loading'}
        onRefresh={() => setAttempt((value) => value + 1)}
        onShowData={() => {
          setPicked(null);
          setDataOpen(true);
        }}
        onExpand={() => setExpandOpen(true)}
      />
      <CardContent className={styles.cellBody}>
        {state.status === 'loading' ? (
          <div className={styles.loading} aria-label="Loading">
            <Skeleton className={styles.skeletonLine} />
            <Skeleton className={styles.skeletonBlock} />
          </div>
        ) : state.status === 'error' ? (
          <CellFailure message={state.message} onRetry={() => setAttempt((value) => value + 1)} />
        ) : (
          renderWidget(cell.widget, cell.render, state.data, cell.value_format, {
            label: cell.title,
            onPick: (mark) => {
              setPicked(mark);
              setDataOpen(true);
            },
          })
        )}
      </CardContent>
      {cell.handler ? (
        <>
          <WidgetDataDialog
            cell={cell}
            table={table}
            open={dataOpen}
            onOpenChange={(next) => {
              setDataOpen(next);
              if (!next) setPicked(null);
            }}
            container={portalRoot}
            picked={picked}
          />
          <WidgetExpandDialog
            cell={cell}
            state={state}
            data={state.status === 'ready' ? state.data : undefined}
            table={table}
            open={expandOpen}
            onOpenChange={setExpandOpen}
            container={portalRoot}
            loading={state.status === 'loading'}
            onRefresh={() => setAttempt((value) => value + 1)}
          />
        </>
      ) : null}
    </Card>
  );
}

export function Dashboard({
  config,
  handlers,
  params,
  flexible = true,
}: {
  config: DashboardConfig;
  handlers: DataHandlers;
  params: DashboardParams;
  flexible?: boolean;
}) {
  return (
    <Grid flexible={flexible} className={styles.dashboard}>
      {config.cells.map((cell) => (
        <GridItem key={cell.id} layoutId={cell.id} size={cell.size} height={cell.height}>
          <CellBoundary resetKey={JSON.stringify(params)}>
            <WidgetCell cell={cell} handlers={handlers} params={params} />
          </CellBoundary>
        </GridItem>
      ))}
    </Grid>
  );
}
