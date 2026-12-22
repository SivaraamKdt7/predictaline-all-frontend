import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, Pill, Title } from '../components/ui';
import { fleetApi, SEVERITIES, useAlertInbox, useFleet, type AlertRule, type InboxAlert, type Severity } from '../api/twinState';
import { opsApi, useSettings, type Settings } from '../api/ops';
import './alerts.css';

const ago = (iso: string) => { const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  return s < 60 ? `${Math.round(s)} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} hr ago` : new Date(iso).toLocaleDateString(); };
const rank = (s?: string | null) => Math.max(0, SEVERITIES.indexOf((s || 'high') as Severity));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ML_NAMES: Record<string, string> = { anomaly: 'ML anomaly score', fault: 'ML fault class', rul: 'ML remaining life (RUL)' };
const sourceText = (kind?: string | null, key?: string | null) => !key ? 'Rule' : kind === 'prediction' ? (ML_NAMES[key] || `ML ${key}`) : `Sensor ${key}`;
const fmt = (kind: string, key: string, v: unknown) => typeof v !== 'number' ? String(v) : kind === 'prediction' && key === 'rul' ? `${(v / 3600).toFixed(1)} h` : String(Math.round(v * 1000) / 1000);
const OPS = ['>', '>=', '<', '<=', '==', '!='];

type Tab = 'Active' | 'All' | 'Alert rules' | 'Settings';

export function Alerts({ select, focus, clearFocus }: { select: (id: string) => void; focus?: { ids: string[]; label: string } | null; clearFocus?: () => void }) {
  const [tab, setTab] = useState<Tab>('Active');
  return <><Title kicker="SYSTEM LOGS" title="Alerts" description="Alerts raised by sensor rules and ML predictions. Set severity, popups, sound and email here." />
    <div className="segmented">{(['Active', 'All', 'Alert rules', 'Settings'] as const).map(x => <button className={tab === x ? 'on' : ''} onClick={() => setTab(x)} key={x}>{x}</button>)}
      {focus && tab !== 'Settings' && tab !== 'Alert rules' && <button className="on" onClick={clearFocus} title="Show alerts for every asset">Only {focus.label} ✕</button>}</div>
    {tab === 'Alert rules' ? <AlertRules /> : tab === 'Settings' ? <AlertSettings /> : <AlertList activeOnly={tab === 'Active'} select={select} focus={focus} />}</>;
}

