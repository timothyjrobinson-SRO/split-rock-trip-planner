import { useState } from 'react';
import { Editable, Linkify } from '../components/ui';
import { CONDITIONAL_SECTIONS, PLAN_SECTIONS, SKILLS_REVIEW } from '../data/template';
import { useTripCtx } from '../lib/trip';
import { Comments } from '../components/Comments';

type Task = { text: string; assignee?: string; done: boolean; order: number };

type SectionDef = { key: string; title: string; hint: string };

/** Shared notes for one part of the plan (Prep, Route, Meal ideas, …). Formerly on Logistics › Checklists. */
export function PlanNotes({ keys }: { keys: string[] }) {
  const { store, meta } = useTripCtx();
  const [editing, setEditing] = useState<string | null>(null);
  const all: SectionDef[] = [...PLAN_SECTIONS, ...CONDITIONAL_SECTIONS.filter((c) => meta[c.when] === 'yes')];
  return (
    <>
      {all.filter((s) => keys.includes(s.key)).map((s) => {
        const body = store.get<{ body: string }>('section', s.key)?.body || '';
        return (
          <section className="card" key={s.key}>
            <div className="row spread">
              <h3>{s.title}</h3>
              <button className="ghost small" onClick={() => setEditing(editing === s.key ? null : s.key)}>{editing === s.key ? 'Done' : 'Edit'}</button>
            </div>
            {editing === s.key ? (
              <Editable multiline value={body} placeholder={s.hint} onSave={(v) => store.put('section', s.key, { body: v })} />
            ) : body ? <p className="prewrap"><Linkify text={body} /></p> : <p className="muted">{s.hint}</p>}
            <Comments thread={`checklist:${s.key}`} label={s.title} />
          </section>
        );
      })}
    </>
  );
}

/** Children and dogs: turning one on adds its notes, gear and prep tasks. */
export function WhoComing() {
  const { store, meta } = useTripCtx();
  const tasks = store.list<Task>('task');
  const toggleSection = (key: string, on: boolean) => {
    const c = CONDITIONAL_SECTIONS.find((x) => x.key === key)!;
    store.patch('meta', 'trip', { [c.when]: on ? 'yes' : 'no' });
    if (!on) return;
    if (!store.get('section', c.key)) store.put('section', c.key, { body: c.body });
    const gear = store.list<{ name: string }>('gear');
    c.gear.filter((g) => !gear.some((x) => x.name === g)).forEach((g, i) => store.add('gear', { name: g, group: 'communal', category: c.category, order: 1000 + i }));
    c.tasks.filter((t) => !tasks.some((x) => x.text === t)).forEach((t, i) => store.add('task', { text: t, done: false, order: tasks.length + i }));
  };
  return (
    <>
      <section className="card">
        <h3>Who's coming</h3>
        <div className="row wrap">
          {CONDITIONAL_SECTIONS.map((c) => (
            <label key={c.key} className="check"><input type="checkbox" checked={meta[c.when] === 'yes'} onChange={(e) => toggleSection(c.key, e.target.checked)} /> {c.when === 'children' ? 'Children (under 18)' : 'Dogs'}</label>
          ))}
        </div>
      </section>
      <PlanNotes keys={CONDITIONAL_SECTIONS.map((c) => c.key)} />
    </>
  );
}

/** Dogs (v0.44): one card. Turning it on adds dog gear and prep tasks; the notes sit in the same card. */
export function DogsCard() {
  const { store, meta } = useTripCtx();
  const c = CONDITIONAL_SECTIONS.find((x) => x.when === 'dogs')!;
  const on = meta.dogs === 'yes';
  const body = store.get<{ body: string }>('section', c.key)?.body || '';
  const [editing, setEditing] = useState(false);
  const tasks = store.list<Task>('task');
  const toggle = (v: boolean) => {
    store.patch('meta', 'trip', { dogs: v ? 'yes' : 'no' });
    if (!v) return;
    if (!store.get('section', c.key)) store.put('section', c.key, { body: c.body });
    const gear = store.list<{ name: string }>('gear');
    c.gear.filter((g) => !gear.some((x) => x.name === g)).forEach((g, i) => store.add('gear', { name: g, group: 'communal', category: c.category, order: 1000 + i }));
    c.tasks.filter((t) => !tasks.some((x) => x.text === t)).forEach((t, i) => store.add('task', { text: t, done: false, order: tasks.length + i }));
  };
  return (
    <section className="card dogs-card">
      <div className="row spread wrap">
        <h3>Dogs</h3>
        {on && <button className="ghost small" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit notes'}</button>}
      </div>
      <label className="check"><input type="checkbox" checked={on} onChange={(e) => toggle(e.target.checked)} /> Dogs are coming on this trip</label>
      {on && (editing
        ? <Editable multiline value={body} placeholder={c.hint} onSave={(v) => store.put('section', c.key, { body: v })} />
        : body ? <p className="prewrap"><Linkify text={body} /></p> : <p className="muted">{c.hint}</p>)}
      {on && <Comments thread={`checklist:${c.key}`} label="Dogs" />}
    </section>
  );
}

/** Whitewater skills and knowledge review: things to go over as a group before the whitewater. */
export function SkillsReview() {
  const { store, river } = useTripCtx();
  const skillDone = (id: string) => !!store.get<{ done: boolean }>('skill', id)?.done;
  const skillCount = SKILLS_REVIEW.flatMap((g) => g.items).length;
  const skillDoneCount = SKILLS_REVIEW.flatMap((g) => g.items.map((i) => `${g.group}:${i}`)).filter(skillDone).length;
  return (
    <section className="card">
      <h3>Whitewater skills and knowledge review ({skillDoneCount}/{skillCount})</h3>
      <p className="muted">Things to review before hitting the whitewater (in the car, or at the first campsite). Tick them off as a group.{river.handbookUrl ? <> See the <a href={river.handbookUrl} target="_blank" rel="noreferrer">Whitewater Handbook</a>.</> : null}</p>
      <div className="grid2">
        {SKILLS_REVIEW.map((g) => (
          <div key={g.group}>
            <h4>{g.group}</h4>
            <ul className="checklist">
              {g.items.map((i) => {
                const id = `${g.group}:${i}`;
                return (
                  <li key={id} className={skillDone(id) ? 'done' : ''}>
                    <label className="check"><input type="checkbox" checked={skillDone(id)} onChange={(e) => store.put('skill', id, { done: e.target.checked })} /> {i}</label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
