import { Fragment, type ReactNode } from 'react';
import { safeUrl } from '../lib/safe';

const URL_RE = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

/** Turns web addresses in a line into links (http and https only). */
function linkify(line: string): ReactNode[] {
  return line.split(URL_RE).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    const href = safeUrl(part);
    if (!href) return <Fragment key={i}>{part}</Fragment>;
    let label = part;
    try { const u = new URL(part); label = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname.replace(/\/$/, '') : ''); } catch { /* keep the raw text */ }
    if (label.length > 48) label = label.slice(0, 45) + '…';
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
