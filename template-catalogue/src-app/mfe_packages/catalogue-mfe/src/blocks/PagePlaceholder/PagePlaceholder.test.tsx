import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '../../test-support/axe';
import styles from './PagePlaceholder.module.css';
import PagePlaceholderShowcase from './PagePlaceholder.showcase';
import { PagePlaceholder } from './PagePlaceholder';

describe('PagePlaceholder', () => {
  it('names what is loading', async () => {
    const { container } = render(<PagePlaceholderShowcase />);
    expect(screen.getByRole('status', { name: 'Loading the page' })).toBeTruthy();
    await expectNoAxeViolations(container);
  });

  // The placeholder a page returns while the strings load, before the frame's side panel exists, spans the whole catalogue grid and centres the silhouette in the block the page has; the drawn frame keeps the plain placeholder.
  it('spans the whole grid and centres when it fills, and keeps the plain silhouette otherwise', () => {
    const { container, unmount } = render(<PagePlaceholder fill />);
    const holder = container.firstElementChild as HTMLElement;
    expect(holder).not.toBeNull();
    expect(holder.className).toBe(styles.fill);
    // The silhouette is the holder's only child, and the holder carries no name of its own.
    expect(holder.children).toHaveLength(1);
    expect(holder.querySelector('[aria-label]')).toBeNull();
    unmount();

    const plain = render(<PagePlaceholder label="Loading the page" />);
    expect(plain.container.firstElementChild!.className).not.toBe(styles.fill);
    expect(plain.container.firstElementChild!.className).toContain(styles.placeholder);
    expect(screen.getByRole('status', { name: 'Loading the page' })).toBeTruthy();
    plain.unmount();
  });
});
