import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, AlertTriangle, Box, CalendarClock, ClipboardList, Crosshair, FlaskConical, Gauge, HeartPulse, Info, Layers, Search, Stethoscope, TrendingDown, TrendingUp, Wrench } from 'lucide-react';
import { byId } from '../../../data';
import { formatRul, twinApi, useAlertInbox, useFleet, useTwinState, fleetApi, type FleetAsset } from '../../../api/twinState';
import { usePredictions, useSeries } from '../../../api/historian';
import { opsApi, useWorkOrders } from '../../../api/ops';
import { anomalyView } from '../../../api/anomaly';
import { TrendChart } from '../../../components/charts/TrendChart';
import { RecommendedAction } from '../../AssetManagement/RecommendedAction';
import { getGeneratedModels } from '../modelService';
import { TwinScene, type TwinComponent } from './TwinScene';
import { TwinTimeline } from './TwinTimeline';
import { useGroundTruthWindow } from './history';
import { FAULT_CHECKS, atTime, humanize, isHealthyCode, lifeAtLoad, matchFaults, predictionsByKind, sensorHealth, sensorKind, severityColor, truthEvents, worst,
  type SensorHealth, type Severity, type TimelineEvent } from './diagnostics';
import '../../condition.css';
import './twinWorkspace.css';

export type WorkspaceTab = 'diagnose' | 'predict' | 'simulate' | 'act';
const TABS: { id: WorkspaceTab; label: string; icon: typeof Box; hint: string }[] = [
  { id: 'diagnose', label: 'Diagnose', icon: Stethoscope, hint: 'Where and why' },
  { id: 'predict', label: 'Predict', icon: TrendingDown, hint: 'Life and fault' },
  { id: 'simulate', label: 'Simulate', icon: FlaskConical, hint: 'What if' },
  { id: 'act', label: 'Act', icon: Wrench, hint: 'Plan the work' },
];
const WINDOWS = [60, 120, 360];
const pct = (v: number) => `${Math.round(v * 100)}%`;
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
const fmt = (v: number | null, unit = '') => v == null ? '—' : `${Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)}${unit ? ' ' + unit : ''}`;
const componentName = (mesh: string) => { const base = mesh.replace(/_+/g, ' ').split(/ - |,/)[0].replace(/\s+/g, ' ').trim(); return base.length > 30 ? base.slice(0, 28) + '…' : base || 'Component'; };
const SEVERITY_TEXT: Record<Severity, string> = { ok: 'Normal', warning: 'Watch', critical: 'Act', unknown: 'No data' };

function machineFor(selected: string) {
  const node = byId(selected);
  if (node?.type === 'Machine') return node.id;
  const parent = node?.parent ? byId(node.parent) : undefined;
  return parent?.type === 'Machine' ? parent.id : '';
}

