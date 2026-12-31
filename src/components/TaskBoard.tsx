/**
 * The trip's to-do board (v0.203), modelled on the ideas & bugs board.
 *
 * Every task on the trip's lists (the ones people add, the starter ones, and the ones the planner makes
 * by itself from the trip) sits in one of four columns: Waiting, Started, Needs review and Done.
 * Cards view shows the columns; List view is a table. A switch shows everyone's tasks or only mine,
 * another picks the stage (pre-trip, on the river, post-trip), and "Full width" stretches the board
 * from edge to edge of the screen.
 *
 * Done is never just a label: a card is in Done exactly when the task is ticked off, the same test the
 * checklists, the home page and the reminders use. So the automations keep working:
 *  - Moving a card to Done ticks it (for the group, the one person, or, after asking, everyone on it).
 *    Moving it out of Done unticks it.
 *  - Tasks that tick themselves (the safety quiz, the Welcome questions, library pick-ups and returns,
 *    answering tent requests) can't be moved into or out of Done by hand: the board says why and where
 *    they get done instead.
 *  - Tasks the planner writes from the trip (boat repairs, meal planning, drivers' keys…) keep their
 *    wording and people from the trip; the card says where to change them.
 * Waiting, Started and Needs review are kept per task ('taskState' records). A task that some people
 * have ticked and others haven't counts as Started until someone sets it otherwise.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { STAGES, assignees, complete, isDone, setDone, type GroupTask, type Stage } from '../lib/tasks';
import { goTo } from '../lib/useHash';
import { Dialog } from './m3';
import { Avatar } from './Avatar';
import { TaskRow, useTasks, AddTaskDialog } from './Tasks';
import { useThreadCount } from './Comments';
import { tripCalendar } from '../lib/calendar';
import { useTripSteps, type Step } from './TripPrompts';
import { useIsLeader } from '../pages/Dashboard';

/**
 * v0.203.1: the trip-plan prompts ("Set the trip dates", "How are you getting there?", "Boats") are
 * cards too. They tick themselves as the answers come in, so they can't be moved by hand: they sit in
 * Waiting, in Started once some answers are in, and in Done when they're complete.
 */
type StepCard = { key: string; title: string; detail?: string; who: 'Everyone' | 'Trip leader' | ''; tab: string; button: string; status: BoardStatus };
function stepCards(steps: Step[], match: RegExp): StepCard[] {
  return steps.filter((x) => match.test(x.text)).map((x) => {
    const m = /^(Planner|Everyone|Leader):\s*/i.exec(x.text);
    const t = m ? x.text.slice(m[0].length) : x.text;
    const part = /^(\d+) of \d+/.exec(x.detail || '');
    return {
      key: 'step:' + x.text, title: t.charAt(0).toUpperCase() + t.slice(1), detail: x.detail, tab: x.tab, button: x.button,
      who: m ? (m[1].toLowerCase() === 'everyone' ? 'Everyone' : 'Trip leader') : '',
      status: x.done ? 'done' : part && Number(part[1]) > 0 ? 'started' : 'waiting',
    };
  });
}

export type BoardStatus = 'waiting' | 'started' | 'review' | 'done';
export const COLUMNS: { id: BoardStatus; label: string; dot: string }[] = [
  { id: 'waiting', label: 'Waiting', dot: '#8a939b' },
  { id: 'started', label: 'Started', dot: 'var(--t2-mid)' },
  { id: 'review', label: 'Needs review', dot: '#b45309' },
  { id: 'done', label: 'Done', dot: '#15803d' },
];
type TaskState = { status?: Exclude<BoardStatus, 'done'>; by?: string; at?: string };

/** Which column a task is in (see the note at the top). */
export function boardStatus(store: ReturnType<typeof useTripCtx>['store'], t: GroupTask, people: { id: string }[]): BoardStatus {
  if (complete(store, t, people)) return 'done';
  const s = store.get<TaskState>('taskState', t.id)?.status;
  if (s) return s;
  if (t.who !== 'group' && assignees(t, people).some((id) => isDone(store, t, id))) return 'started';
  return 'waiting';
}

