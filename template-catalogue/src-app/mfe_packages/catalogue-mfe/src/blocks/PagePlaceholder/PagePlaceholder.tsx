import { Skeleton } from '@gears-frontx/ui-kit';
import styles from './PagePlaceholder.module.css';

// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-draw-block:p1:inst-take-content-props
export interface PagePlaceholderProps {
  /** Names what is loading, for assistive technology. */
  label?: string;
  /** Spans the whole catalogue grid and centres the silhouette: the placeholder a page returns while the strings load, before the frame's side panel exists. */
  fill?: boolean;
}
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-draw-block:p1:inst-take-content-props

/** A silhouette of a page, or of a part of one, while it loads: the kit's `Skeleton` across the page column. A named placeholder is a status, since a name on an element with no role is not announced. */
// @cpt-dod:cpt-template-catalogue-dod-catalogue-screen-blocks:p1
// @cpt-algo:cpt-template-catalogue-algo-catalogue-screen-draw-block:p1
export function PagePlaceholder({ label, fill = false }: PagePlaceholderProps) {
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-draw-block:p1:inst-draw-kit-parts
  const silhouette = <Skeleton className={styles.placeholder} role={label ? 'status' : undefined} aria-label={label} />;
  if (!fill) return silhouette;
  // A page shown before the frame's side panel exists returns the silhouette spanning the whole grid and centred in it.
  return <div className={styles.fill}>{silhouette}</div>;
  // @cpt-end:cpt-template-catalogue-algo-catalogue-screen-draw-block:p1:inst-draw-kit-parts
}
