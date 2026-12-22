import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, BrainCircuit, CircleCheck, Clock3, Gauge, HeartPulse, Radio, ShieldAlert, Timer, TriangleAlert, Wifi, WifiOff } from 'lucide-react';
import { formatRul, twinApi, twinConfigKey, useFleet, useTwinAlerts, useTwinState, type TwinAlert, type TwinConfig, type TwinRule, type TwinValue } from '../../api/twinState';
import { anomalyView } from '../../api/anomaly';
import './twinStateHealth.css';

/* ---------- formatting helpers ---------- */
const humanize = (key: string) => {
  const text = key.replace(/[_\-.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  return text ? text[0].toUpperCase() + text.slice(1) : key;
};
const asNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
const formatNumber = (value: number) => {
  const abs = Math.abs(value);
  if (abs === 0) return '0';
  if (abs >= 1000) return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (abs >= 100) return value.toFixed(1);
  if (abs >= 1) return value.toFixed(2);
  return value.toPrecision(3);
};
const isAlertValue = (value: unknown) => value === true || value === 'alert' || value === 'true' || value === 1;
const formatValue = (value: unknown) => value == null ? '—' : asNumber(value) != null ? formatNumber(value as number) : typeof value === 'boolean' ? (value ? 'True' : 'False') : String(value);
const timeOf = (entry?: { eventTime?: string; updatedAt?: string } | null) => entry?.eventTime || entry?.updatedAt || '';
const ago = (iso: string, now: number) => {
  if (!iso) return '—';
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (!Number.isFinite(seconds)) return '—';
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${Math.round(seconds)} s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)} h ago`;
  return new Date(iso).toLocaleDateString();
};
const duration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60 ? `${s % 60} s` : ''}`.trim();
  if (s < 86400) return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
  return `${(s / 86400).toFixed(1)} d`;
};
const fullTime = (iso: string) => iso ? new Date(iso).toLocaleString() : '';
const STALE_MS = 5 * 60_000;

type Severity = 'critical' | 'warning' | 'resolved';
const severityOf = (alert: TwinAlert): Severity => !alert.active ? 'resolved' : /critical|fault|trip|failure/i.test(alert.propertyKey || '') ? 'critical' : 'warning';
const severityLabel: Record<Severity, string> = { critical: 'Critical', warning: 'Warning', resolved: 'Resolved' };
const ruleText = (rule?: TwinRule) => rule ? `${humanize(rule.sourceKey)} ${rule.operator} ${formatNumber(rule.threshold)}` : '';

/* ---------- Twin State summary ---------- */
/** Alert history on its own, for layouts that place it separately from the Twin State summary. */
export function TwinAlertHistory({ assetId }: { assetId: string }) {
  const { state } = useTwinState(assetId, true);
  const { alerts, error } = useTwinAlerts(assetId, true);
  const config = useQuery({
    queryKey: twinConfigKey(assetId), staleTime: 60_000, enabled: !!assetId,
    queryFn: () => Promise.all([twinApi.definition(assetId), twinApi.bindings(assetId), twinApi.rules(assetId)]) as Promise<TwinConfig>,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 5000); return () => window.clearInterval(timer); }, []);
  const ruleFor = useMemo(() => new Map((Array.isArray(config.data?.[2]) ? config.data[2] : []).map(rule => [rule.propertyKey, rule])), [config.data]);
  return <section className="tsh tsh-standalone" aria-label="Alert history"><AlertHistory alerts={alerts} error={error} ruleFor={ruleFor} state={state} now={now} /></section>;
}

