/**
 * "From Google Drive" (v0.180): pick pictures (and PDFs where a place takes them) from the person's
 * own Google Drive with Google's file picker, then hand them on as ordinary files, so they go through
 * the same cropping and upload as a picture from the device.
 *
 * Permission is the same narrow Drive one the gear library uses (drive.file): picking a file in
 * Google's picker gives the app that one file, nothing else. Needs the app's Google API key
 * (googleApiKey in config.js) and the Google Picker API turned on in the Google Cloud project; the
 * button doesn't show without the key.
 */
import { useState } from 'react';
import { GOOGLE_API_KEY, GOOGLE_CLIENT_ID } from '../lib/store';
import { account } from '../lib/auth';
import { getToken } from '../lib/driveGear';

export const drivePickAvailable = !!GOOGLE_CLIENT_ID && !!GOOGLE_API_KEY;
/** The Cloud project number: the first part of the OAuth client ID. The picker needs it to give the app the files picked. */
const APP_ID = GOOGLE_CLIENT_ID.split('-')[0];

let pickerReady: Promise<void> | null = null;
function loadPicker(): Promise<void> {
  if (pickerReady) return pickerReady;
  pickerReady = new Promise<void>((res, rej) => {
    const done = () => (window as any).gapi.load('picker', { callback: () => res(), onerror: () => rej(new Error('Google Drive could not load.')) });
    if ((window as any).gapi?.load) { done(); return; }
    const sc = document.createElement('script');
    sc.src = 'https://apis.google.com/js/api.js';
    sc.async = true;
    sc.onload = done;
    sc.onerror = () => { pickerReady = null; rej(new Error('Google Drive could not load. Check your connection.')); };
    document.head.appendChild(sc);
  });
  return pickerReady;
}

/** Opens Google's picker. Must start from a click. Resolves with the files picked ([] if closed). */
export async function pickFromDrive(opts: { multiple?: boolean; pdf?: boolean } = {}): Promise<File[]> {
  const token = await getToken(true);
  await loadPicker();
  const g = (window as any).google.picker;
  const docs: { id: string; name: string; mimeType: string }[] = await new Promise((res) => {
    const view = new g.DocsView(g.ViewId.DOCS).setIncludeFolders(true).setMimeTypes(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', ...(opts.pdf ? ['application/pdf'] : [])].join(','));
    let b = new g.PickerBuilder()
      .addView(view)
      .addView(new g.DocsUploadView())
      .setOAuthToken(token)
      .setDeveloperKey(GOOGLE_API_KEY)
      .setAppId(APP_ID)
      .setTitle(opts.multiple ? 'Choose pictures' : 'Choose a picture')
      .setCallback((d: any) => {
        if (d.action === g.Action.PICKED) res((d.docs || []).map((x: any) => ({ id: x.id, name: x.name, mimeType: x.mimeType })));
        else if (d.action === g.Action.CANCEL) res([]);
      });
    if (opts.multiple) b = b.enableFeature(g.Feature.MULTISELECT_ENABLED);
    b.build().setVisible(true);
  });
  const out: File[] = [];
  for (const d of docs) {
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(d.id)}?alt=media`, { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) throw new Error(`"${d.name}" could not be opened from Google Drive.`);
    const blob = await r.blob();
    out.push(new File([blob], d.name, { type: d.mimeType || blob.type, lastModified: Date.now() }));
  }
  return out;
}

/** The button, beside each place's own upload button. Hands the picked files to onFiles. */
export function DriveButton({ onFiles, multiple, pdf, className = 'outlined small', label = 'From Google Drive', disabled }: {
  onFiles: (files: File[]) => void; multiple?: boolean; pdf?: boolean; className?: string; label?: string; disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  if (!drivePickAvailable) return null;
  return (
    <button type="button" className={className + ' drive-pick'} disabled={busy || disabled} title={account()?.via === 'email' ? 'Needs a Google account' : undefined} onClick={async () => {
      setBusy(true);
      try { const f = await pickFromDrive({ multiple, pdf }); if (f.length) onFiles(f); }
      catch (e) { alert((e as Error).message); }
      setBusy(false);
    }}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8.2 3.5h7.6L22 14.2l-3.8 6.3H5.8L2 14.2z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M8.2 3.5 14 14.2H2M15.8 3.5 9.9 14.2M14 14.2l4.2 6.3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
      {busy ? 'Opening…' : label}
    </button>
  );
}
