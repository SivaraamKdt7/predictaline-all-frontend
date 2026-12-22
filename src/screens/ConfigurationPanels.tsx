import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, Plug, Plus, Save, ServerCog, SlidersHorizontal, Trash2 } from 'lucide-react';
import { opsApi, useConnectors, useSettings, type Connector, type Settings } from '../api/ops';
import { useFleet } from '../api/twinState';
import { useHierarchyAsset } from '../api/hierarchy/queries';
import './fleet.css';
import './maintenance.css';

const PROTOCOLS: { id: Connector['protocol']; label: string; endpoint: string; address: string }[] = [
  { id: 'opcua', label: 'OPC UA', endpoint: 'opc.tcp://192.168.1.10:4840', address: 'ns=2;s=Motor1.Vibration' },
  { id: 'modbus_tcp', label: 'Modbus TCP', endpoint: '192.168.1.20:502', address: 'holding:40001:float32' },
  { id: 'fanuc_focas', label: 'FANUC CNC (FOCAS2)', endpoint: '192.168.1.30:8193', address: 'spindle_load' },
  { id: 's7', label: 'Siemens S7', endpoint: '192.168.1.40 rack=0 slot=1', address: 'DB1.DBD0' },
  { id: 'mqtt', label: 'MQTT (device publishes directly)', endpoint: 'assets/... (asset topic)', address: '' },
];
const newConnector = (assetUuid: string): Connector => ({ id: crypto.randomUUID(), name: 'New connection', protocol: 'opcua', endpoint: PROTOCOLS[0].endpoint,
  assetUuid, pollMs: 1000, enabled: true, tags: [], options: {}, status: 'not_started', lastError: null, lastSeen: null });

