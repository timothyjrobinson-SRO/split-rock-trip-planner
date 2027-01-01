import { useLayoutEffect, useRef } from 'react';

/**
 * Text that stays on one line (v0.204.5): it starts at the size the CSS gives it and shrinks only as
 * much as it needs to fit. If it still doesn't fit at the smallest size (an old, long title), it wraps,
 * so nothing is ever cut off.
 */
export function FitLine({ text, className, min = 12 }: { text: string; className?: string; min?: number }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = -1;
    const fit = () => {
      el.style.fontSize = '';
      el.style.whiteSpace = 'nowrap';
      let size = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth && size > min) { size = Math.max(min, size - 1); el.style.fontSize = size + 'px'; }
      if (el.scrollWidth > el.clientWidth) el.style.whiteSpace = 'normal';
      width = el.clientWidth;
    };
    fit();
    const ro = new ResizeObserver(() => { if (el.clientWidth !== width) fit(); });
    ro.observe(el);
    let live = true;
    document.fonts?.ready.then(() => { if (live) fit(); });
    return () => { live = false; ro.disconnect(); };
  }, [text, min]);
  return <strong ref={ref} className={className}>{text}</strong>;
}
