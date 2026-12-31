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
import { useImageUpload } from './ImagePicker';
import { Dialog } from './m3';
import { DriveButton } from './DrivePick';
import { cropImages } from './Cropper';
import { Loader } from './ui';
import { useParallax, savedTopo } from './HeroTopo';
import { blobToDataUrl, isShared, uid, uploadPhoto, uploadToDrive, useTrip } from '../lib/store';
import { imgUrl } from '../lib/safe';
import { FONTS, PRIMARIES, SECONDARIES, applyTheme, autoWash, loadFont, themeVars } from '../lib/theme';
import { myProfileId, profileStore, type Profile, type SavedTheme } from '../lib/profile';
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

/** A logo: square, 256 px, kept as PNG so a see-through background stays see-through. */
async function saveLogo(tripId: string, file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 256 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
  if (isShared && navigator.onLine) { try { return await uploadToDrive(tripId, 'logos', blob, `${uid()}.png`, 'image/png'); } catch { /* keep a copy in the trip */ } }
  return blobToDataUrl(blob);
}

/** CSS position for a banner from its chosen point (the middle when none). */
export const posCss = (p?: { x: number; y: number }) => (p ? `${p.x}% ${p.y}%` : '50% 50%');

// ---------- the pictures behind the header ----------

/** The trip photo, soft and blurred (the standard banner since v0.52). */
export function HeroBlur({ src, pos }: { src: string; pos?: { x: number; y: number } }) {
  const el = useRef<HTMLDivElement>(null);
  useParallax(el, src);
  return <div className="hero-bg" aria-hidden="true" ref={el}><div style={{ backgroundImage: `url("${src}")`, backgroundPosition: posCss(pos) }} /></div>;
}

/** A banner picture of the trip's own, with its white wash. */
export function HeroImage({ src, wash, pos }: { src: string; wash: number; pos?: { x: number; y: number } }) {
  const el = useRef<HTMLDivElement>(null);
  useParallax(el, src);
  return (
    <div className="hero-banner" aria-hidden="true" ref={el} style={{ ['--wash' as string]: String(wash) }}>
      <img src={src} alt="" style={{ objectPosition: posCss(pos) }} />
    </div>
  );
}

// ---------- the dialog ----------

type Props = {
  open: boolean; onClose: () => void;
  /** The trip photo's address (or '' for none), and the river line for the map banner. */
  cover: string; mapLine: LatLng[]; defaultBanner: 'map' | 'photo';
};

/**
 * v0.202.4: changes are a draft until Save. The page shows them while the window is open (colours and
 * font); ✕, Cancel, Escape or a click outside leave without saving and put the trip's look back.
 * Save asks once ("everyone on the trip will see this") before it changes the trip.
 */
export function ThemeEditor(props: Props) {
  if (!props.open) return null;
  return <ThemeEditorOpen {...props} />;
}

