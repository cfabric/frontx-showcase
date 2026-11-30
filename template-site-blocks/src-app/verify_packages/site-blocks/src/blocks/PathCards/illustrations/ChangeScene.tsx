// One isometric line illustration: a screen file lying on the floor as a sheet, ruled with its title line and body lines, the title the one that gets changed highlighted. Copy of the design skill's iso-scene.tsx with the placeholder replaced. Decoration: no label, hidden from assistive technology.

import { Box, FloorGrid, Line } from './iso-parts';
import { fitView } from './iso';
import styles from './iso.module.css';

/** One isometric line illustration. With a label it is an image with that name; without one it is decoration. */
export function ChangeScene({ label }: { label?: string }) {
  // The bounds of everything drawn, floor grid included: the lowest x, y, z and the highest x, y, z.
  const view = fitView([-4.6, -3.2, 0], [4.6, 3.2, 0.45]);
  const named = label !== undefined && label.trim() !== '';
  return (
    <svg
      className={styles.figure}
      viewBox="0 0 400 320"
      role={named ? 'img' : undefined}
      aria-label={named ? label : undefined}
      aria-hidden={named ? undefined : true}
      focusable="false"
    >
      <FloorGrid view={view} from={[-4.6, -3.2]} to={[4.6, 3.2]} />
      {/* The screen file: a sheet lying on the floor. */}
      <Box view={view} at={[-3.6, -2.2]} size={[7.2, 4.4, 0.35]} />
      {/* The sheet's margin rule. */}
      <Line view={view} from={[-2.4, -1.6, 0.4]} to={[-2.4, 1.6, 0.4]} kind="lo" />
      {/* The title line, the one that gets changed. */}
      <Line view={view} from={[-1.8, -1.0, 0.4]} to={[2.6, -1.0, 0.4]} kind="hi" />
      {/* The body lines under it. */}
      <Line view={view} from={[-1.8, 0.2, 0.4]} to={[2.2, 0.2, 0.4]} kind="edge" />
      <Line view={view} from={[-1.8, 1.4, 0.4]} to={[1.4, 1.4, 0.4]} kind="edge" />
    </svg>
  );
}
