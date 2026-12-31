/**
 * Edit theme (v0.201): a trip's look, set by its leaders and seen by everyone on the trip.
 *
 *  - The trip photo (the picture at the top of the trip's home page).
 *  - The banner: what fills the band behind the home page header on laptops and tablets. The trip
 *    photo blurred, the river map (when the trip has a route to draw), a picture of its own, or
 *    nothing. An uploaded banner is cropped to a wide 5:2 strip and shrunk to 2000 px across, then
 *    washed with white so the header text stays readable, as Google Sites does. The wash is worked out
 *    from the picture; leaders can make it lighter or stronger.
 *  - The two colours, from the short list in lib/theme.ts.
 *
 * Changes save as they're made, like the rest of the planner.
 */
import { useEffect, useRef, useState } from 'react';
import { Dialog } from './m3';
import { DriveButton } from './DrivePick';
import { cropImages } from './Cropper';
import { Loader } from './ui';
import { useParallax, savedTopo } from './HeroTopo';
import { uploadPhoto } from '../lib/store';
import { imgUrl } from '../lib/safe';
import { PRIMARIES, SECONDARIES, autoWash, themeVars } from '../lib/theme';
import { useTripCtx, type Meta, type TripTheme } from '../lib/trip';
import type { LatLng } from '../data/rivers';

const RATIO = 2.5;

/** Crop to the banner's 5:2 strip from the middle, if the picture isn't that shape already. */
async function toBanner(file: File): Promise<File> {
  const img = await createImageBitmap(file);
  const r = img.width / img.height;
  if (Math.abs(r - RATIO) / RATIO < 0.03) return file;
  const w = r > RATIO ? Math.round(img.height * RATIO) : img.width;
  const h = r > RATIO ? img.height : Math.round(img.width / RATIO);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, w, h);
  const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.9));
  return new File([blob], 'banner.jpg', { type: 'image/jpeg' });
}

// ---------- the pictures behind the header ----------

/** The trip photo, soft and blurred (the standard banner since v0.52). */
export function HeroBlur({ src }: { src: string }) {
  const el = useRef<HTMLDivElement>(null);
  useParallax(el, src);
  return <div className="hero-bg" aria-hidden="true" ref={el}><div style={{ backgroundImage: `url("${src}")` }} /></div>;
}

/** A banner picture of the trip's own, with its white wash. */
export function HeroImage({ src, wash }: { src: string; wash: number }) {
  const el = useRef<HTMLDivElement>(null);
  useParallax(el, src);
  return (
    <div className="hero-banner" aria-hidden="true" ref={el} style={{ ['--wash' as string]: String(wash) }}>
      <img src={src} alt="" />
    </div>
  );
}

// ---------- the dialog ----------

type Props = {
  open: boolean; onClose: () => void;
  /** The trip photo's address (or '' for none), and the river line for the map banner. */
  cover: string; mapLine: LatLng[]; defaultBanner: 'map' | 'photo';
  photo: { choose: () => void; fileInput: React.ReactNode; drive: React.ReactNode; busy: number; error: string; remove: () => void };
};

