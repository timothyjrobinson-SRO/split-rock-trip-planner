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
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { STAGES, assignees, complete, isDone, setDone, type GroupTask, type Stage } from '../lib/tasks';
import { goTo } from '../lib/useHash';
import { Dialog } from './m3';
import { Avatar } from './Avatar';
import { EditIcon } from './ui';
import { ResponsibilityPanel, useTaskSave, useTasks, AddTaskDialog } from './Tasks';
import { Comments, useThreadCount } from './Comments';
import { PhotoZoom } from './PhotoZoom';
import { DriveButton } from './DrivePick';
import { cropImages } from './Cropper';
import { uid, uploadFile } from '../lib/store';
import { imgUrl, safeUrl } from '../lib/safe';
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

type SortKey = 'title' | 'who' | 'due' | 'stage' | 'status';
const WIDE_KEY = 'srtp:taskBoardWide';
const VIEW_KEY = 'srtp:taskBoardView2';

export function TaskBoard({ steps: stepMatch }: { steps?: RegExp }) {
  const { tasks, store, people, me, nameOf, meta, tripId } = useTasks();
  const [view, setView] = useState<'cards' | 'list'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'list'; } catch { return 'list'; } });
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
  const [labelF, setLabelF] = useState('');
  const [showLater, setShowLater] = useState(false);
  const [showArch, setShowArch] = useState(false);
  const [addTo, setAddTo] = useState<BoardStatus | null>(null);
  const labels = useLabels();
  const [adding, setAdding] = useState(false);
  const [dropOn, setDropOn] = useState<BoardStatus | ''>('');
  const [note, setNote] = useState<{ text: string; go?: { label: string; tab: string } } | null>(null);
  const [ask, setAsk] = useState<{ text: string; yes: () => void } | null>(null);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 9000); return () => clearTimeout(t); }, [note]);
  const say = (text: string) => setNote({ text });
  useEffect(() => { try { localStorage.setItem(WIDE_KEY, wide ? '1' : ''); localStorage.setItem(VIEW_KEY, view); } catch { /* private mode */ } }, [wide, view]);

  const infoOf = (t: GroupTask) => store.get<TaskInfo>('taskInfo', t.id) || {};
  const base = tasks.filter((t) => (stage === 'all' || t.stage === stage) && (!mine || assignees(t, people).includes(me)) && (!labelF || labelsOf(t, infoOf(t)).includes(labelF)));
  // Not started yet (a start date still ahead, and still waiting), and archived: both hidden until asked for.
  const isLater = (t: GroupTask) => { const st = infoOf(t).start; return !!st && st > today() && boardStatus(store, t, people) === 'waiting'; };
  const isArch = (t: GroupTask) => !!infoOf(t).archived;
  const laterN = base.filter((t) => !isArch(t) && isLater(t)).length;
  const archN = base.filter(isArch).length;
  const shown = base.filter((t) => (showArch ? isArch(t) : !isArch(t) && (showLater || !isLater(t))));
  const col = (s: BoardStatus) => shown.filter((t) => boardStatus(store, t, people) === s);
  // v0.203.9: opened from Discussions, the bell or an email, step by step so the way there is clear:
  // the board shows first, then the task's row (or card) flashes, then its window opens, and its
  // comments open and flash the comment (Comments does that last part).
  const opening = useRef('');
  useEffect(() => {
    const check = () => {
      const th = sessionStorage.getItem('srtp:openThread');
      if (!th?.startsWith('task:') || opening.current === th) return;
      const t = tasks.find((x) => x.id === th.slice(5));
      if (!t) return;
      opening.current = th;
      // Make sure the task is showing, whatever the filters were.
      const i = infoOf(t);
      setMine(false); setLabelF('');
      if (stage !== 'all' && t.stage !== stage) setStage('all');
      if (i.archived) setShowArch(true);
      else { if (i.start && i.start > today()) setShowLater(true); if (complete(store, t, people)) setShowDone(true); }
      setTimeout(() => {
        const el = document.querySelector<HTMLElement>(`[data-task="${CSS.escape(t.id)}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.classList.add('tb-flash');
        setTimeout(() => {
          el?.classList.remove('tb-flash');
          setOpen(t);
          setTimeout(() => { window.dispatchEvent(new Event('srtp:openThread')); opening.current = ''; }, 450);
        }, 1400);
      }, 700);
    };
    check();
    window.addEventListener('srtp:openThread', check);
    return () => window.removeEventListener('srtp:openThread', check);
  }, [tasks.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const leader = useIsLeader();
  const allSteps = useTripSteps();
  const steps = stepMatch && !labelF && !showArch && (stage === 'all' || stage === 'pre') ? stepCards(allSteps, stepMatch).filter((x) => !mine || x.who === 'Everyone' || (x.who === 'Trip leader' && leader)) : [];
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

  // List view rows (v0.203.5): sortable by any column; done ones always last.
  const [sort, setSort] = useState<{ k: SortKey; up: boolean }>({ k: 'status', up: true });
  const stageName = (x: Stage) => (x === 'pre' ? 'Pre-trip' : x === 'river' ? 'On the river' : 'Post-trip');
  const rank = (x: BoardStatus) => COLUMNS.findIndex((c) => c.id === x);
  type Row = { key: string; title: string; labels?: string[]; start?: string; auto: boolean; who: string; whoEl: React.ReactNode; due: string; stage: Stage; stageLabel: string; status: BoardStatus; statusEl: React.ReactNode; open: () => void };
  const rows: Row[] = [
    ...steps.map((x): Row => ({ key: x.key, title: x.title, auto: true, who: x.who, due: '', stage: 'pre', stageLabel: 'Pre-trip', status: x.status, open: () => setOpenStep(x),
      whoEl: <span className="tb-cwho">{x.detail && /^\d+ of \d+/.test(x.detail) ? x.detail.split(' answered')[0] + ' answered' : x.who || 'Trip leader'}</span>,
      statusEl: <span className="tb-fixed">{COLUMNS[rank(x.status)].label}</span> })),
    ...shown.map((t): Row => {
      const st = boardStatus(store, t, people);
      const who = t.who === 'group' ? 'The group' : assignees(t, people).map((id) => nameOf(id)).join(', ');
      const inf = infoOf(t);
      return { key: t.id, title: t.text, labels: labelsOf(t, inf), start: inf.start, auto: !!t.auto, who, due: inf.due || '', stage: t.stage, stageLabel: stageName(t.stage), status: st, open: () => setOpen(t),
        whoEl: <Faces t={t} max={9} size={22} />, statusEl: <StatusSelect t={t} value={st} onMove={move} /> };
    }),
  ].sort((a, b) => {
    const dn = Number(a.status === 'done') - Number(b.status === 'done');
    if (dn) return dn;
    const v = sort.k === 'title' ? a.title.localeCompare(b.title) : sort.k === 'who' ? a.who.localeCompare(b.who)
      : sort.k === 'due' ? (a.due || '9999').localeCompare(b.due || '9999') : sort.k === 'stage' ? STAGES.findIndex((x) => x.id === a.stage) - STAGES.findIndex((x) => x.id === b.stage)
      : rank(a.status) - rank(b.status);
    return sort.up ? v : -v;
  });

  // v0.203.6: tasks with a due date keep a copy of their wording, people and done state with their details,
  // so the server can email the people on it the day before (Code.gs, sendReminders).
  const dueSig = tasks.map((t) => { const i = infoOf(t); return i.due ? `${t.id}:${t.text}:${JSON.stringify(t.who === 'group' ? 'group' : assignees(t, people).filter((id) => !isDone(store, t, id)))}:${complete(store, t, people)}` : ''; }).join('|');
  useEffect(() => {
    for (const t of tasks) {
      const i = infoOf(t);
      if (!i.due) continue;
      const who: string[] | 'group' = t.who === 'group' ? 'group' : assignees(t, people).filter((id) => !isDone(store, t, id));
      const done = complete(store, t, people);
      if (i.text !== t.text || i.done !== done || JSON.stringify(i.who) !== JSON.stringify(who)) store.put('taskInfo', t.id, { ...i, text: t.text, who, done });
    }
  }, [dueSig]); // eslint-disable-line react-hooks/exhaustive-deps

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
          {(['list', 'cards'] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v === 'cards' ? 'Cards' : 'List'}</button>)}
        </div>
        <div className="tb-seg" role="radiogroup" aria-label="Whose tasks">
          <button type="button" role="radio" aria-checked={!mine} className={!mine ? 'on' : ''} onClick={() => setMine(false)}>Show all</button>
          <button type="button" role="radio" aria-checked={mine} className={mine ? 'on' : ''} onClick={() => setMine(true)} disabled={!me}>Only mine</button>
        </div>
        <select className="tb-sel" value={stage} onChange={(e) => setStage(e.target.value as Stage | 'all')} aria-label="Stage">
          <option value="all">All stages</option>
          {STAGES.map((s) => <option key={s.id} value={s.id}>{s.id === 'pre' ? 'Pre-trip' : s.id === 'river' ? 'On the river' : 'Post-trip'}</option>)}
        </select>
        <select className="tb-sel" value={labelF} onChange={(e) => setLabelF(e.target.value)} aria-label="Label">
          <option value="">All labels</option>
          {labels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        {(laterN > 0 || showLater) && !showArch && <button type="button" className={'text-btn small' + (showLater ? ' on' : '')} aria-pressed={showLater} onClick={() => setShowLater(!showLater)}>{showLater ? 'Hide starting later' : `Starting later (${laterN})`}</button>}
        {(archN > 0 || showArch) && <button type="button" className="text-btn small" aria-pressed={showArch} onClick={() => setShowArch(!showArch)}>{showArch ? 'Back to the board' : `Archived (${archN})`}</button>}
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
                {c.id !== 'done' && !showArch && <button type="button" className="text-btn small tb-coladd" onClick={() => setAddTo(c.id)}>+ Add a task</button>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="tb-scroll">
          <table className="tb-list">
            <thead><tr>
              {([['title', 'Task'], ['who', 'Who'], ['due', 'Due'], ['stage', 'Stage'], ['status', 'Status']] as [SortKey, string][]).map(([k, label]) => (
                <th key={k} aria-sort={sort.k === k ? (sort.up ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" className={'tb-sort' + (sort.k === k ? ' on' : '')} onClick={() => setSort({ k, up: sort.k === k ? !sort.up : true })}>
                    {label}<span className="tb-arrow" aria-hidden="true">{sort.k === k ? (sort.up ? '▲' : '▼') : ''}</span>
                  </button>
                </th>
              ))}
            </tr></thead>
            <tbody>
              {rows.filter((r) => showDone || showArch || r.status !== 'done').map((r) => (
                <tr key={r.key} data-task={r.key} className={r.status === 'done' ? 'done' : ''}>
                  <td><button type="button" className="linkish tb-ltitle" onClick={r.open}>{r.title}</button>{r.auto && <span className="tb-auto">Automatic</span>}{r.labels?.map((id) => { const l = labels.find((x) => x.id === id); return l ? <LabelPill key={id} l={l} /> : null; })}</td>
                  <td className="tb-lwho">{r.whoEl}</td>
                  <td className={'tb-ldue' + (r.due && r.status !== 'done' && r.due < today() ? ' late' : '')}>{r.due ? fmtDue(r.due) : ''}{r.start && r.start > today() && <span className="tb-start">starts {fmtDue(r.start)}</span>}</td>
                  <td>{r.stageLabel}</td>
                  <td>{r.statusEl}</td>
                </tr>
              ))}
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
      <AddTaskDialog open={!!addTo} onClose={() => setAddTo(null)} stage={stage === 'all' ? nowStage : stage} chooseStage
        title={addTo ? `Add a task to ${COLUMNS.find((c) => c.id === addTo)!.label}` : 'Add a task'}
        onAdded={(id) => { if (addTo && addTo !== 'waiting' && addTo !== 'done') store.put('taskState', id, { status: addTo, by: me, at: new Date().toISOString() }); }} />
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
  const info = store.get<TaskInfo>('taskInfo', t.id);
  const labels = useLabels();
  const { count, unread } = useThreadCount('task:' + t.id);
  const [dragging, setDragging] = useState(false);
  return (
    // A div, not a button: Firefox won't drag buttons. Enter or Space opens it from the keyboard.
    <div role="button" tabIndex={0} data-task={t.id} className={'tb-card' + (dragging ? ' dragging' : '')} draggable onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      onDragStart={(e) => { e.dataTransfer.setData('text/task', t.id); e.dataTransfer.effectAllowed = 'move'; setDragging(true); }} onDragEnd={() => setDragging(false)}>
      {labelsOf(t, info).length > 0 && <span className="tb-labels">{labelsOf(t, info).map((id) => { const l = labels.find((x) => x.id === id); return l ? <LabelPill key={id} l={l} /> : null; })}</span>}
      <span className="tb-ct">{t.text}</span>
      {t.detail && <span className="tb-cd">{t.detail}</span>}
      <span className="tb-cf">
        <Faces t={t} />
        {info?.start && info.start > today() && <span className="tb-badge" title="Start date">Starts {fmtDue(info.start)}</span>}
        {info?.due && <span className={'tb-badge' + (info.due < today() && !complete(store, t, people) ? ' late' : '')} title="Due date">{fmtDue(info.due)}</span>}
        {!!info?.checklist?.length && <span className={'tb-badge' + (info.checklist.every((x) => x.done) ? ' ok' : '')} title="Checklist">☑&#xFE0E; {info.checklist.filter((x) => x.done).length}/{info.checklist.length}</span>}
        {!!info?.files?.length && <span className="tb-badge" title="Files and pictures">📎&#xFE0E; {info.files.length}</span>}
        {!!info?.notes && <span className="tb-badge" title="Has notes">≡</span>}
        {t.auto && <span className="tb-auto" title="Made by the planner from the trip">Automatic</span>}
        {count > 0 && <span className={'tb-cc' + (unread ? ' unread' : '')} aria-label={`${count} comment${count === 1 ? '' : 's'}`}><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" /></svg>{count}</span>}
      </span>
    </div>
  );
}

/** Extra details on any task (v0.203.5), kept in 'taskInfo' records by task id. */
export type TaskInfo = { notes?: string; due?: string; files?: { url: string; name: string; type: string }[]; checklist?: { id: string; text: string; done?: boolean }[];
  /** v0.203.6: labels (ids), a start date, archived, and what the server needs for the due-date email. */
  labels?: string[]; start?: string; archived?: boolean;
  text?: string; who?: string[] | 'group'; done?: boolean; dueSent?: string };

/** Labels (v0.203.6): six standard ones, plus any the trip adds ('taskLabel' records). Colours from the SRO category palette. */
export type Label = { id: string; name: string; fg: string; bg: string; line: string };
const PALETTE = [
  ['#c4116e', '#fde8f3', '#f7c3de'], ['#1d4ed8', '#e8efff', '#bfd0fb'], ['#047857', '#e3f6ee', '#b4e4cf'], ['#b45309', '#fff3e0', '#f6d5a8'],
  ['#0f766e', '#e0f5f2', '#a7ddd5'], ['#6d28d9', '#f1eafe', '#d4c2fb'], ['#0369a1', '#e3f2fb', '#b5dcf2'], ['#be123c', '#fde8ec', '#f6c2cc'],
  ['#4d7c0f', '#eef6e0', '#cfe3ad'], ['#a21caf', '#fbe9fd', '#efc3f4'], ['#c2410c', '#fff0e6', '#f8cfb3'], ['#475569', '#eef1f5', '#cfd6df'],
];
const BASE_LABELS = ['Food', 'Gear', 'Permits', 'Travel', 'Safety', 'Boats', 'Repairs'];
/** A task's labels: its own, plus Repairs on every boat-repair job (v0.203.8). */
export const labelsOf = (t: GroupTask, info?: TaskInfo) => [...new Set([...(info?.labels || []), ...(t.id.startsWith('auto:repair:') ? ['repairs'] : [])])];
export function useLabels(): Label[] {
  const { store } = useTripCtx();
  const own = store.list<{ id: string; name: string }>('taskLabel');
  return [...BASE_LABELS.map((n) => ({ id: n.toLowerCase(), name: n })), ...own].map((l, i) => {
    const [fg, bg, line] = PALETTE[i % PALETTE.length];
    return { id: l.id, name: l.name, fg, bg, line };
  });
}
export function LabelPill({ l }: { l: Label }) {
  return <span className="tb-label" style={{ color: l.fg, background: l.bg, borderColor: l.line }}>{l.name}</span>;
}
const today = () => new Date().toISOString().slice(0, 10);
const fmtDue = (d: string) => new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** How my tick works on a task: the group's one tick, my own part, or (someone else's task) just shown. */
function tickFor(store: ReturnType<typeof useTripCtx>['store'], t: GroupTask, me: string, people: { id: string }[]) {
  if (t.who === 'group') return { checked: isDone(store, t), can: !t.locked, set: (v: boolean) => setDone(store, t, undefined, v) };
  const mine = assignees(t, people).includes(me);
  if (mine && !t.locked) return { checked: isDone(store, t, me), can: true, set: (v: boolean) => setDone(store, t, me, v) };
  return { checked: complete(store, t, people), can: false, set: () => { /* not mine to tick */ } };
}

/** Profile pictures of the people on a task, each with a tick once their part is done. Hover shows every name. */
export function Faces({ t, max = 6, size = 22, onToggle }: { t: GroupTask; max?: number; size?: number; onToggle?: (id: string) => void }) {
  const { store, people, nameOf } = useTripCtx();
  const who = assignees(t, people);
  if (t.who === 'group') return <span className="tb-cwho">The group</span>;
  if (!who.length) return <span className="tb-cwho">Nobody yet</span>;
  const names = who.map((id) => `${nameOf(id)}${isDone(store, t, id) ? ' ✓' : ''}`).join('\n');
  return (
    <span className="tb-faces" title={names} aria-label={names.replace(/\n/g, ', ')}>
      {who.slice(0, max).map((id) => {
        const p = people.find((x) => x.id === id) as { name: string; photo?: string } | undefined;
        const d = isDone(store, t, id);
        const face = <Avatar name={p?.name} photo={p?.photo} size={size} />;
        return onToggle && !t.locked
          ? <button key={id} type="button" className={'tb-face' + (d ? ' done' : '')} aria-pressed={d} aria-label={`${nameOf(id)}: ${d ? 'done. Tap to untick' : 'not done yet. Tap to tick'}`} onClick={() => onToggle(id)}>{face}</button>
          : <span key={id} className={'tb-face' + (d ? ' done' : '')}>{face}</span>;
      })}
      {who.length > max && <span className="tb-more">+{who.length - max}</span>}
    </span>
  );
}

/** A task opened from the board: tick and title, status, people, due date, notes, a checklist, files, then comments. */
function TaskDetail({ t, onClose, onMove }: { t: GroupTask; onClose: () => void; onMove: (t: GroupTask, to: BoardStatus) => void }) {
  const { store, people, tripId, me } = useTripCtx();
  const st = boardStatus(store, t, people);
  const info = store.get<TaskInfo>('taskInfo', t.id) || {};
  const put = (x: Partial<TaskInfo>) => store.put('taskInfo', t.id, { ...(store.get<TaskInfo>('taskInfo', t.id) || {}), ...x });
  const tick = tickFor(store, t, me, people);
  const [notes, setNotes] = useState(info.notes || '');
  const [sub, setSub] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [zoom, setZoom] = useState<number | null>(null);
  // v0.203.10: the title is edited in place, and who does it opens below ("Set responsibility").
  const [titleEdit, setTitleEdit] = useState(false);
  const [draftTitle, setDraftTitle] = useState(t.text);
  const [resp, setResp] = useState(false);
  const ed = useTaskSave(t);
  // v0.203.11: Save at the bottom. Everything already saves as it changes; this catches anything still
  // being typed (the notes, a new name) and closes the window.
  const saveAll = () => {
    if (notes !== (info.notes || '')) put({ notes: notes.trim() ? notes : undefined });
    if (titleEdit && draftTitle.trim() && draftTitle.trim() !== t.text) ed.save(draftTitle.trim(), t.who);
    onClose();
  };
  const saveTitle = () => {
    const x = draftTitle.trim();
    setTitleEdit(false);
    if (!x || x === t.text) { setDraftTitle(t.text); return; }
    if (ed.save(x, t.who) === 'moved') onClose();
  };
  const fileIn = useRef<HTMLInputElement>(null);
  const editable = !t.auto;
  const labels = useLabels();
  const [newLab, setNewLab] = useState<string | null>(null);
  const addLabel = () => {
    const name = (newLab || '').trim(); if (!name) return;
    const have = labels.find((l) => l.name.toLowerCase() === name.toLowerCase());
    const id = have?.id || store.add('taskLabel', { name });
    put({ labels: [...new Set([...(info.labels || []), id])] });
    setNewLab(null);
  };
  const list = info.checklist || [];
  const files = info.files || [];
  const pics = files.filter((f) => f.type.startsWith('image/'));
  const addFiles = async (picked: File[]) => {
    if (!picked.length) return;
    setErr(''); setBusy(true);
    try {
      const imgs = await cropImages(picked.filter((f) => f.type.startsWith('image/')));
      const out = [...files];
      for (const f of [...imgs, ...picked.filter((f) => !f.type.startsWith('image/'))]) out.push(await uploadFile(tripId, f, 'tasks'));
      put({ files: out });
    } catch (e) { setErr((e as Error).message || 'That file could not be added.'); }
    finally { setBusy(false); }
  };
  const addSub = () => { const x = sub.trim(); if (!x) return; put({ checklist: [...list, { id: uid(), text: x }] }); setSub(''); };
  const title = (
    <span className="tbd-title">
      {tick.can
        ? <input type="checkbox" className="tbd-tick" checked={tick.checked} aria-label={`Done: ${t.text}`} onChange={(e) => (t.who !== 'group' || !t.locked) && tick.set(e.target.checked)} />
        : <span className={'t2-ring tbd-ring' + (tick.checked ? ' done' : '')} aria-hidden="true">{tick.checked ? '✓' : ''}</span>}
      {titleEdit
        ? <input className="tbd-titlein" autoFocus value={draftTitle} aria-label="Task name" onChange={(e) => setDraftTitle(e.target.value)} onBlur={saveTitle}
            onKeyDown={(e) => { if (e.key === 'Enter') saveTitle(); if (e.key === 'Escape') { e.stopPropagation(); setDraftTitle(t.text); setTitleEdit(false); } }} />
        : editable
          ? <><button type="button" className="tbd-titletext" onClick={() => { setDraftTitle(t.text); setTitleEdit(true); }}>{t.text}</button>
              <button type="button" className="icon-btn sm tbd-pen" aria-label="Rename the task" title="Rename" onClick={() => { setDraftTitle(t.text); setTitleEdit(true); }}><EditIcon /></button></>
          : <span>{t.text}</span>}
    </span>
  );
  return (
    <Dialog open onClose={onClose} title={title} wide closeX
      footer={<><span className="muted small tbd-autosave">Changes save as you go.</span><span className="spacer" /><button type="button" className="filled" onClick={saveAll}>Save</button></>}>
      <div className="tbd">
        <div className="tbd-meta">
          <label className="field tbd-status"><span className="field-label">Status</span><StatusSelect t={t} value={st} onMove={onMove} /></label>
          <label className="field tbd-due"><span className="field-label">Start date</span><input type="date" value={info.start || ''} max={info.due || undefined} onChange={(e) => put({ start: e.target.value || undefined })} /></label>
          <label className="field tbd-due"><span className="field-label">Due date</span><input type="date" value={info.due || ''} min={info.start || undefined} onChange={(e) => put({ due: e.target.value || undefined, dueSent: undefined })} /></label>
          <div className="tbd-who"><span className="field-label">Who</span><Faces t={t} size={30} max={12} onToggle={(id) => setDone(store, t, id, !isDone(store, t, id))} /></div>
          <span className="tbd-acts">
            {info.archived
              ? <button type="button" className="text-btn small" onClick={() => put({ archived: undefined })}>Restore to the board</button>
              : st === 'done' && <button type="button" className="text-btn small" onClick={() => { put({ archived: true }); onClose(); }}>Archive</button>}
          </span>
        </div>
        {editable && (
          <div className="tbd-acc">
            <button type="button" className="text-btn small tbd-acc-btn" aria-expanded={resp} onClick={() => setResp(!resp)}>Set responsibility <span className="tbd-caret" aria-hidden="true">▾</span></button>
            {resp && <ResponsibilityPanel key={t.id + JSON.stringify(t.who)} t={t} onDone={() => setResp(false)} onGone={onClose} />}
          </div>
        )}
        {t.detail && <p className="tbd-detail">{t.detail}</p>}
        {(info.due || info.start) && <p className="muted small tbd-hint">{info.start && info.start > today() ? 'It stays in "Starting later" until its start date. ' : ''}{info.due ? 'The people still on it get an email the day before it\'s due.' : ''}</p>}
        <div className="tbd-labels">
          <span className="field-label">Labels</span>
          <div className="tbd-labelrow">
            {labels.map((l) => {
              const on = labelsOf(t, info).includes(l.id);
              if (l.id === 'repairs' && t.id.startsWith('auto:repair:')) return <span key={l.id} className="tb-label tbd-lab on" style={{ color: l.fg, background: l.bg, borderColor: l.fg }} title="Every boat repair gets this label">✓ {l.name}</span>;
              return <button key={l.id} type="button" aria-pressed={on} className={'tb-label tbd-lab' + (on ? ' on' : '')} style={on ? { color: l.fg, background: l.bg, borderColor: l.fg } : undefined}
                onClick={() => put({ labels: on ? (info.labels || []).filter((x) => x !== l.id) : [...(info.labels || []), l.id] })}>{on ? '✓ ' : ''}{l.name}</button>;
            })}
            {newLab === null
              ? <button type="button" className="text-btn small" onClick={() => setNewLab('')}>+ New label</button>
              : <span className="tbd-newlab"><input autoFocus value={newLab} maxLength={24} placeholder="Label name" aria-label="New label name" onChange={(e) => setNewLab(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addLabel(); if (e.key === 'Escape') setNewLab(null); }} /><button type="button" className="outlined small" disabled={!newLab.trim()} onClick={addLabel}>Add</button></span>}
          </div>
        </div>
        {t.auto && (
          <p className="tb-autonote">
            <strong>Automatic.</strong> The planner made this task from {autoSource(t)}, so its wording and who does it follow the trip and can't be changed here.
            {t.locked && <> {lockedWhy(t)}</>}
            {t.link && <> <button type="button" className="linkish" onClick={() => { onClose(); goTo(`trip/${tripId}/${t.link!.path}`, t.link!.anchor); }}>{t.link.label} ›</button></>}
          </p>
        )}

        <section className="tbd-sec">
          <h3>Notes</h3>
          <textarea className="tbd-notes" rows={3} value={notes} placeholder="Anything that helps: what to bring, who to call, links…" onChange={(e) => setNotes(e.target.value)} onBlur={() => { if (notes !== (info.notes || '')) put({ notes: notes.trim() ? notes : undefined }); }} />
        </section>

        <section className="tbd-sec">
          <h3>Checklist {list.length > 0 && <span className="tbd-count">{list.filter((x) => x.done).length} of {list.length}</span>}</h3>
          {list.length > 0 && (
            <>
              <div className="tbd-bar" aria-hidden="true"><span style={{ width: `${(100 * list.filter((x) => x.done).length) / list.length}%` }} /></div>
              <ul className="tbd-check">
                {list.map((x) => (
                  <li key={x.id} className={x.done ? 'done' : ''}>
                    <label className="check"><input type="checkbox" checked={!!x.done} onChange={(e) => put({ checklist: list.map((y) => (y.id === x.id ? { ...y, done: e.target.checked } : y)) })} /> <span>{x.text}</span></label>
                    <button type="button" className="icon-btn sm" aria-label={`Remove: ${x.text}`} title="Remove" onClick={() => put({ checklist: list.filter((y) => y.id !== x.id) })}>✕</button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="tbd-addsub">
            <input value={sub} placeholder="Add an item" aria-label="Add a checklist item" onChange={(e) => setSub(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addSub(); }} />
            <button type="button" className="outlined small" disabled={!sub.trim()} onClick={addSub}>Add</button>
          </div>
        </section>

        <section className="tbd-sec">
          <h3>Files and pictures</h3>
          {pics.length > 0 && (
            <div className="tbd-pics">
              {pics.map((f, i) => (
                <span key={f.url} className="tbd-pic">
                  <button type="button" onClick={() => setZoom(i)} aria-label={`Open ${f.name}`}><img src={imgUrl(f.url)} alt={f.name} /></button>
                  <button type="button" className="icon-btn sm tbd-x" aria-label={`Remove ${f.name}`} onClick={() => put({ files: files.filter((y) => y.url !== f.url) })}>✕</button>
                </span>
              ))}
            </div>
          )}
          {files.filter((f) => !f.type.startsWith('image/')).map((f) => (
            <p key={f.url} className="tbd-file"><a href={safeUrl(f.url)} target="_blank" rel="noopener">📄&#xFE0E; {f.name}</a><button type="button" className="icon-btn sm" aria-label={`Remove ${f.name}`} onClick={() => put({ files: files.filter((y) => y.url !== f.url) })}>✕</button></p>
          ))}
          <div className="tbd-addsub">
            <button type="button" className="outlined small" disabled={busy} onClick={() => fileIn.current?.click()}>{busy ? 'Adding…' : 'Add a file or picture'}</button>
            <DriveButton multiple pdf onFiles={addFiles} className="text-btn small" />
            <input ref={fileIn} type="file" multiple hidden accept="image/*,application/pdf" onChange={(e) => { addFiles(Array.from(e.target.files || [])); e.target.value = ''; }} />
          </div>
          {err && <p className="warn small">{err}</p>}
        </section>

        <section className="tbd-sec tbd-comments">
          <h3>Comments</h3>
          <Comments thread={'task:' + t.id} label={`Task: ${t.text}`} inline />
        </section>
      </div>
      {zoom != null && <PhotoZoom images={pics.map((f) => imgUrl(f.url) || f.url)} start={zoom} onClose={() => setZoom(null)} />}
    </Dialog>
  );
}
