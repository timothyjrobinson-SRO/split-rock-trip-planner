import { useRef, useState } from 'react';
import { DriveButton } from './DrivePick';
import { cropImage } from './Cropper';
import { shrinkImage } from '../lib/store';
import { safeUrl, imgUrl } from '../lib/safe';

/**
 * Photos known for people by name (v0.29): Google account photos and profile photos. Any avatar
 * shown without a photo looks here first, so the same face appears everywhere.
 */
const known = new Map<string, string>();
const key = (n?: string) => (n || '').trim().toLowerCase();
export function registerPhoto(name?: string, photo?: string, fallback = false) {
  if (!name || !photo || !key(name)) return;
  // A Google account photo is only a fallback: it never replaces a photo someone chose (v0.71).
  if (fallback && known.has(key(name))) return;
  known.set(key(name), photo);
}

/** A paddler's photo, or their initials on a coloured circle if there's no photo. */
export function Avatar({ name, photo, size = 32 }: { name?: string; photo?: string; size?: number }) {
  photo = photo || known.get(key(name));
  const initials = (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  const hue = [...(name || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return photo
    ? <img className="avatar" src={imgUrl(photo)} alt={name || ''} style={{ width: size, height: size }} />
    : <span className="avatar initials" style={{ width: size, height: size, fontSize: size * 0.4, background: `hsl(${hue} 35% 45%)` }}>{initials}</span>;
}

/**
 * Pick or take a profile photo. It's cropped square and shrunk to a small JPEG so it can travel
 * with the profile (and its share link) and show everywhere in the app.
 */
export function PhotoPicker({ name, photo, onChange }: { name?: string; photo?: string; onChange: (dataUrl: string | undefined) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f0?: File) => {
    const f = await cropImage(f0, { shape: 'square' });
    if (!f) return;
    setBusy(true);
    try {
      const blob = await shrinkImage(f, 400, 0.85);
      onChange(await squareDataUrl(blob, 160));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="row wrap photopick">
      <Avatar name={name} photo={photo} size={72} />
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <button className="small" onClick={() => ref.current?.click()} disabled={busy}>{busy ? 'Saving…' : photo ? 'Change photo' : 'Add a photo'}</button>
      <DriveButton className="ghost small" onFiles={(fs) => pick(fs[0])} disabled={busy} />
      {photo && <button className="ghost small" onClick={() => onChange(undefined)}>Remove</button>}
    </div>
  );
}

async function squareDataUrl(blob: Blob, size: number): Promise<string> {
  const img = await createImageBitmap(blob);
  const s = Math.min(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.72);
}