export function ConnectionsPanel() {
  const queryClient = useQueryClient();
  const connectors = useConnectors();
  const fleet = useFleet();
  const [draft, setDraft] = useState<Connector | null>(null);
  const asset = useHierarchyAsset(draft?.assetUuid || '');
  const save = useMutation({ mutationFn: opsApi.saveConnector, onSuccess: () => { setDraft(null); void queryClient.invalidateQueries({ queryKey: ['connectors'] }); } });
  const remove = useMutation({ mutationFn: opsApi.deleteConnector, onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['connectors'] }) });
  const names = new Map((fleet.data || []).map(a => [a.assetUuid, a.name]));
  const proto = PROTOCOLS.find(p => p.id === draft?.protocol);
  return <div className="config-stack">
    <section className="fleet-panel"><h2><Plug size={16} /> Data connections <button className="primary" style={{ marginLeft: 'auto' }} onClick={() => setDraft(newConnector(fleet.data?.[0]?.assetUuid || ''))}><Plus size={14} /> Add connection</button></h2>
      <p className="muted" style={{ padding: '0 16px' }}>Connect PLCs and controllers without code. The edge connector service reads the mapped tags and publishes them as normal asset telemetry, so condition monitoring, the twin and ML work unchanged.</p>
      {connectors.error && <div className="fleet-empty">{(connectors.error as Error).message}</div>}
      {(connectors.data || []).length === 0 && !connectors.error && <div className="fleet-empty">No connections yet.</div>}
      <table className="fleet-table"><tbody>{(connectors.data || []).map(c => <tr key={c.id} onClick={() => setDraft(c)}>
        <td><b>{c.name}</b><br /><small className="muted">{PROTOCOLS.find(p => p.id === c.protocol)?.label} · {c.endpoint}</small></td>
        <td>{names.get(c.assetUuid) || c.assetUuid}</td><td>{c.tags.length} tags · {c.pollMs} ms</td>
        <td>{c.status === 'running' || c.status === 'connected' ? <CheckCircle2 size={15} color="var(--green)" /> : <CircleAlert size={15} color={c.status === 'error' ? 'var(--red)' : 'var(--muted)'} />} {c.enabled ? c.status : 'disabled'}
          {c.lastError && <small className="muted" title={c.lastError}> · {c.lastError.slice(0, 60)}</small>}</td>
        <td><button className="link" onClick={e => { e.stopPropagation(); if (window.confirm(`Delete ${c.name}?`)) remove.mutate(c.id); }}><Trash2 size={14} /></button></td></tr>)}</tbody></table>
    </section>
    {draft && <div className="mt-modal"><form className="fleet-panel mt-form" style={{ width: 'min(760px,100%)' }} onSubmit={e => { e.preventDefault(); save.mutate(draft); }}>
      <h2><Plug size={16} /> {draft.name}</h2>
      <div className="mt-row"><label>Name<input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} required /></label>
        <label>Protocol<select value={draft.protocol} onChange={e => { const p = PROTOCOLS.find(x => x.id === e.target.value)!; setDraft({ ...draft, protocol: p.id, endpoint: p.endpoint }); }}>
          {PROTOCOLS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label></div>
      <div className="mt-row"><label>Endpoint<input value={draft.endpoint} onChange={e => setDraft({ ...draft, endpoint: e.target.value })} required /></label>
        <label>Poll interval (ms)<input type="number" min={100} value={draft.pollMs} onChange={e => setDraft({ ...draft, pollMs: Number(e.target.value) })} /></label></div>
      <div className="mt-row"><label>Asset<select value={draft.assetUuid} onChange={e => setDraft({ ...draft, assetUuid: e.target.value, tags: [] })}>
        {(fleet.data || []).map(a => <option key={a.assetUuid} value={a.assetUuid}>{a.name}</option>)}</select></label>
        <label>Enabled<select value={draft.enabled ? 'yes' : 'no'} onChange={e => setDraft({ ...draft, enabled: e.target.value === 'yes' })}><option value="yes">Yes</option><option value="no">No</option></select></label></div>
      {draft.protocol === 'fanuc_focas' && <small className="muted" style={{ padding: '0 16px' }}>FANUC CNC needs FANUC's licensed FOCAS2 library on the edge gateway. Items: spindle_load, spindle_speed, servo_load:X, motor_temp:1, alarms, run state, part count.</small>}
      {draft.protocol !== 'mqtt' && <div style={{ padding: '0 16px' }}>
        <b style={{ fontSize: 13 }}>Tag mapping</b>
        {draft.tags.map((tag, i) => <div key={i} className="tag-row">
          <input placeholder={proto?.address} value={tag.address} onChange={e => setDraft({ ...draft, tags: draft.tags.map((t, j) => j === i ? { ...t, address: e.target.value } : t) })} />
          <select value={tag.sensorId} onChange={e => setDraft({ ...draft, tags: draft.tags.map((t, j) => j === i ? { ...t, sensorId: e.target.value } : t) })}>
            <option value="">Sensor…</option>{(asset.data?.sensors || []).map(s => <option key={s.id} value={s.id}>{s.name} ({s.unit})</option>)}</select>
          <input type="number" step="any" title="scale" value={tag.scale} onChange={e => setDraft({ ...draft, tags: draft.tags.map((t, j) => j === i ? { ...t, scale: Number(e.target.value) } : t) })} />
          <input type="number" step="any" title="offset" value={tag.offset} onChange={e => setDraft({ ...draft, tags: draft.tags.map((t, j) => j === i ? { ...t, offset: Number(e.target.value) } : t) })} />
          <button type="button" className="link" onClick={() => setDraft({ ...draft, tags: draft.tags.filter((_, j) => j !== i) })}><Trash2 size={14} /></button></div>)}
        <button type="button" className="secondary" onClick={() => setDraft({ ...draft, tags: [...draft.tags, { address: '', sensorId: '', scale: 1, offset: 0 }] })}><Plus size={14} /> Add tag</button>
        <small className="muted" style={{ display: 'block', marginTop: 4 }}>Columns: tag address · sensor · scale · offset (value = raw × scale + offset)</small>
      </div>}
      {save.error && <small style={{ color: 'var(--red)', padding: '0 16px' }}>{(save.error as Error).message}</small>}
      <div className="mt-row" style={{ padding: '0 16px', gap: 8 }}><button type="button" className="secondary" onClick={() => setDraft(null)}>Cancel</button><button className="primary" disabled={save.isPending}>Save connection</button></div>
    </form></div>}
  </div>;
}

