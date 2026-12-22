/**
 * Stages (v0.40): a long profile topic split into short parts, one question at a time, so nothing
 * is missed by scrolling. In the profile set-up, the set-up's own Back and Next move between the
 * parts (through StageCtx); elsewhere (editing from the profile page) the parts have their own.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export type StageHandle = { next: () => boolean; back: () => boolean; label: () => string };
export const StageCtx = createContext<{ register: (h: StageHandle | null) => void } | null>(null);

export type Stage = { key: string; title: string; help?: ReactNode; body: ReactNode };

export function Stages({ stages }: { stages: Stage[] }) {
  const ctx = useContext(StageCtx);
  const [i0, setI] = useState(0);
  const i = Math.min(i0, stages.length - 1);
  const top = useRef<HTMLDivElement>(null);
  const move = (d: number) => {
    (document.activeElement as HTMLElement | null)?.blur(); // save the field being typed in
    setI(Math.max(0, Math.min(stages.length - 1, i + d)));
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };
  const handle: StageHandle = {
    next: () => { if (i < stages.length - 1) { move(1); return true; } return false; },
    back: () => { if (i > 0) { move(-1); return true; } return false; },
    label: () => (i < stages.length - 1 ? 'Next' : ''),
  };
  useEffect(() => { ctx?.register(handle); });
  useEffect(() => () => ctx?.register(null), []); // eslint-disable-line react-hooks/exhaustive-deps
  const s = stages[i];
  return (
    <div className="stages" ref={top}>
      <div className="stage-progress" aria-hidden="true">
        {stages.map((x, k) => <span key={x.key} className={k < i ? 'done' : k === i ? 'on' : ''} />)}
      </div>
      <p className="stage-count">Part {i + 1} of {stages.length}</p>
      <div className="stage" key={s.key}>
        <h3 className="stage-title">{s.title}</h3>
        {s.help && <p className="ask-help">{s.help}</p>}
        <div className="stage-body">{s.body}</div>
      </div>
      {!ctx && (
        <div className="stage-nav">
          {i > 0 ? <button type="button" className="text-btn" onClick={() => move(-1)}>Back</button> : <span />}
          {i < stages.length - 1 && <button type="button" className="tonal" onClick={() => move(1)}>Next</button>}
        </div>
      )}
    </div>
  );
}
