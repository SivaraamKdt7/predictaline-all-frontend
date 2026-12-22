import { useEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Activity, Boxes, Building2, ChevronRight, CircleCheck, CircleDashed, ClipboardList, Cpu, HeartPulse, Settings2, Timer, TriangleAlert, Wrench } from 'lucide-react';
import { byId, kindOf, type Asset } from '../../data';
import { formatRul, twinApi, twinConfigKey, useAlertInbox, useFleet, type FleetAsset, type TwinConfig } from '../../api/twinState';
import { useWorkOrders } from '../../api/ops';
import { anomalyView } from '../../api/anomaly';
import './branchOverview.css';

/* ---------- branch helpers ---------- */
type Status = FleetAsset['status'];
const STATUS_ORDER: Status[] = ['critical', 'warning', 'healthy', 'offline'];
const STATUS_LABEL: Record<Status, string> = { critical: 'Critical', warning: 'Warning', healthy: 'Healthy', offline: 'Offline' };
const humanize = (text: string) => { const t = text.replace(/[_\-.]+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : text; };
const ago = (iso: string | null | undefined, now: number) => {
  if (!iso) return '—';
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  return !Number.isFinite(s) ? '—' : s < 60 ? `${Math.round(s)} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${(s / 3600).toFixed(1)} h ago` : new Date(iso).toLocaleDateString();
};
const healthTone = (score: number | null | undefined) => score == null ? 'none' : score >= 75 ? 'good' : score >= 50 ? 'warn' : 'bad';

/** Every node id under (and including) a node, following the hierarchy and, as a fallback, fleet parent ids. */
function branchIds(rootId: string, fleet: FleetAsset[]) {
  const ids = new Set<string>([rootId]);
  const walk = (id: string) => { for (const child of byId(id)?.children || []) if (!ids.has(child)) { ids.add(child); walk(child); } };
  walk(rootId);
  let grew = true;
  while (grew) { grew = false; for (const row of fleet) if (row.parentId && ids.has(row.parentId) && !ids.has(row.assetUuid)) { ids.add(row.assetUuid); grew = true; } }
  return ids;
}
const directChildren = (rootId: string) => (byId(rootId)?.children || []).map(byId).filter((item): item is Asset => !!item && item.type !== 'Sensor');
function summarise(rows: FleetAsset[]) {
  const counts: Record<Status, number> = { critical: 0, warning: 0, healthy: 0, offline: 0 };
  rows.forEach(row => { counts[row.status] += 1; });
  const online = rows.filter(row => row.status !== 'offline');
  const avg = online.length ? online.reduce((sum, row) => sum + row.healthIndex, 0) / online.length : null;
  const withRul = rows.filter(row => row.rulSeconds != null).sort((a, b) => (a.rulSeconds as number) - (b.rulSeconds as number));
  const activeAlerts = rows.reduce((sum, row) => sum + row.activeAlerts.length, 0);
  return { counts, avg, lowestRul: withRul[0] || null, activeAlerts, total: rows.length };
}
function useNow(ms = 10_000) { const [now, setNow] = useState(() => Date.now()); useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), ms); return () => window.clearInterval(t); }, [ms]); return now; }
function useBranch(nodeId: string) {
  const fleet = useFleet();
  const all = fleet.data || [];
  const ids = useMemo(() => branchIds(nodeId, all), [nodeId, all]);
  const rows = useMemo(() => all.filter(row => ids.has(row.assetUuid)), [all, ids]);
  return { fleet, ids, rows };
}

function StatusBar({ counts, total }: { counts: Record<Status, number>; total: number }) {
  return <div className="bo-statusbar" role="img" aria-label={STATUS_ORDER.map(s => `${counts[s]} ${STATUS_LABEL[s]}`).join(', ')}>
    {total ? STATUS_ORDER.filter(s => counts[s]).map(s => <span key={s} className={s} style={{ flexGrow: counts[s] }} />) : <span className="empty" />}
  </div>;
}

