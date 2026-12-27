import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Pictures in posts (v0.110): each one shown at two thirds of the space, full height, not cropped.
 * Tapping one opens it as large as the screen allows, with nothing round it but a dimmed page and an
 * × in the top right corner. Escape, the × or a tap outside the picture closes it.
 */
export function PostPhotos({ images }: { images: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!images.length) return null;
  return (
    <div className="post-photos">
      {images.map((u, i) => (
        <button key={u + i} type="button" className="post-photo" onClick={() => setOpen(i)} aria-label={`Open picture ${i + 1} of ${images.length}`}>
          <img src={u} alt="" loading="lazy" />
        </button>
      ))}
      {open != null && <PhotoZoom images={images} start={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function PhotoZoom({ images, start, onClose }: { images: string[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  // Fill as much of the screen as the picture's shape allows, even past its own size, with no bars.
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [, redraw] = useState(0);
  useEffect(() => { const r = () => redraw((x) => x + 1); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r); }, []);
  useEffect(() => setNat(null), [i]);
  const size = nat ? (() => { const k = Math.min((window.innerWidth * 0.94) / nat.w, (window.innerHeight * 0.9) / nat.h); return { width: Math.round(nat.w * k), height: Math.round(nat.h * k) }; })() : undefined;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => Math.min(images.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    document.addEventListener('keydown', key);
    document.body.classList.add('zoom-open');
    return () => { document.removeEventListener('keydown', key); document.body.classList.remove('zoom-open'); };
  }, [images.length, onClose]);
  return createPortal(
    <div className="photo-zoom" role="dialog" aria-modal="true" aria-label="Picture" onClick={onClose}>
      <img src={images[i]} alt="" style={size || { visibility: 'hidden' }} onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} onClick={(e) => e.stopPropagation()} />
      <button type="button" className="pz-close" aria-label="Close the picture" onClick={onClose}>×</button>
      {images.length > 1 && <>
        <button type="button" className="pz-nav prev" aria-label="Previous picture" disabled={i === 0} onClick={(e) => { e.stopPropagation(); setI(i - 1); }}>‹</button>
        <button type="button" className="pz-nav next" aria-label="Next picture" disabled={i === images.length - 1} onClick={(e) => { e.stopPropagation(); setI(i + 1); }}>›</button>
        <span className="pz-count">{i + 1} of {images.length}</span>
      </>}
    </div>,
    document.body,
  );
}
