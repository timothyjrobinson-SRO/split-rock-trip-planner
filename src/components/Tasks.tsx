import { useEffect, useState } from 'react';
import { Comments, useThreadCount } from './Comments';
import { useTripCtx } from '../lib/trip';
import { STAGES, assignees, complete, isDone, setDone, tripTasks, visibleTo, waitingOn, type GroupTask, type Stage } from '../lib/tasks';
import { go, goTo } from '../lib/useHash';
import { uid } from '../lib/store';
import { Dialog } from './m3';
import { Avatar } from './Avatar';
import { useIsLeader } from '../pages/Dashboard';
import { BAKED_TASKS } from '../data/template';
import { addDefault, bakedKey, isOwner, setDefault, useDefaults } from '../lib/defaults';
import { DefaultsTick, useBakedDelete } from './DefaultScope';

export function useTasks() {
  const ctx = useTripCtx();
  const { store, people, nameOf, me } = ctx;
  useDefaults(); // the post-trip defaults can change (v0.104)
  const tasks = tripTasks(store, people, nameOf).filter((t) => visibleTo(t, me));
  return { ...ctx, tasks };
}

const EditPencil = () => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>;

/**
 * One task (v0.62): a tick (or a count for everyone's tasks), the task and its note, and who still has to do it
 * as name tags. Tasks people added have a pencil to change the wording or who does it.
 */
