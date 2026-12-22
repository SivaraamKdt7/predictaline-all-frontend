import { Activity, AlertTriangle, ClipboardList, Gauge } from 'lucide-react';
import { byId } from '../../data';
import { formatRul, useFleet } from '../../api/twinState';
import { useSeries } from '../../api/historian';
import { useWorkOrders } from '../../api/ops';
import { TrendChart } from '../../components/charts/TrendChart';
import { PredictiveCard } from '../AssetManagement/PredictiveCard';
import '../fleet.css';
import '../condition.css';
import './twin.css';

/** Live side panel for the twin: health, remaining life, what-if, live sensor trends, alerts and open work orders. */
export function TwinInsights({ selected, select, layout = 'side' }: { selected: string; select: (id: string) => void; layout?: 'side' | 'strip' }) {
  const node = byId(selected);
  const machineId = node?.type === 'Machine' ? node.id : node?.parent && byId(node.parent)?.type === 'Machine' ? node.parent : '';
  const fleet = useFleet();
  const row = fleet.data?.find(item => item.assetUuid === machineId);
  const series = useSeries(row?.assetId || '', 30, true);
  const orders = useWorkOrders();
  const open = (orders.data || []).filter(o => o.assetUuid === machineId && o.status !== 'done' && o.status !== 'cancelled');
  if (!machineId || !row) return <aside className={'twin-insights fleet-panel is-' + layout}><h2><Gauge size={16} /> Live twin</h2>
    <div className="fleet-empty">Select a machine (or one of its sensors) to see its live health, remaining life and trends.</div></aside>;
  return <aside className={'twin-insights is-' + layout}>
    <PredictiveCard assetUuid={machineId} />
    <section className="fleet-panel"><h2><Activity size={16} /> Live signals <small className="muted">last 30 min</small></h2>
      <div className="twin-signals">{(series.data?.sensors || []).map(s => { const last = s.points[s.points.length - 1];
        return <div key={s.sensorId} className="twin-signal"><div><b>{s.measurementType}</b><small className="muted"> {s.location || ''}</small>
          <strong>{last ? last.avg.toFixed(2) : '—'} <small>{s.unit}</small></strong></div><TrendChart points={s.points} height={38} compact /></div>; })}
        {(series.data?.sensors || []).length === 0 && <div className="fleet-empty">No recent readings</div>}</div></section>
    <section className="fleet-panel"><h2><AlertTriangle size={16} /> Active alerts</h2>
      {row.activeAlerts.length === 0 ? <div className="fleet-empty">None</div> : row.activeAlerts.map(a =>
        <div key={a.propertyKey} className="fleet-alert"><AlertTriangle size={15} color="var(--red)" /><div><b>{a.propertyKey}</b><small>value {String(a.value)}</small></div></div>)}</section>
    <section className="fleet-panel"><h2><ClipboardList size={16} /> Open work orders</h2>
      {open.length === 0 ? <div className="fleet-empty">None{row.rulSeconds != null && row.rulSeconds < 14 * 86400 ? ` · predicted life ${formatRul(row.rulSeconds)}, consider planning one in Maintenance` : ''}</div> :
        open.map(o => <div key={o.id} className="fleet-alert" onClick={() => select(o.assetUuid)}><ClipboardList size={15} /><div><b>WO-{o.number} {o.title}</b><small>{o.status} · {o.priority}</small></div></div>)}</section>
  </aside>;
}
