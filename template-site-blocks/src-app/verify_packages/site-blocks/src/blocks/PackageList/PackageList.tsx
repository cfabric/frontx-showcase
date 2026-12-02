import { createElement, type ReactNode } from 'react';
import { CardContent, CardDescription, CardFooter, CardHeader, Card, CardTitle, CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockHeader, CodeBlockTitle, Text } from '@gears-frontx/ui-kit';
import styles from './PackageList.module.css';

export interface PackageEntry {
  /** The card's figure, drawn by brand art; decoration only. */
  figure?: ReactNode;
  /** The full package name, shown above the title. */
  name: string;
  title: string;
  text: string;
  /** The install command, its header title and the accessible name of its scroll region. */
  install?: { command: string; title: string; label: string };
  /** The package's links, in a row under the text. */
  actions?: ReactNode;
}

export interface PackageListProps {
  packages: readonly PackageEntry[];
  /** The copy button's label and its confirmation. */
  copyLabel: string;
  copiedLabel: string;
}

// @cpt-dod:cpt-template-site-blocks-dod-docs-blocks-package-list:p1
// @cpt-algo:cpt-template-site-blocks-algo-docs-blocks-package-list:p1
/** The packages a reader installs one by one: cards two to a row, each a figure beside the package name and title, a sentence, the install command with a copy button and the package's links. */
export function PackageList({ packages, copyLabel, copiedLabel }: PackageListProps) {
  return (
    <ul className={styles.grid}>
      {packages.map((entry) => (
        <li key={entry.name} className={styles.cell}>
          <Card className={styles.card}>
            {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-package-list:p1:inst-heading */}
            <CardHeader className={styles.heading}>
              {entry.figure ? (
                <span className={styles.figure} aria-hidden="true">
                  {entry.figure}
                </span>
              ) : null}
              <span className={styles.names}>
                <Text typography="label" tone="muted" render={createElement('code')}>
                  {entry.name}
                </Text>
                <CardTitle render={createElement('h2')}>{entry.title}</CardTitle>
              </span>
            </CardHeader>
            {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-package-list:p1:inst-heading */}
            <CardContent className={styles.body}>
              <CardDescription>{entry.text}</CardDescription>
              {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-package-list:p1:inst-install */}
              {entry.install ? (
                <CodeBlock>
                  <CodeBlockHeader>
                    <CodeBlockTitle>{entry.install.title}</CodeBlockTitle>
                    <CodeBlockActions>
                      <CodeBlockCopyButton value={entry.install.command} copyLabel={copyLabel} copiedLabel={copiedLabel} />
                    </CodeBlockActions>
                  </CodeBlockHeader>
                  <CodeBlockContent role="region" aria-label={entry.install.label}>{entry.install.command}</CodeBlockContent>
                </CodeBlock>
              ) : null}
              {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-package-list:p1:inst-install */}
            </CardContent>
            {/* @cpt-begin:cpt-template-site-blocks-algo-docs-blocks-package-list:p1:inst-actions */}
            {entry.actions ? <CardFooter className={styles.actions}>{entry.actions}</CardFooter> : null}
            {/* @cpt-end:cpt-template-site-blocks-algo-docs-blocks-package-list:p1:inst-actions */}
          </Card>
        </li>
      ))}
    </ul>
  );
}
