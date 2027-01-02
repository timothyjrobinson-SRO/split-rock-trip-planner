/**
 * The SRO Whitewater safety quiz card (v0.164), on Pre-trip. Each paddler takes the site's quiz in a
 * large pop-up right here (v0.165; name filled in, and the score comes back on its own). Leaders see
 * everyone's scores and can waive the quiz for someone, or undo that; everyone else sees only a tick
 * for each paddler who has met the requirement.
 */
import { useEffect, useState } from 'react';
import { Dialog } from './m3';
import { Loader } from './ui';
import { useTripCtx } from '../lib/trip';
import { myProfileId, profileStore } from '../lib/profile';
import { HANDBOOK, QUIZ_PAGE, quizLink, quizNeeded, quizStatus, type QuizStatus } from '../lib/quiz';
import { useIsLeader } from '../pages/Dashboard';
import { Avatar } from './Avatar';

const met = (s: QuizStatus) => s.state === 'passed' || s.state === 'waived';
const pct = (s: QuizStatus) => (s.best ? `${Math.round(s.best.percent)}%` : '');

export function SafetyQuizCard({ compact }: { compact?: boolean }) {
  const { store, people, me, tripId, meta, nameOf } = useTripCtx();
  const leader = useIsLeader();
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { if (open) setLoaded(false); }, [open]);
  // The quiz says when it's finished (Quiz.html tellPlanner_): fetch the new score straight away.
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.data && e.data.srtpQuiz === 'done') { store.pull(); profileStore().pull(); } };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, [store]);
  if (!quizNeeded(meta as { paddling?: string })) return null;
  const crew = (people as { id: string; name: string; rsvp?: string; profileId?: string; photo?: string }[]).filter((p) => p.rsvp !== 'no');
  const profOf = (p: { id: string; profileId?: string }) => p.profileId || (p.id === me ? myProfileId() || undefined : undefined);
  const mine = crew.find((p) => p.id === me);
  const my = mine ? quizStatus(store, mine.id, profOf(mine)) : null;
  const done = crew.filter((p) => ['passed', 'waived'].includes(quizStatus(store, p.id, profOf(p)).state)).length;
  const close = () => { setOpen(false); check(); };
  const check = async () => { setChecking(true); try { await Promise.all([store.pull(), profileStore().pull()]); } catch { /* offline */ } setChecking(false); };
  const waive = (id: string) => store.put('quizWaive', id, { by: me, at: new Date().toISOString() });
  const unwaive = (id: string) => store.remove('quizWaive', id);
  const pill = (s: QuizStatus) => s.state === 'passed' ? <span className="tag ok">Passed {pct(s)}</span>
    : s.state === 'waived' ? <span className="tag sq-waived" title={`Waived by ${nameOf(s.waive?.by) || 'a trip leader'}`}>Waived</span>
      : s.state === 'tried' ? <span className="tag warn">Not passed yet ({pct(s)})</span>
        : <span className="tag">Not taken yet</span>;
  return (
    // v0.205.19: folds away, closed to start; the heading still shows how many have passed.
    <details className="card sec collapsible sq-card" id="safety-quiz">
      <summary className="sec-head"><h2><span className="sec-title"><span className="sec-icon" aria-hidden="true">📝</span>Whitewater safety quiz</span><span className="sec-summary">{done} of {crew.length} done</span></h2><span className="chev" aria-hidden="true" /></summary>
      <div className="sec-body">
      <p className="muted small">Everyone on this trip needs to pass the SRO Whitewater safety quiz (80% passes), unless a trip leader waives it. It's based on the <a href={HANDBOOK} target="_blank" rel="noreferrer">Split Rock Handbook</a>, so a read-through first helps.</p>
      {mine && my && (
        <div className={'sq-mine sq-' + my.state}>
          <div className="grow">
            <strong>{my.state === 'passed' ? `You passed (${pct(my)}).` : my.state === 'waived' ? 'A trip leader waived the quiz for you.' : my.state === 'tried' ? `Your best so far is ${pct(my)}. 80% passes.` : "You haven't taken it yet."}</strong>
            {my.state !== 'passed' && <span className="muted small"> Your name is filled in, and your score comes back here when you finish.</span>}
          </div>
          <div className="row wrap">
            <button type="button" className={'button ' + (my.state === 'passed' || my.state === 'waived' ? 'outlined' : 'filled') + ' small'} onClick={() => setOpen(true)}>
              {my.state === 'none' ? 'Take the quiz' : my.state === 'passed' ? 'Take it again' : 'Try the quiz again'}
            </button>
            {my.state !== 'passed' && my.state !== 'waived' && <button type="button" className="text-btn small" disabled={checking} onClick={check}>{checking ? 'Checking…' : 'Check for my score'}</button>}
          </div>
        </div>
      )}
      {!compact && (
        <ul className="sq-crew">
          {crew.map((p) => {
            const s = quizStatus(store, p.id, profOf(p));
            return (
              <li key={p.id}>
                <Avatar name={p.name} photo={p.photo} size={28} />
                <span className="sq-name">{p.name}</span>
                {leader ? pill(s) : <span className={'sq-tick' + (met(s) ? ' ok' : '')} title={met(s) ? 'Requirement met' : 'Not yet'} aria-label={met(s) ? 'Requirement met' : 'Not yet'}>{met(s) ? '✓' : ''}</span>}
                {leader && s.state !== 'passed' && (s.state === 'waived'
                  ? <button type="button" className="text-btn small" onClick={() => unwaive(p.id)}>Undo waiver</button>
                  : <button type="button" className="text-btn small" onClick={() => waive(p.id)}>Waive</button>)}
              </li>
            );
          })}
        </ul>
      )}
      {mine && (
        <Dialog open={open} onClose={close} title="SRO Whitewater safety quiz" wide closeX actionLabel="Close">
          {/* v0.166: the SRO waves until the quiz has loaded (it takes a couple of seconds). */}
          {!loaded && <div className="quiz-loading"><Loader label="Loading the quiz" /></div>}
          <iframe onLoad={() => setLoaded(true)} className={'quiz-frame' + (loaded ? '' : ' loading')} title="SRO Whitewater safety quiz" src={quizLink(tripId, { id: mine.id, name: mine.name, profileId: profOf(mine) })} allow="clipboard-write" />
        </Dialog>
      )}
      <p className="muted small">The quiz is the same one as on the <a href={QUIZ_PAGE} target="_blank" rel="noreferrer">Split Rock site</a>.</p>
      </div>
    </details>
  );
}
