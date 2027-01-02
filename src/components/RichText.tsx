import { Fragment, type ReactNode } from 'react';
import { safeUrl } from '../lib/safe';
import { appLinkLabel } from '../lib/appLinks';

const URL_RE = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

/** GPS points written as "45.12345, -78.12345" (v0.100): they open in Google Maps. */
const GPS_RE = /(-?\d{1,2}\.\d{3,},\s*-?\d{1,3}\.\d{3,})/g;
function gpsify(text: string, key: number): ReactNode {
  const parts = text.split(GPS_RE);
  if (parts.length === 1) return <Fragment key={key}>{text}</Fragment>;
  return (
    <Fragment key={key}>
      {parts.map((p, j) => j % 2 === 0 ? <Fragment key={j}>{p}</Fragment> : (
        <a key={j} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.replace(/\s+/g, ''))}`} target="_blank" rel="noreferrer" title="Open in Google Maps">{p}</a>
      ))}
    </Fragment>
  );
}

/** Turns web addresses in a line into links (http and https only), and GPS points into map links. */
function linkify(line: string): ReactNode[] {
  return line.split(URL_RE).map((part, i) => {
    if (i % 2 === 0) return gpsify(part, i);
    const href = safeUrl(part);
    if (!href) return <Fragment key={i}>{part}</Fragment>;
    let label = part;
    try { const u = new URL(part); label = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname.replace(/\/$/, '') : ''); } catch { /* keep the raw text */ }
    if (label.length > 48) label = label.slice(0, 45) + '…';
    label = appLinkLabel(part) || label;
    return <a key={i} href={href} target="_blank" rel="noreferrer">{label}</a>;
  });
}

/**
 * Plain text as people typed it, laid out for reading: blank lines make paragraphs,
 * lines starting with "-", "*" or "•" make a bulleted list, and web addresses become links.
 */
export function RichText({ text, className }: { text?: string; className?: string }) {
  if (!text?.trim()) return null;
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => { if (para.length) { blocks.push(<p key={blocks.length}>{para.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{linkify(l)}</Fragment>)}</p>); para = []; } };
  const flushList = () => { if (list.length) { blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{linkify(l)}</li>)}</ul>); list = []; } };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    if (bullet) { flushPara(); list.push(bullet[1]); }
    else if (!line.trim()) { flushPara(); flushList(); }
    else { flushList(); para.push(line); }
  }
  flushPara();
  flushList();
  return <div className={'richtext' + (className ? ' ' + className : '')}>{blocks}</div>;
}