export default function TwinStateHealth({ assetId, showValues = true, showAlerts = true }: { assetId: string; showValues?: boolean; showAlerts?: boolean }) {
  const { state, error, live, connection } = useTwinState(assetId, true);
  const { alerts, error: alertError } = useTwinAlerts(assetId, true);
  const fleet = useFleet();
  const row = fleet.data?.find(item => item.assetUuid === assetId);
  const config = useQuery({
    queryKey: twinConfigKey(assetId), staleTime: 60_000, enabled: !!assetId,
    queryFn: () => Promise.all([twinApi.definition(assetId), twinApi.bindings(assetId), twinApi.rules(assetId)]) as Promise<TwinConfig>,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 5000); return () => window.clearInterval(timer); }, []);

  const rules = useMemo(() => {
    const list = config.data?.[2];
    return Array.isArray(list) ? list : list && typeof list === 'object' ? Object.entries(list as Record<string, TwinRule>).map(([propertyKey, rule]) => ({ ...rule, propertyKey })) : [];
  }, [config.data]);
  const ruleFor = useMemo(() => new Map(rules.map(rule => [rule.propertyKey, rule])), [rules]);
  const sensorType = useMemo(() => new Map((config.data?.[0]?.sensors || []).map(sensor => [sensor.measurement_key, sensor.measurement_type])), [config.data]);
  const anomalyRule = rules.find(rule => rule.sourceKind === 'prediction' && /anomal/i.test(rule.sourceKey));

  const entries = Object.entries(state || {}) as [string, TwinValue][];
  const measurements = entries.filter(([, v]) => v.sourceKind === 'measurement').sort(([a], [b]) => a.localeCompare(b));
  const predictions = entries.filter(([key, v]) => v.sourceKind === 'prediction' && key !== 'fault_label_source');
  const alertProps = entries.filter(([key, v]) => v.sourceKind !== 'measurement' && v.sourceKind !== 'prediction' && (ruleFor.has(key) || /alert|alarm/i.test(key) || typeof v.value === 'boolean'));
  const otherProps = entries.filter(([key, v]) => v.sourceKind !== 'measurement' && v.sourceKind !== 'prediction' && !alertProps.some(([k]) => k === key));

  const prediction = (pattern: RegExp) => predictions.find(([key]) => pattern.test(key))?.[1];
  const anomalyRaw = row?.anomalyScore ?? prediction(/^anomal/i)?.value;
  const anomaly = anomalyView(anomalyRaw, anomalyRule?.threshold);
  const rulSeconds = row?.rulSeconds ?? asNumber(prediction(/^rul/i)?.value);
  const faultLabel = row?.faultLabel || (prediction(/^fault_?label$/i)?.value as string | undefined) || null;
  const faultHealthy = !!faultLabel && /^(normal|healthy|none)$/i.test(String(faultLabel));
  const simulatedTag = row?.faultClass != null && row.faultLabelSource === 'simulated' ? ' (simulated)' : '';
  const modelVersions = ([['Anomaly', 'anomaly'], ['Fault', 'fault'], ['RUL', 'rul']] as const)
    .filter(([, kind]) => row?.modelVersions?.[kind]).map(([name, kind]) => `${name} v${String(row!.modelVersions![kind]).replace(/^v/i, '')}`);

  const lastUpdate = entries.map(([, v]) => timeOf(v)).filter(Boolean).sort().pop() || (row?.updatedAt || '');
  const stale = !!lastUpdate && now - Date.parse(lastUpdate) > STALE_MS;
  const activeAlertCount = row?.activeAlerts.length ?? alertProps.filter(([, v]) => isAlertValue(v.value)).length;
  const status = row?.status ?? (!state ? 'offline' : activeAlertCount ? 'warning' : 'healthy');
  const statusText = { healthy: 'Healthy', warning: 'Warning', critical: 'Critical', offline: 'Offline' }[status];
  const health = row?.healthIndex;
  const conn = error ? { cls: 'down', icon: WifiOff, text: 'Twin State unavailable' } : live ? { cls: 'live', icon: Wifi, text: 'Live · push' } : state ? { cls: 'poll', icon: Radio, text: 'Polling every 3 s' } : { cls: 'poll', icon: Radio, text: 'Connecting…' };
  const ConnIcon = conn.icon;
  const ring = 2 * Math.PI * 34;

  return <section className="tsh" aria-label="Twin state">
    <header className="tsh-head">
      <div>
        <span className="am-kicker">TWIN STATE</span>
        <h2>Live asset state</h2>
        <p>What the digital twin currently knows about this asset, merged from sensors, ML models and alert rules.</p>
      </div>
      <div className="tsh-head-meta">
        <span className={`tsh-conn ${conn.cls}`} title={connection.message || undefined}><ConnIcon size={13} /> {conn.text}</span>
        <span className={`tsh-updated${stale ? ' stale' : ''}`} title={fullTime(lastUpdate)}><Clock3 size={13} /> {lastUpdate ? `Updated ${ago(lastUpdate, now)}` : 'No updates yet'}{stale ? ' · stale' : ''}</span>
      </div>
    </header>
    {error && <p className="tsh-error" role="alert">{error}</p>}

    <div className="tsh-summary">
      <div className={`tsh-health ${status}`}>
        <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="34" className="track" />
          {health != null && <circle cx="42" cy="42" r="34" className="value" strokeDasharray={ring} strokeDashoffset={ring * (1 - Math.min(Math.max(health, 0), 100) / 100)} />}
        </svg>
        <div className="tsh-health-text"><strong>{health != null ? health.toFixed(0) : '—'}</strong><small>Health</small></div>
        <div className="tsh-health-status"><span className={`tsh-status ${status}`}>{status === 'healthy' ? <CircleCheck size={13} /> : <TriangleAlert size={13} />}{statusText}</span><small>{activeAlertCount ? `${activeAlertCount} active alert${activeAlertCount > 1 ? 's' : ''}` : 'No active alerts'}</small></div>
      </div>
      <Kpi icon={Activity} label="Anomaly score" value={anomaly.text} detail={anomaly.detail} tone={anomaly.level === 'critical' ? 'critical' : anomaly.level === 'warning' ? 'warning' : undefined}
        bar={anomaly.ratio != null ? Math.min(anomaly.ratio / (anomalyRule ? 2 : 1), 1) : undefined} marker={anomalyRule ? 0.5 : undefined} />
      <Kpi icon={ShieldAlert} label="Likely fault" value={(faultLabel && !faultHealthy ? humanize(String(faultLabel)) : row?.faultClass != null ? 'No fault' : 'None detected') + simulatedTag} detail={row?.faultClass == null ? 'No fault prediction yet' : row.faultLabelSource === 'simulated' ? 'Model trained on simulator data' : `Classifier class ${row.faultClass}`} tone={faultLabel && !/normal|healthy|none/i.test(String(faultLabel)) ? 'warning' : undefined} />
      <Kpi icon={Timer} label="Remaining useful life" value={formatRul(rulSeconds)} detail={rulSeconds != null ? `Until predicted failure` : 'No RUL prediction yet'} tone={rulSeconds != null && rulSeconds < 86400 ? 'critical' : rulSeconds != null && rulSeconds < 7 * 86400 ? 'warning' : undefined} />
      <Kpi icon={BrainCircuit} label="Model" value={modelVersions.length ? modelVersions.join(' · ') : '—'} detail={row?.modelId ? `Live versions for ${row.modelId}` : 'Latest prediction source'} />
    </div>

    {alertProps.length > 0 && <div className="tsh-flags" aria-label="Alert properties">
      {alertProps.map(([key, v]) => { const on = isAlertValue(v.value); const rule = ruleFor.get(key); return <span key={key} className={`tsh-flag ${on ? 'on' : 'off'}`} title={rule ? `Rule: ${ruleText(rule)}` : undefined}>
        {on ? <TriangleAlert size={12} /> : <CircleCheck size={12} />}{humanize(key)}<b>{on ? 'Alert' : 'Normal'}</b></span>; })}
    </div>}

    {showValues && <div className="tsh-values">
      <ValueGroup icon={Gauge} title="Sensor readings" empty="No sensor readings yet." now={now}
        items={measurements.map(([key, v]) => ({ key, label: humanize(key), sub: sensorType.get(key) ? humanize(sensorType.get(key) as string) : 'Measurement', value: v }))} />
      <ValueGroup icon={BrainCircuit} title="ML predictions" empty="No predictions yet." now={now}
        items={predictions.map(([key, v]) => ({ key, label: humanize(key), sub: v.modelVersion ? `Model ${v.modelVersion}` : 'Prediction', value: v,
          display: /^anomal/i.test(key) ? anomalyView(v.value, anomalyRule?.threshold).text : /^rul/i.test(key) ? formatRul(asNumber(v.value)) : typeof v.value === 'string' ? humanize(v.value) : undefined }))} />
      {otherProps.length > 0 && <ValueGroup icon={HeartPulse} title="Twin properties" empty="" now={now}
        items={otherProps.map(([key, v]) => ({ key, label: humanize(key), sub: 'Property', value: v }))} />}
    </div>}

    {showAlerts && <AlertHistory alerts={alerts} error={alertError} ruleFor={ruleFor} state={state} now={now} />}
  </section>;
}

