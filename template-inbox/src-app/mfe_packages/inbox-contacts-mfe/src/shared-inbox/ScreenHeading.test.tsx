import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { requestScreenHeadingFocus, ScreenHeading } from '@inbox-shared/ui/ScreenHeading';

/*
 * jsdom has no layout, so it cannot squeeze a heading to zero width the way a
 * too-narrow flex row does in a browser; the setup's `getClientRects`
 * stand-in gives every shown element a 1x1 box. A test stubs the rects of one
 * heading to the box a browser reports for a squeezed one - laid out, zero
 * wide - and checks the rule that decides which heading answers. That the
 * screens do not squeeze their heading is a layout fact, measured in a
 * browser rather than here.
 */
const squeeze = (element: HTMLElement) =>
  vi.spyOn(element, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 0, 24)] as unknown as DOMRectList);

/** A `ResizeObserver` stand-in whose callbacks the test fires, since jsdom resizes nothing. */
const stubResizeObserver = () => {
  const callbacks: (() => void)[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        callbacks.push(callback);
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    }
  );
  return { resize: () => callbacks.forEach((callback) => callback()) };
};

/**
 * A `requestAnimationFrame` stand-in whose queued callbacks the test fires,
 * since jsdom runs no frames of its own. The heading checks a request it
 * cannot answer yet on each frame, so the test decides when a frame passes.
 */
const stubFrames = () => {
  const callbacks = new Map<number, () => void>();
  let next = 1;
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    const id = next++;
    callbacks.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    callbacks.delete(id);
  });
  return {
    // One frame per call, from a snapshot: a callback that re-queues itself (the heading still not ready) stays queued for the next frame instead of looping within this one.
    fire: () => {
      const queued = [...callbacks.values()];
      callbacks.clear();
      for (const callback of queued) callback();
    },
    // How many callbacks are waiting for a frame, so a test can tell a loop that stopped from one that re-queues.
    pending: () => callbacks.size,
  };
};

describe('ScreenHeading', () => {
  it('leaves a focus request to the heading with a visible box when the other is squeezed to zero width', () => {
    render(
      <>
        <ScreenHeading>List</ScreenHeading>
        <ScreenHeading>Thread</ScreenHeading>
      </>
    );
    squeeze(screen.getByRole('heading', { name: 'List' }));

    act(() => requestScreenHeadingFocus());

    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Thread' }));
  });

  it('takes no focus while its only box is zero wide', () => {
    render(<ScreenHeading>Thread</ScreenHeading>);
    const heading = screen.getByRole('heading', { name: 'Thread' });
    squeeze(heading);

    act(() => requestScreenHeadingFocus());

    expect(document.activeElement).not.toBe(heading);
    expect(document.activeElement).toBe(document.body);
  });

  it('answers a pending request once its box grows from zero, as when a stylesheet arrives after the first layout', () => {
    const observer = stubResizeObserver();
    render(<ScreenHeading>Thread</ScreenHeading>);
    const heading = screen.getByRole('heading', { name: 'Thread' });
    const squeezed = squeeze(heading);

    act(() => requestScreenHeadingFocus());
    expect(document.activeElement).toBe(document.body);

    squeezed.mockRestore();
    act(() => observer.resize());
    expect(document.activeElement).toBe(heading);
  });

  it('never takes focus late for a request another heading already answered', () => {
    const observer = stubResizeObserver();
    const view = render(<ScreenHeading>List</ScreenHeading>);
    const list = screen.getByRole('heading', { name: 'List' });
    const squeezed = squeeze(list);
    act(() => requestScreenHeadingFocus());

    // The page moves on before the list got a box: the next page's heading
    // answers the next request.
    view.rerender(
      <>
        <ScreenHeading>List</ScreenHeading>
        <ScreenHeading>Thread</ScreenHeading>
      </>
    );
    act(() => requestScreenHeadingFocus());
    const thread = screen.getByRole('heading', { name: 'Thread' });
    expect(document.activeElement).toBe(thread);

    squeezed.mockRestore();
    act(() => observer.resize());
    expect(document.activeElement).toBe(thread);
  });

  // The shell holds a freshly mounted screen back with `visibility` while its
  // stylesheets settle: the heading has its box (visibility hides without
  // removing layout), but nothing of it shows, so the request stays open
  // until the shell reveals the screen.
  it('leaves the request open while the heading is not shown, and answers it on the next frame once it is', () => {
    const frames = stubFrames();
    render(<ScreenHeading>Thread</ScreenHeading>);
    const heading = screen.getByRole('heading', { name: 'Thread' });
    const checkVisibility = vi.fn((): boolean => false);
    heading.checkVisibility = checkVisibility;

    act(() => requestScreenHeadingFocus());
    expect(document.activeElement).not.toBe(heading);

    // A frame while it is still not shown consumes nothing.
    act(() => frames.fire());
    expect(document.activeElement).not.toBe(heading);

    checkVisibility.mockReturnValue(true);
    act(() => frames.fire());
    expect(document.activeElement).toBe(heading);
  });

  it('behaves as before in an environment without checkVisibility', () => {
    render(<ScreenHeading>Thread</ScreenHeading>);
    const heading = screen.getByRole('heading', { name: 'Thread' });
    expect(heading.checkVisibility).toBeUndefined();

    act(() => requestScreenHeadingFocus());

    expect(document.activeElement).toBe(heading);
  });

  // The shell waits 3 s for a screen's stylesheets at most; the frame loop
  // waits no longer. A heading that shows after that is still answered, by the
  // observers and by a heading that mounts later, but the loop stops asking
  // for frames.
  it('stops asking for frames after 3 s of them with the heading still not visible', () => {
    vi.useFakeTimers();
    try {
      const frames = stubFrames();
      render(<ScreenHeading>Thread</ScreenHeading>);
      const heading = screen.getByRole('heading', { name: 'Thread' });
      heading.checkVisibility = vi.fn((): boolean => false);

      act(() => requestScreenHeadingFocus());
      expect(document.activeElement).not.toBe(heading);

      // Three seconds pass one frame (16 ms) at a time, and the loop keeps re-queueing its frame while nothing shows.
      for (let elapsed = 0; elapsed < 3000; elapsed += 16) {
        act(() => {
          frames.fire();
          vi.advanceTimersByTime(16);
        });
      }
      // The frame the loop asked for last passes past the 3 s: it is not re-queued, and no further frame is requested.
      act(() => frames.fire());
      expect(frames.pending()).toBe(0);
      expect(document.activeElement).not.toBe(heading);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