/** Small multi-line chart for prediction histories (RUL, anomaly), with optional limit lines and the replay cursor. */
function MiniLines({ from, to, lines, max, limits = [], cursor, format }: { from: number; to: number; lines: { points: { t: number; value: number }[]; className: string }[];
  max?: number; limits?: { value: number; label: string }[]; cursor: number | null; format: (v: number) => string }) {
  const W = 360, H = 120, L = 40, B = 16, T = 8;
  const top = max ?? Math.max(1e-6, ...lines.flatMap(l => l.points.map(p => p.value)));
  const x = (t: number) => L + ((t - from) / Math.max(1, to - from)) * (W - L - 4);
  const y = (v: number) => T + (1 - Math.max(0, Math.min(v, top)) / top) * (H - T - B);
  return <svg className="tw-mini" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
    {[0, .5, 1].map(f => <g key={f}><line x1={L} x2={W - 4} y1={y(top * f)} y2={y(top * f)} className="tw-grid" /><text x={L - 4} y={y(top * f) + 3} textAnchor="end">{format(top * f)}</text></g>)}
    {limits.map(l => <g key={l.label}><line x1={L} x2={W - 4} y1={y(l.value)} y2={y(l.value)} className="tw-limit" /><text x={W - 6} y={y(l.value) - 3} textAnchor="end" className="tw-limit-text">{l.label}</text></g>)}
    {lines.map(line => <path key={line.className} className={line.className} d={line.points.filter(p => p.t >= from && p.t <= to).map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')} />)}
    {cursor != null && <line x1={x(cursor)} x2={x(cursor)} y1={T} y2={H - B} className="tw-cursor" />}
  </svg>;
}

/**
 * The Twin workspace: one machine, one screen. Mirror (3D + live state), diagnose (where and why), predict (RUL, fault),
 * simulate (load what-if) and act (work order), with a timeline that replays the run to failure.
 */
export function TwinWorkspace({ selected, select, initialTab = 'diagnose', onEditScene }: { selected: string; select: (id: string) => void; initialTab?: WorkspaceTab; onEditScene: () => void }) {
  const queryClient = useQueryClient();
  const fleet = useFleet();
  const rows = fleet.data || [];
  const fromTree = rows.some(r => r.assetUuid === selected) ? selected : machineFor(selected);
  const row: FleetAsset | undefined = rows.find(r => r.assetUuid === fromTree) || rows[0];
  const uuid = row?.assetUuid || '';
  const assetId = row?.assetId || '';

  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [windowMinutes, setWindowMinutes] = useState(120);
  const [cursor, setCursor] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [focusSensor, setFocusSensor] = useState<string | null>(null);
  const [callouts, setCallouts] = useState(true);
  const live = cursor == null;

  const series = useSeries(assetId, windowMinutes, live);
  const predictions = usePredictions(assetId, windowMinutes, live);
  const truth = useGroundTruthWindow(assetId, windowMinutes, live);
  const { state } = useTwinState(uuid, !!uuid);
  const definition = useQuery({ queryKey: ['twin-definition', uuid], queryFn: () => twinApi.definition(uuid), enabled: !!uuid, staleTime: 60_000 });
  const models = useQuery({ queryKey: ['twin-workspace', 'models'], queryFn: getGeneratedModels, staleTime: 60_000 });
  const alerts = useAlertInbox(false);
  const orders = useWorkOrders();

  const to = live ? Date.now() : Date.parse(series.data?.to || '') || Date.now();
  const from = to - windowMinutes * 60_000;
  const truthRows = truth.data || [];
  const preds = useMemo(() => predictionsByKind(predictions.data || []), [predictions.data]);
  const truthAt = cursor == null ? truthRows[truthRows.length - 1] : atTime(truthRows, p => Date.parse(p.t), cursor);

  // Live values from Twin State, keyed by sensor kind, so the "now" view is as fresh as the WebSocket.
  const liveValues = useMemo(() => {
    const out: Record<string, number | null> = {};
    for (const s of definition.data?.sensors || []) { const v = num(state?.[s.measurement_key]?.value); if (v != null) { out[sensorKind(s.measurement_type)] = v; out[s.measurement_type] = v; } }
    return out;
  }, [definition.data, state]);
  const sensors = useMemo(() => sensorHealth(series.data?.sensors || [], truthRows, cursor, liveValues), [series.data, truthRows, cursor, liveValues]);
  const matches = useMemo(() => matchFaults(sensors), [sensors]);

  // Components = labelled meshes of the 3D models linked to this machine. Each label binds a mesh to a measurement or property.
  const linkedModels = useMemo(() => (models.data || []).filter(m => m.assetId === uuid && m.visible !== false), [models.data, uuid]);
  const { components, placedKinds } = useMemo(() => {
    const out = new Map<string, TwinComponent>(); const placed = new Set<string>();
    for (const model of linkedModels) for (const label of model.labels || []) {
      const id = `${model.id}:${label.meshPath}`;
      const component = out.get(id) || { id, modelId: model.id, meshPath: label.meshPath, name: componentName(label.meshName), severity: 'unknown' as Severity, readings: [] };
      if (label.kind === 'measurement') {
        const type = definition.data?.sensors.find(s => s.measurement_key === label.propertyKey)?.measurement_type || label.propertyKey;
        const kind = sensorKind(type);
        const sensor = sensors.find(s => s.measurementType === type) || sensors.find(s => s.kind === kind && kind !== 'other');
        if (sensor) placed.add(sensor.sensorId);
        component.readings.push({ key: label.id, label: humanize(type), value: fmt(sensor?.value ?? num(state?.[label.propertyKey]?.value), sensor?.unit), z: sensor?.z ?? null, severity: sensor?.severity ?? 'unknown' });
      } else {
        const entry = state?.[label.propertyKey]; const alertOn = entry?.value === true || entry?.value === 'alert';
        const name = definition.data?.properties.find(p => p.key === label.propertyKey)?.name || humanize(label.propertyKey);
        component.readings.push({ key: label.id, label: name, value: entry == null ? '—' : typeof entry.value === 'number' ? fmt(entry.value) : String(entry.value), z: null, severity: typeof entry?.value === 'boolean' ? (alertOn ? 'critical' : 'ok') : 'unknown' });
      }
      component.severity = worst(component.readings.map(r => r.severity));
      out.set(id, component);
    }
    return { components: [...out.values()], placedKinds: placed };
  }, [linkedModels, definition.data, sensors, state]);
  const unplaced = sensors.filter(s => !placedKinds.has(s.sensorId));
  const pickedComponent = components.find(c => c.id === picked) || null;
  const rank = (s: SensorHealth) => Math.abs(s.z ?? 0);
  const worstSensor = [...sensors].sort((a, b) => rank(b) - rank(a))[0];
  const worstComponent = [...components].sort((a, b) => Math.max(0, ...b.readings.map(r => Math.abs(r.z ?? 0))) - Math.max(0, ...a.readings.map(r => Math.abs(r.z ?? 0))))[0];
  const focus = sensors.find(s => s.sensorId === focusSensor) || worstSensor;

  // Timeline events: simulator story + alerts raised + work orders created on this machine.
  const events = useMemo<TimelineEvent[]>(() => [
    ...truthEvents(truthRows),
    ...(alerts.data || []).filter(a => a.assetUuid === uuid && a.active).map(a => ({ t: Date.parse(a.eventTime), kind: 'alert' as const, label: `Alert: ${humanize(a.propertyKey)}` })),
    ...(orders.data || []).filter(o => o.assetUuid === uuid).map(o => ({ t: Date.parse(o.createdAt), kind: 'work_order' as const, label: `WO-${o.number} ${o.title}` })),
  ].filter(e => Number.isFinite(e.t)).sort((a, b) => a.t - b.t), [truthRows, alerts.data, orders.data, uuid]);

  // KPIs: live values from Twin State, or the values at the replay cursor from the historian.
  const valueAt = (kind: string) => { const list = preds[kind] || []; return cursor == null ? list[list.length - 1]?.value ?? null : atTime(list, p => p.t, cursor)?.value ?? null; };
  const rulNow = cursor == null ? row?.rulSeconds ?? null : valueAt('rul');
  const anomalyNow = cursor == null ? num(row?.anomalyScore) : valueAt('anomaly');
  const trueRul = truthAt?.rulSeconds ?? null;
  const topMatch = matches[0];
  const mlFault = row?.faultLabel && !isHealthyCode(row.faultLabel) ? humanize(row.faultLabel) : null;

  // What-if
  // What-if always starts from the current state, even while the timeline is replaying the past.
  const truthLatest = truthRows[truthRows.length - 1];
  const measuredLoad = num(truthLatest?.load);
  const [currentLoad, setCurrentLoad] = useState<number | null>(null);
  const [scenario, setScenario] = useState(0.8);
  const [hours, setHours] = useState(24);
  const loadNow = currentLoad ?? (measuredLoad != null ? Math.round(measuredLoad * 20) / 20 : 1);
  const latestTrueRul = truthLatest?.rulSeconds ?? null;
  const baseline = row?.rulSeconds ?? latestTrueRul;
  const baselineSource = row?.rulSeconds != null ? 'RUL model' : latestTrueRul != null ? 'simulator truth (RUL model not live yet)' : '';
  const scale = 24 / hours;
  const lifeThen = baseline == null ? null : lifeAtLoad(baseline, loadNow, scenario) * scale;
  const lifeBase = baseline == null ? null : baseline * scale;
  const change = baseline == null ? null : lifeAtLoad(baseline, loadNow, scenario) / baseline - 1;
  const failDate = lifeThen == null ? null : new Date(Date.now() + lifeThen * 1000);
  const serverCheck = useMutation({ mutationFn: () => fleetApi.whatIf(uuid, scenario, loadNow) });

  const [createdWo, setCreatedWo] = useState<string>('');
  const createWo = useMutation({ mutationFn: opsApi.createWorkOrder, onSuccess: order => { setCreatedWo(`Work order #${order.number} created`); void queryClient.invalidateQueries({ queryKey: ['work-orders'] }); } });
  const openOrders = (orders.data || []).filter(o => o.assetUuid === uuid && !['done', 'cancelled'].includes(o.status));
  const evidenceText = (topMatch?.evidence || []).map(e => `${humanize(e.kind)} ${e.z >= 0 ? '+' : ''}${e.z.toFixed(1)}σ`).join(', ');
  const planScenario = () => failDate && createWo.mutate({
    asset_uuid: uuid, kind: 'predictive', priority: lifeThen! < 86400 ? 'urgent' : lifeThen! < 7 * 86400 ? 'high' : 'medium', fault_code: row?.faultLabel || topMatch?.code || null,
    title: `Run ${row!.name} at ${pct(scenario)} load and service before ${failDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`,
    description: [`What-if from the digital twin: load ${pct(loadNow)} → ${pct(scenario)}, ${hours} h/day.`, `Remaining life ${formatRul(lifeBase)} → ${formatRul(lifeThen)} (${change! >= 0 ? '+' : ''}${Math.round(change! * 100)}%).`, `Baseline from ${baselineSource}.`].join('\n'),
    due_at: new Date(Date.now() + Math.max(3600, lifeThen! * 0.8) * 1000).toISOString(),
  });
  const inspect = () => createWo.mutate({
    asset_uuid: uuid, kind: 'inspection', priority: worstComponent?.severity === 'critical' ? 'high' : 'medium', fault_code: topMatch?.code || row?.faultLabel || null,
    title: `Inspect ${worstComponent?.name || 'machine'} on ${row!.name}${topMatch ? ` for ${humanize(topMatch.code).toLowerCase()}` : ''}`,
    description: [`Twin diagnosis: ${evidenceText || 'deviation from healthy baseline'}.`, topMatch ? FAULT_CHECKS[topMatch.code] : '', mlFault ? `Fault model: ${mlFault}.` : ''].filter(Boolean).join('\n'),
    due_at: new Date(Date.now() + (worstComponent?.severity === 'critical' ? 1 : 3) * 86400_000).toISOString(),
  });

  if (!row) return <div className="tw-empty"><Gauge size={22} /><div><b>{fleet.isError ? 'Twin State service is not reachable.' : fleet.isPending ? 'Loading machines…' : 'No machines with a live twin yet.'}</b>
    <p>Create a machine in the asset hierarchy, bind its sensors in Twin State and start the simulator; the twin appears here.</p></div></div>;

  const status = row.status;
  return <div className="tw">
    <header className="tw-head">
      <label className="tw-machine"><span>Machine</span>
        <select value={uuid} onChange={e => { select(e.target.value); setPicked(null); setFocusSensor(null); setCursor(null); }}>
          {rows.map(r => <option key={r.assetUuid} value={r.assetUuid}>{r.name} · health {r.healthIndex.toFixed(0)}</option>)}
        </select>
      </label>
      <div className={`tw-status is-${status}`}><i />{cursor == null ? humanize(status) : 'Replay'}</div>
      <div className="tw-kpis">
        <div><span><HeartPulse size={12} /> {cursor == null ? 'Health index' : 'Simulator health'}</span><strong>{cursor == null ? row.healthIndex.toFixed(0) : truthAt ? pct(truthAt.health) : '—'}</strong></div>
        <div><span><CalendarClock size={12} /> Remaining life</span><strong>{formatRul(rulNow)}</strong><small>{rulNow == null ? (trueRul != null ? `truth ${formatRul(trueRul)}` : 'model not live') : trueRul != null ? `truth ${formatRul(trueRul)}` : 'predicted'}</small></div>
        <div><span><Activity size={12} /> Anomaly</span><strong style={{ color: anomalyNow == null ? undefined : anomalyNow >= 0.9 ? 'var(--red)' : anomalyNow >= 0.5 ? 'var(--amber)' : undefined }}>{anomalyView(anomalyNow).text}</strong><small>{anomalyView(anomalyNow).detail.split('(')[0]}</small></div>
        <div><span><Search size={12} /> Diagnosis</span><strong className="tw-kpi-text">{topMatch ? humanize(topMatch.code) : 'Normal pattern'}</strong><small>{topMatch ? `${Math.round(topMatch.score * 100)}% signature match` : 'no sensor beyond 2σ'}</small></div>
        <div><span><Layers size={12} /> {cursor == null ? 'Fault model' : 'True fault'}</span><strong className="tw-kpi-text">{cursor == null ? (mlFault || (row?.faultClass == null ? 'No prediction' : 'No fault')) + (row?.faultClass != null && row.faultLabelSource === 'simulated' ? ' (simulated)' : '') : truthAt ? (isHealthyCode(truthAt.faultCode) ? 'Healthy' : humanize(truthAt.faultCode)) : '—'}</strong></div>
      </div>
      <button type="button" className="tw-ghost" onClick={onEditScene}><Box size={13} /> Scene editor</button>
    </header>

    <div className="tw-body">
      <div className="tw-stage">
        {linkedModels.length ? <TwinScene models={linkedModels} components={components} selected={picked} onPick={id => { setPicked(id); if (id) setTab('diagnose'); }} showCallouts={callouts} />
          : <div className="tw-no-model"><Box size={26} /><b>No 3D model linked to {row.name}</b><p>Link a model and place sensor labels on its parts in the Scene editor. Diagnosis, prediction and what-if below still work without it.</p><button type="button" onClick={onEditScene}>Open scene editor</button></div>}
        <div className="tw-stage-legend">
          {(['ok', 'warning', 'critical'] as Severity[]).map(s => <span key={s}><i style={{ background: severityColor(s) }} />{s === 'ok' ? 'Within 2σ of healthy' : s === 'warning' ? '2–4σ' : 'Beyond 4σ'}</span>)}
          <label><input type="checkbox" checked={callouts} onChange={e => setCallouts(e.target.checked)} /> Callouts</label>
        </div>
        {cursor != null && <div className="tw-replay-badge">REPLAY · {new Date(cursor).toLocaleTimeString()}</div>}
      </div>

      <aside className="tw-panel">
        <nav className="tw-tabs" role="tablist">{TABS.map(({ id, label, icon: Icon, hint }) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}><Icon size={14} /><span>{label}<small>{hint}</small></span></button>)}</nav>
        <div className="tw-panel-body">
          {tab === 'diagnose' && <>
            <section className={`tw-callout is-${worst(sensors.map(s => s.severity))}`}>
              <b>{topMatch ? `Looks like ${humanize(topMatch.code).toLowerCase()}${worstComponent && worstComponent.severity !== 'ok' ? ` at the ${worstComponent.name.toLowerCase()}` : ''}` : worstSensor && worstSensor.severity !== 'ok' && worstSensor.severity !== 'unknown' ? `${humanize(worstSensor.measurementType)} is drifting` : 'All monitored signals are within their healthy range'}</b>
              <p>{topMatch ? `Evidence: ${evidenceText}. ${FAULT_CHECKS[topMatch.code] || ''}` : worstSensor?.z != null ? `Largest deviation: ${humanize(worstSensor.measurementType)} ${worstSensor.z >= 0 ? '+' : ''}${worstSensor.z.toFixed(1)}σ from its healthy baseline.` : 'Waiting for sensor history.'}</p>
              {mlFault && cursor == null && <small>Fault model says: <b>{mlFault}</b>{topMatch ? (mlFault.toLowerCase() === humanize(topMatch.code).toLowerCase() ? ' (agrees)' : ' (differs: confirm on site)') : ''}</small>}
            </section>
            {matches.length > 0 && <section className="tw-card"><h3>Fault signature match</h3>
              {matches.map(m => <div key={m.code} className="tw-match"><span>{humanize(m.code)}</span><i><em style={{ width: pct(m.score) }} /></i><b>{pct(m.score)}</b></div>)}
              <small className="muted">Compares the pattern of deviations with each fault's physical signature. Independent of the trained fault model.</small></section>}
            <section className="tw-card"><h3>{pickedComponent ? pickedComponent.name : 'Components'}{pickedComponent && <button type="button" className="tw-link" onClick={() => setPicked(null)}>Show all</button>}</h3>
              {(pickedComponent ? [pickedComponent] : components).map(c => <button type="button" key={c.id} className={`tw-comp${c.id === picked ? ' on' : ''}`} onClick={() => setPicked(c.id === picked ? null : c.id)}>
                <i style={{ background: severityColor(c.severity) }} /><span><b>{c.name}</b><small>{c.readings.map(r => `${r.label} ${r.value}`).join(' · ')}</small></span><em className={`is-${c.severity}`}>{SEVERITY_TEXT[c.severity]}</em></button>)}
              {!components.length && <p className="muted">No sensor is placed on a 3D part yet. Use the Scene editor to add labels; signals are listed below meanwhile.</p>}
            </section>
            <section className="tw-card"><h3>Signals <small className="muted">{sensors[0]?.baselineFrom === 'healthy-runs' ? 'baseline: healthy periods' : 'baseline: start of window'}</small></h3>
              {(pickedComponent ? sensors.filter(s => pickedComponent.readings.some(r => r.label === humanize(s.measurementType))) : [...sensors].sort((a, b) => rank(b) - rank(a))).map(s =>
                <button type="button" key={s.sensorId} className={`tw-signal${focus?.sensorId === s.sensorId ? ' on' : ''}`} onClick={() => setFocusSensor(s.sensorId)}>
                  <span><b>{humanize(s.measurementType)}</b><small>{s.location || (placedKinds.has(s.sensorId) ? '' : 'not placed on model')}</small></span>
                  <TrendChart points={s.series.points} height={30} compact />
                  <strong>{fmt(s.value, s.unit)}</strong><em className={`is-${s.severity}`}>{s.z == null ? '—' : `${s.z >= 0 ? '+' : ''}${s.z.toFixed(1)}σ`}</em></button>)}
              {!sensors.length && <p className="muted">{series.isError ? (series.error as Error).message : 'No readings in this window.'}</p>}
              {unplaced.length > 0 && components.length > 0 && !pickedComponent && <small className="muted">{unplaced.length} signal{unplaced.length > 1 ? 's are' : ' is'} not placed on a 3D part.</small>}
            </section>
            {focus && <section className="tw-card"><h3>{humanize(focus.measurementType)} <small className="muted">{windowMinutes < 60 ? `${windowMinutes} min` : `${windowMinutes / 60} h`} · band = healthy ±2σ</small></h3>
              <TrendChart points={focus.series.points} height={150} unit={focus.unit} bands={focus.mean != null && focus.sd != null ? [{ from: focus.mean - 2 * focus.sd, to: focus.mean + 2 * focus.sd, color: 'rgba(61,220,151,.12)', label: 'Healthy ±2σ' }] : []}
                overlay={(preds.anomaly || []).map(p => ({ t: new Date(p.t).toISOString(), value: p.value }))} overlayLabel="Anomaly" /></section>}
          </>}

          {tab === 'predict' && <>
            <section className="tw-card"><h3>Remaining useful life <small className="muted">predicted vs simulator truth</small></h3>
              <MiniLines from={from} to={to} cursor={cursor} format={v => formatRul(v)} lines={[
                { points: truthRows.filter(p => p.rulSeconds != null).map(p => ({ t: Date.parse(p.t), value: p.rulSeconds! })), className: 'tw-line-truth' },
                { points: preds.rul || [], className: 'tw-line-pred' }]} />
              <div className="tw-keys"><span><i className="pred" /> RUL model</span><span><i className="truth" /> Simulator truth</span></div>
              {!(preds.rul || []).length && <p className="tw-note"><Info size={13} /> The RUL model has not passed the quality gate yet, so there are no live predictions. The dashed line is the simulator's true remaining life, which is what the model is trained to predict.</p>}
            </section>
            <section className="tw-card"><h3>Anomaly score <small className="muted">calibrated 0–1</small></h3>
              <MiniLines from={from} to={to} cursor={cursor} max={1} format={v => v.toFixed(1)} limits={[{ value: .5, label: 'unusual' }, { value: .9, label: 'very abnormal' }]}
                lines={[{ points: preds.anomaly || [], className: 'tw-line-anomaly' }]} />
            </section>
            <section className="tw-card"><h3>Likely fault</h3>
              <div className="tw-pair"><div><span>Fault model (ML)</span><b>{mlFault || (row.faultClass == null ? 'No prediction' : 'No fault')}{row.faultClass != null && row.faultLabelSource === 'simulated' && <small title="This fault model was trained on simulator data"> (simulated)</small>}</b></div>
                <div><span>Signature match (physics)</span><b>{topMatch ? `${humanize(topMatch.code)} · ${pct(topMatch.score)}` : 'Normal pattern'}</b></div>
                <div><span>Simulator truth</span><b>{truthAt ? (isHealthyCode(truthAt.faultCode) ? 'Healthy' : humanize(truthAt.faultCode)) : '—'}</b></div></div>
              <small className="muted">Showing all three side by side is how you prove the twin to a client: the prediction, the reasoning, and what really happened.</small>
            </section>
          </>}

          {tab === 'simulate' && <>
            <section className="tw-card"><h3>What if we change the load?</h3>
              <div className="tw-sliders">
                <label><span>Running now <b>{pct(loadNow)}</b></span><input type="range" min={0.5} max={1.4} step={0.05} value={loadNow} onChange={e => setCurrentLoad(Number(e.target.value))} />
                  <small>{currentLoad == null && measuredLoad != null ? 'measured from the machine' : currentLoad == null ? 'assumed rated load' : 'set by you'}</small></label>
                <label><span>Scenario <b>{pct(scenario)}</b></span><input type="range" min={0.5} max={1.4} step={0.05} value={scenario} onChange={e => setScenario(Number(e.target.value))} /></label>
                <label><span>Hours per day <b>{hours} h</b></span><input type="range" min={4} max={24} step={1} value={hours} onChange={e => setHours(Number(e.target.value))} /></label>
              </div>
              {baseline == null ? <p className="tw-note"><Info size={13} /> No remaining-life value yet (no RUL prediction and no simulator truth). Start the physics simulation or promote the RUL model.</p> : <>
                <div className="tw-sim-kpis">
                  <div><span>Life now</span><strong>{formatRul(lifeBase)}</strong></div>
                  <div className={change! >= 0 ? 'good' : 'bad'}><span>In scenario</span><strong>{change! >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}{formatRul(lifeThen)}</strong><small>{change! >= 0 ? '+' : ''}{Math.round(change! * 100)}%</small></div>
                  <div><span>Service before</span><strong>{failDate!.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</strong><small>{failDate!.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</small></div>
                </div>
                <div className="tw-bars">{[0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3].map(load => { const life = lifeAtLoad(baseline, loadNow, load) * scale; const tallest = lifeAtLoad(baseline, loadNow, 0.6) * scale;
                  return <button type="button" key={load} className={Math.abs(load - scenario) < 0.001 ? 'on' : Math.abs(load - loadNow) < 0.001 ? 'now' : ''} onClick={() => setScenario(load)} title={`${pct(load)} load: ${formatRul(life)}`}>
                    <i style={{ height: `${Math.max(4, (life / tallest) * 100)}%` }} /><span>{pct(load)}</span></button>; })}</div>
                <small className="muted">Baseline from {baselineSource}. Wear grows with the cube of load (same law as the simulator), so 20% lighter roughly doubles life.</small>
                <div className="tw-actions">
                  {row.rulSeconds != null && <button type="button" className="tw-ghost" onClick={() => serverCheck.mutate()} disabled={serverCheck.isPending}><Crosshair size={13} /> Check with Twin State</button>}
                  <button type="button" className="tw-primary" onClick={planScenario} disabled={createWo.isPending}><ClipboardList size={13} /> Plan maintenance with this scenario</button>
                </div>
                {serverCheck.data && <p className="tw-note"><Info size={13} /> {serverCheck.data.recommendation} (service: {formatRul(serverCheck.data.scenarioRulSeconds * scale)})</p>}
                {serverCheck.isError && <p className="tw-note bad">{(serverCheck.error as Error).message}</p>}
              </>}
              {createWo.isError && <p className="tw-note bad">{(createWo.error as Error).message}</p>}
              {createdWo && <p className="tw-note good"><ClipboardList size={13} /> {createdWo}</p>}
            </section>
          </>}

          {tab === 'act' && <>
            <RecommendedAction assetId={uuid} onOpenTwin={() => setTab('simulate')} />
            {(topMatch || (worstComponent && worstComponent.severity !== 'ok' && worstComponent.severity !== 'unknown')) && <section className="tw-card"><h3>Inspect what the twin found</h3>
              <p className="tw-text">{worstComponent ? <><b>{worstComponent.name}</b>: </> : null}{evidenceText || 'deviation from the healthy baseline'}.</p>
              {topMatch && <p className="tw-text muted">{FAULT_CHECKS[topMatch.code]}</p>}
              <div className="tw-actions"><button type="button" className="tw-primary" onClick={inspect} disabled={createWo.isPending}><Wrench size={13} /> Create inspection work order</button></div>
              {createdWo && <p className="tw-note good"><ClipboardList size={13} /> {createdWo}</p>}
              {createWo.isError && <p className="tw-note bad">{(createWo.error as Error).message}</p>}
            </section>}
            <section className="tw-card"><h3>Open work orders</h3>
              {openOrders.length ? openOrders.map(o => <div key={o.id} className="tw-row"><ClipboardList size={14} /><span><b>WO-{o.number} {o.title}</b><small>{humanize(o.status)} · {o.priority}{o.dueAt ? ` · due ${new Date(o.dueAt).toLocaleDateString()}` : ''}</small></span></div>) : <p className="muted">None</p>}
            </section>
            <section className="tw-card"><h3>Active alerts</h3>
              {row.activeAlerts.length ? row.activeAlerts.map(a => <div key={a.propertyKey} className="tw-row"><AlertTriangle size={14} color="var(--red)" /><span><b>{humanize(a.propertyKey)}</b><small>since {new Date(a.eventTime).toLocaleTimeString()}</small></span></div>) : <p className="muted">None</p>}
            </section>
          </>}
        </div>
      </aside>
    </div>

    <TwinTimeline from={from} to={to} cursor={cursor} onCursor={setCursor} truth={truthRows} anomaly={preds.anomaly || []} events={events}
      windowMinutes={windowMinutes} onWindow={m => { setWindowMinutes(m); setCursor(null); }} windows={WINDOWS} />
  </div>;
}