function ThemeEditorOpen({ open, onClose, cover: savedCover, mapLine, defaultBanner }: Props) {
  const { meta, store, tripId } = useTripCtx();
  const [theme, setTheme] = useState<TripTheme>(() => ({ ...(meta.theme || {}) }));
  // The trip photo: null while unchanged.
  const [newCover, setNewCover] = useState<string | null>(null);
  const cover = newCover ?? savedCover;
  const photoUp = useImageUpload(tripId, 'covers', (url) => setNewCover(url));
  const photo = { ...photoUp, remove: () => setNewCover('') };
  const save = (t: Partial<TripTheme>) => setTheme((d) => ({ ...d, ...t }));
  const changed = newCover !== null || JSON.stringify(theme) !== JSON.stringify(meta.theme || {});
  const [confirming, setConfirming] = useState(false);
  // Show the draft colours and font on the page behind, and put the saved ones back when leaving.
  useEffect(() => { applyTheme(theme); }, [theme.primary, theme.secondary, theme.font]); // eslint-disable-line react-hooks/exhaustive-deps
  const leave = () => { applyTheme(meta.theme); onClose(); };
  const commit = () => {
    const m = store.get<Meta>('meta', 'trip') || meta;
    // Drop settings left unset so the saved theme stays tidy.
    const clean = Object.fromEntries(Object.entries(theme).filter(([, v]) => v !== undefined)) as TripTheme;
    store.put('meta', 'trip', { ...m, theme: clean, ...(newCover !== null ? { cover: newCover } : {}) });
    applyTheme(clean);
    onClose();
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
      save({ banner: 'image', bannerImg: url, autoWash: w, wash: undefined, bannerPos: undefined });
    } catch { setErr('That picture could not be added. Try a JPEG or PNG.'); }
    finally { setBusy(false); }
  };
  const wash = theme.wash ?? theme.autoWash ?? 0.6;

  // The logo.
  const logoIn = useRef<HTMLInputElement>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const addLogo = async (files: File[]) => {
    const picked = files.filter((f) => f.type.startsWith('image/'))[0];
    if (!picked) return;
    const [cropped] = await cropImages([picked], { shape: 'square' });
    if (!cropped) return;
    setLogoBusy(true);
    try { save({ logo: await saveLogo(tripId, cropped) }); } catch { setErr('That logo could not be added. Try a PNG or JPEG.'); }
    finally { setLogoBusy(false); }
  };

  // Heading fonts: load all three while the window is open, so each sample shows in its own font.
  useEffect(() => { if (open) FONTS.forEach((f) => loadFont(f.id)); }, [open]);

  // Banner position: drag across the preview to choose which part of the picture shows.
  const pos = theme.bannerPos || { x: 50, y: 50 };
  const canMove = banner === 'image' || banner === 'photo';
  const dragPos = useRef<{ x: number; y: number; px: number; py: number; w: number; h: number } | null>(null);
  const [livePos, setLivePos] = useState<{ x: number; y: number } | null>(null);
  const shown = livePos || pos;
  const posDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canMove) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    dragPos.current = { x: pos.x, y: pos.y, px: e.clientX, py: e.clientY, w: r.width, h: r.height };
  };
  const posMove = (e: React.PointerEvent) => {
    const d = dragPos.current; if (!d) return;
    // Dragging the picture right shows more of its left side, as when moving a photo in a frame.
    const clamp = (v: number) => Math.round(Math.max(0, Math.min(100, v)));
    setLivePos({ x: clamp(d.x - ((e.clientX - d.px) / d.w) * 100), y: clamp(d.y - ((e.clientY - d.py) / d.h) * 200) });
  };
  const posUp = () => { if (dragPos.current && livePos) save({ bannerPos: livePos }); dragPos.current = null; setLivePos(null); };
  const posKey = (e: React.KeyboardEvent) => {
    if (!canMove) return;
    const step = 5, k = e.key;
    const n = k === 'ArrowLeft' ? { x: pos.x - step, y: pos.y } : k === 'ArrowRight' ? { x: pos.x + step, y: pos.y } : k === 'ArrowUp' ? { x: pos.x, y: pos.y - step } : k === 'ArrowDown' ? { x: pos.x, y: pos.y + step } : null;
    if (n) { e.preventDefault(); save({ bannerPos: { x: Math.max(0, Math.min(100, n.x)), y: Math.max(0, Math.min(100, n.y)) } }); }
  };

  // Saved looks (for a club or group), kept in the leader's own profile.
  const ps = useTrip(profileStore());
  const pid = myProfileId();
  const prof = pid ? ps.get<Profile>('profile', pid) : undefined;
  const saved = prof?.themes || [];
  const saveProf = (x: Partial<Profile>) => { const fresh = pid && ps.get<Profile>('profile', pid); if (fresh) ps.put('profile', pid, { ...fresh, ...x, updated: new Date().toISOString() }); };
  const [lookName, setLookName] = useState('');
  const saveLook = () => {
    const name = lookName.trim(); if (!name) return;
    const same = saved.find((x) => x.name.toLowerCase() === name.toLowerCase());
    const t: SavedTheme = { id: same?.id || uid(), name, theme: { ...theme } };
    saveProf({ themes: same ? saved.map((x) => (x.id === same.id ? t : x)) : [...saved, t] });
    setLookName('');
  };
  const useLook = (t: SavedTheme) => setTheme({ ...t.theme });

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
    <Dialog open={open} onClose={leave} wide closeX title="Edit theme" supporting="The trip photo, the banner behind the header and the trip's colours. Nothing changes for the trip until you save."
      footer={confirming ? (
        <div className="te-confirm" role="alertdialog" aria-label="Save the new look?">
          <span>Everyone on the trip will see the new look. Save it?</span>
          <button type="button" className="text-btn" onClick={() => setConfirming(false)}>Go back</button>
          <button type="button" className="filled" onClick={commit}>Yes, save it</button>
        </div>
      ) : (
        <>
          <button type="button" className="text-btn" onClick={leave}>Cancel</button>
          <button type="button" className="filled" disabled={!changed} onClick={() => setConfirming(true)}>Save theme</button>
        </>
      )}>
      <div className="te">
        {/* Live preview of the header */}
        <div className={'te-preview te-bg-' + banner + (canMove && previewBg ? ' movable' : '')} style={{ ['--wash' as string]: String(wash), ...(v as React.CSSProperties) }}
          onPointerDown={posDown} onPointerMove={posMove} onPointerUp={posUp} onPointerCancel={posUp} onKeyDown={posKey}
          tabIndex={canMove && previewBg ? 0 : undefined} aria-label={canMove && previewBg ? 'Banner preview. Drag, or use the arrow keys, to choose which part of the picture shows.' : undefined}>
          <div className="te-pbar">{theme.logo ? <img src={imgUrl(theme.logo)} alt="" /> : <span className="te-pbar-dot" />}<span>{meta.name}</span></div>
          {previewBg && <div className="te-pbg" style={{ backgroundImage: `url("${previewBg}")`, backgroundPosition: posCss(shown) }} />}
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
          {canMove && previewBg && <p className="muted small">Drag the preview at the top to choose which part of the picture shows.{theme.bannerPos && <> <button type="button" className="text-btn small" onClick={() => save({ bannerPos: undefined })}>Back to the middle</button></>}</p>}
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
          <p className="muted small">Text colours are adjusted automatically so everything stays easy to read. The preview at the top shows the two together.</p>
          <h4 className="te-h4">Main colour</h4>
          <p className="muted small te-sub">Buttons, highlights and the big numbers (where the SRO pink is now).</p>
          <div className="te-swatches" role="radiogroup" aria-label="Main colour">
            {PRIMARIES.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={p.id === x.id} className={'te-swatch' + (p.id === x.id ? ' on' : '')} onClick={() => save({ primary: x.id, secondary: undefined })}>
                <span className="te-dot" style={{ background: x.hex }} />
                <span>{x.name}</span>
              </button>
            ))}
          </div>
          <h4 className="te-h4">Second colour</h4>
          <p className="muted small te-sub">The top bar, headings and small labels (where the SRO navy is now). A lighter shade of it is used for links. The suggested one goes best with your main colour.</p>
          <div className="te-swatches" role="radiogroup" aria-label="Second colour">
            {SECONDARIES.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={sec === x.id} className={'te-swatch' + (sec === x.id ? ' on' : '')} onClick={() => save({ secondary: x.id === p.partner ? undefined : x.id })}>
                <span className="te-dot" style={{ background: x.dark }} />
                <span className="te-swname">{x.name}{x.id === p.partner && <em className="te-sugg">Suggested</em>}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="te-sec">
          <h3>Logo</h3>
          <p className="muted small">Your group's logo, in the top bar in place of the SRO one. A square picture works best; a PNG with a see-through background looks cleanest.</p>
          <div className="te-logo">
            <span className="te-logo-box">{theme.logo ? <img src={imgUrl(theme.logo)} alt="The trip's logo" /> : <span className="muted small">SRO</span>}{logoBusy && <span className="te-busy"><Loader /></span>}</span>
            <button type="button" className="outlined" onClick={() => logoIn.current?.click()} disabled={logoBusy}>{theme.logo ? 'Change the logo' : 'Add a logo'}</button>
            <DriveButton onFiles={addLogo} className="text-btn small" />
            {theme.logo && <button type="button" className="text-btn danger" onClick={() => save({ logo: undefined })}>Back to the SRO logo</button>}
            <input ref={logoIn} type="file" accept="image/*" hidden onChange={(e) => { addLogo(Array.from(e.target.files || [])); e.target.value = ''; }} />
          </div>
        </section>

        <section className="te-sec">
          <h3>Heading font</h3>
          <div className="te-fonts" role="radiogroup" aria-label="Heading font">
            {FONTS.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={(theme.font || 'lexend') === f.id} className={'te-font' + ((theme.font || 'lexend') === f.id ? ' on' : '')} onClick={() => save({ font: f.id === 'lexend' ? undefined : f.id })}>
                <span className="te-font-sample" style={{ fontFamily: `'${f.family}', sans-serif` }}>{meta.name}</span>
                <span className="te-cnote">{f.name}: {f.note}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="te-sec">
          <h3>Saved looks</h3>
          <p className="muted small">Save this look (colours, font, logo and banner) to use on other trips, for a club or a regular group. Saved looks are kept with your profile.</p>
          {saved.length > 0 && (
            <ul className="te-looks">
              {saved.map((x) => {
                const xv = themeVars(x.theme);
                return (
                  <li key={x.id}>
                    <span className="te-dots"><span style={{ background: xv['--t1'] }} /><span style={{ background: xv['--t2'] }} /></span>
                    {x.theme.logo && <img className="te-look-logo" src={imgUrl(x.theme.logo)} alt="" />}
                    <strong>{x.name}</strong>
                    <label className="check small"><input type="radio" name="te-newtrip" checked={prof?.newTripTheme === x.id} onChange={() => saveProf({ newTripTheme: x.id })} /> New trips start with this</label>
                    <span className="te-look-acts">
                      <button type="button" className="text-btn small" onClick={() => useLook(x)}>Use on this trip</button>
                      <button type="button" className="text-btn small danger" onClick={() => saveProf({ themes: saved.filter((y) => y.id !== x.id), ...(prof?.newTripTheme === x.id ? { newTripTheme: undefined } : {}) })}>Delete</button>
                    </span>
                  </li>
                );
              })}
              {prof?.newTripTheme && <li><button type="button" className="text-btn small" onClick={() => saveProf({ newTripTheme: undefined })}>New trips start with the SRO look</button></li>}
            </ul>
          )}
          {pid ? (
            <div className="te-savelook">
              <div className="tf"><input id="te-lookname" value={lookName} onChange={(e) => setLookName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveLook(); }} placeholder=" " /><label htmlFor="te-lookname">Name for this look (e.g. your club)</label></div>
              <button type="button" className="outlined" disabled={!lookName.trim()} onClick={saveLook}>Save this look</button>
            </div>
          ) : <p className="muted small">Set up your profile to save looks.</p>}
        </section>

        {(theme.primary || theme.secondary || theme.banner || theme.font || theme.logo) && (
          <p className="te-reset"><button type="button" className="text-btn" onClick={() => setTheme({ bannerImg: theme.bannerImg, autoWash: theme.autoWash })}>Back to the SRO look</button></p>
        )}
      </div>
    </Dialog>
  );
}
