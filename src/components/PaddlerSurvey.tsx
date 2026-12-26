import { ScrollTabs } from './ScrollTabs';
import { useState } from 'react';
import { PADDLER_SURVEY, SURVEY_QS, answered, isOptionalQ, surveyProgress, type SurveyAnswers, type SurveyQ } from '../data/paddlerSurvey';
import type { Profile } from '../lib/profile';

/** "What kind of paddler are you?" on the profile (v0.17). Optional; saves each answer as you go. */
export function PaddlerSurvey({ p, set, ro }: { p: Profile; set: (x: Partial<Profile>) => void; ro: boolean }) {
  const a: SurveyAnswers = p.survey || {};
  const done = surveyProgress(a);
  const complete = done === SURVEY_QS.length;
  const [open, setOpen] = useState(false);
  // v0.108.1: finishing the survey says so, instead of repeating how long it takes.
  const [justDone, setJustDone] = useState(false);
  const [sec, setSec] = useState(() => Math.max(0, PADDLER_SURVEY.findIndex((s) => s.qs.some((q) => !isOptionalQ(q) && !answered(a, q)))));
  const put = (id: string, v: SurveyAnswers[string] | undefined) => {
    const next = { ...a } as SurveyAnswers;
    if (v === undefined) delete next[id]; else next[id] = v;
    set({ survey: next });
  };
  const s = PADDLER_SURVEY[sec];
  return (
    <section className="card survey" id="paddlersurvey">
      <div className="row spread wrap">
        <h3>What kind of paddler are you?</h3>
        {!(complete && !open) && <span className={'tag' + (complete ? ' ok' : '')}>{done} of {SURVEY_QS.length} answered</span>}
      </div>
      {complete && !open ? (
        <div className="survey-done" role="status">
          <span className="sd-ic" aria-hidden="true">✓</span>
          <div>
            <p className="sd-title">{justDone ? 'Thanks, your survey is complete' : 'Survey complete'}</p>
            <p className="muted small">Your answers are saved. They help tailor trip suggestions and help a crew share out roles and camp jobs. You can change them any time.</p>
          </div>
        </div>
      ) : <p className="muted small">Optional, about 5 minutes, and you can stop any time. Your answers help tailor trip suggestions and recommendations, and help a crew share out roles and camp jobs. There are no right answers.</p>}
      {!open ? (
        <button className={done < SURVEY_QS.length && !ro ? 'primary' : ''} onClick={() => setOpen(true)}>{ro ? 'See answers' : done ? (done < SURVEY_QS.length ? 'Continue the survey' : 'See or change my answers') : 'Start the survey'}</button>
      ) : (
        <>
          <ScrollTabs className="sectabs" role="tablist" aria-label="Survey sections">
            {PADDLER_SURVEY.map((x, i) => {
              const qs = x.qs.filter((q) => !isOptionalQ(q));
              const n = qs.filter((q) => answered(a, q)).length;
              return <button key={x.title} className={i === sec ? 'active' : ''} onClick={() => setSec(i)}>{i + 1}. {x.title} {n === qs.length ? '✓' : `(${n}/${qs.length})`}</button>;
            })}
          </ScrollTabs>
          <p className="muted small">About {s.minutes} minute{s.minutes === 1 ? '' : 's'}.</p>
          {s.qs.map((q) => <SurveyQuestion key={q.id} q={q} v={a[q.id]} put={(v) => put(q.id, v)} ro={ro} />)}
          <div className="row wrap">
            {sec > 0 && <button onClick={() => setSec(sec - 1)}>Back</button>}
            {sec < PADDLER_SURVEY.length - 1 ? <button className="primary" onClick={() => setSec(sec + 1)}>Next: {PADDLER_SURVEY[sec + 1].title}</button> : <button className="primary" onClick={() => { setOpen(false); setJustDone(complete); }}>Done</button>}
            <button className="ghost" onClick={() => setOpen(false)}>Save and finish later</button>
          </div>
        </>
      )}
    </section>
  );
}

function SurveyQuestion({ q, v, put, ro }: { q: SurveyQ; v: SurveyAnswers[string] | undefined; put: (v: SurveyAnswers[string] | undefined) => void; ro: boolean }) {
  const label = isOptionalQ(q)
    ? <div className="qlabel"><span>{q.label} <span className="muted small">(optional note)</span></span></div>
    : <div className="qlabel"><span>{q.n}. {q.label}</span></div>;
  if (q.kind === 'multi' || q.kind === 'single') {
    const cur = q.kind === 'multi' ? ((v as string[]) || []) : [(v as string) || ''];
    const full = q.kind === 'multi' && q.max != null && cur.length >= q.max;
    const pick = (o: string) => {
      if (q.kind === 'single') return put(cur[0] === o ? undefined : o);
      let next = cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o];
      if (q.exclusive) next = o === q.exclusive && !cur.includes(o) ? [o] : next.filter((x) => x !== q.exclusive || o === q.exclusive);
      put(next.length ? next : undefined);
    };
    return (
      <div className="q">
        {label}
        <div className="chips">{q.options.map((o) => <button key={o} disabled={ro || (full && !cur.includes(o))} className={'chip' + (cur.includes(o) ? ' on' : '')} onClick={() => pick(o)}>{o}</button>)}</div>
        {full && <p className="muted small">That's {q.max}. Untick one to pick another.</p>}
      </div>
    );
  }
  if (q.kind === 'sliders') {
    const cur = (v as number[]) || [];
    return (
      <div className="q">
        {label}
        {q.pairs.map(([l, r], i) => (
          <div key={l} className="sliderrow">
            <span className="small">{l}</span>
            <input type="range" min={1} max={5} step={1} disabled={ro} value={cur[i] ?? 3} className={cur[i] == null ? 'unset' : ''} aria-label={`${l} to ${r}`}
              onChange={(e) => { const next = [...cur]; next[i] = +e.target.value; put(next); }} />
            <span className="small">{r}</span>
          </div>
        ))}
        <p className="muted small">Slide toward the end that fits you. A slider you haven't moved isn't counted.</p>
      </div>
    );
  }
  if (q.kind === 'grid') {
    const cur = (v as Record<string, string>) || {};
    return (
      <div className="q">
        {label}
        <div className="tblwrap">
          <table className="tbl surveygrid">
            <thead><tr><th />{q.answers.map((x) => <th key={x}>{x}</th>)}</tr></thead>
            <tbody>
              {q.rows.map((r) => (
                <tr key={r.name}>
                  <td><strong>{r.name}</strong>{r.hint && <div className="muted small">{r.hint}</div>}</td>
                  {q.answers.map((x) => (
                    <td key={x} className="cell">
                      <input type="radio" name={`${q.id}:${r.name}`} disabled={ro} checked={cur[r.name] === x} aria-label={`${r.name}: ${x}`}
                        onChange={() => put({ ...cur, [r.name]: x })} onClick={() => { if (cur[r.name] === x) { const n = { ...cur }; delete n[r.name]; put(Object.keys(n).length ? n : undefined); } }} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  const text = (v as string) || '';
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <div className="q">
      {label}
      <input disabled={ro} value={text} placeholder={q.placeholder} onChange={(e) => put(e.target.value || undefined)} />
      {q.maxWords && words > q.maxWords && <p className="warn small">Try to keep it to {q.maxWords} words or fewer.</p>}
    </div>
  );
}
