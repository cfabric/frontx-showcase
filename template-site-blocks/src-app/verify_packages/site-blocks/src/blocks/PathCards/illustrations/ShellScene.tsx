// One isometric line illustration: the host shell plate with the two included screens standing on it, the screen being opened highlighted and dashed to the plate's front edge. Copy of the design skill's iso-scene.tsx with the placeholder replaced. Decoration: no label, hidden from assistive technology.

// @cpt-algo:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1
// @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-imports
import { Box, FloorGrid, Line } from './iso-parts';
import { fitView } from './iso';
import styles from './iso.module.css';
// @cpt-end:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-imports

/** One isometric line illustration. With a label it is an image with that name; without one it is decoration. */
// @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-view
export function ShellScene({ label }: { label?: string }) {
  // The bounds of everything drawn, floor grid included: the lowest x, y, z and the highest x, y, z.
  const view = fitView([-5.6, -3.4, 0], [5.6, 3.4, 1.6]);
  const named = label !== undefined && label.trim() !== '';
  // @cpt-end:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-view
  // @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-figure
  return (
    <svg
      className={styles.figure}
      viewBox="0 0 400 320"
      role={named ? 'img' : undefined}
      aria-label={named ? label : undefined}
      aria-hidden={named ? undefined : true}
      focusable="false"
    >
      {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-grid */}
      <FloorGrid view={view} from={[-5.6, -3.4]} to={[5.6, 3.4]} />
      {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-grid */}
      {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-solids */}
      {/* The host shell: one wide low plate on the floor. */}
      <Box view={view} at={[-4.6, -2.6]} size={[9.2, 5.2, 0.5]} />
      {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-highlight */}
      {/* The screen being opened, highlighted, on the plate's top. */}
      <Box view={view} at={[-3.6, -1.6]} size={[2.4, 2.2, 1.1]} z0={0.5} tone="hi" />
      {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-highlight */}
      {/* The other included screen beside it. */}
      <Box view={view} at={[1.2, -1.6]} size={[2.4, 2.2, 1.1]} z0={0.5} />
      {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-solids */}
      {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-flow */}
      {/* The plate's front edge leads to the highlighted screen. */}
      <Line view={view} from={[-2.4, 2.6, 0.5]} to={[-2.4, 0.6, 0.5]} kind="dash" />
      {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-flow */}
    </svg>
  );
}
// @cpt-end:cpt-template-site-blocks-algo-docs-blocks-shell-drawing:p1:inst-figure
