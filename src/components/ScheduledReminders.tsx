/**
 * Scheduled reminders (v0.195). A trip leader writes a reminder and picks a date and time. At that
 * time the planner's script (sendReminders in Code.gs, run every 15 minutes) emails the trip's
 * leaders and posts the reminder as an announcement. Example: "Book the sites at Thunderhouse:
 * bookings open two weeks ahead."
 *
 * Stored as kind 'reminder': { title, body, local ("YYYY-MM-DDTHH:MM", as the leader picked it),
 * at (the same moment in UTC), by, byName, created }. The script adds sentAt and postId once sent.
 * Only leaders see this section.
 */
import { useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { Dialog, Menu } from './m3';
import { QuarterDateTime, timeLabel } from './TimePick';

export type Reminder = { title?: string; body: string; local: string; at: string; by: string; byName: string; created: string; sentAt?: string; postId?: string; error?: string };

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Fri, Jan 15, 2027 at 9:00 AM" */
export function whenLabel(local: string) {
  const [d, t] = local.split('T');
  const [y, m, dd] = d.split('-').map(Number);
  const dt = new Date(y, m - 1, dd);
  const yr = y !== new Date().getFullYear() ? `, ${y}` : '';
  return `${DAYS[dt.getDay()]}, ${MONTHS[m - 1]} ${dd}${yr} at ${timeLabel((t || '09:00').slice(0, 5))}`;
}

export function ScheduledReminders() {
  const { store, me, nameOf } = useTripCtx();
  const all = store.list<Reminder>('reminder').sort((a, b) => a.at.localeCompare(b.at));
  const upcoming = all.filter((r) => !r.sentAt);
  const sent = all.filter((r) => r.sentAt).reverse().slice(0, 3);
  const [edit, setEdit] = useState<(Reminder & { id?: string }) | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const blank = (): Reminder => ({ title: '', body: '', local: '', at: '', by: me, byName: nameOf(me), created: '' });
  const valid = !!edit && !!edit.body.trim() && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(edit.local);
  const past = !!edit && valid && new Date(edit.local).getTime() < Date.now();
  const save = () => {
    if (!edit || !valid) return;
    const at = new Date(edit.local).toISOString();
    const data: Reminder = { ...edit, title: (edit.title || '').trim(), body: edit.body.trim(), at, created: edit.created || new Date().toISOString(), sentAt: undefined, postId: undefined, error: undefined };
    delete (data as { id?: string }).id;
    if (edit.id) store.put('reminder', edit.id, data); else store.add('reminder', data);
    setEdit(null);
  };
  return (
    <div className="rmd">
      <div className="rmd-head">
        <h3 className="rmd-h"><span className="h-ic" aria-hidden="true">⏰&#xFE0E;</span>Scheduled reminders</h3>
        <button type="button" className="outlined small" onClick={() => setEdit(blank())}>Schedule a reminder</button>
      </div>
      {!upcoming.length && <p className="muted small rmd-empty">Nothing scheduled. A reminder emails the trip leaders and is posted as an announcement on the trip's home page at the time you pick, for things like site bookings that open two weeks ahead.</p>}
      {upcoming.length > 0 && (
        <ul className="rmd-list">
          {upcoming.map((r) => (
            <li key={r.id} className="rmd-row">
              <div className="rmd-main">
                <span className="rmd-when">{whenLabel(r.local)}</span>
                <strong>{r.title || r.body.split('\n')[0]}</strong>
                {r.title && <span className="rmd-body">{r.body}</span>}
                {r.error && <span className="warn small">Couldn't send: {r.error}</span>}
              </div>
              <Menu label="Reminder actions" items={[
                { label: 'Edit', onSelect: () => setEdit({ ...r }) },
                { label: 'Delete', danger: true, onSelect: () => setDel(r.id) },
              ]} />
            </li>
          ))}
        </ul>
      )}
      {sent.length > 0 && <p className="muted small rmd-sent">Sent: {sent.map((r) => `${r.title || r.body.split('\n')[0]} (${whenLabel(r.local)})`).join(' · ')}</p>}

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit reminder' : 'Schedule a reminder'}
        supporting="At the date and time you pick, the planner emails the trip leaders and posts this as an announcement."
        footer={<>
          <span className="spacer" />
          <button type="button" className="text-btn" onClick={() => setEdit(null)}>Cancel</button>
          <button type="button" className="filled" disabled={!valid} onClick={save}>{edit?.id ? 'Save' : 'Schedule'}</button>
        </>}>
        {edit && (
          <div className="form-stack rmd-form">
            <label><span className="lbl">Headline (optional)</span>
              <input value={edit.title || ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="Book the campsites" />
            </label>
            <label><span className="lbl">Message</span>
              <textarea rows={4} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
            </label>
            <div><span className="lbl">When</span><QuarterDateTime value={edit.local} onChange={(v) => setEdit({ ...edit, local: v })} /></div>
            {past && <p className="warn small">That time has passed, so it goes out within 15 minutes of saving.</p>}
          </div>
        )}
      </Dialog>
      <Dialog open={!!del} onClose={() => setDel(null)} title="Delete this reminder?" actionLabel="Delete"
        action={() => { if (del) store.remove('reminder', del); setDel(null); }}>
        <p>It won't be sent.</p>
      </Dialog>
    </div>
  );
}
