// One isometric line illustration: the UI kit's component set laid out as small tiles on a low tray plate, the picked component's tile highlighted and dashed to the tray's front edge. Copy of the design skill's iso-scene.tsx with the placeholder replaced. Decoration: no label, hidden from assistive technology.

// @cpt-algo:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1
// @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-imports
import { Box, FloorGrid, Line } from './iso-parts';
import { fitView } from './iso';
import styles from './iso.module.css';
// @cpt-end:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-imports

/** One isometric line illustration. With a label it is an image with that name; without one it is decoration. */
// @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-view
export function KitScene({ label }: { label?: string }) {
  // The bounds of everything drawn, floor grid included: the lowest x, y, z and the highest x, y, z.
  const view = fitView([-4.8, -3.0, 0], [4.8, 3.0, 0.95]);
  const named = label !== undefined && label.trim() !== '';
  // @cpt-end:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-view
  // @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-figure
  return (
    <svg
      className={styles.figure}
      viewBox="0 0 400 320"
      role={named ? 'img' : undefined}
      aria-label={named ? label : undefined}
      aria-hidden={named ? undefined : true}
      focusable="false"
    >
      {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-grid */}
      <FloorGrid view={view} from={[-4.8, -3.0]} to={[4.8, 3.0]} />
      {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-grid */}
      {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-solids */}
      {/* The tray plate: one wide low plate on the floor. */}
      <Box view={view} at={[-4.2, -2.5]} size={[8.4, 5.0, 0.4]} />
      {/* The component set: six small tiles in three columns and two rows on the plate. */}
      <Box view={view} at={[-3.5, -2.0]} size={[1.8, 1.8, 0.55]} z0={0.4} />
      <Box view={view} at={[-0.9, -2.0]} size={[1.8, 1.8, 0.55]} z0={0.4} />
      <Box view={view} at={[1.7, -2.0]} size={[1.8, 1.8, 0.55]} z0={0.4} />
      <Box view={view} at={[-3.5, 0.4]} size={[1.8, 1.8, 0.55]} z0={0.4} />
      {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-highlight */}
      {/* The picked component's tile, highlighted. */}
      <Box view={view} at={[-0.9, 0.4]} size={[1.8, 1.8, 0.55]} z0={0.4} tone="hi" />
      {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-highlight */}
      <Box view={view} at={[1.7, 0.4]} size={[1.8, 1.8, 0.55]} z0={0.4} />
      {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-solids */}
      {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-flow */}
      {/* The tray's front edge leads to the picked tile. */}
      <Line view={view} from={[0, 2.5, 0.4]} to={[0, 2.2, 0.95]} kind="dash" />
      {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-flow */}
    </svg>
  );
}
// @cpt-end:cpt-template-site-blocks-algo-docs-blocks-kit-drawing:p1:inst-figure