function AlertList({ activeOnly, select, focus }: { activeOnly: boolean; select: (id: string) => void; focus?: { ids: string[] } | null }) {
  const [severity, setSeverity] = useState<'all' | Severity>('all');
  const [created, setCreated] = useState<number[]>([]);
  const queryClient = useQueryClient();
  const inbox = useAlertInbox(activeOnly);
  const order = useMutation({ mutationFn: opsApi.createWorkOrder, onSuccess: (_d, body) => { setCreated(c => [...c, body.source_alert_id || 0]); void queryClient.invalidateQueries({ queryKey: ['work-orders'] }); } });
  const ack = useMutation({ mutationFn: fleetApi.ack, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alert-inbox'] }) });
  const scoped = (inbox.data || []).filter(a => !focus || focus.ids.includes(a.assetUuid));
  const visible = scoped.filter(a => severity === 'all' || a.severity === severity);
  const active = scoped.filter(a => a.active);
  return <>
    <div className="alert-kpis">{[...SEVERITIES].reverse().map(s => <button key={s} className={'alert-kpi ' + s + (severity === s ? ' on' : '')} onClick={() => setSeverity(severity === s ? 'all' : s)}>
      <strong>{active.filter(a => a.severity === s).length}</strong><span>{cap(s)}</span></button>)}
      <div className="alert-kpi"><strong>{active.filter(a => !a.ackedAt).length}</strong><span>Not acknowledged</span></div></div>
    <Card className="alerts-card"><div className="table-head alerts-grid"><span>ASSET</span><span>ALERT</span><span>SEVERITY</span><span>TIME</span><span>ACTION</span></div>
      {visible.map(a => <div className="alert-row alerts-grid" key={a.id}>
        <button onClick={() => select(a.assetUuid)}><strong>{a.assetName}</strong></button>
        <span><b>{a.active ? 'Raised' : 'Cleared'}: {a.propertyKey}</b><br /><small>{sourceText(a.sourceKind, a.sourceKey)} = {fmt(a.sourceKind || '', a.sourceKey || '', a.value)}</small></span>
        <Pill value={cap(a.severity)} />
        <span>{ago(a.eventTime)}{a.ackedAt && <><br /><small>Ack by {a.ackedBy}</small></>}</span>
        <span className="alert-actions">{a.active && !a.ackedAt && <button className="quiet-button" onClick={() => ack.mutate(a.id)}>Acknowledge</button>}
          {a.active && <button className="quiet-button" disabled={created.includes(a.id)} onClick={() => order.mutate({ asset_uuid: a.assetUuid, title: `Investigate ${a.propertyKey} on ${a.assetName}`, priority: rank(a.severity) >= 3 ? 'urgent' : rank(a.severity) === 2 ? 'high' : 'medium', kind: a.sourceKind === 'prediction' ? 'predictive' : 'corrective', source_alert_id: a.id })}>
            {created.includes(a.id) ? 'Work order created' : 'Work order'}</button>}
          {!a.active && <span className="muted">—</span>}</span>
      </div>)}
      {inbox.error && <div className="empty">{(inbox.error as Error).message}</div>}
      {!visible.length && !inbox.error && <div className="empty">No alerts in this view.</div>}
    </Card></>;
}

function AlertRules() {
  const queryClient = useQueryClient();
  const rules = useQuery({ queryKey: ['alert-rules'], queryFn: fleetApi.alertRules });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['alert-rules'] });
  const patch = useMutation({ mutationFn: ({ r, body }: { r: AlertRule; body: Partial<AlertRule> }) => fleetApi.patchAlertRule(r, body), onSuccess: refresh });
  return <>
    <Card className="alert-help"><strong>How alerts are mapped</strong>
      <p>Each alert watches one source on one asset: a <b>sensor</b> (e.g. vibration &gt; 7.1) or an <b>ML prediction</b>: anomaly score (0 to 1, e.g. &gt; 0.8), fault class (e.g. != 0) or remaining life (e.g. RUL &lt; 24 h). When the condition becomes true, an alert is raised with the severity set here; when it becomes false it clears. Rules made in Asset Management show up here too.</p></Card>
    <NewAlert onCreated={refresh} />
    <Card className="alerts-card"><div className="table-head rules-grid"><span>ASSET</span><span>ALERT</span><span>WATCHES</span><span>CONDITION</span><span>SEVERITY</span><span>ON</span></div>
      {(rules.data || []).map(r => <div className="alert-row rules-grid" key={r.assetUuid + r.propertyKey}>
        <strong>{r.assetName}</strong><span>{r.propertyKey}</span><span>{sourceText(r.sourceKind, r.sourceKey)}</span>
        <span className="rule-cond"><select value={r.operator} onChange={e => patch.mutate({ r, body: { operator: e.target.value } })}>{OPS.map(o => <option key={o}>{o}</option>)}</select>
          <input type="number" defaultValue={r.sourceKey === 'rul' && r.sourceKind === 'prediction' ? r.threshold / 3600 : r.threshold} onBlur={e => { const v = Number(e.target.value) * (r.sourceKey === 'rul' && r.sourceKind === 'prediction' ? 3600 : 1); if (Number.isFinite(v) && v !== r.threshold) patch.mutate({ r, body: { threshold: v } }); }} />
          {r.sourceKey === 'rul' && r.sourceKind === 'prediction' && <small>h</small>}</span>
        <select value={r.severity} onChange={e => patch.mutate({ r, body: { severity: e.target.value as Severity } })}>{SEVERITIES.map(s => <option key={s} value={s}>{cap(s)}</option>)}</select>
        <input type="checkbox" checked={r.enabled && r.isAlert} title="Raise alerts from this rule" onChange={e => patch.mutate({ r, body: { isAlert: e.target.checked, enabled: e.target.checked || r.enabled } })} />
      </div>)}
      {patch.error && <div className="empty">{(patch.error as Error).message}</div>}
      {rules.error && <div className="empty">{(rules.error as Error).message}</div>}
      {!rules.data?.length && !rules.error && <div className="empty">No alert rules yet. Add one above.</div>}
    </Card></>;
}

