/**
 * While a dialog is open, keeps a swipe on a touch screen from moving the page under it: a swipe
 * scrolls whatever under the finger can still scroll its way (a dialog taller than the screen, a
 * list in it), and does nothing otherwise. CSS can't say this on an iPhone: WebKit ignores
 * `overscroll-behavior` on a box with nothing to scroll and hands the swipe to the page, which
 * then drags along, popup and all, and springs back (`touch-action` stops at the dialog, a scroll
 * box of its own). So each move with nothing to scroll is cancelled. Returns the undo.
 */
export function keepPageStill(): () => void {
  let last: { x: number; y: number } | null = null;

  const onStart = (e: TouchEvent): void => {
    const t = e.touches[0];
    last = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onMove = (e: TouchEvent): void => {
    const t = e.touches[0];
    // Two fingers pinch-zoom, which stays the browser's.
    if (e.touches.length !== 1 || !t || !last) return;
    const dx = t.clientX - last.x;
    const dy = t.clientY - last.y;
    last = { x: t.clientX, y: t.clientY };
    if (dx === 0 && dy === 0) return;
    const vertical = Math.abs(dy) >= Math.abs(dx);
    const target = e.target instanceof Element ? e.target : null;
    // A text box's own sideways drag moves its caret or selection.
    if (!vertical && target?.closest('input, textarea')) return;
    for (let el = target; el && el !== document.body; el = el.parentElement) {
      if (canScroll(el, vertical, vertical ? dy : dx)) return;
    }
    // Once a scroll is under way the browser owns the swipe and its moves can't be cancelled.
    if (e.cancelable) e.preventDefault();
  };

  document.addEventListener('touchstart', onStart, { capture: true, passive: true });
  document.addEventListener('touchmove', onMove, { capture: true, passive: false });
  return () => {
    document.removeEventListener('touchstart', onStart, { capture: true });
    document.removeEventListener('touchmove', onMove, { capture: true });
  };
}

/**
 * Whether `el` scrolls and can still go the way a finger moving by `delta` px pushes it: a finger
 * moving down (`delta > 0`) brings in what is above, so it needs room above.
 */
function canScroll(el: Element, vertical: boolean, delta: number): boolean {
  const style = getComputedStyle(el);
  const overflow = vertical ? style.overflowY : style.overflowX;
  if (overflow !== 'auto' && overflow !== 'scroll') return false;
  const at = vertical ? el.scrollTop : el.scrollLeft;
  const room = vertical ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
  // Scroll positions can be fractions on a zoomed or high-density screen.
  return delta > 0 ? at > 0.5 : at < room - 0.5;
}
