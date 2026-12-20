import { useState } from 'react';
import { Editable, Linkify, PersonSelect } from '../components/ui';
import { CONDITIONAL_SECTIONS, PLAN_SECTIONS, SKILLS_REVIEW } from '../data/template';
import { useTripCtx } from '../lib/trip';
import { StageChecklist } from '../components/Tasks';
import { Comments } from '../components/Comments';

type Task = { text: string; assignee?: string; done: boolean; order: number };

export default function Plan() {
  const { store, people, river, nameOf, meta } = useTripCtx();
  // Children / dogs sections appear when Plan a Trip (or the toggles below) say they're coming.
  const sections = [...PLAN_SECTIONS, ...CONDITIONAL_SECTIONS.filter((c) => meta[c.when] === 'yes')];
  const [editing, setEditing] = useState<string | null>(null);
  const tasks = store.list<Task>('task').sort((a, b) => a.order - b.order);
  const [newTask, setNewTask] = useState('');
  const toggleSection = (key: string, on: boolean) => {
    const c = CONDITIONAL_SECTIONS.find((x) => x.key === key)!;
    store.patch('meta', 'trip', { [c.when]: on ? 'yes' : 'no' });
    if (!on) return;
    // First time on: seed the section, its gear and its prep tasks.
    if (!store.get('section', c.key)) store.put('section', c.key, { body: c.body });
    const gear = store.list<{ name: string }>('gear');
    c.gear.filter((g) => !gear.some((x) => x.name === g)).forEach((g, i) => store.add('gear', { name: g, group: 'communal', category: c.category, order: 1000 + i }));
    c.tasks.filter((t) => !tasks.some((x) => x.text === t)).forEach((t, i) => store.add('task', { text: t, done: false, order: tasks.length + i }));
  };
  const skillDone = (id: string) => !!store.get<{ done: boolean }>('skill', id)?.done;
  const skillCount = SKILLS_REVIEW.flatMap((g) => g.items).length;
  const skillDoneCount = SKILLS_REVIEW.flatMap((g) => g.items.map((i) => `${g.group}:${i}`)).filter(skillDone).length;

  return (
    <div className="stack">
      <section className="card">
        <h2>Trip checklists</h2>
        <p className="muted">
          Every checklist shows on each paddler's own To Do (My Deckplate), and here you can see who hasn't done theirs yet. Travel, shuttle and day-by-day plans are on the Itinerary tab. Roster is on the Crew tab, meals on Menu, gear on Gear and costs on Costs. Review the{' '}
          <a href={river.handbookUrl} target="_blank" rel="noreferrer">Whitewater Handbook</a> before the trip.
        </p>
      </section>

      <section className="card">
        <h3>Who's coming</h3>
        <div className="row wrap">
          {CONDITIONAL_SECTIONS.map((c) => (
            <label key={c.key} className="check"><input type="checkbox" checked={meta[c.when] === 'yes'} onChange={(e) => toggleSection(c.key, e.target.checked)} /> {c.when === 'children' ? 'Children (under 18) are coming' : 'Dogs are coming'}</label>
          ))}
        </div>
      </section>

      {sections.map((s) => {
        const body = store.get<{ body: string }>('section', s.key)?.body || '';
        return (
          <section className="card" key={s.key}>
            <div className="row spread">
              <h3>{s.title}</h3>
              <button className="ghost small" onClick={() => setEditing(editing === s.key ? null : s.key)}>{editing === s.key ? 'Done' : 'Edit'}</button>
            </div>
            {editing === s.key ? (
              <Editable multiline value={body} placeholder={s.hint} onSave={(v) => store.put('section', s.key, { body: v })} />
            ) : body ? (
              <p className="prewrap"><Linkify text={body} /></p>
            ) : (
              <p className="muted">{s.hint}</p>
            )}
            <Comments thread={`checklist:${s.key}`} label={`Checklists · ${s.title}`} />
          </section>
        );
      })}

      <StageChecklist stage="pre" />
      <StageChecklist stage="river" />
      <StageChecklist stage="post" />

      <section className="card">
        <h3>Whitewater skills and knowledge review ({skillDoneCount}/{skillCount})</h3>
        <p className="muted">Things to review before hitting the whitewater (in the car, or at the first campsite). Tick them off as a group.</p>
        <div className="grid2">
          {SKILLS_REVIEW.map((g) => (
            <div key={g.group}>
              <h4>{g.group}</h4>
              <ul className="checklist">
                {g.items.map((i) => {
                  const id = `${g.group}:${i}`;
                  return (
                    <li key={id} className={skillDone(id) ? 'done' : ''}>
                      <label className="check">
                        <input type="checkbox" checked={skillDone(id)} onChange={(e) => store.put('skill', id, { done: e.target.checked })} /> {i}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
