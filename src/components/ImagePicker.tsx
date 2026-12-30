import { useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from 'react';
import { DriveButton } from './DrivePick';
import { cropImages } from './Cropper';
import { uploadPhoto } from '../lib/store';

/** Image files from a paste or a drop (screenshots, copied photos). */
export function imagesFrom(data: DataTransfer | null): File[] {
  if (!data) return [];
  const out: File[] = [];
  for (const item of Array.from(data.items || [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) out.push(f);
    }
  }
  if (!out.length) for (const f of Array.from(data.files || [])) if (f.type.startsWith('image/')) out.push(f);
  return out;
}

/**
 * Wraps a composer so pasted and dropped images upload, and gives a button that opens the
 * file chooser. Each image is shrunk on the device, then sent to the trip's Drive folder
 * (or kept on the device in demo mode or with no signal).
 */
export function useImageUpload(tripId: string, folder: string, onAdd: (url: string) => void) {
  const [busy, setBusy] = useState(0);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const add = async (picked: File[]) => {
    const imgs = (await cropImages(picked.filter((f) => f.type.startsWith('image/'))));
    if (!imgs.length) return;
    setError('');
    setBusy((n) => n + imgs.length);
    for (const f of imgs) {
      try { onAdd(await uploadPhoto(tripId, f, folder)); }
      catch { setError('That picture could not be added. Try a JPEG or PNG.'); }
      finally { setBusy((n) => n - 1); }
    }
  };
  const handlers = {
    onPaste: (e: ClipboardEvent) => { const f = imagesFrom(e.clipboardData); if (f.length) { e.preventDefault(); add(f); } },
    onDragOver: (e: DragEvent) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setOver(true); } },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => { const f = imagesFrom(e.dataTransfer); if (f.length) { e.preventDefault(); add(f); } setOver(false); },
  };
  const fileInput: ReactNode = (
    <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { add(Array.from(e.target.files || [])); e.target.value = ''; }} />
  );
  const drive: ReactNode = <DriveButton multiple onFiles={add} className="text-btn small" />;
  return { busy, over, error, handlers, fileInput, add, drive, choose: () => input.current?.click() };
}

export function ImageIcon() {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M19 5v14H5V5h14m0-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-4.86 8.86-3 3.87L9 13.14 6 17h12l-3.86-5.14z" /></svg>;
}