/* ---------- Health view for enterprise, site, area and work center ---------- */
export function BranchHealth({ nodeId, onSelect, onOpenTwin }: { nodeId: string; onSelect: (id: string) => void; onOpenTwin: (id: string) => void }) {
  const { fleet, ids, rows } = useBranch(nodeId);
  const inbox = useAlertInbox(false);
  const orders = useWorkOrders();
  const now = useNow();
  const node = byId(nodeId);
  const summary = summarise(rows);
  const attention = [...rows].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.healthIndex - b.healthIndex).slice(0, 6);
  const children = directChildren(nodeId).map(child => {
    const childIds = branchIds(child.id, fleet.data || []);
    const childRows = rows.filter(row => childIds.has(row.assetUuid));
    return { child, ...summarise(childRows) };
  });
  const alerts = (inbox.data || []).filter(alert => ids.has(alert.assetUuid)).slice(0, 8);
  const openOrders = (orders.data || []).filter(order => ids.has(order.assetUuid) && !['done', 'cancelled'].includes(order.status))
    .sort((a, b) => ['urgent', 'high', 'medium', 'low'].indexOf(a.priority) - ['urgent', 'high', 'medium', 'low'].indexOf(b.priority)).slice(0, 5);
  const openOrderCount = (orders.data || []).filter(order => ids.has(order.assetUuid) && !['done', 'cancelled'].includes(order.status)).length;
  const kind = node ? kindOf(node) : 'Branch';

  return <div className="bo">
    <div className="bo-kpis">
      <div className="bo-kpi bo-kpi-wide">
        <span><Boxes size={13} /> Assets in this {kind.toLowerCase()}</span>
        <strong>{summary.total}</strong>
        <StatusBar counts={summary.counts} total={summary.total} />
        <div className="bo-legend">{STATUS_ORDER.map(s => <small key={s} className={s}><i />{summary.counts[s]} {STATUS_LABEL[s]}</small>)}</div>
      </div>
      <div className={`bo-kpi tone-${healthTone(summary.avg)}`}><span><HeartPulse size={13} /> Average health</span><strong>{summary.avg == null ? '—' : summary.avg.toFixed(0)}</strong><small>{summary.avg == null ? 'No live assets' : 'Of 100, across online assets'}</small></div>
      <div className={`bo-kpi${summary.activeAlerts ? ' tone-bad' : ''}`}><span><TriangleAlert size={13} /> Active alerts</span><strong>{summary.activeAlerts}</strong><small>{summary.activeAlerts ? `On ${rows.filter(r => r.activeAlerts.length).length} asset(s)` : 'Nothing needs attention'}</small></div>
      <div className={`bo-kpi${summary.lowestRul && (summary.lowestRul.rulSeconds as number) < 86400 ? ' tone-bad' : ''}`}><span><Timer size={13} /> Shortest remaining life</span><strong>{formatRul(summary.lowestRul?.rulSeconds)}</strong><small>{summary.lowestRul ? summary.lowestRul.name : 'No RUL predictions yet'}</small></div>
      <div className="bo-kpi"><span><ClipboardList size={13} /> Open work orders</span><strong>{orders.isError ? '—' : openOrderCount}</strong><small>{orders.isError ? 'Maintenance API unavailable' : openOrderCount ? 'Across this branch' : 'None open'}</small></div>
    </div>

    {fleet.isError && <p className="bo-error" role="alert">{fleet.error instanceof Error ? fleet.error.message : 'Could not load fleet health.'}</p>}

    {!summary.total && !fleet.isLoading ? <section className="ops-panel bo-empty-panel">
      <Building2 size={22} />
      <h3>No monitored assets under {node?.name || 'this node'} yet</h3>
      <p>Add an asset with the <b>+</b> button in the hierarchy, then use its <b>Manage</b> tab to connect sensors and predictions. Health, alerts and remaining life will appear here automatically.</p>
    </section> : <div className="bo-grid">
      <section className="ops-panel">
        <div className="ops-panel-head"><h2><Activity size={16} /> Needs attention</h2><small className="bo-head-note">Worst first</small></div>
        <div className="bo-assets">{attention.map(row => {
          const anomaly = anomalyView(row.anomalyScore);
          const parent = row.parentId ? byId(row.parentId)?.name : '';
          return <button className={`bo-asset ${row.status}`} key={row.assetUuid} onClick={() => onSelect(row.assetUuid)}>
            <span className="bo-asset-name"><strong>{row.name}</strong><small>{parent || row.assetId}</small></span>
            <span className={`bo-pill ${row.status}`}>{STATUS_LABEL[row.status]}</span>
            <span className="bo-health"><span className="bo-track"><i className={`tone-${healthTone(row.healthIndex)}`} style={{ width: `${row.healthIndex}%` }} /></span><b>{row.healthIndex.toFixed(0)}</b></span>
            <span className="bo-asset-meta"><small>RUL</small><b>{formatRul(row.rulSeconds)}</b></span>
            <span className="bo-asset-meta"><small>{row.faultLabel ? 'Likely fault' : 'Anomaly'}</small><b>{row.faultLabel ? humanize(row.faultLabel) : anomaly.text}{row.faultLabel && row.faultLabelSource === 'simulated' && <small title="This fault model was trained on simulator data"> (simulated)</small>}</b></span>
            <span className="bo-asset-meta"><small>Alerts</small><b className={row.activeAlerts.length ? 'bad' : ''}>{row.activeAlerts.length}</b></span>
            <ChevronRight size={14} />
          </button>;
        })}</div>
      </section>

      <div className="bo-side">
        {children.length > 0 && <section className="ops-panel">
          <div className="ops-panel-head"><h2><Building2 size={16} /> Inside {node?.name}</h2></div>
          <div className="bo-children">{children.map(({ child, counts, avg, total, activeAlerts }) => <button key={child.id} className="bo-child" onClick={() => onSelect(child.id)}>
            <span className="bo-child-top"><strong>{child.name}</strong><small>{kindOf(child)}</small>{activeAlerts > 0 && <em><TriangleAlert size={11} /> {activeAlerts}</em>}</span>
            <StatusBar counts={counts} total={total} />
            <small className="bo-child-meta">{total ? `${total} asset${total > 1 ? 's' : ''} · health ${avg == null ? '—' : avg.toFixed(0)}` : 'No monitored assets'}</small>
          </button>)}</div>
        </section>}

        <section className="ops-panel">
          <div className="ops-panel-head"><h2><TriangleAlert size={16} /> Recent alerts</h2></div>
          {alerts.length ? <div className="bo-alerts">{alerts.map(alert => <button key={alert.id} className="bo-alert" onClick={() => onSelect(alert.assetUuid)}>
            <span className={`bo-dot ${alert.active ? 'bad' : 'good'}`} />
            <span><strong>{humanize(alert.propertyKey)}</strong><small>{alert.assetName} · {alert.active ? 'Raised' : 'Cleared'}</small></span>
            <em title={new Date(alert.eventTime).toLocaleString()}>{ago(alert.eventTime, now)}</em>
          </button>)}</div> : <p className="asset-empty">{inbox.isError ? 'Alert inbox unavailable.' : 'No alerts in this branch.'}</p>}
        </section>

        <section className="ops-panel">
          <div className="ops-panel-head"><h2><Wrench size={16} /> Open work orders</h2></div>
          {openOrders.length ? <div className="bo-alerts">{openOrders.map(order => <button key={order.id} className="bo-alert" onClick={() => onSelect(order.assetUuid)}>
            <span className={`bo-prio ${order.priority}`}>{order.priority}</span>
            <span><strong>{order.title}</strong><small>{order.assetName} · {humanize(order.status)}</small></span>
            <em>{order.dueAt ? `due ${new Date(order.dueAt).toLocaleDateString()}` : ''}</em>
          </button>)}</div> : <p className="asset-empty">{orders.isError ? 'Maintenance API unavailable.' : 'No open work orders.'}</p>}
        </section>
      </div>
    </div>}
    <div className="bo-footer"><button type="button" onClick={() => onOpenTwin(nodeId)}>View this branch in the twin graph <ChevronRight size={13} /></button></div>
  </div>;
}

