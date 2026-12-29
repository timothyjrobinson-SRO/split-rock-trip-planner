/**
 * Gradient tab lines (v0.159, all tab rows v0.159.1). The line under each row of folder tabs (the
 * trip's section tabs, and the tabs inside Food, Gear, Boats and elsewhere) runs from SRO pink to
 * navy. The open tab's outline paints the same gradient, shifted to its own spot, so the two meet
 * without a seam. This keeps each row's width and the open tab's spot in CSS variables, whenever a
 * row scrolls, the window resizes or a different tab opens.
 */
const ROWS = '.shell .subtabs, .sectabs';
let raf = 0;
function sync() {
  raf = 0;
  document.querySelectorAll<HTMLElement>(ROWS).forEach((bar) => {
    const b = bar.getBoundingClientRect();
    if (!b.width) return;
    bar.style.setProperty('--grad-w', `${Math.round(b.width)}px`);
    const btn = bar.querySelector<HTMLElement>('button.active');
    if (btn) bar.style.setProperty('--tab-x', `${Math.round(b.left - btn.getBoundingClientRect().left)}px`);
  });
}
const soon = () => { if (!raf) raf = requestAnimationFrame(sync); };
export function startGradientTabs() {
  document.addEventListener('scroll', soon, { capture: true, passive: true });
  window.addEventListener('resize', soon);
  new MutationObserver(soon).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  soon();
}