function NewAlert({ onCreated }: { onCreated: () => void }) {
  const fleet = useFleet();
  const [f, setF] = useState({ assetUuid: '', name: '', source: 'prediction:anomaly', operator: '>', threshold: '0.8', severity: 'medium' as Severity });
  const sources = useQuery({ queryKey: ['alert-sources', f.assetUuid], queryFn: () => fleetApi.alertSources(f.assetUuid), enabled: !!f.assetUuid });
  const [kind, key] = f.source.split(':') as ['measurement' | 'prediction', string];
  const isRul = kind === 'prediction' && key === 'rul';
  const create = useMutation({ mutationFn: () => fleetApi.createAlertRule({ assetUuid: f.assetUuid, name: f.name || `${key} ${f.operator} ${f.threshold}`, sourceKind: kind, sourceKey: key,
    operator: f.operator, threshold: Number(f.threshold) * (isRul ? 3600 : 1), severity: f.severity }), onSuccess: () => { setF(x => ({ ...x, name: '' })); onCreated(); } });
  const pick = (source: string) => { const [k, s] = source.split(':');
    const preset = k === 'prediction' ? ({ anomaly: ['>', '0.8', 'medium'], fault: ['!=', '0', 'high'], rul: ['<', '24', 'critical'] } as Record<string, string[]>)[s] : null;
    setF(x => ({ ...x, source, ...(preset ? { operator: preset[0], threshold: preset[1], severity: preset[2] as Severity } : {}) })); };
  return <Card className="new-alert"><strong>New alert</strong>
    <div className="new-alert-fields">
      <label>Asset<select value={f.assetUuid} onChange={e => setF({ ...f, assetUuid: e.target.value })}><option value="">Choose asset</option>{(fleet.data || []).map(a => <option key={a.assetUuid} value={a.assetUuid}>{a.name}</option>)}</select></label>
      <label>Watch<select value={f.source} onChange={e => pick(e.target.value)}>
        <optgroup label="ML predictions">{Object.entries(ML_NAMES).map(([k, v]) => <option key={k} value={`prediction:${k}`}>{v}</option>)}</optgroup>
        <optgroup label="Sensors">{(sources.data?.measurements || []).map(m => <option key={m} value={`measurement:${m}`}>{m}</option>)}</optgroup></select></label>
      <label>Condition<span className="rule-cond"><select value={f.operator} onChange={e => setF({ ...f, operator: e.target.value })}>{OPS.map(o => <option key={o}>{o}</option>)}</select>
        <input type="number" value={f.threshold} onChange={e => setF({ ...f, threshold: e.target.value })} />{isRul && <small>h</small>}</span></label>
      <label>Severity<select value={f.severity} onChange={e => setF({ ...f, severity: e.target.value as Severity })}>{SEVERITIES.map(s => <option key={s} value={s}>{cap(s)}</option>)}</select></label>
      <label>Name<input value={f.name} placeholder="e.g. High anomaly" onChange={e => setF({ ...f, name: e.target.value })} /></label>
      <button className="primary-button" disabled={!f.assetUuid || f.threshold === '' || create.isPending} onClick={() => create.mutate()}>Add alert</button>
    </div>{create.error && <p className="alert-error">{(create.error as Error).message}</p>}</Card>;
}

function AlertSettings() {
  const queryClient = useQueryClient();
  const settings = useSettings();
  const [draft, setDraft] = useState<Settings>({});
  useEffect(() => { if (settings.data) setDraft(settings.data); }, [settings.data]);
  const save = useMutation({ mutationFn: () => opsApi.saveSettings(Object.fromEntries(Object.entries(draft).filter(([k]) => k.startsWith('alerts.')))), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['settings'] }) });
  const test = useMutation({ mutationFn: fleetApi.testEmail });
  const set = (k: string, v: string | number | boolean) => setDraft(d => ({ ...d, [k]: v }));
  const sev = (k: string) => <select value={String(draft[k] ?? 'high')} onChange={e => set(k, e.target.value)}>{SEVERITIES.map(s => <option key={s} value={s}>{cap(s)} and above</option>)}<option value="off">Off</option></select>;
  const txt = (k: string, type = 'text') => <input type={type} value={String(draft[k] ?? '')} onChange={e => set(k, type === 'number' ? Number(e.target.value) : e.target.value)} />;
  return <div className="config-stack">
    <Card><div className="card-head"><div><h2>In-app popup and sound</h2><p>Shown on any screen while the app is open.</p></div></div>
      <div className="config-fields"><label>POPUP FOR{sev('alerts.popupMinSeverity')}</label><label>SOUND FOR (repeats until acknowledged){sev('alerts.soundMinSeverity')}</label>
        <label>TEST<button className="quiet-button" onClick={() => beep()}>Play alert sound</button></label></div></Card>
    <Card><div className="card-head"><div><h2>Email</h2><p>Sent once when an alert is raised. SMTP password comes from the server variable ALERT_SMTP_PASSWORD.</p></div>
      <label className="switch-line"><input type="checkbox" checked={!!draft['alerts.emailEnabled']} onChange={e => set('alerts.emailEnabled', e.target.checked)} /> Enabled</label></div>
      <div className="config-fields"><label>EMAIL FOR{sev('alerts.emailMinSeverity')}</label><label>RECIPIENTS (comma separated){txt('alerts.emailTo')}</label><label>FROM{txt('alerts.smtpFrom')}</label>
        <label>SMTP HOST{txt('alerts.smtpHost')}</label><label>SMTP PORT{txt('alerts.smtpPort', 'number')}</label><label>SMTP USER{txt('alerts.smtpUser')}</label>
        <label className="switch-line"><input type="checkbox" checked={draft['alerts.smtpTls'] !== false} onChange={e => set('alerts.smtpTls', e.target.checked)} /> Use TLS</label></div></Card>
    <div className="modal-actions"><button className="quiet-button" disabled={test.isPending} onClick={() => test.mutate()}>Send test email</button>
      <button className="primary-button" disabled={save.isPending} onClick={() => save.mutate()}>Save alert settings</button></div>
    {(save.error || test.error || settings.error) && <p className="alert-error">{((save.error || test.error || settings.error) as Error).message}</p>}
    {save.isSuccess && <p className="muted">Saved.</p>}{test.isSuccess && <p className="muted">Test email sent.</p>}
  </div>;
}

