import { useEffect, useRef, useState } from 'react';
import { copyText } from '../lib/appLinks';

/** A link icon that copies an address straight away and says so (v0.204.6). */
export function CopyLink({ url, label, className = '' }: { url: string; label: string; className?: string }) {
  const [state, setState] = useState<'' | 'ok' | 'no'>('');
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    const ok = await copyText(url);
    if (!ok) window.prompt('Copy this link:', url);
    setState(ok ? 'ok' : 'no');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState(''), 2000);
  };
  return (
    <span className={'copylink ' + className}>
      <span className="copylink-msg" role="status">{state === 'ok' ? 'Link copied' : ''}</span>
      <button type="button" className={'icon-btn' + (state === 'ok' ? ' done' : '')} aria-label={label} title="Copy link" onClick={copy}>
        {state === 'ok'
          ? <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          : <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13.5a4.5 4.5 0 0 0 6.6.5l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.6 1.6" /><path d="M14 10.5a4.5 4.5 0 0 0-6.6-.5l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6" /></svg>}
      </button>
    </span>
  );
}
