import { useEffect, useState } from 'react';
import { Comments, useThreadCount } from './Comments';
import { useTripCtx } from '../lib/trip';
import { STAGES, assignees, complete, isDone, setDone, tripTasks, visibleTo, waitingOn, type GroupTask, type Stage } from '../lib/tasks';
import { go } from '../lib/useHash';
import { Dialog } from './m3';
import { Avatar } from './Avatar';

export function useTasks() {
  const ctx = useTripCtx();
  const { store, people, nameOf, me } = ctx;
  const tasks = tripTasks(store, people, nameOf).filter((t) => visibleTo(t, me));
  return { ...ctx, tasks };
}

const EditPencil = () => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>;

/**
 * One task (v0.62): a tick (or a count for everyone's tasks), the task and its note, and who still has to do it
 * as name tags. Tasks people added have a pencil to change the wording or who does it.
 */
function TaskRow({ t }: { t: GroupTask }) {
  const { store, people, nameOf, me } = useTripCtx();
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
  const editable = !t.auto && !t.id.startsWith('post:');
  const many = who.length > 1;
  const doneCount = who.filter((id) => isDone(store, t, id)).length;
  const whoLabel = t.who === 'all' ? 'Everyone' : t.who === 'group' ? 'The group' : Array.isArray(t.who) ? t.who.map((x) => nameOf(x).split(' ')[0]).join(', ') : '';
  const tick = t.who === 'group'
    ? <input type="checkbox" aria-label={t.text} checked={isDone(store, t)} onChange={(e) => setDone(store, t, undefined, e.target.checked)} />
    : mine
      ? <input type="checkbox" aria-label={`${t.text} (my part)`} checked={isDone(store, t, me)} onChange={(e) => setDone(store, t, me, e.target.checked)} />
      : <span className={'t2-ring' + (done ? ' done' : '')} aria-hidden="true">{done ? '✓' : ''}</span>;
  return (
    <li className={'t2' + (done ? ' done' : '')}>
      <div className="t2-tick">{tick}</div>
      <div className="t2-main">
        <div className="t2-title">{t.text}</div>
        {t.detail && <div className="t2-detail">{t.detail}</div>}
        {many && (
          <ul className="gdec-people t2-people">
            {who.map((id) => {
              const d = isDone(store, t, id);
              const p = people.find((x) => x.id === id) as { name: string; photo?: string } | undefined;
              return (
                <li key={id} className={'gdec-p ' + (d ? 'done' : 'none')}>
                  <button type="button" title={d ? 'Done. Tap to untick' : 'Not done yet. Tap to tick'} aria-pressed={d} onClick={() => setDone(store, t, id, !d)}>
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

function TaskEdit({ t, onClose }: { t: GroupTask; onClose: () => void }) {
  const { store, people } = useTripCtx();
  const [text, setText] = useState(t.text);
  const [who, setWho] = useState(t.who === 'all' ? 'all' : t.who === 'group' ? 'group' : t.who[0] || 'group');
  const save = () => { if (!text.trim()) return; store.patch('task', t.id, { text: text.trim(), everyone: who === 'all', assignee: who === 'all' || who === 'group' ? '' : who }); onClose(); };
  return (
    <Dialog open onClose={onClose} title="Edit task" footer={<>
      <button className="text-btn danger" onClick={() => { store.remove('task', t.id); onClose(); }}>Delete task</button>
      <span className="spacer" />
      <button className="text-btn" onClick={onClose}>Cancel</button>
      <button className="filled" onClick={save}>Save</button>
    </>}>
      <label className="field"><span className="field-label">Task</span><input value={text} onChange={(e) => setText(e.target.value)} /></label>
      <label className="field"><span className="field-label">Who does it</span>
        <select value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="all">Everyone (each person ticks it)</option>
          <option value="group">The group (one tick)</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
    </Dialog>
  );
}

/** A stage's checklist (Pre-trip To Do List, On the river, Post-trip), with an add box. */
export function StageChecklist({ stage, title, compact, top }: { stage: Stage; title?: string; compact?: boolean; top?: React.ReactNode }) {
  const { tasks, store, people } = useTasks();
  const list = tasks.filter((t) => t.stage === stage);
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [who, setWho] = useState('all');
  const S = STAGES.find((s) => s.id === stage)!;
  const add = () => {
    if (!text.trim()) return;
    store.add('task', { text: text.trim(), done: false, order: list.length + 1, stage, everyone: who === 'all', assignee: who === 'all' || who === 'group' ? '' : who });
    setText('');
  };
  const left = list.filter((t) => !complete(store, t, people)).length;
  return (
    <section className="card checklist-card">
      <div className="t2-head"><h2>{title || S.label}</h2><span className="t2-progress">{list.length - left} of {list.length} done</span></div>
      <ul className="t2-list">{top}{list.map((t) => <TaskRow key={t.id} t={t} />)}</ul>
      {!compact && (
        <>
          <button type="button" className="tonal add-task" onClick={() => setAdding(true)}>+ Add a task</button>
          <Dialog open={adding} onClose={() => setAdding(false)} title="Add a task" actionLabel="Add" action={() => { add(); setAdding(false); }}>
            <label className="field"><span className="field-label">Task</span><input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { add(); setAdding(false); } }} /></label>
            <label className="field"><span className="field-label">Who does it</span>
              <select value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="all">Everyone (each person ticks it)</option>
                <option value="group">The group (one tick)</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          </Dialog>
        </>
      )}
    </section>
  );
}

/** My Deckplate: the checklist items still on my list. */
export function MyToDo() {
  const { tasks, store, me, tripId, people } = useTasks();
  if (!me) return null;
  const mine = tasks.filter((t) => assignees(t, people).includes(me) && !isDone(store, t, me));
  return (
    <section className="card">
      <h3>✅ My to do <span className="muted small">({mine.length})</span></h3>
      {mine.length ? (
        <ul className="tasks">
          {mine.map((t) => (
            <li key={t.id} className="taskrow">
              <label className="check"><input type="checkbox" checked={false} onChange={() => setDone(store, t, me, true)} /> {t.text}</label>
              <span className="muted small"> {STAGES.find((s) => s.id === t.stage)!.label}</span>
            </li>
          ))}
        </ul>
      ) : <p className="muted small">Nothing on your list right now.</p>}
      <button className="linkish small" onClick={() => go(`trip/${tripId}/pretrip`)}>All trip checklists</button>
    </section>
  );
}