/** Why a self-ticking task can't be ticked or unticked by hand, and where it does get done. */
function lockedWhy(t: GroupTask) {
  if (t.id === 'auto:quiz') return 'This one ticks itself for each paddler who passes the safety quiz (or gets a leader\'s waiver).';
  if (t.id === 'auto:welcome') return 'This one ticks itself for each paddler once they answer the Welcome to the Trip questions.';
  if (t.id.startsWith('auto:libpick:')) return 'This one ticks itself when the gear library records the pick-up.';
  if (t.id.startsWith('auto:libret:')) return 'This one ticks itself when the owner checks the gear back in, in the library.';
  if (t.id === 'auto:tentreq') return 'This one ticks itself once every request to stay in the tent has been answered, in Trip details › Tents.';
  return 'This one ticks itself when the planner sees it\'s been done.';
}

/** Where an automatic task's wording and people come from (it can't be edited on the board). */
function autoSource(t: GroupTask) {
  if (t.id.startsWith('auto:repair:')) return 'the boat\'s repair list (Gear › Boats)';
  if (t.id.startsWith('auto:mealplan:') || t.id === 'auto:menu') return 'the menu (Food)';
  if (t.id === 'auto:keys') return 'the shuttle drivers (Trip plan › Pre-trip)';
  if (t.id.startsWith('auto:trailer:')) return 'the trailer plan in each paddler\'s travel answers';
  if (t.id.startsWith('auto:lib')) return 'the SRO Gear Lending Library booking';
  if (t.id === 'auto:tent' || t.id === 'auto:tentreq') return 'Trip details › Tents';
  if (t.id === 'auto:quiz') return 'the safety quiz';
  if (t.id === 'auto:welcome') return 'the Welcome to the Trip questions';
  if (t.id === 'auto:emergency') return 'each paddler\'s profile';
  if (t.id.startsWith('auto:dogfood:') || t.id === 'auto:kidsmeds') return 'the children and dogs on the trip';
  return 'the trip itself';
}

const WIDE_KEY = 'srtp:taskBoardWide';
const VIEW_KEY = 'srtp:taskBoardView';