function Kpi({ icon: Icon, label, value, detail, tone, bar, marker }: { icon: typeof Activity; label: string; value: string; detail: string; tone?: 'warning' | 'critical'; bar?: number; marker?: number }) {
  return <div className={`tsh-kpi${tone ? ` ${tone}` : ''}`}>
    <span className="tsh-kpi-label"><Icon size={13} /> {label}</span>
    <strong title={value}>{value}</strong>
    {bar != null && <i className="tsh-bar"><span style={{ width: `${Math.max(bar, 0.02) * 100}%` }} />{marker != null && <em style={{ left: `${marker * 100}%` }} title="Alert threshold" />}</i>}
    <small>{detail}</small>
  </div>;
}

function ValueGroup({ icon: Icon, title, items, empty, now }: { icon: typeof Activity; title: string; empty: string; now: number; items: { key: string; label: string; sub: string; value: TwinValue; display?: string }[] }) {
  return <div className="tsh-group">
    <h3><Icon size={14} /> {title}<span>{items.length}</span></h3>
    {items.length ? <div className="tsh-tiles">{items.map(item => {
      const t = timeOf(item.value); const old = !!t && now - Date.parse(t) > STALE_MS;
      return <div className={`tsh-tile${old ? ' stale' : ''}`} key={item.key} title={`${item.key}${t ? ` · ${fullTime(t)}` : ''}`}>
        <span>{item.label}</span>
        <strong>{item.display ?? formatValue(item.value.value)}</strong>
        <small>{item.sub} · {ago(t, now)}</small>
      </div>;
    })}</div> : <p className="tsh-empty">{empty}</p>}
  </div>;
}

