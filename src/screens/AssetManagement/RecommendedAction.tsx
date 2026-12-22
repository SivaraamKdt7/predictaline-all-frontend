import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, ClipboardCheck, FlaskConical, Siren, Wrench, WifiOff } from 'lucide-react';
import { formatRul, useFleet } from '../../api/twinState';
import { opsApi, useWorkOrders } from '../../api/ops';
import { anomalyView } from '../../api/anomaly';
import './recommendedAction.css';

const humanize = (text: string) => { const t = text.replace(/[_\-.]+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : text; };
const NORMAL = /^(normal|healthy|none|ok|no[_ ]?fault)$/i;
type Tone = 'critical' | 'warning' | 'healthy' | 'offline';

/** One clear "what should I do now" card, derived from the asset's live health, RUL, fault and alerts. */
export function RecommendedAction({ assetId, onOpenTwin }: { assetId: string; onOpenTwin: (id: string) => void }) {
  const fleet = useFleet();
  const orders = useWorkOrders();
  const queryClient = useQueryClient();
  const [created, setCreated] = useState<number | null>(null);
  const create = useMutation({ mutationFn: opsApi.createWorkOrder, onSuccess: order => { setCreated(order.number); void queryClient.invalidateQueries({ queryKey: ['work-orders'] }); } });
  const row = fleet.data?.find(item => item.assetUuid === assetId);
  if (!row) return null;

  const fault = row.faultLabel && !NORMAL.test(row.faultLabel) ? humanize(row.faultLabel) : null;
  const rul = row.rulSeconds;
  const alerts = row.activeAlerts.map(alert => humanize(alert.propertyKey));
  const anomaly = anomalyView(row.anomalyScore);
  const reasons: string[] = [];
  if (rul != null) reasons.push(`Predicted remaining life ${formatRul(rul)}`);
  if (fault) reasons.push(`Fault classifier suggests ${fault.toLowerCase()}`);
  if (alerts.length) reasons.push(`Active alert${alerts.length > 1 ? 's' : ''}: ${alerts.join(', ')}`);
  if (row.anomalyScore != null) reasons.push(`Anomaly score ${anomaly.text}`);
  reasons.push(`Health index ${row.healthIndex.toFixed(0)} of 100`);

  let tone: Tone = 'healthy';
  let title = 'No action needed';
  let detail = 'The asset is running within its normal pattern. Keep monitoring.';
  let priority: 'urgent' | 'high' | 'medium' = 'medium';
  let dueDays = 7;
  if (row.status === 'offline') {
    tone = 'offline'; title = 'Check the data connection';
    detail = 'The twin has not received fresh data recently, so health and predictions may be out of date.';
  } else if (rul != null && rul < 86400) {
    tone = 'critical'; priority = 'urgent'; dueDays = 0;
    title = `Plan maintenance now: failure predicted in ${formatRul(rul)}`;
    detail = fault ? `Inspect for ${fault.toLowerCase()} and reduce load until the repair is done.` : 'Reduce load and inspect the asset before the predicted failure window.';
  } else if (row.status === 'critical' || (fault && alerts.length)) {
    tone = 'critical'; priority = 'high'; dueDays = 1;
    title = fault ? `Inspect for ${fault.toLowerCase()}` : `Investigate ${alerts[0] || 'the active alerts'}`;
    detail = 'Several signals point to a developing problem. Schedule an inspection within a day.';
  } else if (rul != null && rul < 14 * 86400) {
    tone = 'warning'; priority = 'medium'; dueDays = Math.max(1, Math.floor((rul / 86400) * 0.8));
    title = `Schedule maintenance within ${dueDays} day${dueDays > 1 ? 's' : ''}`;
    detail = `Remaining life is ${formatRul(rul)}. Planning now avoids an unplanned stop.`;
  } else if (row.status === 'warning' || alerts.length || fault) {
    tone = 'warning'; priority = 'medium'; dueDays = 3;
    title = fault ? `Watch for ${fault.toLowerCase()}` : `Check ${alerts[0] || 'the warning'}`;
    detail = 'Early warning signs. Inspect at the next planned stop.';
  }

  const open = (orders.data || []).find(order => order.assetUuid === assetId && !['done', 'cancelled'].includes(order.status));
  const Icon = tone === 'healthy' ? CircleCheck : tone === 'offline' ? WifiOff : tone === 'critical' ? Siren : Wrench;
  const canOrder = tone === 'critical' || tone === 'warning';
  const submit = () => create.mutate({
    asset_uuid: assetId, title: `${title} (${row.name})`, priority, kind: 'predictive', fault_code: row.faultLabel || null,
    description: reasons.join('\n'), due_at: new Date(Date.now() + dueDays * 86400_000).toISOString(),
  });

  return <section className={`ra ${tone}`} aria-label="Recommended action">
    <div className="ra-icon"><Icon size={22} /></div>
    <div className="ra-body">
      <span className="ra-kicker">RECOMMENDED ACTION</span>
      <h2>{title}</h2>
      <p>{detail}</p>
      <ul>{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
    </div>
    <div className="ra-actions">
      {created != null ? <span className="ra-done"><ClipboardCheck size={14} /> Work order #{created} created</span>
        : open ? <span className="ra-done"><ClipboardCheck size={14} /> Work order #{open.number} is open ({humanize(open.status)})</span>
        : canOrder && <button type="button" className="ra-primary" disabled={create.isPending} onClick={submit}><Wrench size={14} /> {create.isPending ? 'Creating…' : 'Create work order'}</button>}
      {create.isError && <small className="ra-error">{create.error instanceof Error ? create.error.message : 'Could not create the work order.'}</small>}
      <button type="button" className="ra-secondary" onClick={() => onOpenTwin(assetId)}><FlaskConical size={14} /> Try a what-if on the twin</button>
    </div>
  </section>;
}
