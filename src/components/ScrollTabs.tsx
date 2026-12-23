import { useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';

/**
 * A row of tabs that can scroll sideways on small screens (v0.56). When some tabs are off-screen,
 * the edge fades and a round arrow button appears on that side, so people can tell there's more.
 * Tapping the arrow slides the row; the current tab is scrolled into view when the page opens.
 */
export function ScrollTabs({ as = 'div', className = '', wrapClass = '', children, ...rest }: { as?: 'div' | 'nav'; className?: string; wrapClass?: string; children: ReactNode } & HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
  };
  // Bring the current tab into view only when it changes (opening a page or picking a tab),
  // never on other re-renders, so sliding the row by hand or with the arrows stays put.
  const lastActive = useRef('');
  useLayoutEffect(() => {
    const el = ref.current;
    const active = el?.querySelector<HTMLElement>('.active');
    const key = active ? active.textContent || '' : '';
    if (el && active && key !== lastActive.current) {
      lastActive.current = key;
      if (el.scrollWidth > el.clientWidth) {
        const prev = el.style.scrollBehavior;
        el.style.scrollBehavior = 'auto';
        el.scrollLeft = Math.max(0, active.offsetLeft - el.clientWidth / 2 + active.offsetWidth / 2);
        el.style.scrollBehavior = prev;
      }
    }
    measure();
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = 'ResizeObserver' in window ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const slide = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' });
  };
  const Tag = as;
  return (
    <div className={'tabscroll ' + wrapClass + (edges.left ? ' more-left' : '') + (edges.right ? ' more-right' : '')}>
      <Tag ref={ref as never} className={className} onScroll={measure} {...rest}>{children}</Tag>
      {edges.left && <button type="button" className="ts-arrow left" aria-label="Show earlier tabs" tabIndex={-1} onClick={() => slide(-1)}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z" /></svg></button>}
      {edges.right && <button type="button" className="ts-arrow right" aria-label="Show more tabs" tabIndex={-1} onClick={() => slide(1)}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6z" /></svg></button>}
    </div>
  );
}
