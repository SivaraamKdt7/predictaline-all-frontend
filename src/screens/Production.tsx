import { useState } from 'react';
import { BarChart3, Factory, Gauge, PackageCheck, PackageX, TimerOff } from 'lucide-react';
import { Title } from '../components/ui';
import { useOee, useSettings } from '../api/ops';
import './fleet.css';
import './condition.css';

const WINDOWS = [{ label: '1 h', hours: 1 }, { label: 'Shift (8 h)', hours: 8 }, { label: '24 h', hours: 24 }, { label: '7 d', hours: 168 }];
const pct = (v: number | undefined | null) => v == null ? '—' : `${(v * 100).toFixed(1)}%`;
const tone = (v: number) => v >= 0.85 ? 'var(--green)' : v >= 0.6 ? 'var(--amber)' : 'var(--red)';

function Ring({ value, label }: { value: number; label: string }) {
  const r = 34, c = 2 * Math.PI * r;
  return <div className="oee-ring"><svg width="84" height="84"><circle cx="42" cy="42" r={r} stroke="var(--surface-3)" strokeWidth="8" fill="none" />
    <circle cx="42" cy="42" r={r} stroke={tone(value)} strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value)} transform="rotate(-90 42 42)" /></svg>
    <strong>{pct(value)}</strong><span>{label}</span></div>;
}

export function Production({ select }: { select: (id: string) => void }) {
  const [hours, setHours] = useState(8);
  const oee = useOee(hours);
  const settings = useSettings();
  const plant = oee.data?.plant;
  const rows = oee.data?.assets || [];
  const reasons = new Map<string, number>();
  rows.forEach(r => r.downtimeReasons.forEach(d => reasons.set(d.reason, (reasons.get(d.reason) || 0) + d.minutes)));
  const pareto = [...reasons.entries()].sort((a, b) => b[1] - a[1]);
  const totalDown = pareto.reduce((a, [, m]) => a + m, 0);
  const costPerHour = Number(settings.data?.['plant.downtimeCostPerHour'] || 0);
  const currency = String(settings.data?.['plant.currency'] || '');
  let cumulative = 0;
  return <div className="pm-page">
    <Title kicker="Production intelligence" title="OEE and downtime" description="Availability × performance × quality per machine, with the reasons behind every stop." />
    <div className="cmx-toolbar">{WINDOWS.map(w => <button key={w.hours} className={`chip ${hours === w.hours ? 'active' : ''}`} onClick={() => setHours(w.hours)}>{w.label}</button>)}</div>
    {oee.error && <div className="fleet-panel fleet-empty">{(oee.error as Error).message}</div>}
    {!plant && !oee.isLoading && !oee.error && <div className="fleet-panel fleet-empty">No production data yet. Machine states and part counts come from PLC connectors, or from the simulator in physics mode.</div>}
    {plant && <section className="fleet-panel"><h2><Factory size={16} /> Plant OEE</h2>
      <div className="oee-rings"><Ring value={plant.oee} label="OEE" /><Ring value={plant.availability} label="Availability" /><Ring value={plant.performance} label="Performance" /><Ring value={plant.quality} label="Quality" />
        <div className="oee-counts"><div><PackageCheck size={16} /> <b>{plant.goodCount.toLocaleString()}</b> good parts</div><div><PackageX size={16} /> <b>{plant.rejectCount.toLocaleString()}</b> rejects</div>
          <div><TimerOff size={16} /> <b>{totalDown.toFixed(0)} min</b> downtime{costPerHour ? ` · ≈ ${currency} ${(totalDown / 60 * costPerHour).toLocaleString(undefined, { maximumFractionDigits: 0 })}` : ''}</div></div></div></section>}
    {rows.length > 0 && <div className="fleet-grid">
      <section className="fleet-panel"><h2><Gauge size={16} /> Machines</h2>
        <table className="fleet-table"><thead><tr><th>Machine</th><th>State</th><th>OEE</th><th>Availability</th><th>Performance</th><th>Quality</th><th>Good / reject</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.assetUuid} onClick={() => select(r.assetUuid)}>
            <td><b>{r.assetName}</b></td>
            <td><span className={`status-dot st-${r.state === 'running' ? 'healthy' : r.state === 'down' ? 'critical' : 'warning'}`} />{r.state}{r.stateReason ? <small className="muted"> · {r.stateReason}</small> : null}</td>
            <td style={{ color: tone(r.oee), fontWeight: 700 }}>{pct(r.oee)}</td>
            {[r.availability, r.performance, r.quality].map((v, i) => <td key={i}><div className="health-bar"><i style={{ width: `${v * 100}%`, background: tone(v) }} /></div><small>{pct(v)}</small></td>)}
            <td>{r.goodCount} / {r.rejectCount}</td></tr>)}</tbody></table></section>
      <section className="fleet-panel"><h2><BarChart3 size={16} /> Downtime Pareto</h2>
        {pareto.length === 0 ? <div className="fleet-empty">No downtime in this window.</div> :
          <div className="pareto">{pareto.map(([reason, minutes]) => { cumulative += minutes;
            return <div key={reason} className="pareto-row"><span title={reason}>{reason}</span>
              <div className="pareto-bar"><i style={{ width: `${minutes / pareto[0][1] * 100}%` }} /></div>
              <b>{minutes.toFixed(0)} min</b><small>{(cumulative / totalDown * 100).toFixed(0)}%</small></div>; })}</div>}
      </section></div>}
  </div>;
}
