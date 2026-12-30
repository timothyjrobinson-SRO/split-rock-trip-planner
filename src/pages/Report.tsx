import { useEffect, useState } from 'react';
import { fmtDist } from '../lib/units';
import { cropImage } from '../components/Cropper';
import { useRecipes } from './Menu';
import { computeBalances, type Receipt } from './Costs';
import type { Note } from './Notes';
import type { Photo } from './MapPage';
import { dayLabel, money } from '../components/ui';
import { locate } from '../lib/geo';
import { uploadPhoto } from '../lib/store';
import { useTripCtx } from '../lib/trip';
import { Menu } from '../components/m3';

type ReportDoc = { body: string; photos?: { url: string; caption: string }[]; updated?: string };

export default function Report() {
  const ctx = useTripCtx();
  const { store, riverStore, meta, river, route, people, nameOf, tripId } = ctx;
  const recipes = useRecipes();
  const doc = store.get<ReportDoc>('report', 'main');
  const [body, setBody] = useState(doc?.body || '');
  const [dirty, setDirty] = useState(false);
  // Pick up edits from others when we aren't mid-edit.
  useEffect(() => {
    if (!dirty && doc?.body != null && doc.body !== body) setBody(doc.body);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.body]);

  const draft = () => {
    const L: string[] = [];
    const dates = meta.startDate ? `${dayLabel(meta.startDate, 0).split(' · ')[1]} to ${dayLabel(meta.startDate, meta.days - 1).split(' · ')[1]}` : `${meta.days} days`;
    L.push(`# ${meta.name}`, '', `**${river.name}: ${route.name}** · ${dates} · ${fmtDist(route.paddleKm)}`, '');
    L.push(`## Crew`, people.map((p) => p.name).join(', ') || '(no roster)', '');
    const logs = store.list<any>('levelLog').sort((a, b) => a.at.localeCompare(b.at));
    L.push('## Water and weather');
    if (logs.length) logs.forEach((l) => L.push(`- ${new Date(l.at).toLocaleDateString()}: ${l.flow != null ? l.flow + ' cms' : ''} ${l.level != null ? l.level + ' m' : ''} ${l.note || ''}`.trim()));
    else L.push(river.gauge.stationId ? `- Gauge ${river.gauge.stationId}: (add the level you ran it at)` : '- (add any water notes)');
    L.push('');
    L.push('## Day by day');
    for (let d = 0; d < meta.days; d++) {
      L.push(`### ${dayLabel(meta.startDate, d)}`);
      const meals = meta.slots.map((s) => {
        const m = store.get<any>('meal', `${d}-${s}`);
        const r = recipes.find((x) => x.id === m?.recipeId);
        return m && (r || m.title) ? `${s}: ${r?.name || m.title}${m.cooks?.length ? ` (${m.cooks.map(nameOf).join(' & ')})` : ''}` : null;
      }).filter(Boolean);
      if (meals.length) L.push(`- Food: ${meals.join('; ')}`);
      L.push('- Route: ', '- Camp: ', '');
    }
    const comments = riverStore.list<any>('comment').filter((c) => c.tripId === tripId);
    const rapids = riverStore.list<any>('rapid').sort((a, b) => locate(route.line, a.pos).km - locate(route.line, b.pos).km);
    L.push('## Rapids');
    rapids.forEach((r) => {
      const cs = comments.filter((c) => c.targetId === r.id);
      L.push(`- **${r.name}** (${r.difficulty})${cs.length ? ': ' + cs.map((c) => `${c.text} (${c.by})`).join(' ') : ': ran / lined / portaged?'}`);
    });
    L.push('');
    const photos = [...riverStore.list<Photo>('photo'), ...store.list<Photo>('photo')].filter((p) => p.tripId === tripId);
    if (photos.length) {
      L.push('## Campsite photos');
      const camps = riverStore.list<any>('campsite');
      photos.forEach((p) => L.push(`![${camps.find((c) => c.id === p.campsiteId)?.name || 'Campsite'}: ${p.category}](${p.url.startsWith('data:') ? '(photo stored on device)' : p.url})`));
      L.push('');
    }
    const notes = store.list<Note>('note').sort((a, b) => a.created.localeCompare(b.created));
    if (notes.length) {
      L.push('## Notes');
      notes.forEach((n) => L.push(`**${n.title}** (${nameOf(n.author)}): ${n.body}`, ''));
    }
    const receipts = store.list<Receipt>('receipt');
    const total = receipts.reduce((s, r) => s + r.amount, 0);
    const { transfers } = computeBalances(receipts, store.list<any>('payment'), people.map((p) => p.id));
    L.push('## Costs', `Total ${money(total)}${people.length ? `, about ${money(total / people.length)} per person` : ''}.`);
    receipts.forEach((r) => L.push(`- ${r.desc}: ${money(r.amount)} (${nameOf(r.paidBy)})`));
    if (transfers.length) L.push('', 'Still to settle: ' + transfers.map((t) => `${nameOf(t.from)} → ${nameOf(t.to)} ${money(t.amount)}`).join(', '));
    L.push('', '## Lessons for next time', '- ', '', `_Planned with the Split Rock Outdoors trip planner. Route info: ${river.routeUrl}_`);
    return L.join('\n');
  };

  const save = (b = body) => {
    store.put('report', 'main', { ...(doc || {}), body: b, updated: new Date().toISOString() });
    setDirty(false);
  };
  const download = () => {
    const blob = new Blob([body], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${meta.name.replace(/[^\w-]+/g, '-')}-trip-report.md`;
    a.click();
  };

  return (
    <div className="stack">
      <section className="card noprint">
        <h2>Trip report</h2>
        <p className="muted">Start from a draft built from the trip (crew, menu, water levels, rapid comments, photos, notes, costs), then write it up together. Everyone sees the same report.</p>
        <div className="row wrap">
          <button className="primary" onClick={() => { if (!body || confirm('Replace the current report with a fresh draft?')) { const d = draft(); setBody(d); save(d); } }}>{body ? 'Rebuild draft' : 'Build draft from trip'}</button>
          {dirty && <button className="tonal" onClick={() => save()}>Save</button>}
          <label className="button outlined">
            Add photo
            <input type="file" accept="image/*" hidden onChange={async (e) => { const f = await cropImage(e.target.files?.[0]); e.target.value = ''; if (!f) return; const url = await uploadPhoto(tripId, f, 'report'); const b = body + `\n\n![photo](${url})\n`; setBody(b); save(b); }} />
          </label>
          <Menu label="Export the report" items={[
            { icon: '📋', label: 'Copy text', onSelect: () => { navigator.clipboard?.writeText(body); } },
            { icon: '⬇', label: 'Download as Markdown (.md)', onSelect: download },
            { icon: '🖨', label: 'Print or save as PDF', onSelect: () => window.print() },
          ]} />
        </div>
        {doc?.updated && <p className="muted small">Last saved {new Date(doc.updated).toLocaleString()}</p>}
      </section>
      <section className="card">
        <textarea className="report noprint" rows={28} value={body} onChange={(e) => { setBody(e.target.value); setDirty(true); }} onBlur={() => dirty && save()} placeholder="Build a draft to get started." />
        <div className="printonly prewrap">{body}</div>
      </section>
    </div>
  );
}
