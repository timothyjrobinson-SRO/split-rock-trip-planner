/**
 * The SRO Whitewater safety quiz card (v0.164), on My details and the Trip plan To do tab. Each
 * paddler opens the site's quiz from here (name filled in; the score comes back on its own), and
 * sees the whole crew's standing. Trip leaders can waive the quiz for someone, and undo that.
 */
import { useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { myProfileId, profileStore } from '../lib/profile';
import { HANDBOOK, QUIZ_PAGE, quizLink, quizNeeded, quizStatus, type QuizStatus } from '../lib/quiz';
import { useIsLeader } from '../pages/Dashboard';
import { Avatar } from './Avatar';

const pct = (s: QuizStatus) => (s.best ? `${Math.round(s.best.percent)}%` : '');

export function SafetyQuizCard({ compact }: { compact?: boolean }) {
  const { store, people, me, tripId, meta, nameOf } = useTripCtx();
  const leader = useIsLeader();
  const [checking, setChecking] = useState(false);
  if (!quizNeeded(meta as { paddling?: string })) return null;
  const crew = (people as { id: string; name: string; rsvp?: string; profileId?: string; photo?: string }[]).filter((p) => p.rsvp !== 'no');
  const profOf = (p: { id: string; profileId?: string }) => p.profileId || (p.id === me ? myProfileId() || undefined : undefined);
  const mine = crew.find((p) => p.id === me);
  const my = mine ? quizStatus(store, mine.id, profOf(mine)) : null;
  const done = crew.filter((p) => ['passed', 'waived'].includes(quizStatus(store, p.id, profOf(p)).state)).length;
  const check = async () => { setChecking(true); try { await Promise.all([store.pull(), profileStore().pull()]); } catch { /* offline */ } setChecking(false); };
  const waive = (id: string) => store.put('quizWaive', id, { by: me, at: new Date().toISOString() });
  const unwaive = (id: string) => store.remove('quizWaive', id);
  const pill = (s: QuizStatus) => s.state === 'passed' ? <span className="tag ok">Passed {pct(s)}</span>
    : s.state === 'waived' ? <span className="tag sq-waived" title={`Waived by ${nameOf(s.waive?.by) || 'a trip leader'}`}>Waived</span>
      : s.state === 'tried' ? <span className="tag warn">Not passed yet ({pct(s)})</span>
        : <span className="tag">Not taken yet</span>;
  return (
    <section className="card sq-card">
      <div className="row spread wrap">
        <h2><span className="h-ic" aria-hidden="true">📝</span>Whitewater safety quiz</h2>
        <span className="muted small">{done} of {crew.length} done</span>
      </div>
      <p className="muted small">Everyone on this trip needs to pass the SRO Whitewater safety quiz (80% passes), unless a trip leader waives it. It's based on the <a href={HANDBOOK} target="_blank" rel="noreferrer">Split Rock Handbook</a>, so a read-through first helps.</p>
      {mine && my && (
        <div className={'sq-mine sq-' + my.state}>
          <div className="grow">
            <strong>{my.state === 'passed' ? `You passed (${pct(my)}).` : my.state === 'waived' ? 'A trip leader waived the quiz for you.' : my.state === 'tried' ? `Your best so far is ${pct(my)}. 80% passes.` : "You haven't taken it yet."}</strong>
            {my.state !== 'passed' && <span className="muted small"> Your name is filled in, and your score comes back here when you finish.</span>}
          </div>
          <div className="row wrap">
            <a className={'button ' + (my.state === 'passed' || my.state === 'waived' ? 'outlined' : 'filled') + ' small'} href={quizLink(tripId, { id: mine.id, name: mine.name, profileId: profOf(mine) })} target="_blank" rel="noreferrer">
              {my.state === 'none' ? 'Take the quiz' : my.state === 'passed' ? 'Take it again' : 'Try the quiz again'}
            </a>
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
                {pill(s)}
                {leader && s.state !== 'passed' && (s.state === 'waived'
                  ? <button type="button" className="text-btn small" onClick={() => unwaive(p.id)}>Undo waiver</button>
                  : <button type="button" className="text-btn small" onClick={() => waive(p.id)}>Waive</button>)}
              </li>
            );
          })}
        </ul>
      )}
      <p className="muted small">The quiz is the same one as on the <a href={QUIZ_PAGE} target="_blank" rel="noreferrer">Split Rock site</a>.</p>
    </section>
  );
}
