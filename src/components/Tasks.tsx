import { useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { STAGES, assignees, complete, isDone, setDone, tripTasks, visibleTo, waitingOn, type GroupTask, type Stage } from '../lib/tasks';
import { go } from '../lib/useHash';
import { Dialog } from './m3';

export function useTasks() {
  const ctx = useTripCtx();
  const { store, people, nameOf, me } = ctx;
  const tasks = tripTasks(store, people, nameOf).filter((t) => visibleTo(t, me));
  return { ...ctx, tasks };
}

/** One task: a tick for the group, or a tick per paddler with who is still to do it. */
function TaskRow({ t }: { t: GroupTask }) {
  const { store, people, nameOf, me } = useTripCtx();
  const who = assignees(t, people);
  const waiting = waitingOn(store, t, people);
  const done = complete(store, t, people);
  const mine = who.includes(me);
  return (
    <li className={'taskrow' + (done ? ' done' : '')}>
      <div className="row spread wrap">
        {t.who === 'group' ? (
          <label className="check"><input type="checkbox" checked={isDone(store, t)} onChange={(e) => setDone(store, t, undefined, e.target.checked)} /> {t.text}</label>
        ) : mine ? (
          <label className="check"><input type="checkbox" checked={isDone(store, t, me)} onChange={(e) => setDone(store, t, me, e.target.checked)} /> {t.text}</label>
        ) : <span>{done ? '✓ ' : '○ '}{t.text}</span>}
        <span className="row">
          {t.who === 'all' && <span className="tag">Everyone</span>}
          {Array.isArray(t.who) && t.who.length <= 3 && <span className="tag">{t.who.map((x) => nameOf(x).split(' ')[0]).join(', ')}</span>}
          {!t.auto && !t.id.startsWith('post:') && (
            <select className="assign-sel" aria-label={`Who does: ${t.text}`} value={t.who === 'all' ? 'all' : t.who === 'group' ? 'group' : t.who[0] || 'group'} onChange={(e) => { const v = e.target.value; store.patch('task', t.id, { everyone: v === 'all', assignee: v === 'all' || v === 'group' ? '' : v }); }}>
              <option value="all">Everyone</option>
              <option value="group">The group</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          {!t.auto && !t.id.startsWith('post:') && <button className="ghost small" title="Delete this task" onClick={() => store.remove('task', t.id)}>✕</button>}
        </span>
      </div>
      {t.detail && <div className="muted small">{t.detail}</div>}
      {who.length > 1 && (
        <div className="chips small">
          {who.map((id) => {
            const d = isDone(store, t, id);
            return <button key={id} className={'chip' + (d ? ' on' : '')} title={d ? 'Done' : 'Not done yet'} onClick={() => setDone(store, t, id, !d)}>{d ? '✓ ' : ''}{nameOf(id).split(' ')[0]}</button>;
          })}
        </div>
      )}
      {who.length > 1 && waiting.length > 0 && <div className="muted small">Waiting on {waiting.map(nameOf).join(', ')}</div>}
    </li>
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
      <h2>{title || S.label} <span className="muted small">({list.length - left} of {list.length} done)</span></h2>
      {top}
      <ul className="tasks">{list.map((t) => <TaskRow key={t.id} t={t} />)}</ul>
      {!compact && (
        <>
          <button type="button" className="tonal add-task" onClick={() => setAdding(true)}>+ Add a task</button>
          <Dialog open={adding} onClose={() => setAdding(false)} title="Add a task" actionLabel="Add" action={() => { add(); setAdding(false); }}>
            <div className="tf"><input id={'task-' + stage} placeholder=" " value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { add(); setAdding(false); } }} /><label htmlFor={'task-' + stage}>Task</label></div>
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