// --- Popup with sound, mounted once in App so it works on every screen ------------------------
let audio: AudioContext | null = null;
function beep() {
  try {
    audio = audio || new AudioContext();
    [0, 0.25].forEach(t => { const o = audio!.createOscillator(), g = audio!.createGain(); o.frequency.value = 880; o.connect(g); g.connect(audio!.destination);
      g.gain.setValueAtTime(0.2, audio!.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, audio!.currentTime + t + 0.2); o.start(audio!.currentTime + t); o.stop(audio!.currentTime + t + 0.2); });
  } catch { /* audio blocked until the user interacts with the page */ }
}
const reaches = (s: string, min: unknown) => min !== 'off' && rank(s) >= rank(String(min || 'high'));

export function AlertPopups({ openAlerts }: { openAlerts: () => void }) {
  const inbox = useAlertInbox(true);
  const settings = useSettings();
  const queryClient = useQueryClient();
  const seen = useRef<Set<number> | null>(null);
  const [popups, setPopups] = useState<InboxAlert[]>([]);
  const [muted, setMuted] = useState(() => localStorage.getItem('alerts.muted') === '1');
  const ack = useMutation({ mutationFn: fleetApi.ack, onSuccess: (_d, id) => { setPopups(p => p.filter(a => a.id !== id)); void queryClient.invalidateQueries({ queryKey: ['alert-inbox'] }); } });
  useEffect(() => {
    if (!inbox.data || !settings.data) return;
    if (!seen.current) { seen.current = new Set(inbox.data.map(a => a.id)); return; } // don't pop old alerts on page load
    const fresh = inbox.data.filter(a => !seen.current!.has(a.id) && !a.ackedAt && reaches(a.severity, settings.data['alerts.popupMinSeverity']));
    inbox.data.forEach(a => seen.current!.add(a.id));
    if (fresh.length) setPopups(p => [...fresh, ...p].slice(0, 5));
  }, [inbox.data, settings.data]);
  const loud = !muted && popups.some(a => reaches(a.severity, settings.data?.['alerts.soundMinSeverity'] ?? 'critical'));
  useEffect(() => { if (!loud) return; beep(); const t = window.setInterval(beep, 3000); return () => window.clearInterval(t); }, [loud]);
  if (!popups.length) return null;
  const toggleMute = () => { localStorage.setItem('alerts.muted', muted ? '0' : '1'); setMuted(!muted); };
  return <div className="alert-popups">{popups.map(a => <div key={a.id} className={'alert-popup ' + a.severity} role="alert">
    <div><Pill value={cap(a.severity)} /> <strong>{a.assetName}</strong></div>
    <p>{a.propertyKey}: {sourceText(a.sourceKind, a.sourceKey)} = {fmt(a.sourceKind || '', a.sourceKey || '', a.value)}</p>
    <div className="alert-popup-actions"><button className="primary-button" onClick={() => ack.mutate(a.id)}>Acknowledge</button>
      <button className="quiet-button" onClick={() => { setPopups(p => p.filter(x => x.id !== a.id)); openAlerts(); }}>Open alerts</button>
      <button className="quiet-button" onClick={() => setPopups(p => p.filter(x => x.id !== a.id))}>Dismiss</button>
      <button className="quiet-button" onClick={toggleMute} title="Mute alert sound on this computer">{muted ? 'Unmute' : 'Mute'}</button></div>
  </div>)}</div>;
}
