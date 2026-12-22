/**
 * Profile setup wizard: the four required topics, one per screen, then a review.
 * Web form best practice: one topic at a time, a visible step count and progress, answers saved
 * as you go (nothing to lose), browser autofill on contact fields, checks shown next to the field,
 * a summary of what's left before moving on, and a review screen with an edit link for each part.
 */
import { useEffect, useRef, useState } from 'react';
import { missingCore, type Profile } from '../lib/profile';
import { LinearProgress } from '../components/m3';
import { REQUIRED, type SetProfile } from './sections';
import { StageCtx, type StageHandle } from './Stages';

export function ProfileBuilder({ id, p, set, startAt = 0, onFinish }: { id: string; p: Profile; set: SetProfile; startAt?: number; onFinish: () => void }) {
  const [step, setStep] = useState(Math.min(startAt, REQUIRED.length));
  const [nudge, setNudge] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const latest = useRef(p);
  // A topic split into parts (Stages) takes the set-up's Back and Next until its last part.
  const stage = useRef<StageHandle | null>(null);
  const [, bump] = useState(0);
  const stageCtx = useRef({ register: (h: StageHandle | null) => { const had = stage.current?.label(); stage.current = h; if (h?.label() !== had) bump((x) => x + 1); } }).current;
  latest.current = p;
  const review = step >= REQUIRED.length;
  const topic = REQUIRED[step];
  const left = topic ? topic.missing!(p) : [];
  const totalLeft = missingCore(p).length;

  // Each step starts at the top of the screen, with no leftover warning.
  useEffect(() => {
    setNudge(false);
    top.current?.scrollIntoView({ block: 'start' });
  }, [step]);

  const next = (force = false) => {
    if (!force && stage.current?.next()) return;
    (document.activeElement as HTMLElement | null)?.blur(); // save the field being typed in
    setTimeout(() => {
      if (!force && topic && topic.missing!(latest.current).length) { setNudge(true); return; }
      setStep(step + 1);
    }, 40);
  };

  return (
    <div className="builder" ref={top}>
      <header className="builder-head">
        <p className="overline">{review ? 'Review' : `Step ${step + 1} of ${REQUIRED.length}`}</p>
        <h1>{review ? 'Check your profile' : topic.title}</h1>
        <p className="builder-intro">{review ? 'Everything is saved. Fix anything that looks off, then you\'re ready to join trips.' : topic.intro}</p>
        <LinearProgress value={(100 * (review ? REQUIRED.length : step)) / REQUIRED.length} label="Profile setup progress" />
        <ol className="stepper" aria-label="Profile setup steps">
          {REQUIRED.map((t, i) => {
            const done = !t.missing!(p).length;
            return (
              <li key={t.id} className={(i === step ? 'current' : '') + (done ? ' done' : '')}>
                <button type="button" onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}>
                  <span className="dot" aria-hidden="true">{done ? '✓' : i + 1}</span><span className="lbl">{t.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </header>

      {!review && (
        <section className="card builder-card" aria-labelledby="step-title">
          <h2 id="step-title" className="sr-only">{topic.title}</h2>
          {nudge && left.length > 0 && (
            <div className="alert" role="alert">
              <strong>{left.length} answer{left.length === 1 ? '' : 's'} still needed here:</strong>
              <ul>{left.map((m) => <li key={m}>{m}</li>)}</ul>
              <p>You can come back to them later, but you'll need them before joining a trip.</p>
              <button type="button" className="text-btn" onClick={() => next(true)}>Continue anyway</button>
            </div>
          )}
          <StageCtx.Provider value={stageCtx}><topic.Form key={topic.id} id={id} p={p} set={set} /></StageCtx.Provider>
        </section>
      )}

      {review && (
        <section className="card builder-card">
          {REQUIRED.map((t, i) => {
            const miss = t.missing!(p);
            return (
              <div key={t.id} className="review-row">
                <span className="li-lead" aria-hidden="true">{t.icon}</span>
                <div className="li-text">
                  <span className="li-head">{t.title}</span>
                  <span className="li-sup">{miss.length ? `${miss.length} still needed: ${miss.slice(0, 3).join(', ')}${miss.length > 3 ? '…' : ''}` : t.summary(p)}</span>
                </div>
                <button type="button" className="text-btn" onClick={() => setStep(i)}>{miss.length ? 'Finish' : 'Edit'}</button>
              </div>
            );
          })}
          {totalLeft > 0 && <p className="ask-help review-note">You can save now and finish later. Trips will ask for the {totalLeft} missing answer{totalLeft === 1 ? '' : 's'} before you join.</p>}
        </section>
      )}

      <div className="builder-bar">
        {step > 0 || stage.current ? <button type="button" className="text-btn" onClick={() => { if (stage.current?.back()) return; if (step > 0) setStep(step - 1); }}>Back</button> : <button type="button" className="text-btn" onClick={onFinish}>Finish later</button>}
        <span className="bar-status" aria-live="polite">{totalLeft ? `${totalLeft} answer${totalLeft === 1 ? '' : 's'} left` : '✓ All required answers done'}</span>
        {review
          ? <button type="button" className="filled" onClick={onFinish}>{totalLeft ? 'Save and finish later' : 'Done'}</button>
          : <button type="button" className="filled" onClick={() => next()}>{step === REQUIRED.length - 1 ? 'Review' : 'Next'}</button>}
      </div>
    </div>
  );
}
