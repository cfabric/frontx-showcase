import type { ReactNode } from 'react';
import styles from './LoadingFill.module.css';

// @cpt-begin:cpt-template-site-algo-screen-frame-page-states:p1:inst-take-fill-props
export interface LoadingFillProps {
  /** The loading state the fill centres: the kit's spinner, or any other single part. */
  children: ReactNode;
}
// @cpt-end:cpt-template-site-algo-screen-frame-page-states:p1:inst-take-fill-props

/**
 * The block a page's loading state stands in: it fills the block the page has and centres its part, so the screen's spinner is centred instead of sitting in the top left corner. A page state is shown while the screen is hidden until its CSS has loaded, so the module class is on the element when the state is seen.
 */
// @cpt-dod:cpt-template-site-dod-screen-frame-page-states:p1
// @cpt-algo:cpt-template-site-algo-screen-frame-page-states:p1
// @cpt-begin:cpt-template-site-algo-screen-frame-page-states:p1:inst-fill-and-centre
export function LoadingFill({ children }: LoadingFillProps) {
  return <div className={styles.fill}>{children}</div>;
}
// @cpt-end:cpt-template-site-algo-screen-frame-page-states:p1:inst-fill-and-centre