export function TaskBoard({ steps: stepMatch }: { steps?: RegExp }) {
  const { tasks, store, people, me, nameOf, meta, tripId } = useTasks();
  const [view, setView] = useState<'cards' | 'list'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards'; } catch { return 'cards'; } });
  const [wide, setWide] = useState(() => { try { return localStorage.getItem(WIDE_KEY) === '1'; } catch { return false; } });
  const [mine, setMine] = useState(false);
  // The stage the trip is at: pre-trip until it starts, on the river during it, post-trip after.
  const nowStage = useMemo<Stage>(() => {
    const isos = tripCalendar(meta).map((d) => d.iso).filter(Boolean) as string[];
    const today = new Date().toISOString().slice(0, 10);
    if (!isos.length || today < isos[0]) return 'pre';
    return today > isos[isos.length - 1] ? 'post' : 'river';
  }, [meta]);
  const [stage, setStage] = useState<Stage | 'all'>(nowStage);
  const [open, setOpen] = useState<GroupTask | null>(null);
  // v0.203.4: in List view, done tasks sit at the bottom and stay hidden until "Show done".
  const [showDone, setShowDone] = useState(false);
  const [adding, setAdding] = useState(false);
  const [dropOn, setDropOn] = useState<BoardStatus | ''>('');
  const [note, setNote] = useState<{ text: string; go?: { label: string; tab: string } } | null>(null);
  const [ask, setAsk] = useState<{ text: string; yes: () => void } | null>(null);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 9000); return () => clearTimeout(t); }, [note]);
  const say = (text: string) => setNote({ text });
  useEffect(() => { try { localStorage.setItem(WIDE_KEY, wide ? '1' : ''); localStorage.setItem(VIEW_KEY, view); } catch { /* private mode */ } }, [wide, view]);

  const shown = tasks.filter((t) => (stage === 'all' || t.stage === stage) && (!mine || assignees(t, people).includes(me)));
  const col = (s: BoardStatus) => shown.filter((t) => boardStatus(store, t, people) === s);
  const leader = useIsLeader();
  const allSteps = useTripSteps();
  const steps = stepMatch && (stage === 'all' || stage === 'pre') ? stepCards(allSteps, stepMatch).filter((x) => !mine || x.who === 'Everyone' || (x.who === 'Trip leader' && leader)) : [];
  const stepCol = (st: BoardStatus) => steps.filter((x) => x.status === st);
  const [openStep, setOpenStep] = useState<StepCard | null>(null);
  const stepNote = (x: StepCard) => setNote({ text: `"${x.title}" ticks itself as the answers come in, so it moves by itself.`, go: { label: x.button, tab: x.tab } });

  /** Move a task to a column, keeping the ticks (and so the automations) in step. */
  const move = (t: GroupTask, to: BoardStatus) => {
    const from = boardStatus(store, t, people);
    if (from === to) return;
    const who = assignees(t, people);
    const setState = () => { if (to !== 'done') store.put('taskState', t.id, { status: to, by: me, at: new Date().toISOString() }); };
    const tickAll = (done: boolean) => {
      if (t.who === 'group') setDone(store, t, undefined, done);
      else who.forEach((id) => { if (isDone(store, t, id) !== done) setDone(store, t, id, done); });
    };
    if ((to === 'done' || from === 'done') && t.locked) { say(lockedWhy(t)); return; }
    if (to === 'done') {
      if (t.who !== 'group' && !who.length) { say('Nobody is on this task yet, so there is no one to tick it for. Choose who does it first.'); return; }
      const left = who.filter((id) => !isDone(store, t, id));
      if (t.who !== 'group' && left.length > 1) {
        setAsk({ text: `Mark "${t.text}" done for everyone on it? This ticks it off for ${left.map((id) => nameOf(id).split(' ')[0]).join(', ')} too.`, yes: () => tickAll(true) });
        return;
      }
      tickAll(true);
      return;
    }
    if (from === 'done') {
      if (t.who !== 'group' && who.length > 1) {
        setAsk({ text: `Move "${t.text}" back to ${COLUMNS.find((c) => c.id === to)!.label}? This unticks it for everyone on it.`, yes: () => { tickAll(false); setState(); } });
        return;
      }
      tickAll(false);
    }
    setState();
  };

  const total = shown.length + steps.length;
  const doneN = col('done').length + stepCol('done').length;
  return (
    <section className={'card tboard' + (wide ? ' wide' : '')} id="checklist-pre">
      <div className="tb-head">
        <h2><span className="h-ic" aria-hidden="true">☑︎</span>Trip to do</h2>
        <span className="t2-progress">{doneN} of {total} done</span>
        <button type="button" className="text-btn small tb-widebtn" onClick={() => setWide(!wide)} aria-pressed={wide}>{wide ? 'Narrow' : 'Full width'}</button>
      </div>
      <div className="tb-bar">
        <div className="tb-seg" role="radiogroup" aria-label="View">
          {(['cards', 'list'] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v === 'cards' ? 'Cards' : 'List'}</button>)}
        </div>
        <div className="tb-seg" role="radiogroup" aria-label="Whose tasks">
          <button type="button" role="radio" aria-checked={!mine} className={!mine ? 'on' : ''} onClick={() => setMine(false)}>Show all</button>
          <button type="button" role="radio" aria-checked={mine} className={mine ? 'on' : ''} onClick={() => setMine(true)} disabled={!me}>Only mine</button>
        </div>
        <select className="tb-sel" value={stage} onChange={(e) => setStage(e.target.value as Stage | 'all')} aria-label="Stage">
          <option value="all">All stages</option>
          {STAGES.map((s) => <option key={s.id} value={s.id}>{s.id === 'pre' ? 'Pre-trip' : s.id === 'river' ? 'On the river' : 'Post-trip'}</option>)}
        </select>
        <button type="button" className="tonal small tb-add" onClick={() => setAdding(true)}>+ Add a task</button>
      </div>

      {note && (
        <div className="tb-note" role="status"><span>{note.text}</span>
          {note.go && <button type="button" className="outlined small" onClick={() => { const g = note.go!; setNote(null); goTo(`trip/${tripId}/${g.tab}`, ''); }}>{note.go.label} ›</button>}
          <button type="button" className="text-btn small" onClick={() => setNote(null)}>OK</button>
        </div>
      )}
      {view === 'cards' ? (
        <div className="tb-board">
          {COLUMNS.map((c) => {
            const list = col(c.id);
            return (
              <div key={c.id} className={'tb-col' + (dropOn === c.id ? ' drop' : '')}
                onDragOver={(e) => { e.preventDefault(); setDropOn(c.id); }} onDragLeave={() => setDropOn('')}
                onDrop={(e) => {
                  e.preventDefault(); setDropOn('');
                  const id = e.dataTransfer.getData('text/task');
                  const st = steps.find((x) => x.key === id);
                  if (st) { if (st.status !== c.id) stepNote(st); return; }
                  const t = tasks.find((x) => x.id === id); if (t) move(t, c.id);
                }}>
                <h3><span className="tb-dot" style={{ background: c.dot }} />{c.label}<span className="tb-n">{list.length + stepCol(c.id).length}</span></h3>
                {stepCol(c.id).map((x) => <StepBoardCard key={x.key} x={x} onOpen={() => setOpenStep(x)} />)}
                {list.map((t) => <BoardCard key={t.id} t={t} onOpen={() => setOpen(t)} />)}
                {!list.length && !stepCol(c.id).length && <p className="tb-empty">{c.id === 'done' ? 'Drag a card here when it\'s done.' : 'Nothing here.'}</p>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="tb-scroll">
          <table className="tb-list">
            <thead><tr><th>Task</th><th>Who</th><th>Stage</th><th>Status</th></tr></thead>
            <tbody>
              {COLUMNS.filter((c) => c.id !== 'done').flatMap((c) => stepCol(c.id)).map((x) => (
                <tr key={x.key} className={x.status === 'done' ? 'done' : ''}>
                  <td><button type="button" className="linkish tb-ltitle" onClick={() => setOpenStep(x)}>{x.title}</button><span className="tb-auto">Automatic</span></td>
                  <td className="tb-lwho">{x.detail && /^\d+ of \d+/.test(x.detail) ? x.detail.split(' answered')[0] + ' answered' : x.who || 'Trip leader'}</td>
                  <td>Pre-trip</td>
                  <td><span className="tb-fixed">{COLUMNS.find((c) => c.id === x.status)!.label}</span></td>
                </tr>
              ))}
              {COLUMNS.filter((c) => c.id !== 'done').flatMap((c) => col(c.id)).map((t) => {
                const who = assignees(t, people);
                const st = boardStatus(store, t, people);
                return (
                  <tr key={t.id} className={st === 'done' ? 'done' : ''}>
                    <td><button type="button" className="linkish tb-ltitle" onClick={() => setOpen(t)}>{t.text}</button>{t.auto && <span className="tb-auto" title="Made by the planner from the trip">Automatic</span>}</td>
                    <td className="tb-lwho">{t.who === 'group' ? 'The group' : who.length > 1 ? `${who.filter((id) => isDone(store, t, id)).length} of ${who.length} done` : who.map((id) => nameOf(id).split(' ')[0]).join(', ') || 'Nobody yet'}</td>
                    <td>{t.stage === 'pre' ? 'Pre-trip' : t.stage === 'river' ? 'On the river' : 'Post-trip'}</td>
                    <td><StatusSelect t={t} value={st} onMove={move} /></td>
                  </tr>
                );
              })}
              {showDone && <>
              {COLUMNS.filter((c) => c.id === 'done').flatMap((c) => stepCol(c.id)).map((x) => (
                <tr key={x.key} className={x.status === 'done' ? 'done' : ''}>
                  <td><button type="button" className="linkish tb-ltitle" onClick={() => setOpenStep(x)}>{x.title}</button><span className="tb-auto">Automatic</span></td>
                  <td className="tb-lwho">{x.detail && /^\d+ of \d+/.test(x.detail) ? x.detail.split(' answered')[0] + ' answered' : x.who || 'Trip leader'}</td>
                  <td>Pre-trip</td>
                  <td><span className="tb-fixed">{COLUMNS.find((c) => c.id === x.status)!.label}</span></td>
                </tr>
              ))}
              {COLUMNS.filter((c) => c.id === 'done').flatMap((c) => col(c.id)).map((t) => {
                const who = assignees(t, people);
                const st = boardStatus(store, t, people);
                return (
                  <tr key={t.id} className={st === 'done' ? 'done' : ''}>
                    <td><button type="button" className="linkish tb-ltitle" onClick={() => setOpen(t)}>{t.text}</button>{t.auto && <span className="tb-auto" title="Made by the planner from the trip">Automatic</span>}</td>
                    <td className="tb-lwho">{t.who === 'group' ? 'The group' : who.length > 1 ? `${who.filter((id) => isDone(store, t, id)).length} of ${who.length} done` : who.map((id) => nameOf(id).split(' ')[0]).join(', ') || 'Nobody yet'}</td>
                    <td>{t.stage === 'pre' ? 'Pre-trip' : t.stage === 'river' ? 'On the river' : 'Post-trip'}</td>
                    <td><StatusSelect t={t} value={st} onMove={move} /></td>
                  </tr>
                );
              })}
              </>}
            </tbody>
          </table>
          {!total && <p className="tb-empty">{mine ? 'Nothing on your list here.' : 'No tasks here yet.'}</p>}
          {doneN > 0 && <p className="tb-showdone"><button type="button" className="text-btn small" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide done' : `Show done (${doneN})`}</button></p>}
        </div>
      )}

      {openStep && (
        <Dialog open onClose={() => setOpenStep(null)} title={openStep.title} xOnly>
          <div className="tb-detail">
            <p className="tb-autonote"><strong>Automatic.</strong> This ticks itself as the answers come in, so it moves across the board by itself: Started once some answers are in, Done when they're all in.</p>
            {openStep.detail && <p>{openStep.detail}</p>}
            {openStep.who && <p className="muted small">For: {openStep.who}</p>}
            <p><button type="button" className="outlined" onClick={() => { const x = openStep; setOpenStep(null); goTo(`trip/${tripId}/${x.tab}`, ''); }}>{openStep.button} ›</button></p>
          </div>
        </Dialog>
      )}
      {ask && (
        <Dialog open onClose={() => setAsk(null)} title="Are you sure?" footer={<>
          <button type="button" className="text-btn" onClick={() => setAsk(null)}>Cancel</button>
          <button type="button" className="filled" onClick={() => { ask.yes(); setAsk(null); }}>Yes, do it</button>
        </>}><p>{ask.text}</p></Dialog>
      )}
      {open && <TaskDetail t={tasks.find((x) => x.id === open.id) || open} onClose={() => setOpen(null)} onMove={move} />}
      <AddTaskDialog open={adding} onClose={() => setAdding(false)} stage={stage === 'all' ? nowStage : stage} chooseStage />
    </section>
  );
}

function StatusSelect({ t, value, onMove }: { t: GroupTask; value: BoardStatus; onMove: (t: GroupTask, to: BoardStatus) => void }) {
  return (
    <select className="tb-sel tb-status" value={value} aria-label={`Status of ${t.text}`} onChange={(e) => onMove(t, e.target.value as BoardStatus)}>
      {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
    </select>
  );
}

function StepBoardCard({ x, onOpen }: { x: StepCard; onOpen: () => void }) {
  const [dragging, setDragging] = useState(false);
  return (
    <div role="button" tabIndex={0} className={'tb-card' + (dragging ? ' dragging' : '')} draggable onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      onDragStart={(e) => { e.dataTransfer.setData('text/task', x.key); e.dataTransfer.effectAllowed = 'move'; setDragging(true); }} onDragEnd={() => setDragging(false)}>
      <span className="tb-ct">{x.title}</span>
      {x.detail && <span className="tb-cd">{x.detail}</span>}
      <span className="tb-cf">
        {x.who && <span className="tb-cwho">{x.who}</span>}
        <span className="tb-auto" title="Ticks itself as the answers come in">Automatic</span>
      </span>
    </div>
  );
}

function BoardCard({ t, onOpen }: { t: GroupTask; onOpen: () => void }) {
  const { store, people } = useTripCtx();
  const who = assignees(t, people);
  const { count, unread } = useThreadCount('task:' + t.id);
  const [dragging, setDragging] = useState(false);
  return (
    // A div, not a button: Firefox won't drag buttons. Enter or Space opens it from the keyboard.
    <div role="button" tabIndex={0} className={'tb-card' + (dragging ? ' dragging' : '')} draggable onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      onDragStart={(e) => { e.dataTransfer.setData('text/task', t.id); e.dataTransfer.effectAllowed = 'move'; setDragging(true); }} onDragEnd={() => setDragging(false)}>
      <span className="tb-ct">{t.text}</span>
      {t.detail && <span className="tb-cd">{t.detail}</span>}
      <span className="tb-cf">
        {t.who === 'group' ? <span className="tb-cwho">The group</span> : (
          <span className="tb-faces">
            {who.slice(0, 6).map((id) => {
              const p = people.find((x) => x.id === id) as { name: string; photo?: string } | undefined;
              return <span key={id} className={'tb-face' + (isDone(store, t, id) ? ' done' : '')} title={p?.name}><Avatar name={p?.name} photo={p?.photo} size={22} /></span>;
            })}
            {who.length > 6 && <span className="tb-more">+{who.length - 6}</span>}
          </span>
        )}
        {t.auto && <span className="tb-auto" title="Made by the planner from the trip">Automatic</span>}
        {count > 0 && <span className={'tb-cc' + (unread ? ' unread' : '')} aria-label={`${count} comment${count === 1 ? '' : 's'}`}><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" /></svg>{count}</span>}
      </span>
    </div>
  );
}

/** A task opened from the board: its status, the usual task row (ticks, people, comments, edit), and what's automatic about it. */
function TaskDetail({ t, onClose, onMove }: { t: GroupTask; onClose: () => void; onMove: (t: GroupTask, to: BoardStatus) => void }) {
  const { store, people, tripId } = useTripCtx();
  const st = boardStatus(store, t, people);
  return (
    <Dialog open onClose={onClose} title={t.text} xOnly>
      <div className="tb-detail">
        <label className="field"><span className="field-label">Status</span><StatusSelect t={t} value={st} onMove={onMove} /></label>
        {t.auto && (
          <p className="tb-autonote">
            <strong>Automatic.</strong> The planner made this task from {autoSource(t)}, so its wording and who does it follow the trip and can't be changed here.
            {t.locked && <> {lockedWhy(t)}</>}
            {t.link && <> <button type="button" className="linkish" onClick={() => { onClose(); goTo(`trip/${tripId}/${t.link!.path}`, t.link!.anchor); }}>{t.link.label} ›</button></>}
          </p>
        )}
        <ul className="t2-list"><TaskRow t={t} /></ul>
      </div>
    </Dialog>
  );
}