/* ---------- Alert history ---------- */
type StatusFilter = 'all' | 'active' | 'cleared';
type SourceFilter = 'all' | 'measurement' | 'prediction';
const PAGE = 12;

function AlertHistory({ alerts, error, ruleFor, state, now }: { alerts: TwinAlert[]; error: string; ruleFor: Map<string, TwinRule>; state: Record<string, TwinValue> | null; now: number }) {
  const [status, setStatus] = useState<StatusFilter>('all');
  const [source, setSource] = useState<SourceFilter>('all');
  const [property, setProperty] = useState('');
  const [showAll, setShowAll] = useState(false);

  const rows = useMemo(() => {
    const ordered = [...alerts].sort((a, b) => (Date.parse(b.eventTime || '') || 0) - (Date.parse(a.eventTime || '') || 0) || (b.id ?? 0) - (a.id ?? 0));
    const seenLatest = new Set<string>();
    return ordered.map((alert, index) => {
      const key = alert.propertyKey || 'alert';
      const latest = !seenLatest.has(key); seenLatest.add(key);
      let end: string | undefined;
      if (alert.active) for (let i = index - 1; i >= 0; i--) { const later = ordered[i]; if ((later.propertyKey || 'alert') === key && !later.active) { end = later.eventTime; break; } if ((later.propertyKey || 'alert') === key) break; }
      const start = Date.parse(alert.eventTime || '');
      const ongoing = !!alert.active && latest && !end;
      return { alert, key, rule: ruleFor.get(key), severity: severityOf(alert), ongoing,
        lasted: alert.active && Number.isFinite(start) ? (end ? duration(Date.parse(end) - start) : ongoing ? duration(now - start) : '—') : '' };
    });
  }, [alerts, ruleFor, now]);

  const properties = [...new Set(rows.map(row => row.key))].sort();
  const activeNow = rows.filter(row => row.ongoing);
  const filtered = rows.filter(row => (status === 'all' || (status === 'active' ? row.alert.active : !row.alert.active))
    && (source === 'all' || row.rule?.sourceKind === source) && (!property || row.key === property));
  const visible = showAll ? filtered : filtered.slice(0, PAGE);
  const raised = rows.filter(row => row.alert.active).length;

  return <div className="tsh-alerts">
    <div className="tsh-alerts-head">
      <div><h3><TriangleAlert size={14} /> Alert history</h3>
        <p>{activeNow.length ? <><b className="tsh-active-count">{activeNow.length} active now</b> · </> : <><b className="tsh-clear-count">All clear</b> · </>}{raised} raised and {rows.length - raised} cleared in the last {rows.length} transitions</p></div>
      <div className="tsh-filters">
        <div className="tsh-seg" role="group" aria-label="Status">{(['all', 'active', 'cleared'] as const).map(item => <button key={item} className={status === item ? 'on' : ''} onClick={() => setStatus(item)}>{item === 'all' ? 'All' : item === 'active' ? 'Raised' : 'Cleared'}</button>)}</div>
        <div className="tsh-seg" role="group" aria-label="Source">{(['all', 'measurement', 'prediction'] as const).map(item => <button key={item} className={source === item ? 'on' : ''} onClick={() => setSource(item)}>{item === 'all' ? 'Any source' : item === 'measurement' ? 'Sensor' : 'ML model'}</button>)}</div>
        <select aria-label="Alert property" value={property} onChange={event => setProperty(event.target.value)}><option value="">All alerts</option>{properties.map(key => <option key={key} value={key}>{humanize(key)}</option>)}</select>
      </div>
    </div>
    {activeNow.length > 0 && <div className="tsh-active-strip">{activeNow.map(row => <span key={row.key} className={`tsh-chip ${row.severity}`}><TriangleAlert size={12} /> {humanize(row.key)} <small>for {row.lasted}</small></span>)}</div>}
    {error && <p className="tsh-error" role="alert">{error}</p>}
    {filtered.length ? <div className="tsh-table" role="table" aria-label="Alert transitions">
      <div className="tsh-tr tsh-th" role="row"><span role="columnheader">Severity</span><span role="columnheader">Alert</span><span role="columnheader">Source</span><span role="columnheader">Event</span><span role="columnheader">Time</span><span role="columnheader">Duration</span></div>
      {visible.map(({ alert, key, rule, severity, ongoing, lasted }, index) => {
        const sourceValue = rule ? state?.[rule.sourceKey]?.value : undefined;
        return <div className={`tsh-tr ${severity}${ongoing ? ' ongoing' : ''}`} role="row" key={alert.id ?? `${key}-${index}`}>
          <span role="cell"><span className={`tsh-sev ${severity}`}>{severityLabel[severity]}</span></span>
          <span role="cell" className="tsh-alert-name"><strong>{humanize(key)}</strong>{rule ? <small>Rule: {ruleText(rule)}{sourceValue != null ? ` · now ${formatValue(sourceValue)}` : ''}</small> : <small>{key}</small>}</span>
          <span role="cell">{rule ? <span className={`tsh-src ${rule.sourceKind}`}>{rule.sourceKind === 'prediction' ? <BrainCircuit size={12} /> : <Gauge size={12} />}{rule.sourceKind === 'prediction' ? 'ML model' : 'Sensor'}</span> : <span className="tsh-muted">—</span>}</span>
          <span role="cell">{alert.active ? <span className="tsh-event raised"><TriangleAlert size={12} /> Raised</span> : <span className="tsh-event cleared"><CircleCheck size={12} /> Cleared</span>}</span>
          <span role="cell" title={fullTime(alert.eventTime || '')}><strong className="tsh-time">{ago(alert.eventTime || '', now)}</strong><small>{fullTime(alert.eventTime || '')}</small></span>
          <span role="cell">{alert.active ? <span className={ongoing ? 'tsh-ongoing' : ''}>{ongoing ? `Ongoing · ${lasted}` : lasted}</span> : <span className="tsh-muted">—</span>}</span>
        </div>;
      })}
    </div> : <p className="tsh-empty">{rows.length ? 'No alerts match these filters.' : 'No alert transitions yet. Alerts appear here when a twin rule marked “Record alert transitions” changes state.'}</p>}
    {filtered.length > PAGE && <button className="tsh-more" onClick={() => setShowAll(value => !value)}>{showAll ? 'Show fewer' : `Show all ${filtered.length}`}</button>}
  </div>;
}
