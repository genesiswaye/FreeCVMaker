/**
 * Drag-to-reorder for nested lists, using pointer events (mouse, pen and touch).
 *
 * Markup contract:
 *   <list>
 *     <item data-sortable="kind" data-id="...">
 *       <button data-drag>…</button>   ← drag handle
 *
 * Only siblings with the same `data-sortable` kind swap places, so section
 * cards and the entries nested inside them never mix. Handles also respond to
 * ArrowUp / ArrowDown for keyboard users.
 *
 * @param {HTMLElement} root       Element containing the lists (event delegation).
 * @param {HTMLElement} scroller   Scroll container to auto-scroll while dragging.
 * @param {(kind: string, list: HTMLElement, ids: string[], movedId: string) => void} onReorder
 */
export function enableSorting(root, scroller, onReorder) {
  const siblingsOf = (item) =>
    [...item.parentElement.children].filter((el) => el.dataset.sortable === item.dataset.sortable);
  const order = (item) => siblingsOf(item).map((el) => el.dataset.id);

  root.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('[data-drag]');
    if (!handle || event.button !== 0) return;
    const item = handle.closest('[data-sortable]');
    const list = item.parentElement;
    const before = order(item).join();

    event.preventDefault();
    // Listen on window rather than using pointer capture: moving the item in
    // the DOM would silently release the capture mid-drag.
    item.classList.add('is-dragging');
    document.body.classList.add('is-sorting');

    const onMove = (ev) => {
      if (ev.pointerId !== event.pointerId) return;
      const others = siblingsOf(item).filter((el) => el !== item);
      const next = others.find((el) => {
        const r = el.getBoundingClientRect();
        return ev.clientY < r.top + r.height / 2;
      });
      if (next) {
        if (item.nextElementSibling !== next) list.insertBefore(item, next);
      } else if (others.length && others.at(-1).nextElementSibling !== item) {
        others.at(-1).after(item);
      }
      autoScroll(scroller, ev.clientY);
    };

    const onEnd = (ev) => {
      if (ev.pointerId !== event.pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      item.classList.remove('is-dragging');
      document.body.classList.remove('is-sorting');
      const ids = order(item);
      if (ids.join() !== before) onReorder(item.dataset.sortable, list, ids, item.dataset.id);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  });

  root.addEventListener('keydown', (event) => {
    const handle = event.target.closest('[data-drag]');
    if (!handle || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const item = handle.closest('[data-sortable]');
    const siblings = siblingsOf(item);
    const index = siblings.indexOf(item);
    const target = siblings[index + (event.key === 'ArrowUp' ? -1 : 1)];
    if (!target) return;
    if (event.key === 'ArrowUp') target.before(item);
    else target.after(item);
    onReorder(item.dataset.sortable, item.parentElement, order(item), item.dataset.id);
  });
}

function autoScroll(scroller, y) {
  const { top, bottom } = scroller.getBoundingClientRect();
  const edge = 60;
  if (y < top + edge) scroller.scrollBy(0, -Math.ceil((top + edge - y) / 4));
  else if (y > bottom - edge) scroller.scrollBy(0, Math.ceil((y - bottom + edge) / 4));
}