export function TaskRow({ t }: { t: GroupTask }) {
  const { store, people, nameOf, me, tripId } = useTripCtx();
  const [edit, setEdit] = useState(false);
  const thread = 'task:' + t.id;
  const { count, unread } = useThreadCount(thread);
  const [talk, setTalk] = useState(false);
  // Opened from the bell: expand this task's thread.
  useEffect(() => {
    const check = () => { if (sessionStorage.getItem('srtp:openThread') === thread) setTalk(true); };
    check();
    window.addEventListener('srtp:openThread', check);
    return () => window.removeEventListener('srtp:openThread', check);
  }, [thread]);
  const who = assignees(t, people);
  const done = complete(store, t, people);
  const mine = who.includes(me);
  const leader = useIsLeader();
  const preset = t.id.startsWith('post:');
  const editable = !t.auto && (!preset || leader || isOwner());
  const many = who.length > 1;
  const doneCount = who.filter((id) => isDone(store, t, id)).length;
  const whoLabel = t.who === 'all' ? 'Everyone' : t.who === 'group' ? 'The group' : Array.isArray(t.who) ? t.who.map((x) => nameOf(x).split(' ')[0]).join(', ') : '';
  const tick = t.who === 'group'
    ? <input type="checkbox" aria-label={t.text} checked={isDone(store, t)} onChange={(e) => setDone(store, t, undefined, e.target.checked)} />
    : mine && !t.locked
      ? <input type="checkbox" aria-label={`${t.text} (my part)`} checked={isDone(store, t, me)} onChange={(e) => setDone(store, t, me, e.target.checked)} />
      : <span className={'t2-ring' + (done ? ' done' : '')} aria-hidden="true">{done ? '✓' : ''}</span>;
  return (
    <li className={'t2' + (done ? ' done' : '')}>
      <div className="t2-tick">{tick}</div>
      <div className="t2-main">
        <div className="t2-title">{t.text}</div>
        {t.detail && <div className="t2-detail">{t.detail}</div>}
        {t.link && <button type="button" className="linkish small t2-link" onClick={() => goTo(`trip/${tripId}/${t.link!.path}`, t.link!.anchor)}>{t.link.label} ›</button>}
        {many && (
          <ul className="gdec-people t2-people">
            {who.map((id) => {
              const d = isDone(store, t, id);
              const p = people.find((x) => x.id === id) as { name: string; photo?: string } | undefined;
              return (
                <li key={id} className={'gdec-p ' + (d ? 'done' : 'none')}>
                  <button type="button" title={t.locked ? (d ? 'Done' : 'Not done yet') : d ? 'Done. Tap to untick' : 'Not done yet. Tap to tick'} aria-pressed={d} disabled={t.locked} onClick={() => setDone(store, t, id, !d)}>
                    <Avatar name={p?.name} photo={p?.photo} size={22} />
                    <span className="gdec-name">{nameOf(id).split(' ')[0]}</span>
                    <span className="gdec-mark" aria-hidden="true">{d ? '✓' : ''}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="t2-side">
        {many ? <span className="t2-count">{doneCount} of {who.length}</span> : whoLabel && <span className="t2-who">{whoLabel}</span>}
        <button type="button" className={'t2-talk' + (talk ? ' on' : '') + (unread ? ' unread' : '')} aria-expanded={talk} onClick={() => setTalk(!talk)}
          aria-label={`${talk ? 'Hide' : 'Show'} comments on ${t.text}${count ? `: ${count} comment${count === 1 ? '' : 's'}${unread ? `, ${unread} new` : ''}` : ''}`} title={count ? `${count} comment${count === 1 ? '' : 's'}${unread ? `, ${unread} new` : ''}` : 'Comment'}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" /></svg>
          {count > 0 && <span className="t2-talk-n">{count}</span>}
        </button>
        {editable && <button type="button" className="icon-btn sm" aria-label={`Edit: ${t.text}`} title="Edit" onClick={() => setEdit(true)}><EditPencil /></button>}
      </div>
      {talk && <div className="t2-thread"><Comments thread={thread} label={`Task: ${t.text}`} inline /></div>}
      {edit && <TaskEdit t={t} onClose={() => setEdit(false)} />}
    </li>
  );
}

/**
 * Who does a task (v0.203.2): everyone (each ticks their own), the group (one tick), or any number of
 * named people (each ticks their own part).
 */
type Who = 'all' | 'group' | string[];
const whoFields = (w: Who) => ({ everyone: w === 'all', assignee: Array.isArray(w) && w.length === 1 ? w[0] : '', assignees: Array.isArray(w) ? w : [] });
function WhoPicker({ value, onChange }: { value: Who; onChange: (w: Who) => void }) {
  const { people } = useTripCtx();
  const picked = Array.isArray(value) ? value : [];
  const mode = Array.isArray(value) ? 'some' : value;
  return (
    <fieldset className="whopick">
      <legend className="field-label">Who does it</legend>
      <label className="check"><input type="radio" name="whomode" checked={mode === 'all'} onChange={() => onChange('all')} /> Everyone (each person ticks it)</label>
      <label className="check"><input type="radio" name="whomode" checked={mode === 'group'} onChange={() => onChange('group')} /> The group (one tick)</label>
      <label className="check"><input type="radio" name="whomode" checked={mode === 'some'} onChange={() => onChange(picked)} /> Some people (each ticks their own part)</label>
      {mode === 'some' && (
        <div className="whopick-people">
          {people.map((p) => (
            <label key={p.id} className="check"><input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))} /> {p.name}</label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

/**
 * Saving and deleting a task (shared by the edit window and the to-do board's task window, v0.203.10).
 * A standard post-trip task becomes an ordinary task when changed (so it gets a new id: `moved` is true);
 * deleting it hides it. "Defaults too" changes the wording every new trip starts with.
 */
export function useTaskSave(t: GroupTask) {
  const { store } = useTripCtx();
  const preset = t.id.startsWith('post:');
  const dKey = preset ? t.id.slice(5).toLowerCase() : t.stage === 'pre' ? bakedKey('task', BAKED_TASKS, t.text) : null;
  const dList = preset ? 'post' as const : 'task' as const;
  const baked = useBakedDelete();
  const hideKey = t.id.slice(5);
  /** Returns false if there's nothing to save, 'moved' if the task now has a new id. */
  const save = (text: string, who: Who, both = false): false | 'moved' | 'saved' => {
    if (!text.trim() || (Array.isArray(who) && !who.length)) return false;
    const fields = { text: text.trim(), ...whoFields(who) };
    if (both && dKey) {
      setDefault(dList, dKey, { text: text.trim() });
      if (!preset) store.patch('task', t.id, fields);
      return 'saved';
    }
    if (preset) {
      store.put('task', uid(), { ...fields, done: isDone(store, t), order: t.order, stage: t.stage });
      store.put('postTaskHide', hideKey, { at: new Date().toISOString() });
      return 'moved';
    }
    store.patch('task', t.id, fields);
    return 'saved';
  };
  const delTrip = () => { if (preset) store.put('postTaskHide', hideKey, { at: new Date().toISOString() }); else store.remove('task', t.id); };
  const del = (after: () => void) => {
    if (dKey && isOwner()) { baked.request({ name: t.text, baked: true, trip: () => { delTrip(); after(); }, all: () => setDefault(dList, dKey, { removed: true }),
      note: preset ? '"Defaults too" takes it off every trip\'s post-trip list, unless a trip has its own copy.' : undefined }); return; }
    if (confirm(`Delete "${t.text}" from this trip's list?`)) { delTrip(); after(); }
  };
  return { save, del, dKey, bakedEl: baked.el };
}

export function TaskEdit({ t, onClose }: { t: GroupTask; onClose: () => void }) {
  const [text, setText] = useState(t.text);
  const [who, setWho] = useState<Who>(t.who);
  const [both, setBoth] = useState(false);
  const ed = useTaskSave(t);
  return (
    <Dialog open onClose={onClose} title="Edit task" footer={<>
      <button className="text-btn danger" onClick={() => ed.del(onClose)}>Delete task</button>
      <span className="spacer" />
      <button className="text-btn" onClick={onClose}>Cancel</button>
      <button className="filled" onClick={() => { if (ed.save(text, who, both)) onClose(); }}>Save</button>
    </>}>
      <label className="field"><span className="field-label">Task</span><input value={text} onChange={(e) => setText(e.target.value)} /></label>
      <WhoPicker value={who} onChange={setWho} />
      <DefaultsTick show={!!ed.dKey} checked={both} onChange={setBoth} />
      {ed.bakedEl}
    </Dialog>
  );
}

/** The "Set responsibility" part of the to-do board's task window (v0.203.10): who does it, defaults, delete. */
export function ResponsibilityPanel({ t, onDone, onGone }: { t: GroupTask; onDone: () => void; onGone: () => void }) {
  const [who, setWho] = useState<Who>(t.who);
  const [both, setBoth] = useState(false);
  const ed = useTaskSave(t);
  return (
    <div className="tbd-resp">
      <WhoPicker value={who} onChange={setWho} />
      <DefaultsTick show={!!ed.dKey} checked={both} onChange={setBoth} />
      <div className="tbd-resp-acts">
        <button type="button" className="text-btn danger" onClick={() => ed.del(onGone)}>Delete task</button>
        <span className="spacer" />
        <button type="button" className="text-btn" onClick={onDone}>Cancel</button>
        <button type="button" className="filled" disabled={Array.isArray(who) && !who.length} onClick={() => { const r = ed.save(t.text, who, both); if (r === 'moved') onGone(); else if (r) onDone(); }}>Save</button>
      </div>
      {ed.bakedEl}
    </div>
  );
}

/** A stage's checklist (Pre-trip To Do List, On the river, Post-trip), with an add box. */
export function StageChecklist({ stage, title, compact, top }: { stage: Stage; title?: string; compact?: boolean; top?: React.ReactNode }) {
  const { tasks, store, people } = useTasks();
  const list = tasks.filter((t) => t.stage === stage);
  const [adding, setAdding] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const S = STAGES.find((s) => s.id === stage)!;
  const left = list.filter((t) => !complete(store, t, people)).length;
  return (
    <section className="card checklist-card" id={'checklist-' + stage}>
      <div className="t2-head"><h2><span className="h-ic" aria-hidden="true">☑︎</span>{title || S.label}</h2><span className="t2-progress">{list.length - left} of {list.length} done</span></div>
      {/* v0.203.4: done tasks go to the bottom, hidden until "Show done". */}
      <ul className="t2-list">{top}{list.filter((t) => !complete(store, t, people)).map((t) => <TaskRow key={t.id} t={t} />)}{showDone && list.filter((t) => complete(store, t, people)).map((t) => <TaskRow key={t.id} t={t} />)}</ul>
      {list.length - left > 0 && <p className="tb-showdone"><button type="button" className="text-btn small" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide done' : `Show done (${list.length - left})`}</button></p>}
      {!compact && (
        <>
          {/* v0.101: what each tick shape means. */}
          <ul className="t2-legend" aria-label="What the ticks mean">
            <li><span className="lg-box" aria-hidden="true" />Yours to tick</li>
            <li><span className="lg-box on" aria-hidden="true">✓</span>Done</li>
            <li><span className="t2-ring lg-auto" aria-hidden="true" />Ticks itself when the answers are in</li>
            <li><span className="t2-ring" aria-hidden="true" />Someone else's task</li>
            <li><span className="t2-ring done" aria-hidden="true">✓</span>Done by someone else, or by itself</li>
            <li><span className="lg-pill" aria-hidden="true" />Name with a dashed outline: their part isn't done yet</li>
          </ul>
          <button type="button" className="tonal add-task" onClick={() => setAdding(true)}>+ Add a task</button>
          <AddTaskDialog open={adding} onClose={() => setAdding(false)} stage={stage} />
        </>
      )}
    </section>
  );
}

/** Add a task to the trip's lists (shared by the checklists and the board, v0.203). */
export function AddTaskDialog({ open, onClose, stage: stage0, chooseStage, onAdded, title = 'Add a task' }: { open: boolean; onClose: () => void; stage: Stage; chooseStage?: boolean; onAdded?: (id: string) => void; title?: string }) {
  const { tasks, store, people } = useTasks();
  const [text, setText] = useState('');
  const [who, setWho] = useState<Who>('all');
  const [both, setBoth] = useState(false);
  const [stage, setStage] = useState<Stage>(stage0);
  useEffect(() => { if (open) setStage(stage0); }, [open, stage0]);
  const add = () => {
    if (!text.trim() || (Array.isArray(who) && !who.length)) return;
    if (both && (stage === 'pre' || stage === 'post')) addDefault(stage === 'pre' ? 'task' : 'post', { text: text.trim() });
    if (both && stage === 'post') { setText(''); setBoth(false); return; }
    const id = store.add('task', { text: text.trim(), done: false, order: tasks.filter((t) => t.stage === stage).length + 1, stage, ...whoFields(who) });
    onAdded?.(id);
    setText('');
  };
  return (
    <Dialog open={open} onClose={onClose} title={title} actionLabel="Add" action={() => { add(); onClose(); }}>
      <label className="field"><span className="field-label">Task</span><input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { add(); onClose(); } }} /></label>
      <WhoPicker value={who} onChange={setWho} />
      {chooseStage && (
        <label className="field"><span className="field-label">When</span>
          <select value={stage} onChange={(e) => setStage(e.target.value as Stage)}>
            <option value="pre">Before the trip</option>
            <option value="river">On the river</option>
            <option value="post">After the trip</option>
          </select>
        </label>
      )}
      <DefaultsTick show={stage === 'pre' || stage === 'post'} checked={both} onChange={setBoth} adding />
    </Dialog>
  );
}

/** A paddler's own task (v0.78): only they see it in the app. Kept with the trip's records as 'myTask'. */
type MyTask = { id: string; owner: string; text: string; done?: boolean; by?: string; order?: number };

/** My Deckplate: the checklist items still on my list, plus my own private tasks (v0.78). */
export function MyToDo() {
  const { tasks, store, me, tripId, people } = useTasks();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [by, setBy] = useState('');
  const [editing, setEditing] = useState<MyTask | null>(null);
  const [showDone, setShowDone] = useState(false);
  if (!me) return null;
  const mine = tasks.filter((t) => assignees(t, people).includes(me) && !isDone(store, t, me));
  const own = store.list<MyTask>('myTask').filter((t) => t.owner === me);
  const openOwn = own.filter((t) => !t.done).sort((a, b) => (a.by || '9999').localeCompare(b.by || '9999') || (a.order ?? 0) - (b.order ?? 0));
  const doneOwn = own.filter((t) => t.done);
  const add = () => {
    if (!text.trim()) return;
    store.add('myTask', { owner: me, text: text.trim(), done: false, ...(by ? { by } : {}), order: own.length + 1 });
    setText(''); setBy(''); setAdding(false);
  };
  const fmt = (d: string) => new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <section className="card mytodo">
      <h3><span className="h-ic" aria-hidden="true">☑</span>My to do <span className="muted small">({mine.length + openOwn.length})</span></h3>
      {mine.length > 0 && (
        <ul className="tasks">
          {mine.map((t) => (
            <li key={t.id} className="taskrow">
              {t.locked
                ? <span className="check"><span className="t2-ring" aria-hidden="true" /> {t.text}</span>
                : <label className="check"><input type="checkbox" checked={false} onChange={() => setDone(store, t, me, true)} /> {t.text}</label>}
              {t.link
                ? <button type="button" className="linkish small" onClick={() => goTo(`trip/${tripId}/${t.link!.path}`, t.link!.anchor)}>{t.link.label} ›</button>
                : <span className="muted small"> From {STAGES.find((s) => s.id === t.stage)!.label}</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="mytodo-own">
        <h4 className="mytodo-h">Just for me <span className="muted small">· only you see these</span></h4>
        {openOwn.length > 0 ? (
          <ul className="tasks">
            {openOwn.map((t) => (
              <li key={t.id} className="taskrow mytask">
                <label className="check"><input type="checkbox" checked={false} onChange={() => store.patch('myTask', t.id, { done: true })} /> {t.text}</label>
                {t.by && <span className={'small ' + (t.by < new Date().toISOString().slice(0, 10) ? 'warn' : 'muted')}>by {fmt(t.by)}</span>}
                <button type="button" className="icon-btn sm" aria-label={`Edit: ${t.text}`} title="Edit" onClick={() => setEditing(t)}><EditPencil /></button>
              </li>
            ))}
          </ul>
        ) : !adding && <p className="muted small">Add your own reminders for this trip. Nobody else sees them.</p>}
        {doneOwn.length > 0 && (
          <>
            <button type="button" className="text-btn small" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} done ({doneOwn.length})</button>
            {showDone && (
              <ul className="tasks done">
                {doneOwn.map((t) => (
                  <li key={t.id} className="taskrow mytask done">
                    <label className="check"><input type="checkbox" checked onChange={() => store.patch('myTask', t.id, { done: false })} /> <s>{t.text}</s></label>
                    <button type="button" className="icon-btn sm" aria-label={`Delete: ${t.text}`} title="Delete" onClick={() => store.remove('myTask', t.id)}>✕</button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {adding ? (
          <div className="mytodo-add">
            <label className="field grow"><span className="field-label">Task</span>
              <input autoFocus value={text} maxLength={200} placeholder="e.g. Buy new thigh straps" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') { setAdding(false); setText(''); } }} />
            </label>
            <label className="field"><span className="field-label">By (optional)</span>
              <input type="date" value={by} onChange={(e) => setBy(e.target.value)} />
            </label>
            <div className="row">
              <button type="button" className="text-btn" onClick={() => { setAdding(false); setText(''); setBy(''); }}>Cancel</button>
              <button type="button" className="filled" disabled={!text.trim()} onClick={add}>Add</button>
            </div>
          </div>
        ) : <button type="button" className="tonal add-task" onClick={() => setAdding(true)}>+ Add a task for me</button>}
      </div>
      <button className="linkish small" onClick={() => go(`trip/${tripId}/todo`)}>All trip checklists</button>
      {editing && <MyTaskEdit t={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function MyTaskEdit({ t, onClose }: { t: MyTask; onClose: () => void }) {
  const { store } = useTripCtx();
  const [text, setText] = useState(t.text);
  const [by, setBy] = useState(t.by || '');
  const save = () => { if (!text.trim()) return; store.patch('myTask', t.id, { text: text.trim(), by: by || undefined }); onClose(); };
  return (
    <Dialog open onClose={onClose} title="Edit my task" footer={<>
      <button className="text-btn danger" onClick={() => { store.remove('myTask', t.id); onClose(); }}>Delete task</button>
      <span className="spacer" />
      <button className="text-btn" onClick={onClose}>Cancel</button>
      <button className="filled" onClick={save}>Save</button>
    </>}>
      <label className="field"><span className="field-label">Task</span><input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} /></label>
      <label className="field"><span className="field-label">By (optional)</span><input type="date" value={by} onChange={(e) => setBy(e.target.value)} /></label>
    </Dialog>
  );
}
