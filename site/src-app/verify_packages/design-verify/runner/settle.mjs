/**
 * How the render runner waits for a page to stop changing before it measures
 * a state.
 *
 * "The address names the asked screen" is not enough: the screen's content
 * may still be arriving (lazy chunks, examples rendering), and a sweep taken
 * then loses findings or measures the shell's toast region instead of the
 * screen's own. The page's own numbers say when it is done: how many elements
 * the document holds including every open shadow root, how many resources
 * have finished loading, and `document.readyState`. A page is settled when it
 * is fully loaded and both numbers hold still across SETTLE_STABLE_POLLS
 * polls in a row (SETTLE_POLL_MS apart: about a second without change).
 */

/** The pause between two reads of the page signature. */
export const SETTLE_POLL_MS = 250;

/** How many identical signatures in a row count as the page having stopped changing. */
export const SETTLE_STABLE_POLLS = 4;

/**
 * The page expression that reads the settle signature: the element count over
 * the document including every open shadow root, the finished resource count,
 * and the document's readyState.
 */
export function pageSignatureExpression() {
  return (
    '(() => { let elements = 0; const walk = (root) => { ' +
    'for (const el of root.querySelectorAll("*")) { ' +
    'elements += 1; if (el.shadowRoot) walk(el.shadowRoot); } }; ' +
    'walk(document); ' +
    "return { elements, resources: performance.getEntriesByType('resource').length, " +
    'readyState: document.readyState }; })()'
  );
}

/**
 * The expression that pins every animation of the page (over the document and
 * every open shadow root) to a fixed state, so the measurement that follows is
 * independent of the phase the sweep happens to catch. A finite animation
 * jumps to its end state; a looping one (an indeterminate progress bar) has no
 * end, so it is paused at the middle of an iteration, and its element reads at
 * the frame the page settles into instead of a transient one. Measured overflow
 * from a loop's sweep phase - a bar translated across its track mid-flight -
 * reads clean on one run and an overflow finding on the next; this makes the
 * read the same on every run. Every step is guarded: an animation that refuses
 * to be pinned is left as it is, and the page answers with the counts.
 */
export function pinAnimationsExpression() {
  return (
    '(() => {' +
    'const animations = new Set(document.getAnimations ? document.getAnimations() : []);' +
    'const walk = (root) => { for (const el of root.querySelectorAll("*")) {' +
    'if (el.shadowRoot) { try { el.shadowRoot.getAnimations({ subtree: true }).forEach((a) => animations.add(a)); } catch {} walk(el.shadowRoot); } } };' +
    'try { walk(document); } catch {}' +
    'let finished = 0, pinned = 0, skipped = 0;' +
    'for (const animation of animations) {' +
    'try {' +
    'const timing = animation.effect.getComputedTiming();' +
    'const duration = Number(timing.duration);' +
    'if (Number.isFinite(timing.endTime)) { animation.finish(); finished += 1; continue; }' +
    'if (Number.isFinite(duration) && duration > 0) {' +
    'let at = (Number(timing.delay) || 0) + duration * 0.5;' +
    'if (at < 0) at += duration * Math.ceil(-at / duration);' +
    'animation.pause();' +
    'animation.currentTime = at;' +
    'pinned += 1;' +
    'continue; }' +
    'skipped += 1;' +
    '} catch { skipped += 1; } }' +
    'return { animations: animations.size, finished, pinned, skipped }; })()'
  );
}

/**
 * Whether a value a page gave back is a signature this wait can compare.
 *
 * @param {unknown} value
 * @returns {value is {elements: number, resources: number, readyState: string}}
 */
function isSignature(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (/** @type {{elements?: unknown}} */ (value).elements) === 'number' &&
    typeof (/** @type {{resources?: unknown}} */ (value).resources) === 'number'
  );
}

/**
 * Reads the page signature until the page has stopped changing: readyState
 * complete and the element and resource counts identical on
 * SETTLE_STABLE_POLLS consecutive polls. A read that gives no signature (an
 * evaluation error, a navigation in flight) is no evidence of stillness: it
 * waits on, like a changed one, until `timeoutMs` runs out.
 *
 * @param {() => Promise<{value?: unknown, error?: string}>} read one
 *   signature read: the result of evaluating pageSignatureExpression
 * @param {number} timeoutMs how long the page may take to settle; 0 turns the
 *   wait off, and no signature is read at all
 * @returns {Promise<{settled: boolean, ms: number,
 *   last?: {elements: number, resources: number, readyState: string}}>}
 *   `ms`: how long the wait took, integer milliseconds; `last`: the last
 *   signature the page gave, for the failure message
 */
export async function waitForPageSettled(read, timeoutMs) {
  const started = Date.now();
  if (timeoutMs <= 0) return { settled: true, ms: 0 };
  const deadline = started + timeoutMs;
  /** @type {{elements: number, resources: number, readyState: string} | undefined} */
  let previous;
  /** @type {{elements: number, resources: number, readyState: string} | undefined} */
  let last;
  let stablePolls = 0;
  for (;;) {
    const result = await read();
    const signature = result.error === undefined && isSignature(result.value) ? result.value : undefined;
    if (signature) {
      last = signature;
      stablePolls =
        previous &&
        previous.elements === signature.elements &&
        previous.resources === signature.resources
          ? stablePolls + 1
          : 1;
      previous = signature;
      if (signature.readyState === 'complete' && stablePolls >= SETTLE_STABLE_POLLS) {
        return { settled: true, ms: Date.now() - started, last: signature };
      }
    } else {
      stablePolls = 0;
    }
    if (Date.now() >= deadline) return { settled: false, ms: Date.now() - started, last };
    await new Promise((r) => setTimeout(r, SETTLE_POLL_MS));
  }
}
