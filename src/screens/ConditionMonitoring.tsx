import { anomalyView } from '../api/anomaly';
import { useEffect, useMemo, useState } from 'react';
import { Activity, Boxes, Database, FlaskConical, Gauge, HeartPulse, Radio, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { Title } from '../components/ui';
import { TrendChart, type Band } from '../components/charts/TrendChart';
import { ISO_VIBRATION, stats, useGroundTruth, usePredictions, useSeries, type SensorSeries } from '../api/historian';
import { formatRul, useFleet } from '../api/twinState';
import { healthColor } from './Dashboard';
import { Devices } from './Devices';
import './fleet.css';
import './condition.css';

const RANGES = [{ label: '15 min', minutes: 15 }, { label: '1 h', minutes: 60 }, { label: '6 h', minutes: 360 }, { label: '24 h', minutes: 1440 }, { label: '7 d', minutes: 10080 }];
type Level = 'normal' | 'warning' | 'critical' | 'no_data';

const isVibration = (s: SensorSeries) => /vib/i.test(s.measurementType);
function sensorLevel(s: SensorSeries): Level {
  const st = stats(s.points);
  if (!st) return 'no_data';
  if (isVibration(s) && /mm\/s/i.test(s.unit || 'mm/s')) return st.latest > ISO_VIBRATION.unsatisfactory ? 'critical' : st.latest > ISO_VIBRATION.satisfactory ? 'warning' : 'normal';
  if (!st.sd) return 'normal';
  const z = Math.abs((st.latest - st.mean) / st.sd);
  return z > 3 ? 'critical' : z > 2 ? 'warning' : 'normal';
}
function bandsFor(s: SensorSeries): Band[] {
  if (isVibration(s)) return [
    { from: 0, to: ISO_VIBRATION.good, color: 'var(--green)' }, { from: ISO_VIBRATION.good, to: ISO_VIBRATION.satisfactory, color: 'var(--green)' },
    { from: ISO_VIBRATION.satisfactory, to: ISO_VIBRATION.unsatisfactory, color: 'var(--amber)' }, { from: ISO_VIBRATION.unsatisfactory, to: 1e9, color: 'var(--red)' }];
  const st = stats(s.points);
  if (!st || !st.sd) return [];
  return [{ from: st.mean - 2 * st.sd, to: st.mean + 2 * st.sd, color: 'var(--green)' }];
}

export function ConditionMonitoring({ select }: { select: (id: string) => void }) {
  const fleet = useFleet();
  const [assetUuid, setAssetUuid] = useState('');
  const [search, setSearch] = useState('');
  const [minutes, setMinutes] = useState(60);
  const [live, setLive] = useState(true);
  const [sensorId, setSensorId] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const assets = fleet.data || [];
  useEffect(() => { if (!assetUuid && assets.length) setAssetUuid(assets[0].assetUuid); }, [assets, assetUuid]);
  const asset = assets.find(a => a.assetUuid === assetUuid);
  const series = useSeries(asset?.assetId || '', minutes, live);
  const predictions = usePredictions(asset?.assetId || '', minutes, live);
  const truth = useGroundTruth(asset?.assetId || '', minutes, live);
  const sensors = series.data?.sensors || [];
  useEffect(() => { if (sensors.length && !sensors.some(s => s.sensorId === sensorId)) setSensorId(sensors[0].sensorId); }, [sensors, sensorId]);
  const selected = sensors.find(s => s.sensorId === sensorId);
  const groups = useMemo(() => {
    const map = new Map<string, SensorSeries[]>();
    for (const s of sensors) { const key = s.location || 'General'; map.set(key, [...(map.get(key) || []), s]); }
    return [...map.entries()];
  }, [sensors]);
  const anomalyRaw = (predictions.data || []).filter(p => p.kind === 'anomaly');
  // Raw model scores can exceed 1; scale them to the window's peak so the 0–1 overlay stays readable.
  const anomalyPeak = Math.max(1, ...anomalyRaw.map(p => p.value));
  const anomaly = anomalyRaw.map(p => ({ t: p.t, value: p.value / anomalyPeak }));
  const healthTruth = (truth.data || []).map(p => ({ t: p.t, min: p.health * 100, avg: p.health * 100, max: p.health * 100, n: 1 }));
  const latestTruth = truth.data?.[truth.data.length - 1];
  const levels = sensors.map(sensorLevel);
  const st = selected ? stats(selected.points) : null;
  const visible = assets.filter(a => `${a.name} ${a.assetId}`.toLowerCase().includes(search.toLowerCase()));

  if (advanced) return <div className="pm-page"><div className="cmx-toolbar"><button className="secondary" onClick={() => setAdvanced(false)}>← Back to live condition monitoring</button></div><Devices select={select} /></div>;

  return <div className="pm-page">
    <Title kicker="Condition monitoring" title={asset ? asset.name : 'Condition monitoring'}
      description="Live sensor trends from the historian, with normal bands, ISO vibration zones and ML anomaly overlay."
      action={<button className="secondary" onClick={() => setAdvanced(true)}><Database size={15} /> Lake analysis &amp; rules</button>} />
    <div className="cmx-layout">
      <aside className="fleet-panel cmx-assets">
        <h2><Boxes size={16} /> Assets</h2>
        <label className="cmx-search"><Search size={14} /><input placeholder="Search assets" value={search} onChange={e => setSearch(e.target.value)} /></label>
        {visible.length === 0 && <div className="fleet-empty">No assets</div>}
        {visible.map(a => <button key={a.assetUuid} className={`cmx-asset ${a.assetUuid === assetUuid ? 'active' : ''}`} onClick={() => setAssetUuid(a.assetUuid)}>
          <span className={`status-dot st-${a.status}`} /><span><b>{a.name}</b><small>{a.assetId}</small></span><em style={{ color: healthColor(a.healthIndex) }}>{a.healthIndex.toFixed(0)}</em></button>)}
      </aside>
      <div className="cmx-main">
        <div className="cmx-toolbar">
          {RANGES.map(r => <button key={r.minutes} className={`chip ${minutes === r.minutes ? 'active' : ''}`} onClick={() => setMinutes(r.minutes)}>{r.label}</button>)}
          <label className="chip-toggle"><input type="checkbox" checked={live} onChange={e => setLive(e.target.checked)} /><Radio size={13} /> Live</label>
          {asset && <button className="link" onClick={() => select(asset.assetUuid)}>Open asset →</button>}
        </div>
        {asset && <div className="fleet-kpis">
          <div className="fleet-kpi"><span><HeartPulse size={13} /> Health index</span><strong style={{ color: healthColor(asset.healthIndex) }}>{asset.healthIndex.toFixed(0)}</strong><small>{asset.status}</small></div>
          <div className="fleet-kpi"><span><Gauge size={13} /> Remaining life</span><strong>{formatRul(asset.rulSeconds)}</strong><small>ML prediction</small></div>
          <div className="fleet-kpi"><span><Activity size={13} /> Anomaly</span><strong>{anomalyView(asset.anomalyScore).text}</strong><small>latest window</small></div>
          <div className="fleet-kpi"><span>Sensors</span><strong>{sensors.length}</strong><small>{levels.filter(l => l === 'critical').length} critical · {levels.filter(l => l === 'warning').length} warning</small></div>
          {latestTruth && <div className="fleet-kpi"><span><FlaskConical size={13} /> Simulated truth</span><strong>{Math.round(latestTruth.health * 100)}%</strong><small>{latestTruth.faultCode}{latestTruth.running ? '' : ' · under repair'}</small></div>}
        </div>}
        {series.error && <div className="fleet-panel fleet-empty">{(series.error as Error).message}</div>}
        {selected && <section className="fleet-panel">
          <h2><Activity size={16} /> {selected.measurementType} <small className="muted">· {selected.location || 'General'} · {selected.unit}</small>
            <span className={`cmx-level lv-${sensorLevel(selected)}`}>{sensorLevel(selected).replace('_', ' ')}</span></h2>
          <div style={{ padding: '8px 12px' }}>
            <TrendChart points={selected.points} unit={selected.unit} bands={bandsFor(selected)} overlay={anomaly} overlayLabel={anomalyPeak > 1 ? `anomaly score (raw, scaled to peak ${anomalyPeak.toFixed(1)})` : "anomaly score (0–1, right scale)"} />
          </div>
          {st && <div className="cmx-stats">
            <div><span>Latest</span><b>{st.latest.toFixed(2)}</b></div><div><span>Mean</span><b>{st.mean.toFixed(2)}</b></div>
            <div><span>Std dev</span><b>{st.sd.toFixed(2)}</b></div><div><span>Min</span><b>{st.min.toFixed(2)}</b></div><div><span>Max</span><b>{st.max.toFixed(2)}</b></div>
            <div><span>Trend</span><b className={st.trendPct > 5 ? 'up' : st.trendPct < -5 ? 'down' : ''}>{st.trendPct >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />} {st.trendPct.toFixed(1)}%</b></div>
            <div><span>Samples</span><b>{selected.points.reduce((a, p) => a + p.n, 0)}</b></div>
          </div>}
        </section>}
        {groups.map(([component, list]) => <section key={component} className="fleet-panel">
          <h2><Boxes size={16} /> {component} <small className="muted">component · {list.length} sensors</small></h2>
          <div className="cmx-tiles">{list.map(s => { const sst = stats(s.points); const lv = sensorLevel(s);
            return <button key={s.sensorId} className={`cmx-tile ${s.sensorId === sensorId ? 'active' : ''} lv-border-${lv}`} onClick={() => setSensorId(s.sensorId)}>
              <div className="cmx-tile-head"><b>{s.measurementType}</b><span className={`cmx-level lv-${lv}`}>{lv.replace('_', ' ')}</span></div>
              <strong>{sst ? sst.latest.toFixed(2) : '—'} <small>{s.unit}</small></strong>
              <TrendChart points={s.points} height={46} compact bands={isVibration(s) ? bandsFor(s) : []} />
              <small className="muted">{sst ? `${sst.trendPct >= 0 ? '+' : ''}${sst.trendPct.toFixed(1)}% trend, last ${RANGES.find(r => r.minutes === minutes)?.label}` : 'no data'}</small>
            </button>; })}</div>
        </section>)}
        {healthTruth.length > 1 && <section className="fleet-panel">
          <h2><FlaskConical size={16} /> Simulated machine health (ground truth)</h2>
          <div style={{ padding: '8px 12px' }}><TrendChart points={healthTruth} unit="%" height={140}
            lines={[{ value: 50, color: 'var(--red)', label: 'fault severe' }]} /></div>
        </section>}
        {asset && !series.isLoading && sensors.length === 0 && !series.error && <div className="fleet-panel fleet-empty">No readings for {asset.assetId} in this range. Start the simulator or a connector, and make sure the ingestion service is running.</div>}
      </div>
    </div>
  </div>;
}
