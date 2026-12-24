import { useEffect, useRef, useState } from 'react';

/**
 * A PDF shown inside the app (v0.83), page after page, for PDFs saved on the device. Google's
 * viewer needs the internet, and phones won't reliably open a saved PDF in a new tab, so the
 * pages are drawn here with pdf.js (loaded only when a PDF is opened; kept by the installed app).
 */
export function PdfViewer({ load, title, onClose }: { load: () => Promise<Uint8Array | null>; title: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState('');
  const [pages, setPages] = useState(0);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const worker = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        // The bytes come straight from the device's storage, so nothing is fetched.
        const data = await load();
        if (!data) throw new Error('it is not saved on this device');
        const doc = await pdfjs.getDocument({ data }).promise;
        if (cancelled) return;
        setPages(doc.numPages);
        const width = Math.min(box.current?.clientWidth || 800, 1200);
        for (let i = 1; i <= doc.numPages && !cancelled; i++) {
          const page = await doc.getPage(i);
          const v1 = page.getViewport({ scale: 1 });
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const vp = page.getViewport({ scale: (width / v1.width) * dpr });
          const c = document.createElement('canvas');
          c.width = vp.width; c.height = vp.height;
          c.style.width = width + 'px';
          c.setAttribute('aria-label', `Page ${i} of ${doc.numPages}`);
          box.current?.appendChild(c);
          await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
        }
      } catch (e: any) {
        if (!cancelled) setErr('This PDF could not be shown: ' + (e?.message || e));
      }
    })();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { cancelled = true; window.removeEventListener('keydown', esc); };
  }, [title]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pdfview" role="dialog" aria-label={title}>
      <div className="pdfview-bar">
        <strong>{title}</strong>{pages > 0 && <span className="muted small"> · {pages} page{pages === 1 ? '' : 's'}</span>}
        <span className="spacer" />
        <button className="icon-btn" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <div className="pdfview-pages" ref={box}>
        {!pages && !err && <p className="muted">Opening…</p>}
        {err && <p className="banner warn">{err}</p>}
      </div>
    </div>
  );
}
