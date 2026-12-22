import { anomalyView } from '../api/anomaly';
import { useState } from "react";
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Bot, CalendarDays, ChevronRight, Factory, Gauge, HeartPulse, RefreshCw, Settings2, Wrench } from "lucide-react";
import { byId } from "../data";
import { Spark } from "../components/ui";
import { TrendChart } from "../components/charts/TrendChart";
import { formatRul, twinDisplayValue, useAlertInbox, useFleet, useTwinState, type FleetAsset } from '../api/twinState';
import { stats, useSeries } from '../api/historian';

type Props = { select: (id: string) => void; openAlerts: () => void; openAI: () => void };
export const healthColor = (score: number) => score >= 75 ? 'var(--green)' : score >= 50 ? 'var(--amber)' : 'var(--red)';
const RANGES: Record<string, number> = { "Last Hour": 60, "Last 24 Hours": 1440, "Last 7 Days": 10080 };
const ago = (iso: string | null) => {
  if (!iso) return 'no data';
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  return s < 60 ? `${Math.round(s)} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`;
};
const atRisk = (m: FleetAsset) => m.status === 'warning' || m.status === 'critical';

const statusText = (m: FleetAsset) => m.status === 'healthy' ? 'Healthy' : m.status === 'offline' ? 'Offline' : m.status === 'critical' ? 'Critical' : 'At Risk';

function MachineTwinState({ assetId, status }: { assetId: string; status: string }) {
  const { state } = useTwinState(assetId, true, 3000, 'summary');
  if (!state || !Object.keys(state).length) return null;
  return <div className="ops-machine-twin"><small>LIVE TWIN STATE · {status}</small>{Object.entries(state).slice(0, 3).map(([key, value]) => <span key={key}>{key}: <strong>{twinDisplayValue(value)}</strong></span>)}</div>;
}

