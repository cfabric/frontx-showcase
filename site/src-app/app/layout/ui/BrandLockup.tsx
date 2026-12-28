import type { MouseEvent } from 'react';
import { Badge } from '@gears-frontx/ui-kit/badge';
import { Link } from '@gears-frontx/ui-kit/link';
import logoSrc from '@gears-frontx/site-brand/assets/constructor-weave.svg';
import styles from './BrandLockup.module.css';

/** The parent site: Constructor Fabric, the fabric FrontX is part of. The lockup's company half links to it. */
const PARENT_SITE_HREF = 'https://constructorfabric.org/';

export interface BrandLockupProps {
  /** The home screen's address, the product half's link. */
  href: string;
  /** The product half's accessible name ("FrontX home"). */
  label: string;
  /** The company half's accessible name ("Constructor Fabric site (opens in a new tab)"). */
  companyLabel: string;
  /** The company name before the divider. */
  company: string;
  /** The product wordmark after the divider; its last letter takes the brand blue. */
  product: string;
  /** The badge after the wordmark (the header's); the footer's lockup carries none. */
  badge?: string;
  /** The footer's smaller lockup. */
  compact?: boolean;
  /** The product half's click, for the plain-click navigation inside the site. */
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/** The Constructor Fabric lockup as a double logo, each half its own kit `Link`: the logo (the brand template's asset) and company name link to the parent site in a new tab, the one link of the shell's header and footer that leaves the same-tab rule (the owner's decision for the parent site); the divider stays between them, outside both; the product wordmark links to the home screen. An optional badge on the kit's Badge follows. The wordmark's size and ink are the brand's lockup values, recorded in the shell chrome's exemptions ledger. */
// @cpt-algo:cpt-site-algo-shell-layout-navigation-page-frame:p1
export function BrandLockup({ href, label, companyLabel, company, product, badge, compact = false, onClick }: BrandLockupProps) {
  // @cpt-begin:cpt-site-algo-shell-layout-navigation-page-frame:p1:inst-header
  // The wordmark's type sits on the lockup row and its ink on the frame; each kit `Link` inherits its line's font and, in its `inherit` variant, its colour.
  return (
    <span className={compact ? `${styles.frame} ${styles.compact}` : styles.frame}>
      <span className={styles.lockup}>
        <Link variant="inherit" className={styles.half} href={PARENT_SITE_HREF} target="_blank" rel="noopener noreferrer" aria-label={companyLabel}>
          <img className={styles.logo} src={logoSrc} width={30} height={30} alt="" />
          <span>{company}</span>
        </Link>
        <span className={styles.divider} aria-hidden="true">
          /
        </span>
        <Link variant="inherit" className={styles.half} href={href} aria-label={label} onClick={onClick}>
          <span>
            {product.slice(0, -1)}
            <span className={styles.accent}>{product.slice(-1)}</span>
          </span>
        </Link>
      </span>
      {/* The badge sits beside the links, not in one: its 10px label is decoration, and inside the link it would be interactive text under the 12px control floor. */}
      {badge ? (
        <Badge className={styles.badge} variant="accent" size="xs">
          {badge}
        </Badge>
      ) : null}
    </span>
  );
  // @cpt-end:cpt-site-algo-shell-layout-navigation-page-frame:p1:inst-header
}
