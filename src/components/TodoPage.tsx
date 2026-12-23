import { useState } from 'react';
import { APP_TODO, PRIORITY_LABEL, TODO_PAGES, pageOf, todoId, type TodoItem } from '../data/appTodo';
import { go } from '../lib/useHash';

const KEY = 'srtp:todoResolved';
const load = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

/**
 * TP To Do (v0.16): the Trip planner's own to-do list, grouped by page or place in the app, with
 * who it's assigned to (e.g. Tim). "Resolved" takes an item off the list (kept on this device,
 * with an undo under "Resolved").
 */
export function TodoPage() {
  const [resolved, setResolved] = useState<string[]>(load);
  const [owner, setOwner] = useState('');
  const save = (ids: string[]) => { setResolved(ids); localStorage.setItem(KEY, JSON.stringify(ids)); };
  const open = APP_TODO.filter((t) => !t.done && !resolved.includes(todoId(t)) && (!owner || t.owner === owner));
  const owners = [...new Set(APP_TODO.map((t) => t.owner).filter(Boolean))] as string[];
  const pages = [...TODO_PAGES, ...new Set(open.map(pageOf).filter((p) => !TODO_PAGES.includes(p)))];
  const gone = APP_TODO.filter((t) => t.done || resolved.includes(todoId(t)));
  const Row = ({ t }: { t: TodoItem }) => (
    <li className="todorow">
      <div className="row spread wrap">
        <span>{t.item}</span>
        <span className="row">
          {t.owner && <span className="tag owner">{t.owner}</span>}
          {t.priority && <span className={'tag p' + t.priority}>{PRIORITY_LABEL[t.priority]}</span>}
          {t.note && <span className="tag">review note {t.note}</span>}
          <button className="small" onClick={() => save([...resolved, todoId(t)])}>Resolved</button>
        </span>
      </div>
    </li>
  );
  return (
    <div className="shell">
      <main className="page stack">
        <section className="card">
          <div className="row spread wrap">
            <h2>TP To Do</h2>
            <button className="ghost small" onClick={() => go('')}>Home</button>
          </div>
          <p className="muted small">Unfinished work on the Trip planner, by page. Press Resolved to take an item off the list. {open.length} open.</p>
          {owners.length > 0 && (
            <div className="chips">
              <button className={'chip' + (!owner ? ' on' : '')} onClick={() => setOwner('')}>Everyone</button>
              {owners.map((o) => <button key={o} className={'chip' + (owner === o ? ' on' : '')} onClick={() => setOwner(o)}>Assigned to {o}</button>)}
            </div>
          )}
        </section>
        {pages.map((p) => {
          const list = open.filter((t) => pageOf(t) === p).sort((a, b) => (a.priority || 9) - (b.priority || 9));
          if (!list.length) return null;
          return (
            <section key={p} className="card">
              <h3>{p} <span className="muted small">({list.length})</span></h3>
              <ul className="todolist">{list.map((t) => <Row key={todoId(t)} t={t} />)}</ul>
            </section>
          );
        })}
        <details className="card">
          <summary><strong>Resolved and done</strong> <span className="muted small">({gone.length})</span></summary>
          <ul className="small">
            {gone.map((t) => (
              <li key={todoId(t)}>
                <span className="muted">{pageOf(t)}:</span> {t.item} {t.done ? <em className="muted">{t.done}</em> : <button className="linkish small" onClick={() => save(resolved.filter((x) => x !== todoId(t)))}>Undo</button>}
              </li>
            ))}
          </ul>
        </details>
      </main>
    </div>
  );
}
