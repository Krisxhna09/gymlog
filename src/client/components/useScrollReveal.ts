import { useLayoutEffect, type RefObject } from 'react';

/** Rows whose tops sit this close together count as one line when ordering a stagger. */
const SAME_ROW_PX = 24;

/**
 * Last stagger slot. A tall screen or a jump to the bottom can bring a dozen sections in at
 * once; past this slot they arrive together instead of queueing for seconds.
 */
const MAX_STAGGER_SLOT = 3;

/**
 * Reveals every `[data-reveal]` element inside `rootRef` the first time it scrolls into view:
 * it rises, sharpens and fades in (styles.css, "Scroll reveal"). With reduced motion it only
 * fades. Content stays visible when IntersectionObserver is unavailable.
 *
 * Elements that enter together are staggered in reading order (top to bottom, then left to
 * right), so a cascade never runs upward however the page is scrolled.
 *
 * Runs after every render so elements that appear later (a new alert, a first table) are picked up.
 *
 * @param restOnScreen Elements already on screen when the view mounts appear at rest, so returning
 *   to a tab doesn't replay its entrance.
 */
export function useScrollReveal(rootRef: RefObject<HTMLElement | null>, restOnScreen = false): void {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;

    const pending = Array.from(
      root.querySelectorAll<HTMLElement>('[data-reveal]:not([data-revealed])')
    );
    if (pending.length === 0) return;

    if (restOnScreen) {
      const viewportHeight = window.innerHeight;
      for (const el of pending) {
        const rect = el.getBoundingClientRect();
        if (rect.top < viewportHeight && rect.bottom > 0) el.dataset.revealed = 'rest';
      }
    }
    root.classList.add('reveal-armed');

    const observer = new IntersectionObserver(
      (entries) => {
        const arriving = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => {
            const dy = a.boundingClientRect.top - b.boundingClientRect.top;
            return Math.abs(dy) > SAME_ROW_PX ? dy : a.boundingClientRect.left - b.boundingClientRect.left;
          });
        arriving.forEach((entry, slot) => {
          const el = entry.target as HTMLElement;
          el.style.setProperty('--reveal-i', String(Math.min(slot, MAX_STAGGER_SLOT)));
          el.dataset.revealed = 'true';
          observer.unobserve(el);
        });
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
    );
    for (const el of pending) {
      if (!el.dataset.revealed) observer.observe(el);
    }
    return () => observer.disconnect();
  });
}
