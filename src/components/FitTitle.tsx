import { useLayoutEffect, useRef } from 'react';

/**
 * A title that shrinks to keep whole words on a line (v0.113): the font gets smaller, down to a
 * floor, until the longest word fits its box. Only a word too long even at the smallest size is
 * allowed to break. It re-checks whenever the box changes width.
 */
export function FitTitle({ text, className, min = 14 }: { text: string; className?: string; min?: number }) {
  const el = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const t = el.current;
    if (!t) return;
    const fit = () => {
      t.style.fontSize = '';
      t.style.overflowWrap = 'normal';
      const box = t.clientWidth;
      if (!box) return;
      const base = parseFloat(getComputedStyle(t).fontSize);
      // Measure the longest word at the title's own size.
      const probe = document.createElement('span');
      probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:inherit;letter-spacing:inherit';
      t.appendChild(probe);
      let widest = 0;
      for (const w of text.split(/\s+/)) { probe.textContent = w; widest = Math.max(widest, probe.getBoundingClientRect().width); }
      probe.remove();
      if (widest <= box) return;
      const size = Math.max(min, Math.floor(base * (box / widest) * 10) / 10 - 0.2);
      t.style.fontSize = size + 'px';
      if (size === min) t.style.overflowWrap = 'anywhere';
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(t);
    document.fonts?.ready.then(fit).catch(() => undefined);
    return () => ro.disconnect();
  }, [text, min]);
  return <strong ref={el} className={'fit-title' + (className ? ' ' + className : '')}>{text}</strong>;
}
