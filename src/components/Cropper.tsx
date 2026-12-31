/**
 * Image cropping (v0.180), for every place a picture is added: gear and boats, profile photos, the
 * trip cover, map pin photos and uploaded maps, receipts, notes, discussions, the trip report and
 * ideas & bugs.
 *
 * Call sites hand their picked or pasted files to cropImages(). Each picture opens in the crop
 * window in turn (PDFs and GIFs pass straight through): drag the frame to move it, drag a corner to
 * resize, rotate a quarter turn, or pick a shape. "Use photo" keeps the cropped part; "Skip" keeps
 * the whole picture. Done in the browser with a canvas: nothing leaves the device here.
 * <CropHost /> sits once in the app and shows the window.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type CropShape = 'free' | 'square' | '4:3' | '16:9' | 'banner';
const RATIO: Record<CropShape, number | null> = { free: null, square: 1, '4:3': 4 / 3, '16:9': 16 / 9, banner: 2.5 };
const SHAPES: [CropShape, string][] = [['free', 'Free'], ['square', 'Square'], ['4:3', '4:3'], ['16:9', '16:9']];

type Req = { file: File; shape: CropShape; index: number; total: number; resolve: (out: File | null | 'skip-all') => void };
let show: ((r: Req | null) => void) | null = null;

const croppable = (f: File) => /^image\//.test(f.type) && !/gif|svg/.test(f.type);

/**
 * Let the person crop each picture. Returns the files to use, in order: cropped, or the original
 * when skipped. Non-images (PDFs) come back untouched. Without the crop window (not mounted) it
 * returns the files as they were.
 */
export async function cropImages(files: FileList | File[] | null | undefined, opts: { shape?: CropShape } = {}): Promise<File[]> {
  const list = Array.from(files || []);
  if (!show || !list.some(croppable)) return list;
  const out: File[] = [];
  const imgs = list.filter(croppable);
  let skipAll = false;
  let n = 0;
  for (const f of list) {
    if (!croppable(f) || skipAll) { out.push(f); continue; }
    n += 1;
    const r = await new Promise<File | null | 'skip-all'>((resolve) => show!({ file: f, shape: opts.shape || 'free', index: n, total: imgs.length, resolve }));
    if (r === 'skip-all') { skipAll = true; out.push(f); } else out.push(r || f);
  }
  show?.(null);
  return out;
}
/** For one file (the places that take a single picture). */
export async function cropImage(file: File | null | undefined, opts: { shape?: CropShape } = {}): Promise<File | undefined> {
  if (!file) return undefined;
  return (await cropImages([file], opts))[0];
}

export function CropHost() {
  const [req, setReq] = useState<Req | null>(null);
  useEffect(() => { show = setReq; return () => { show = null; }; }, []);
  if (!req) return null;
  return createPortal(<CropWindow key={req.file.name + req.index + req.file.size} req={req} />, document.fullscreenElement || document.body);
}

type Rect = { x: number; y: number; w: number; h: number };