function ConditionTrends({ machine, minutes, range }: { machine?: FleetAsset; minutes: number; range: string }) {
  const series = useSeries(machine?.assetId || '', minutes, true);
  const sensors = (series.data?.sensors || []).slice(0, 3);
  return <section className="ops-panel ops-trends">
    <div className="ops-panel-head"><h2><Activity size={17} /> Key Condition Trends <span>— {machine ? machine.name : 'no asset'}</span></h2><span className="ops-small-note">{range}</span></div>
    <div className="ops-trend-grid">
      {sensors.length === 0 && [0, 1, 2].map(i => <div className="ops-trend" key={i}><div><strong>Waiting for data</strong><span>—</span></div>
        <div className="ops-trend-value"><b>—</b></div><Spark index={i} /><div className="ops-axis"><span>Start the simulator or a connector</span></div></div>)}
      {sensors.map(s => { const st = stats(s.points); const up = (st?.trendPct || 0) > 0; const warn = Math.abs(st?.trendPct || 0) > 10;
        return <div className="ops-trend" key={s.sensorId}>
          <div><strong>{s.measurementType}{s.location ? ` · ${s.location}` : ''}</strong><span>{s.unit}</span></div>
          <div className="ops-trend-value"><b>{st ? st.latest.toFixed(2) : '—'}</b>
            <span className={warn ? "warn-text" : "good-text"}>{up ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />} {st ? `${st.trendPct >= 0 ? '+' : ''}${st.trendPct.toFixed(1)}%` : ''}</span></div>
          <TrendChart points={s.points} height={54} compact />
          <div className="ops-axis"><span>{s.points[0] ? new Date(s.points[0].t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span><span>Now</span></div>
        </div>; })}
    </div>
  </section>;
}

export default function Dashboard({ select, openAlerts, openAI }: Props) {
  const [filter, setFilter] = useState<"All" | "Healthy" | "At Risk">("All");
  const [range, setRange] = useState("Last 24 Hours");
  const fleet = useFleet();
  const inbox = useAlertInbox(true);
  const machines = fleet.data || [];
  const online = machines.filter(m => m.status !== 'offline');
  const avg = online.length ? online.reduce((a, m) => a + m.healthIndex, 0) / online.length : null;
  const healthy = machines.filter(m => m.status === 'healthy').length;
  const risk = machines.filter(atRisk).length;
  const critical = machines.filter(m => m.status === 'critical').length;
  const failing = machines.filter(m => m.rulSeconds != null && m.rulSeconds < 7 * 86400).length;
  const plant = machines[0]?.parentId ? byId(machines[0].parentId) : undefined;
  const root = (() => { let n = plant; while (n?.parent) n = byId(n.parent); return n; })();
  const summaries = [
    { label: "Fleet Health", value: avg == null ? '—' : `${avg.toFixed(1)}%`, detail: `Across ${online.length} reporting assets`, icon: HeartPulse, style: "good" },
    { label: "Healthy Devices", value: `${healthy} / ${machines.length}`, detail: machines.length ? `${(healthy / machines.length * 100).toFixed(1)}% of fleet` : 'No assets yet', icon: Gauge, style: "good" },
    { label: "At Risk", value: String(risk), detail: "Require review", icon: AlertTriangle, style: risk ? "warn" : "good" },
    { label: "In Alert", value: String((inbox.data || []).length), detail: `${critical} critical assets`, icon: Activity, style: (inbox.data || []).length ? "bad" : "good" },
    { label: "Predicted Failures (7d)", value: String(failing), detail: "From remaining-life models", icon: CalendarDays, style: failing ? "bad" : "good" },
  ];
  const filtered = machines.filter(m => filter === "All" || (filter === "Healthy" ? !atRisk(m) : atRisk(m)));
  const insights = machines.filter(m => (m.rulSeconds != null && m.rulSeconds < 14 * 86400) || m.faultLabel || (m.anomalyScore ?? 0) > 0.6).slice(0, 4);
  const areas = new Map<string, FleetAsset[]>();
  machines.forEach(m => { const key = m.parentId || 'unassigned'; areas.set(key, [...(areas.get(key) || []), m]); });
  const worst = online[0] || machines[0];

  return (
    <div className="ops-dashboard">
      <div className="ops-crumb">{root?.name || 'Plant'} <ChevronRight size={12} /> Dashboard</div>
      <div className="ops-title">
        <div>
          <div className="page-title-heading"><span className="kicker">PLANT OPERATIONS</span><h1>{root?.name ? `${root.name} Maintenance Dashboard` : 'Maintenance Dashboard'}</h1></div>
          <p>Fleet health, machine condition, and predictive insights in real time.</p>
        </div>
        <div className="ops-title-actions">
          <span>{fleet.error ? 'Twin State API unreachable' : 'Live data'}</span>
          <RefreshCw size={14} />
          <select aria-label="Dashboard time range" value={range} onChange={(e) => setRange(e.target.value)}>
            {Object.keys(RANGES).map(r => <option key={r}>{r}</option>)}
          </select>
        </div>
      </div>
      <div className="ops-summary">
        {summaries.map((s, i) => (
          <div className={"ops-summary-card " + s.style + (i === 0 ? " hero" : "")} key={s.label}>
            <div className="ops-summary-label"><s.icon size={19} /><strong>{s.label}</strong></div>
            <div className="ops-summary-bottom"><b>{s.value}</b>{i === 0 && <Spark index={1} />}</div>
            <small>{s.detail}</small>
          </div>
        ))}
      </div>
      <div className="ops-layout">
        <section className="ops-panel ops-machines">
          <div className="ops-panel-head">
            <h2><Factory size={17} /> Key Machines <span>— Fleet Status</span></h2>
            <div className="ops-filter">
              {(["All", "Healthy", "At Risk"] as const).map((x) => (
                <button className={filter === x ? "active" : ""} onClick={() => setFilter(x)} key={x}>
                  {x} ({x === "All" ? machines.length : x === "Healthy" ? machines.filter(m => !atRisk(m)).length : risk})
                </button>
              ))}
            </div>
          </div>
          <div className="ops-machine-grid">
            {filtered.length === 0 && <p className="muted" style={{ padding: 12, fontSize: 11 }}>{fleet.error ? 'Twin State API is not reachable. Start the backend containers.' : 'No machines yet. Add assets in the hierarchy.'}</p>}
            {filtered.map((m) => (
              <button className="ops-machine" key={m.assetUuid} onClick={() => select(m.assetUuid)}>
                <div className="machine-art"><span>⚙</span></div>
                <div className="machine-body">
                  <div className="machine-name">
                    <strong>{m.name}</strong>
                    <span className={"ops-status " + (m.status === 'healthy' ? "healthy" : "warning")}>{statusText(m)}</span>
                  </div>
                  <small>{byId(m.parentId || "")?.name || m.assetId}</small>
                  <div className="machine-stats">
                    <div><span>Health</span><b className={m.status === 'healthy' ? "good-text" : "warn-text"}>{m.healthIndex.toFixed(1)}%</b></div>
                    <div><span>RUL</span><b className={m.rulSeconds != null && m.rulSeconds < 7 * 86400 ? "warn-text" : ""}>{formatRul(m.rulSeconds)}</b></div>
                    <div><span>Anomaly</span><b>{anomalyView(m.anomalyScore).text}</b></div>
                  </div>
                  <MachineTwinState assetId={m.assetUuid} status={statusText(m)} />
                </div>
              </button>
            ))}
          </div>
        </section>
        <div className="ops-side">
          <section className="ops-panel">
            <div className="ops-panel-head">
              <h2><AlertTriangle size={17} className="warn-text" /> Attention ({(inbox.data || []).length})</h2>
              <button className="ops-link" onClick={openAlerts}>View All <ChevronRight size={13} /></button>
            </div>
            {(inbox.data || []).length === 0 && <p className="muted" style={{ padding: 11, fontSize: 10 }}>No active alerts.</p>}
            {(inbox.data || []).slice(0, 4).map(a => (
              <button className="ops-attention" key={a.id} onClick={() => select(a.assetUuid)}>
                <span className="severity critical">Alert</span>
                <span><b>{a.assetName} · {a.propertyKey}</b><small>Value {String(a.value)}</small></span>
                <em>{ago(a.eventTime)}</em>
              </button>
            ))}
          </section>
          <section className="ops-panel">
            <div className="ops-panel-head">
              <h2><Bot size={17} className="good-text" /> AI Insights</h2>
              <button className="ops-link" onClick={openAI}>Open AI Center <ChevronRight size={13} /></button>
            </div>
            {insights.length === 0 && <p className="muted" style={{ padding: 11, fontSize: 10 }}>No predicted risks. Insights appear when models flag anomalies, faults or short remaining life.</p>}
            {insights.map(m => (
              <button key={m.assetUuid} className={"ops-insight " + (m.status === 'critical' ? '' : 'amber')} onClick={() => select(m.assetUuid)}>
                {m.faultLabel ? <Wrench size={15} /> : <Activity size={15} />} {m.name}: {m.faultLabel ? `likely ${m.faultLabel.replace(/_/g, ' ')}${m.faultLabelSource === 'simulated' ? ' (simulated)' : ''}` : 'abnormal behaviour'}{m.rulSeconds != null ? `, about ${formatRul(m.rulSeconds)} remaining` : ''}
              </button>
            ))}
          </section>
        </div>
        <ConditionTrends machine={worst} minutes={RANGES[range]} range={range} />
        <section className="ops-panel ops-health">
          <div className="ops-panel-head"><h2><Settings2 size={17} /> Fleet Health by Area</h2></div>
          {areas.size === 0 && <p className="muted" style={{ padding: 11, fontSize: 10 }}>No data yet.</p>}
          {[...areas.entries()].map(([id, list]) => { const value = list.reduce((a, m) => a + m.healthIndex, 0) / list.length;
            return <div className="ops-area" key={id}><div><span>{byId(id)?.name || 'Unassigned'}</span><strong>{value.toFixed(1)}%</strong></div>
              <i><span style={{ width: `${value}%`, background: healthColor(value) }} /></i></div>; })}
        </section>
      </div>
    </div>
  );
}
