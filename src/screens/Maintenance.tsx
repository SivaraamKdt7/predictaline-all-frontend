import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, CalendarClock, ClipboardList, Hammer, Plus, Timer, Wrench, X } from 'lucide-react';
import { Title } from '../components/ui';
import { opsApi, useMaintenanceSummary, useWorkOrders, type WorkOrder } from '../api/ops';
import { formatRul, useAlertInbox, useFleet } from '../api/twinState';
import './fleet.css';
import './maintenance.css';

const COLUMNS: { status: WorkOrder['status']; label: string }[] = [
  { status: 'open', label: 'Open' }, { status: 'scheduled', label: 'Scheduled' }, { status: 'in_progress', label: 'In progress' }, { status: 'done', label: 'Done' }];
const NEXT: Record<string, WorkOrder['status']> = { open: 'scheduled', scheduled: 'in_progress', in_progress: 'done' };

export function Maintenance({ select }: { select: (id: string) => void }) {
  const queryClient = useQueryClient();
  const orders = useWorkOrders();
  const summary = useMaintenanceSummary();
  const fleet = useFleet();
  const alerts = useAlertInbox(true);
  const [form, setForm] = useState<null | { asset_uuid: string; title: string; description: string; priority: string; kind: string; due_at: string; assignee: string; source_alert_id?: number }>(null);
  const [filter, setFilter] = useState('');
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['work-orders'] }); void queryClient.invalidateQueries({ queryKey: ['maintenance-summary'] }); };
  const create = useMutation({ mutationFn: opsApi.createWorkOrder, onSuccess: () => { setForm(null); refresh(); } });
  const update = useMutation({ mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => opsApi.updateWorkOrder(id, body), onSuccess: refresh });
  const rows = (orders.data || []).filter(o => !filter || `${o.title} ${o.assetName} ${o.assignee || ''}`.toLowerCase().includes(filter.toLowerCase()));
  const s = summary.data;
  // Predictive suggestions: assets whose predicted life is short and that have no open order yet.
  const openAssets = new Set((orders.data || []).filter(o => o.status !== 'done' && o.status !== 'cancelled').map(o => o.assetUuid));
  const suggestions = (fleet.data || []).filter(a => !openAssets.has(a.assetUuid) && ((a.rulSeconds != null && a.rulSeconds < 14 * 86400) || a.status === 'critical'));
  const submit = (event: FormEvent) => { event.preventDefault(); if (!form) return;
    create.mutate({ ...form, due_at: form.due_at ? new Date(form.due_at).toISOString() : null, assignee: form.assignee || null }); };
  const blank = (asset_uuid = '', title = '', kind = 'corrective', priority = 'medium', source_alert_id?: number) =>
    setForm({ asset_uuid: asset_uuid || fleet.data?.[0]?.assetUuid || '', title, description: '', priority, kind, due_at: '', assignee: '', source_alert_id });

  return <div className="pm-page">
    <Title kicker="Maintenance" title="Work orders" description="Plan repairs from alerts and predicted remaining life, track them to completion, and measure MTTR and MTBF."
      action={<button className="primary" onClick={() => blank()}><Plus size={15} /> New work order</button>} />
    <div className="fleet-kpis">
      <div className="fleet-kpi"><span><ClipboardList size={13} /> Open</span><strong>{s?.open ?? '—'}</strong><small>{s?.inProgress ?? 0} in progress</small></div>
      <div className={`fleet-kpi ${s?.overdue ? 'bad' : 'good'}`}><span><AlarmClock size={13} /> Overdue</span><strong>{s?.overdue ?? '—'}</strong><small>past due date</small></div>
      <div className="fleet-kpi"><span><Timer size={13} /> MTTR</span><strong>{s?.mttrHours == null ? '—' : `${s.mttrHours} h`}</strong><small>mean time to repair</small></div>
      <div className="fleet-kpi"><span><CalendarClock size={13} /> MTBF</span><strong>{s?.mtbfHours == null ? '—' : `${s.mtbfHours} h`}</strong><small>mean time between failures</small></div>
      <div className="fleet-kpi good"><span><Hammer size={13} /> Closed (30 d)</span><strong>{s?.closed30d ?? '—'}</strong><small>completed</small></div>
    </div>
    {(suggestions.length > 0 || (alerts.data || []).length > 0) && <section className="fleet-panel">
      <h2><Wrench size={16} /> Suggested actions</h2>
      {suggestions.map(a => <div key={a.assetUuid} className="fleet-alert"><Wrench size={16} color="var(--amber)" />
        <div style={{ flex: 1 }}><b>{a.name}: predicted remaining life {formatRul(a.rulSeconds)}</b><small>Health {a.healthIndex.toFixed(0)} · schedule a predictive repair before failure</small></div>
        <button className="secondary" onClick={() => blank(a.assetUuid, `Predictive maintenance: ${a.name}`, 'predictive', a.status === 'critical' ? 'urgent' : 'high')}>Plan</button></div>)}
      {(alerts.data || []).filter(al => !openAssets.has(al.assetUuid)).slice(0, 5).map(al => <div key={al.id} className="fleet-alert"><AlarmClock size={16} color="var(--red)" />
        <div style={{ flex: 1 }}><b>{al.assetName}: {al.propertyKey}</b><small>Active alert · value {String(al.value)}</small></div>
        <button className="secondary" onClick={() => blank(al.assetUuid, `Investigate ${al.propertyKey} on ${al.assetName}`, 'corrective', 'high', al.id)}>Create order</button></div>)}
    </section>}
    <div className="cmx-toolbar"><input className="mt-search" placeholder="Filter by title, asset or assignee" value={filter} onChange={e => setFilter(e.target.value)} /></div>
    {orders.error && <div className="fleet-panel fleet-empty">{(orders.error as Error).message}</div>}
    <div className="mt-board">{COLUMNS.map(col => { const list = rows.filter(o => o.status === col.status);
      return <section key={col.status} className="mt-col"><h3>{col.label} <span>{list.length}</span></h3>
        {list.map(o => <article key={o.id} className={`mt-card pr-${o.priority}`}>
          <div className="mt-card-head"><small>WO-{o.number} · {o.kind}</small><span className={`mt-pr pr-${o.priority}`}>{o.priority}</span></div>
          <b>{o.title}</b>
          <button className="link" onClick={() => select(o.assetUuid)}>{o.assetName}</button>
          {o.description && <p>{o.description}</p>}
          <small className="muted">{o.assignee ? `👤 ${o.assignee} · ` : ''}{o.dueAt ? `Due ${new Date(o.dueAt).toLocaleDateString()}` : 'No due date'}</small>
          {o.notes.length > 0 && <small className="muted">📝 {o.notes[o.notes.length - 1].text}</small>}
          <div className="mt-actions">
            {NEXT[o.status] && <button className="secondary" onClick={() => update.mutate({ id: o.id, body: { status: NEXT[o.status] } })}>→ {COLUMNS.find(c => c.status === NEXT[o.status])?.label}</button>}
            {o.status !== 'done' && <button className="link" onClick={() => { const note = window.prompt('Add a note'); if (note) update.mutate({ id: o.id, body: { note } }); }}>Note</button>}
            {o.status !== 'done' && <button className="link" onClick={() => update.mutate({ id: o.id, body: { status: 'cancelled' } })}>Cancel</button>}
          </div>
        </article>)}
        {list.length === 0 && <div className="fleet-empty">Nothing here</div>}
      </section>; })}</div>
    {form && <div className="mt-modal" role="dialog"><form className="fleet-panel mt-form" onSubmit={submit}>
      <h2><Wrench size={16} /> New work order <button type="button" className="link" style={{ marginLeft: 'auto' }} onClick={() => setForm(null)}><X size={16} /></button></h2>
      <label>Asset<select value={form.asset_uuid} onChange={e => setForm({ ...form, asset_uuid: e.target.value })} required>
        {(fleet.data || []).map(a => <option key={a.assetUuid} value={a.assetUuid}>{a.name} ({a.assetId})</option>)}</select></label>
      <label>Title<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></label>
      <label>Description<textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
      <div className="mt-row">
        <label>Type<select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}>{['corrective', 'predictive', 'preventive', 'inspection'].map(k => <option key={k}>{k}</option>)}</select></label>
        <label>Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>{['low', 'medium', 'high', 'urgent'].map(k => <option key={k}>{k}</option>)}</select></label>
      </div>
      <div className="mt-row">
        <label>Assignee<input value={form.assignee} onChange={e => setForm({ ...form, assignee: e.target.value })} /></label>
        <label>Due date<input type="date" value={form.due_at} onChange={e => setForm({ ...form, due_at: e.target.value })} /></label>
      </div>
      {create.error && <small style={{ color: 'var(--red)' }}>{(create.error as Error).message}</small>}
      <button className="primary" disabled={create.isPending}>Create work order</button>
    </form></div>}
  </div>;
}