function CropWindow({ req }: { req: Req }) {
  const [src, setSrc] = useState('');
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const [rect, setRect] = useState<Rect>({ x: 0, y: 0, w: 0, h: 0 });
  const [shape, setShape] = useState<CropShape>(req.shape);
  const [scale, setScale] = useState(1);
  const [busy, setBusy] = useState(false);
  const imgEl = useRef<HTMLImageElement>(null);
  const source = useRef<HTMLCanvasElement | HTMLImageElement | null>(null);

  // Load the picture (and again after each quarter turn, from a rotated canvas).
  useEffect(() => {
    const url = URL.createObjectURL(req.file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [req.file]);

  const fit = useCallback((w: number, h: number, s: CropShape) => {
    const r = RATIO[s];
    if (!r) return { x: 0, y: 0, w, h };
    let cw = w, ch = w / r;
    if (ch > h) { ch = h; cw = h * r; }
    return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
  }, []);

  const onLoad = () => {
    const im = imgEl.current; if (!im) return;
    if (!source.current || source.current instanceof HTMLImageElement) source.current = im;
    setNat({ w: im.naturalWidth, h: im.naturalHeight });
    setRect(fit(im.naturalWidth, im.naturalHeight, shape));
    measure();
  };
  const measure = () => { const im = imgEl.current; if (im && im.naturalWidth) setScale(im.clientWidth / im.naturalWidth); };
  useEffect(() => { window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure); }, []);

  const pickShape = (s: CropShape) => { setShape(s); if (nat.w) setRect(fit(nat.w, nat.h, s)); };

  const rotate = () => {
    const from = source.current; if (!from || !nat.w) return;
    const c = document.createElement('canvas');
    c.width = nat.h; c.height = nat.w;
    const g = c.getContext('2d')!;
    g.translate(c.width, 0); g.rotate(Math.PI / 2);
    g.drawImage(from, 0, 0);
    source.current = c;
    c.toBlob((b) => { if (b) setSrc(URL.createObjectURL(b)); }, 'image/png');
  };

  // Dragging: inside the frame moves it; a corner resizes it (keeping the shape when one is picked).
  const drag = useRef<{ mode: string; px: number; py: number; r: Rect } | null>(null);
  const down = (mode: string) => (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, px: e.clientX, py: e.clientY, r: rect };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || !scale) return;
    const dx = (e.clientX - d.px) / scale, dy = (e.clientY - d.py) / scale;
    const W = nat.w, H = nat.h, min = Math.max(24, Math.min(W, H) * 0.04);
    const r0 = d.r;
    if (d.mode === 'move') {
      setRect({ ...r0, x: Math.min(Math.max(0, r0.x + dx), W - r0.w), y: Math.min(Math.max(0, r0.y + dy), H - r0.h) });
      return;
    }
    const ratio = RATIO[shape];
    const left = d.mode.includes('w'), top = d.mode.includes('n');
    // The corner opposite the one being dragged stays put.
    const ax = left ? r0.x + r0.w : r0.x, ay = top ? r0.y + r0.h : r0.y;
    let w = Math.max(min, (left ? -dx : dx) + r0.w);
    let h = Math.max(min, (top ? -dy : dy) + r0.h);
    const maxW = left ? ax : W - ax, maxH = top ? ay : H - ay;
    w = Math.min(w, maxW); h = Math.min(h, maxH);
    if (ratio) {
      if (w / h > ratio) w = h * ratio; else h = w / ratio;
      if (w > maxW) { w = maxW; h = w / ratio; }
      if (h > maxH) { h = maxH; w = h * ratio; }
    }
    setRect({ x: left ? ax - w : ax, y: top ? ay - h : ay, w, h });
  };
  const up = () => { drag.current = null; };

  // Arrow keys nudge the frame; Enter uses it; Escape skips (keeps the whole picture).
  const finish = useCallback(async () => {
    const from = source.current; if (!from || !rect.w) { req.resolve(null); return; }
    setBusy(true);
    const cap = 4000;
    const k = Math.min(1, cap / Math.max(rect.w, rect.h));
    const c = document.createElement('canvas');
    c.width = Math.round(rect.w * k); c.height = Math.round(rect.h * k);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, rect.x, rect.y, rect.w, rect.h, 0, 0, c.width, c.height);
    const png = req.file.type === 'image/png';
    c.toBlob((b) => {
      setBusy(false);
      if (!b) { req.resolve(null); return; }
      const name = png ? req.file.name : req.file.name.replace(/\.\w+$/, '') + '.jpg';
      req.resolve(new File([b], name, { type: png ? 'image/png' : 'image/jpeg', lastModified: Date.now() }));
    }, png ? 'image/png' : 'image/jpeg', 0.92);
  }, [rect, req]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); req.resolve(null); }
      else if (e.key === 'Enter' && !(e.target as HTMLElement)?.closest?.('button')) { e.preventDefault(); e.stopPropagation(); finish(); }
      else if (e.key.startsWith('Arrow') && nat.w) {
        e.preventDefault(); e.stopPropagation();
        const step = (e.shiftKey ? 20 : 4) / (scale || 1);
        setRect((r) => ({ ...r,
          x: Math.min(Math.max(0, r.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0)), nat.w - r.w),
          y: Math.min(Math.max(0, r.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0)), nat.h - r.h) }));
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [finish, req, nat, scale]);

  const box = { left: rect.x * scale, top: rect.y * scale, width: rect.w * scale, height: rect.h * scale };
  return (
    <div className="crop" role="dialog" aria-modal="true" aria-label="Crop the photo">
      <div className="crop-box">
        <header className="crop-head">
          <h2>Crop the photo{req.total > 1 ? <span className="crop-n">{req.index} of {req.total}</span> : null}</h2>
          <button type="button" className="crop-x" aria-label="Skip cropping" title="Skip cropping (keep the whole photo)" onClick={() => req.resolve(null)}>×</button>
        </header>
        <div className="crop-stage" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="crop-imgwrap">
            {src && <img ref={imgEl} src={src} alt="" onLoad={onLoad} draggable={false} />}
            {nat.w > 0 && (
              <div className="crop-frame" style={box} onPointerDown={down('move')}>
                <span className="crop-grid" aria-hidden="true" />
                {(['nw', 'ne', 'sw', 'se'] as const).map((c) => <span key={c} className={'crop-h ' + c} onPointerDown={down(c)} aria-hidden="true" />)}
              </div>
            )}
          </div>
        </div>
        <div className="crop-tools">
          <div className="crop-shapes" role="radiogroup" aria-label="Shape">
            {(req.shape === 'banner' ? [['banner', 'Banner'] as [CropShape, string], ...SHAPES] : SHAPES).map(([s, l]) => <button key={s} type="button" role="radio" aria-checked={shape === s} className={shape === s ? 'on' : ''} onClick={() => pickShape(s)}>{l}</button>)}
          </div>
          <button type="button" className="crop-rot" onClick={rotate} aria-label="Rotate a quarter turn" title="Rotate">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 11a8 8 0 1 1-2.3-5.7M20 4v5h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Rotate
          </button>
        </div>
        <footer className="crop-foot">
          {req.total > 1 && req.index < req.total && <button type="button" className="text-btn" onClick={() => req.resolve('skip-all')}>Skip the rest</button>}
          <span className="spacer" />
          <button type="button" className="outlined" onClick={() => req.resolve(null)}>Skip</button>
          <button type="button" className="filled" disabled={busy || !nat.w} onClick={finish}>{busy ? 'Cropping…' : 'Use photo'}</button>
        </footer>
      </div>
    </div>
  );
}