/* ---------- Manage view: setup progress for every asset in a branch ---------- */
type Check = { label: string; done: boolean; hint: string };
export function BranchSetup({ nodeId, onSelect }: { nodeId: string; onSelect: (id: string) => void }) {
  const { fleet, ids, rows } = useBranch(nodeId);
  const machines = useMemo(() => {
    const fromTree = [...ids].map(byId).filter((item): item is Asset => !!item && item.type === 'Machine');
    const known = new Set(fromTree.map(item => item.id));
    return [...fromTree.map(item => ({ id: item.id, name: item.name, modelId: item.modelId || '' })),
      ...rows.filter(row => !known.has(row.assetUuid)).map(row => ({ id: row.assetUuid, name: row.name, modelId: row.modelId }))];
  }, [ids, rows]);
  const configs = useQueries({ queries: machines.map(machine => ({
    queryKey: twinConfigKey(machine.id), staleTime: 60_000,
    queryFn: () => Promise.all([twinApi.definition(machine.id), twinApi.bindings(machine.id), twinApi.rules(machine.id)]) as Promise<TwinConfig>,
  })) });
  const list = machines.map((machine, index) => {
    const config = configs[index]?.data;
    const live = rows.find(row => row.assetUuid === machine.id);
    const sensors = config?.[0]?.sensors?.length || 0;
    const bindings = Array.isArray(config?.[1]) ? config[1] : [];
    const rules = Array.isArray(config?.[2]) ? config[2] : [];
    const checks: Check[] = [
      { label: 'Asset model', done: !!(machine.modelId || config?.[0]?.modelId), hint: 'Pick a model type on the Details step' },
      { label: 'Sensors', done: sensors > 0, hint: 'Add sensors and their MQTT topics' },
      { label: 'Predictions', done: bindings.some(b => b.sourceKind === 'prediction') || (live?.anomalyScore != null || live?.rulSeconds != null), hint: 'Bind anomaly, RUL and fault outputs' },
      { label: 'Alert rules', done: rules.length > 0, hint: 'Add at least one alert rule' },
      { label: 'Live data', done: !!live && live.status !== 'offline', hint: 'No twin updates in the last few minutes' },
    ];
    return { machine, checks, loading: configs[index]?.isLoading, error: configs[index]?.isError, done: checks.filter(c => c.done).length };
  }).sort((a, b) => a.done - b.done);
  const complete = list.filter(item => item.done === item.checks.length).length;

  return <section className="ops-panel bo-setup">
    <div className="ops-panel-head"><h2><Settings2 size={16} /> Asset setup in this branch</h2><small className="bo-head-note">{list.length ? `${complete} of ${list.length} fully configured` : ''}</small></div>
    {fleet.isError && <p className="bo-error" role="alert">Twin State API unavailable, so setup progress can't be checked.</p>}
    {list.length ? <div className="bo-setup-list">{list.map(({ machine, checks, loading, done }) => <div className="bo-setup-row" key={machine.id}>
      <span className="bo-setup-name"><Cpu size={15} /><span><strong>{machine.name}</strong><small>{loading ? 'Checking…' : `${done} of ${checks.length} steps done`}</small></span></span>
      <span className="bo-setup-progress"><i style={{ width: `${(done / checks.length) * 100}%` }} className={done === checks.length ? 'full' : ''} /></span>
      <span className="bo-checks">{checks.map(check => <span key={check.label} className={check.done ? 'done' : 'todo'} title={check.done ? `${check.label}: done` : check.hint}>
        {check.done ? <CircleCheck size={12} /> : <CircleDashed size={12} />}{check.label}</span>)}</span>
      <button type="button" className={done === checks.length ? 'am-secondary' : 'am-primary'} onClick={() => onSelect(machine.id)}>{done === checks.length ? 'Open' : 'Finish setup'} <ChevronRight size={13} /></button>
    </div>)}</div> : <p className="asset-empty">No assets in this branch yet. Use the <b>+</b> button in the hierarchy to add one.</p>}
  </section>;
}
