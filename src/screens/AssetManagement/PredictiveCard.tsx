import { HeartPulse } from 'lucide-react';
import { formatRul, useFleet } from '../../api/twinState';
import { anomalyView } from '../../api/anomaly';
import { healthColor } from '../Dashboard';
import '../fleet.css';

/** Health index, remaining life, anomaly and likely fault for one asset (what-if lives in the Digital Twin screen). */
export function PredictiveCard({ assetUuid }: { assetUuid: string }) {
  const fleet = useFleet();
  const row = fleet.data?.find(item => item.assetUuid === assetUuid);
  if (!row) return null;
  const r = 40, c = 2 * Math.PI * r;
  return <section className="fleet-panel">
    <h2><HeartPulse size={16} /> Predictive health</h2>
    <div className="pm-card">
      <div className="pm-gauge"><svg width="96" height="96"><circle cx="48" cy="48" r={r} stroke="var(--surface-3)" strokeWidth="9" fill="none" />
        <circle cx="48" cy="48" r={r} stroke={healthColor(row.healthIndex)} strokeWidth="9" fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - row.healthIndex / 100)} /></svg><strong>{row.healthIndex.toFixed(0)}</strong></div>
      <div className="pm-stat"><span>Remaining useful life</span><strong>{formatRul(row.rulSeconds)}</strong></div>
      <div className="pm-stat"><span>Anomaly score</span><strong title={anomalyView(row.anomalyScore).detail}>{anomalyView(row.anomalyScore).text}</strong></div>
      <div className="pm-stat"><span>Likely fault class</span><strong>{row.faultLabel?.replace(/_/g, ' ') || (row.faultClass == null ? '—' : 'No fault')}{row.faultClass != null && row.faultLabelSource === 'simulated' && <small title="This fault model was trained on simulator data"> (simulated)</small>}</strong></div>
      <div className="pm-stat"><span>Active alerts</span><strong>{row.activeAlerts.length}</strong></div>
    </div>
  </section>;
}