const SETTING_GROUPS: { title: string; keys: [string, string][] }[] = [
  { title: 'Health index', keys: [['health.anomalyWeight', 'Anomaly weight (points at score 1.0)'], ['health.alertPenalty', 'Points per active alert'], ['health.faultPenalty', 'Points when a fault is predicted'], ['health.rulWeight', 'RUL weight (points)'], ['health.rulHorizonDays', 'RUL horizon (days)']] },
  { title: 'Status thresholds', keys: [['status.warningBelow', 'Warning below health'], ['status.criticalBelow', 'Critical below health'], ['status.staleSeconds', 'Offline after (seconds without data)']] },
  { title: 'Vibration zones (ISO 10816 / 20816, mm/s RMS)', keys: [['vibration.isoClass', 'Machine class'], ['vibration.goodMax', 'Zone A/B limit'], ['vibration.satisfactoryMax', 'Zone B/C limit'], ['vibration.unsatisfactoryMax', 'Zone C/D limit']] },
  { title: 'Plant', keys: [['plant.name', 'Plant name'], ['plant.shiftHours', 'Shift length (hours)'], ['plant.currency', 'Currency'], ['plant.downtimeCostPerHour', 'Downtime cost per hour'], ['maintenance.autoCreateFromCritical', 'Auto-create work order on critical (true/false)']] },
];

export function SettingsPanel() {
  const queryClient = useQueryClient();
  const settings = useSettings();
  const [values, setValues] = useState<Settings>({});
  useEffect(() => { if (settings.data) setValues(settings.data); }, [settings.data]);
  const save = useMutation({ mutationFn: opsApi.saveSettings, onSuccess: data => { queryClient.setQueryData(['settings'], data); void queryClient.invalidateQueries({ queryKey: ['fleet'] }); } });
  const parse = (key: string, raw: string): string | number | boolean => typeof settings.data?.[key] === 'number' ? Number(raw) : typeof settings.data?.[key] === 'boolean' ? raw === 'true' : raw;
  return <div className="config-stack">
    {settings.error && <div className="fleet-panel fleet-empty">{(settings.error as Error).message}</div>}
    {SETTING_GROUPS.map(group => <section key={group.title} className="fleet-panel"><h2><SlidersHorizontal size={16} /> {group.title}</h2>
      <div className="settings-grid">{group.keys.map(([key, label]) => <label key={key}>{label}
        <input value={String(values[key] ?? '')} onChange={e => setValues({ ...values, [key]: parse(key, e.target.value) })} /></label>)}</div></section>)}
    <div><button className="primary" onClick={() => save.mutate(values)} disabled={save.isPending}><Save size={14} /> Save settings</button>
      {save.isSuccess && <span className="muted" style={{ marginLeft: 8 }}>Saved. Health scores use the new weights immediately.</span>}
      {save.error && <span style={{ color: 'var(--red)', marginLeft: 8 }}>{(save.error as Error).message}</span>}</div>
  </div>;
}

const SERVICES = [
  { name: 'Application API', url: (import.meta.env.VITE_APPLICATION_API_BASE_URL || 'http://localhost:18081') + '/health', role: 'Asset models and hierarchy' },
  { name: 'Twin State API + WebSocket', url: (import.meta.env.VITE_TWIN_STATE_API_URL || 'http://localhost:18082') + '/health', role: 'Live state, alerts, work orders, OEE, connectors' },
  { name: 'Historian API', url: (import.meta.env.VITE_HISTORIAN_API_URL || 'http://localhost:18085') + '/health', role: 'Time-series history for condition monitoring' },
  { name: 'ML API', url: (import.meta.env.VITE_ML_API_URL || 'http://localhost:18080').replace(/\/api\/v1\/?$/, '') + '/health', role: 'Models, Fault Lab, pipelines' },
];

export function PlatformPanel() {
  const status = useQuery({ queryKey: ['service-health'], refetchInterval: 15000, queryFn: async () => Promise.all(SERVICES.map(async s => {
    const started = performance.now();
    try { const r = await fetch(s.url); return { ...s, ok: r.ok, ms: Math.round(performance.now() - started) }; }
    catch { return { ...s, ok: false, ms: null as number | null }; }
  })) });
  return <div className="config-stack"><section className="fleet-panel"><h2><ServerCog size={16} /> Platform services</h2>
    <table className="fleet-table"><tbody>{(status.data || SERVICES.map(s => ({ ...s, ok: false, ms: null }))).map(s => <tr key={s.name}>
      <td><span className={`status-dot ${s.ok ? 'st-healthy' : 'st-critical'}`} /><b>{s.name}</b><br /><small className="muted">{s.role}</small></td>
      <td><code>{s.url.replace('/health', '')}</code></td><td>{s.ok ? `up · ${s.ms} ms` : 'unreachable'}</td></tr>)}</tbody></table>
    <p className="muted" style={{ padding: '0 16px 12px' }}>Other services: MQTT broker :1883, Airflow :18084, MLflow :5000, simulator :18501. Set the frontend URLs with VITE_* variables in .env.</p>
  </section></div>;
}