export function ThemeEditor({ open, onClose, cover, mapLine, defaultBanner, photo }: Props) {
  const { meta, store, tripId } = useTripCtx();
  const theme: TripTheme = meta.theme || {};
  const save = (t: Partial<TripTheme>) => {
    const m = store.get<Meta>('meta', 'trip') || meta;
    store.put('meta', 'trip', { ...m, theme: { ...(m.theme || {}), ...t } });
  };
  const mapOk = mapLine.length > 1;
  const coverSrc = (cover && imgUrl(cover)) || '';
  let banner = theme.banner || defaultBanner;
  if (banner === 'map' && !mapOk) banner = 'photo';
  const p = PRIMARIES.find((x) => x.id === theme.primary) || PRIMARIES[0];
  const sec = theme.secondary || p.partner;

  // Preview of the map banner, if it has been drawn on this device.
  const [mapPic, setMapPic] = useState<string | null>(null);
  useEffect(() => { if (open && mapOk) savedTopo(tripId, mapLine).then(setMapPic); }, [open, mapOk, tripId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Uploading a banner picture.
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const addBanner = async (files: File[]) => {
    const picked = files.filter((f) => f.type.startsWith('image/'))[0];
    if (!picked) return;
    setErr('');
    const [cropped] = await cropImages([picked], { shape: 'banner' });
    if (!cropped) return;
    setBusy(true);
    try {
      const file = await toBanner(cropped);
      const local = URL.createObjectURL(file);
      let w = 0.6;
      try { w = await autoWash(local); } catch { /* keep the middle setting */ }
      URL.revokeObjectURL(local);
      const url = await uploadPhoto(tripId, file, 'banners', 2000);
      save({ banner: 'image', bannerImg: url, autoWash: w, wash: undefined });
    } catch { setErr('That picture could not be added. Try a JPEG or PNG.'); }
    finally { setBusy(false); }
  };
  const wash = theme.wash ?? theme.autoWash ?? 0.6;

  // What the preview shows behind the sample header.
  const previewBg = banner === 'image' && theme.bannerImg ? imgUrl(theme.bannerImg)
    : banner === 'photo' ? coverSrc : banner === 'map' ? (mapPic || '') : '';
  const v = themeVars({ primary: p.id, secondary: sec });

  const Choice = ({ id, title, note, disabled, children }: { id: TripTheme['banner']; title: string; note?: string; disabled?: boolean; children: React.ReactNode }) => (
    <button type="button" role="radio" aria-checked={banner === id} disabled={disabled} className={'te-choice' + (banner === id ? ' on' : '')} onClick={() => save({ banner: id })}>
      <span className="te-thumb">{children}</span>
      <span className="te-ctitle">{title}</span>
      {note && <span className="te-cnote">{note}</span>}
    </button>
  );

  return (
    <Dialog open={open} onClose={onClose} wide title="Edit theme" supporting="The trip photo, the banner behind the header and the trip's colours. Everyone on the trip sees them; only leaders can change them.">
      <div className="te">
        {/* Live preview of the header */}
        <div className={'te-preview te-bg-' + banner} style={{ ['--wash' as string]: String(wash), ...(v as React.CSSProperties) }}>
          {previewBg && <div className="te-pbg" style={{ backgroundImage: `url("${previewBg}")` }} />}
          <div className="te-pbody">
            <span className="te-pover">{meta.paddling === 'Flat Water' ? 'Flatwater' : 'Whitewater'}</span>
            <strong className="te-pname">{meta.name}</strong>
            <span className="te-pdates">The trip dates go here</span>
            <span className="te-pbtns"><span className="te-pbtn">Button</span><span className="te-plink">A link</span><span className="te-ppill">Label</span></span>
          </div>
        </div>

        <section className="te-sec">
          <h3>Trip photo</h3>
          <div className="te-photo">
            <span className="te-cover">{coverSrc ? <img src={coverSrc} alt="The trip photo" /> : <span className="muted small">No photo yet</span>}{photo.busy > 0 && <span className="te-busy"><Loader /></span>}</span>
            <span className="te-photo-acts">
              <button type="button" className="outlined" onClick={photo.choose}>{coverSrc ? 'Change the photo' : 'Add a trip photo'}</button>
              {photo.drive}
              {coverSrc && <button type="button" className="text-btn danger" onClick={photo.remove}>Remove the photo</button>}
            </span>
            {photo.fileInput}
          </div>
          {photo.error && <p className="warn small">{photo.error}</p>}
        </section>

        <section className="te-sec">
          <h3>Banner</h3>
          <p className="muted small">The band behind the header, on laptops and tablets. Phones show the trip photo on its own.</p>
          <div className="te-choices" role="radiogroup" aria-label="Banner">
            <Choice id="photo" title="Blurred trip photo" note={coverSrc ? undefined : 'Add a trip photo first'} disabled={!coverSrc}>
              {coverSrc && <span className="te-blur" style={{ backgroundImage: `url("${coverSrc}")` }} />}
            </Choice>
            <Choice id="map" title="River map" note={mapOk ? undefined : 'Needs a route with a put-in and take-out'} disabled={!mapOk}>
              {mapPic ? <img src={mapPic} alt="" className="te-map" /> : <span aria-hidden="true">🗺️</span>}
            </Choice>
            <Choice id="image" title="A picture of its own" note={theme.bannerImg ? undefined : 'Upload one below'} disabled={!theme.bannerImg}>
              {theme.bannerImg && <img src={imgUrl(theme.bannerImg)} alt="" />}
            </Choice>
            <Choice id="none" title="None"><span /></Choice>
          </div>
          <div className="te-upload">
            <button type="button" className="outlined" onClick={() => input.current?.click()} disabled={busy}>{theme.bannerImg ? 'Upload a different banner picture' : 'Upload a banner picture'}</button>
            <DriveButton onFiles={addBanner} className="text-btn small" />
            <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { addBanner(Array.from(e.target.files || [])); e.target.value = ''; }} />
            {busy && <span className="te-busy-inline"><Loader /></span>}
          </div>
          <p className="muted small">Wide pictures work best. It's cropped to a 5:2 strip (you can move the frame) and made smaller so it loads fast.</p>
          {err && <p className="warn small">{err}</p>}
          {banner === 'image' && theme.bannerImg && (
            <div className="te-wash">
              <label htmlFor="te-wash">Readability</label>
              <input id="te-wash" type="range" min={0.2} max={0.9} step={0.05} value={wash} onChange={(e) => save({ wash: Number(e.target.value) })} />
              <span className="small muted">{theme.wash == null ? 'Set from the picture' : `${Math.round(wash * 100)}% white`}</span>
              {theme.wash != null && <button type="button" className="text-btn small" onClick={() => save({ wash: undefined })}>Back to automatic</button>}
            </div>
          )}
        </section>

        <section className="te-sec">
          <h3>Colours</h3>
          <p className="muted small">The main colour takes the place of the SRO pink: buttons, highlights and the countdown. The second colour takes the place of the navy and blue: the top bar, headings and small labels. Text colours are adjusted so everything stays easy to read.</p>
          <h4 className="te-h4">Main colour</h4>
          <div className="te-swatches" role="radiogroup" aria-label="Main colour">
            {PRIMARIES.map((x) => {
              const pv = themeVars({ primary: x.id });
              return (
                <button key={x.id} type="button" role="radio" aria-checked={p.id === x.id} className={'te-swatch' + (p.id === x.id ? ' on' : '')} onClick={() => save({ primary: x.id, secondary: undefined })}>
                  <span className="te-dots"><span style={{ background: x.hex }} /><span style={{ background: pv['--t2'] }} /><span style={{ background: pv['--t2-mid'] }} /></span>
                  <span>{x.name}</span>
                </button>
              );
            })}
          </div>
          <h4 className="te-h4">Second colour</h4>
          <div className="te-swatches" role="radiogroup" aria-label="Second colour">
            {SECONDARIES.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={sec === x.id} className={'te-swatch' + (sec === x.id ? ' on' : '')} onClick={() => save({ secondary: x.id === p.partner ? undefined : x.id })}>
                <span className="te-dots"><span style={{ background: x.dark }} /><span style={{ background: x.mid }} /></span>
                <span>{x.name}{x.id === p.partner && <em className="te-sugg"> · goes with {p.name}</em>}</span>
              </button>
            ))}
          </div>
        </section>

        {(theme.primary || theme.secondary || theme.banner) && (
          <p className="te-reset"><button type="button" className="text-btn" onClick={() => { const m = store.get<Meta>('meta', 'trip') || meta; store.put('meta', 'trip', { ...m, theme: { bannerImg: m.theme?.bannerImg, autoWash: m.theme?.autoWash } }); }}>Back to the SRO look</button></p>
        )}
      </div>
    </Dialog>
  );
}
