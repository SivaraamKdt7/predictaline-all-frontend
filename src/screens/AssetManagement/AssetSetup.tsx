import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, BrainCircuit, Check, ChevronLeft, ChevronRight, Cpu, Pencil, Plus, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { TwinApiError, formatRul, twinApi, twinConfigKey, useTwinState, type TwinBinding, type TwinConfig, type TwinDefinition, type TwinProperty, type TwinRule } from '../../api/twinState';
import { anomalyView } from '../../api/anomaly';
import './assetSetup.css';

/* ---------- shared helpers ---------- */
type Kind = 'number' | 'string' | 'boolean';
const kindOf = (dataType = ''): Kind => /bool/i.test(dataType) ? 'boolean' : /number|float|double|int|decimal/i.test(dataType) ? 'number' : 'string';
const humanize = (text: string) => { const t = text.replace(/[_\-.]+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : text; };
const asList = <T,>(value: unknown): T[] => Array.isArray(value) ? value as T[] : [];
const errorText = (cause: unknown, fallback: string) => cause instanceof TwinApiError ? cause.message : cause instanceof Error ? cause.message : fallback;

/** ML outputs the platform publishes, and the model property each one is written to. */
const PREDICTIONS = [
  { key: 'anomaly_score', kind: 'anomaly', label: 'Anomaly score', help: 'How unusual the current behaviour is. Higher means more unusual.' },
  { key: 'fault_class', kind: 'fault', label: 'Fault class', help: 'The most likely fault type from the classifier.' },
  { key: 'rul_estimate', kind: 'rul', label: 'Remaining useful life', help: 'Predicted time until failure, in seconds.' },
] as const;
const PREDICTION_SOURCES = [{ key: 'anomaly', label: 'Anomaly score' }, { key: 'rul', label: 'Remaining useful life' }, { key: 'fault', label: 'Fault class' }];

function useTwinConfig(assetId: string) {
  return useQuery({
    queryKey: twinConfigKey(assetId), staleTime: 60_000, enabled: !!assetId,
    queryFn: () => Promise.all([twinApi.definition(assetId), twinApi.bindings(assetId), twinApi.rules(assetId)]) as Promise<TwinConfig>,
  });
}

/* ---------- guided setup shell ---------- */
type StepId = 'details' | 'predictions' | 'alerts';
export function AssetSetup({ assetId, details }: { assetId: string; details: ReactNode }) {
  const config = useTwinConfig(assetId);
  const [step, setStep] = useState<StepId>('details');
  const definition = config.data?.[0];
  const bindings = asList<TwinBinding>(config.data?.[1]);
  const rules = asList<TwinRule>(config.data?.[2]);
  const sensorCount = definition?.sensors?.length || 0;
  const predictionCount = bindings.filter(b => b.sourceKind === 'prediction').length;
  const steps: { id: StepId; label: string; icon: typeof Cpu; done: boolean; summary: string }[] = [
    { id: 'details', label: 'Asset & sensors', icon: Cpu, done: !!definition?.modelId && sensorCount > 0, summary: definition ? `${sensorCount} sensor${sensorCount === 1 ? '' : 's'} · ${definition.modelId}` : 'Name, model and MQTT topics' },
    { id: 'predictions', label: 'ML predictions', icon: BrainCircuit, done: predictionCount > 0, summary: `${predictionCount} of ${PREDICTIONS.length} enabled` },
    { id: 'alerts', label: 'Alerts & properties', icon: BellRing, done: rules.length > 0, summary: rules.length ? `${rules.length} rule${rules.length > 1 ? 's' : ''} set` : 'No alerts yet' },
  ];
  const index = steps.findIndex(s => s.id === step);
  const doneCount = steps.filter(s => s.done).length;

  return <div className="as">
    <div className="as-progress">
      <div className="as-progress-head">
        <div><span className="am-kicker">GUIDED SETUP</span><h2>{doneCount === steps.length ? 'This asset is fully set up' : `Set up this asset · ${doneCount} of ${steps.length} done`}</h2></div>
        <span className="as-bar"><i style={{ width: `${(doneCount / steps.length) * 100}%` }} /></span>
      </div>
      <ol className="as-steps">{steps.map((s, i) => { const Icon = s.icon; return <li key={s.id}>
        <button type="button" className={`${s.id === step ? 'current' : ''} ${s.done ? 'done' : ''}`} aria-current={s.id === step ? 'step' : undefined} onClick={() => setStep(s.id)}>
          <span className="as-step-num">{s.done ? <Check size={13} /> : i + 1}</span>
          <span className="as-step-text"><strong><Icon size={13} /> {s.label}</strong><small>{s.summary}</small></span>
        </button></li>; })}</ol>
    </div>
    {config.isError && step !== 'details' && <p className="am-error" role="alert">{errorText(config.error, 'Could not load the twin configuration.')}</p>}

    <div className="as-body">
      {step === 'details' && details}
      {step === 'predictions' && <PredictionsStep assetId={assetId} definition={definition} bindings={bindings} rules={rules} />}
      {step === 'alerts' && <AlertRulesStep assetId={assetId} definition={definition} bindings={bindings} rules={rules} />}
    </div>

    <div className="as-nav">
      <button type="button" className="am-secondary" disabled={index === 0} onClick={() => setStep(steps[index - 1].id)}><ChevronLeft size={14} /> Back</button>
      {index < steps.length - 1 && <button type="button" className="am-primary" onClick={() => setStep(steps[index + 1].id)}>Next: {steps[index + 1].label} <ChevronRight size={14} /></button>}
    </div>
  </div>;
}

/* ---------- step 2: predictions ---------- */
function PredictionsStep({ assetId, definition, bindings, rules }: { assetId: string; definition?: TwinDefinition; bindings: TwinBinding[]; rules: TwinRule[] }) {
  const queryClient = useQueryClient();
  const { state } = useTwinState(assetId, !!assetId);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: twinConfigKey(assetId) }); await queryClient.invalidateQueries({ queryKey: ['twin-state', assetId] }); };
  const rows = PREDICTIONS.map(item => {
    const property = definition?.properties.find(p => p.key === item.key);
    const binding = bindings.find(b => b.propertyKey === item.key);
    const enabled = binding?.sourceKind === 'prediction' && binding.predictionKind === item.kind;
    const blocked = !property ? 'Not in this asset model' : kindOf(property.dataType) !== 'number' ? 'Model property is not numeric'
      : rules.some(r => r.propertyKey === item.key) ? 'Used by an alert rule' : binding && !enabled ? 'Bound to something else' : '';
    return { item, property, enabled, blocked, value: state?.[item.key]?.value };
  });
  const available = rows.filter(row => !row.enabled && !row.blocked);
  const set = async (keys: typeof rows, on: boolean) => {
    setBusy(on ? 'all' : keys[0]?.item.key || ''); setError('');
    try {
      for (const row of keys) {
        if (on) await twinApi.putBinding(assetId, row.item.key, { sourceKind: 'prediction', predictionKind: row.item.kind });
        else await twinApi.deleteBinding(assetId, row.item.key);
      }
      await refresh();
    } catch (cause) { setError(errorText(cause, 'Could not update the prediction.')); } finally { setBusy(''); }
  };
  const show = (row: typeof rows[number]) => row.value == null ? 'No value yet' : row.item.kind === 'anomaly' ? anomalyView(row.value).text : row.item.kind === 'rul' ? formatRul(typeof row.value === 'number' ? row.value : null) : String(row.value);
  if (!definition) return <section className="as-card"><p className="as-muted">Loading the asset model…</p></section>;
  return <section className="as-card">
    <header className="as-card-head"><div><h3><BrainCircuit size={16} /> Which ML predictions should this asset show?</h3><p>Turn a prediction on and its value appears in the Twin State and health score as soon as the model publishes it.</p></div>
      {available.length > 0 && <button type="button" className="am-primary" disabled={!!busy} onClick={() => void set(available, true)}><Sparkles size={14} /> {busy === 'all' ? 'Enabling…' : `Enable all ${available.length} available`}</button>}</header>
    {error && <p className="am-error" role="alert">{error}</p>}
    <div className="as-pred-list">{rows.map(row => <div className={`as-pred ${row.enabled ? 'on' : ''}`} key={row.item.key}>
      <div><strong>{row.item.label}</strong><small>{row.item.help}</small></div>
      <span className="as-pred-value">{row.enabled ? show(row) : '—'}</span>
      {row.blocked ? <span className="as-tag muted" title={row.blocked}>{row.blocked}</span>
        : <button type="button" role="switch" aria-checked={row.enabled} aria-label={`${row.item.label} prediction`} className={`as-switch ${row.enabled ? 'on' : ''}`} disabled={!!busy} onClick={() => void set([row], !row.enabled)}><i /></button>}
    </div>)}</div>
    {rows.some(row => row.blocked === 'Not in this asset model') && <p className="as-note">To use a missing prediction, add a numeric property with that key (for example <code>rul_estimate</code>) in a new version of the asset model under Configuration → Asset Models, then apply it to this asset.</p>}
  </section>;
}

/* ---------- step 3: alerts and property mappings ---------- */
const OPERATORS: [string, string][] = [['>', 'is above'], ['>=', 'is at or above'], ['<', 'is below'], ['<=', 'is at or below'], ['==', 'equals'], ['!=', 'is not']];
/** One editable row. A row is either an alert (a rule recorded in alert history) or a property mapping (a binding, or a rule that only sets a value). */
type RowDraft = { property: string; source: string; operator: string; threshold: string; whenTrue: string; whenFalse: string; isAlert: boolean; enabled: boolean };
const showValue = (value: unknown) => value === true ? 'true' : value === false ? 'false' : value == null ? '' : String(value);
const splitSource = (source: string) => { const [kind, ...rest] = source.split(':'); return { kind: kind as 'measurement' | 'prediction', key: rest.join(':') }; };
const isRulSource = (source: string) => { const { kind, key } = splitSource(source); return kind === 'prediction' && /rul/i.test(key); };
const severityOf = (p: TwinProperty) => /critical|fault|trip|failure|severe/i.test(`${p.key} ${p.name || ''}`) ? 'Critical' : 'Warning';
const defaultsFor = (p: TwinProperty) => { const kind = kindOf(p.dataType); return { whenTrue: kind === 'boolean' ? 'true' : kind === 'string' ? 'alert' : '1', whenFalse: kind === 'boolean' ? 'false' : kind === 'string' ? 'normal' : '0' }; };
const sourceName = (source: string, definition: TwinDefinition) => {
  const { kind, key } = splitSource(source);
  if (!key) return '—';
  if (kind === 'prediction') return PREDICTION_SOURCES.find(s => s.key === key)?.label || humanize(key);
  return humanize(definition.sensors.find(s => s.measurement_key === key)?.measurement_key || key);
};
const limitText = (source: string, threshold: number | string) => isRulSource(source) && threshold !== '' ? formatRul(Number(threshold)) : String(threshold);

/** A sensible starting alert for a property, guessed from its name. The person always reviews it before saving. */
function suggest(p: TwinProperty, definition: TwinDefinition): Partial<RowDraft> | null {
  const name = `${p.key} ${p.name || ''}`.toLowerCase();
  const sensors = definition.sensors.filter(s => kindOf(s.data_type) === 'number');
  const sensor = (pattern: RegExp) => sensors.find(s => pattern.test(`${s.measurement_key} ${s.measurement_type}`.toLowerCase()));
  if (/anomal/.test(name)) return { source: 'prediction:anomaly', operator: '>', threshold: /crit|severe|high/.test(name) ? '0.9' : '0.5' };
  if (/rul|life/.test(name)) return { source: 'prediction:rul', operator: '<', threshold: String(7 * 86400) };
  if (/fault/.test(name)) return { source: 'prediction:fault', operator: '>', threshold: '0' };
  const pick = (test: RegExp, sensorTest: RegExp, threshold: string) => { const s = test.test(name) && sensor(sensorTest); return s ? { source: `measurement:${s.measurement_key}`, operator: '>', threshold } : null; };
  return pick(/vib/, /vib/, '7.1') || pick(/temp|therm|heat/, /temp/, '80') || pick(/press/, /press/, '') || pick(/current|amp/, /current|amp/, '');
}

const emptyDraft = (): RowDraft => ({ property: '', source: '', operator: '>', threshold: '', whenTrue: '', whenFalse: '', isAlert: true, enabled: true });
const ruleDraft = (rule: TwinRule, p?: TwinProperty): RowDraft => {
  const defaults = p ? defaultsFor(p) : { whenTrue: 'true', whenFalse: 'false' };
  return { property: rule.propertyKey, source: `${rule.sourceKind}:${rule.sourceKey}`, operator: rule.operator, threshold: String(rule.threshold),
    whenTrue: showValue(rule.whenTrue ?? defaults.whenTrue), whenFalse: showValue(rule.whenFalse ?? defaults.whenFalse), isAlert: rule.isAlert !== false, enabled: rule.enabled };
};

/**
 * Alert rules, in the order the Twin State service evaluates them:
 * pick a model property, the sensor or prediction to watch, the condition and limit, and the values written
 * when it fires and clears. Saving calls PUT /assets/{id}/rules/{property}; Twin State then evaluates it on
 * every new reading, writes the property into the asset's live state (pushed over the WebSocket) and, when
 * "record in alert history" is on, logs each fire/clear as an alert.
 */
function AlertRulesStep({ assetId, definition, bindings, rules }: { assetId: string; definition?: TwinDefinition; bindings: TwinBinding[]; rules: TwinRule[] }) {
  const queryClient = useQueryClient();
  const { state } = useTwinState(assetId, !!assetId);
  const [form, setForm] = useState<{ mode: 'add' | 'edit'; draft: RowDraft } | null>(null);
  const [copyForm, setCopyForm] = useState<{ property: string; source: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  if (!definition) return <section className="as-card"><p className="as-muted">Loading the asset model…</p></section>;

  const predictionKeys = new Set<string>(PREDICTIONS.map(p => p.key));
  const props = definition.properties.filter(p => !predictionKeys.has(p.key));
  const propOf = (key: string) => definition.properties.find(p => p.key === key);
  const sensors = definition.sensors.filter(s => kindOf(s.data_type) === 'number');
  const free = props.filter(p => !rules.some(r => r.propertyKey === p.key) && !bindings.some(b => b.propertyKey === p.key));
  const copies = bindings.filter(b => !predictionKeys.has(b.propertyKey));
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: twinConfigKey(assetId) }); await queryClient.invalidateQueries({ queryKey: ['twin-state', assetId] }); };
  const run = async (key: string, action: () => Promise<unknown>, ok: string, after?: () => void) => {
    setBusy(key); setMessage(null);
    try { await action(); await refresh(); after?.(); setMessage({ ok: true, text: ok }); }
    catch (cause) { setMessage({ ok: false, text: errorText(cause, 'Could not save. Please try again.') }); }
    finally { setBusy(''); }
  };
  const saveRule = (d: RowDraft) => {
    const p = propOf(d.property); if (!p) return;
    const kind = kindOf(p.dataType);
    const typed = (v: string) => kind === 'number' ? Number(v) : kind === 'boolean' ? v === 'true' : v;
    const { kind: sourceKind, key } = splitSource(d.source);
    void run(d.property, () => twinApi.putRule(assetId, d.property, { sourceKind, sourceKey: key, operator: d.operator, threshold: Number(d.threshold), enabled: d.enabled, isAlert: d.isAlert, whenTrue: typed(d.whenTrue), whenFalse: typed(d.whenFalse) }),
      `Rule for ${p.name || humanize(p.key)} saved. Twin State now evaluates it on every new reading.`, () => setForm(null));
  };
  const toggle = (r: TwinRule) => void run(r.propertyKey, () => twinApi.putRule(assetId, r.propertyKey, { sourceKind: r.sourceKind, sourceKey: r.sourceKey, operator: r.operator, threshold: r.threshold, enabled: !r.enabled, isAlert: r.isAlert, whenTrue: r.whenTrue, whenFalse: r.whenFalse }), r.enabled ? 'Rule paused' : 'Rule resumed');
  const removeRule = (r: TwinRule) => void run(r.propertyKey, () => twinApi.deleteRule(assetId, r.propertyKey), 'Rule deleted');

  /* the four-step rule form */
  const ruleForm = () => {
    if (!form) return null;
    const d = form.draft;
    const p = propOf(d.property);
    const kind = p ? kindOf(p.dataType) : 'boolean';
    const set = (patch: Partial<RowDraft>) => setForm({ ...form, draft: { ...d, ...patch } });
    const pickProperty = (key: string) => {
      const prop = propOf(key); if (!prop) return set({ property: '' });
      const hint = suggest(prop, definition) || {};
      set({ property: key, ...defaultsFor(prop), source: d.source || hint.source || '', operator: hint.operator || d.operator, threshold: d.threshold || hint.threshold || '' });
    };
    const rul = isRulSource(d.source);
    const valid = !!p && !!splitSource(d.source).key && d.threshold.trim() !== '' && Number.isFinite(Number(d.threshold)) && d.whenTrue !== '' && d.whenFalse !== ''
      && (kind !== 'number' || (Number.isFinite(Number(d.whenTrue)) && Number.isFinite(Number(d.whenFalse))));
    const valueInput = (value: string, onChange: (v: string) => void, label: string) => kind === 'boolean'
      ? <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}><option value="true">true</option><option value="false">false</option></select>
      : <input aria-label={label} type={kind === 'number' ? 'number' : 'text'} step="any" value={value} onChange={e => onChange(e.target.value)} />;
    return <div className="as-form">
      <div className="as-form-step"><span className="as-n">1</span><label>Property<small>from the asset model</small></label>
        {form.mode === 'edit' ? <b>{p?.name || humanize(d.property)} <small className="as-muted">({d.property})</small></b>
          : <select aria-label="Property" value={d.property} onChange={e => pickProperty(e.target.value)}><option value="">Choose a property…</option>
            {free.map(prop => <option key={prop.key} value={prop.key}>{prop.name || humanize(prop.key)} · {prop.key} ({kindOf(prop.dataType) === 'boolean' ? 'true/false' : kindOf(prop.dataType)})</option>)}</select>}
      </div>
      <div className="as-form-step"><span className="as-n">2</span><label>Watch<small>sensor or ML prediction</small></label>
        <select aria-label="Source" value={d.source} onChange={e => set({ source: e.target.value })} disabled={!p}>
          <option value="">Choose a sensor or prediction…</option>
          <optgroup label="Sensors">{sensors.map(s => <option key={s.measurement_key} value={`measurement:${s.measurement_key}`}>{humanize(s.measurement_key)}{s.measurement_type ? ` (${s.measurement_type})` : ''}</option>)}</optgroup>
          <optgroup label="ML predictions">{PREDICTION_SOURCES.map(s => <option key={s.key} value={`prediction:${s.key}`}>{s.label}</option>)}</optgroup>
        </select>
      </div>
      <div className="as-form-step"><span className="as-n">3</span><label>Fires when it<small>threshold</small></label>
        <select aria-label="Condition" value={d.operator} onChange={e => set({ operator: e.target.value })} disabled={!p}>{OPERATORS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <span className="as-threshold"><input aria-label="Threshold" type="number" step="any" placeholder="threshold" disabled={!p} value={rul && d.threshold !== '' ? String(Number(d.threshold) / 86400) : d.threshold} onChange={e => set({ threshold: rul && e.target.value !== '' ? String(Number(e.target.value) * 86400) : e.target.value })} />{rul && 'days'}</span>
        {/anomal/i.test(d.source) && <small className="as-hint">Anomaly runs 0–1: 0.5 unusual, 0.9 very abnormal.</small>}
      </div>
      <div className="as-form-step"><span className="as-n">4</span><label>Set property to<small>in Twin State</small></label>
        {p ? <>{valueInput(d.whenTrue, v => set({ whenTrue: v }), 'Value when fired')}<span className="as-muted">when it fires, and</span>{valueInput(d.whenFalse, v => set({ whenFalse: v }), 'Value when cleared')}<span className="as-muted">when it clears</span></> : <span className="as-muted">Pick a property first</span>}
      </div>
      <div className="as-form-step"><span className="as-n">5</span><label>Options</label>
        <label className="as-check"><input type="checkbox" checked={d.isAlert} onChange={e => set({ isAlert: e.target.checked })} /> Record each fire and clear in alert history</label>
        <label className="as-check"><input type="checkbox" checked={d.enabled} onChange={e => set({ enabled: e.target.checked })} /> Active</label>
      </div>
      <div className="as-editor-actions"><button type="button" className="am-primary" disabled={!valid || !!busy} onClick={() => saveRule(d)}>{busy ? 'Saving…' : form.mode === 'edit' ? 'Update rule' : 'Save rule'}</button><button type="button" className="am-secondary" onClick={() => setForm(null)}>Cancel</button></div>
    </div>;
  };

  return <>
    <section className="as-card">
      <header className="as-card-head"><div><h3><BellRing size={16} /> Alert rules <span className="as-count">{rules.length}</span></h3>
        <p>Pick a property from the asset model, the sensor or prediction to watch and a threshold. When it's crossed, Twin State sets the property on this asset and pushes it live everywhere.</p></div>
        <button type="button" className="am-primary" disabled={!free.length} onClick={() => { setMessage(null); setCopyForm(null); setForm({ mode: 'add', draft: emptyDraft() }); }}><Plus size={14} /> Add alert rule</button></header>
      {message && <p className={message.ok ? 'as-ok as-msg' : 'as-err as-msg'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
      {form?.mode === 'add' && ruleForm()}
      {rules.length ? <div className="as-table" role="table" aria-label="Alert rules">
        <div className="as-tr as-th" role="row"><span>Property</span><span>Fires when</span><span>Sets property to</span><span>Status</span><span /></div>
        {rules.map(r => { const p = propOf(r.propertyKey); const src = `${r.sourceKind}:${r.sourceKey}`; const live = state?.[r.propertyKey]?.value; const editing = form?.mode === 'edit' && form.draft.property === r.propertyKey;
          return <div key={r.propertyKey} className={`as-tr${r.enabled ? '' : ' paused'}${editing ? ' editing' : ''}`} role="row">
            <span className="as-row-name"><strong>{p?.name || humanize(r.propertyKey)}</strong><small>{r.propertyKey}{live != null ? ` · now ${showValue(live)}` : ''}</small></span>
            <span><b>{sourceName(src, definition)}</b> {OPERATORS.find(o => o[0] === r.operator)?.[1] || r.operator} <b>{limitText(src, r.threshold)}</b></span>
            <span><b>{showValue(r.whenTrue ?? (p ? defaultsFor(p).whenTrue : ''))}</b> on fire · <b>{showValue(r.whenFalse ?? (p ? defaultsFor(p).whenFalse : ''))}</b> on clear</span>
            <span className="as-row-tags">{p && r.isAlert !== false && <span className={`as-sev ${severityOf(p).toLowerCase()}`}>{severityOf(p)}</span>}<span className={`as-tag ${r.enabled ? 'on' : 'muted'}`}>{r.enabled ? 'Active' : 'Paused'}</span>{r.isAlert === false && <span className="as-tag muted">No history</span>}</span>
            <span className="as-row-btns">
              <button type="button" className="am-secondary" disabled={!!busy} onClick={() => toggle(r)}>{r.enabled ? 'Pause' : 'Resume'}</button>
              <button type="button" className="am-secondary" onClick={() => { setMessage(null); setForm({ mode: 'edit', draft: ruleDraft(r, p) }); }}><Pencil size={12} /> Edit</button>
              <button type="button" className="as-icon-danger" aria-label={`Delete rule for ${r.propertyKey}`} disabled={!!busy} onClick={() => removeRule(r)}><Trash2 size={14} /></button>
            </span>
            {editing && <div className="as-tr-form">{ruleForm()}</div>}
          </div>; })}
      </div> : form?.mode !== 'add' && <p className="as-empty">No alert rules yet. Click <b>Add alert rule</b>, pick a property such as <code>anomaly_alert</code>, and set its threshold.</p>}
      {!free.length && <p className="as-note">Every model property already has a rule or a copy. To add a new alert property, add it to the asset model under Configuration → Asset Models.</p>}
    </section>

    <section className="as-card">
      <header className="as-card-head"><div><h3><SlidersHorizontal size={16} /> Copy a value into a property <span className="as-count">{copies.length}</span></h3><p>No threshold: the property always holds the latest sensor or prediction value.</p></div>
        <button type="button" className="am-secondary" disabled={!free.some(p => kindOf(p.dataType) === 'number')} onClick={() => { setForm(null); setCopyForm({ property: '', source: '' }); }}><Plus size={14} /> Add value copy</button></header>
      {copyForm && <div className="as-form">
        <div className="as-form-step"><span className="as-n">1</span><label>Property<small>numbers only</small></label><select aria-label="Property" value={copyForm.property} onChange={e => setCopyForm({ ...copyForm, property: e.target.value })}><option value="">Choose a property…</option>{free.filter(p => kindOf(p.dataType) === 'number').map(p => <option key={p.key} value={p.key}>{p.name || humanize(p.key)} · {p.key}</option>)}</select></div>
        <div className="as-form-step"><span className="as-n">2</span><label>Copy from</label><select aria-label="Source" value={copyForm.source} onChange={e => setCopyForm({ ...copyForm, source: e.target.value })}><option value="">Choose a sensor or prediction…</option><optgroup label="Sensors">{sensors.map(s => <option key={s.measurement_key} value={`measurement:${s.measurement_key}`}>{humanize(s.measurement_key)}</option>)}</optgroup><optgroup label="ML predictions">{PREDICTION_SOURCES.map(s => <option key={s.key} value={`prediction:${s.key}`}>{s.label}</option>)}</optgroup></select></div>
        <div className="as-editor-actions"><button type="button" className="am-primary" disabled={!copyForm.property || !copyForm.source || !!busy} onClick={() => { const { kind, key } = splitSource(copyForm.source); void run(copyForm.property, () => twinApi.putBinding(assetId, copyForm.property, kind === 'prediction' ? { sourceKind: 'prediction', predictionKind: key } : { sourceKind: 'measurement', measurementKey: key }), 'Value copy saved', () => setCopyForm(null)); }}>Save</button><button type="button" className="am-secondary" onClick={() => setCopyForm(null)}>Cancel</button></div>
      </div>}
      {copies.length ? <div className="as-rows">{copies.map(b => { const p = propOf(b.propertyKey); const src = b.sourceKind === 'prediction' ? `prediction:${b.predictionKind || ''}` : `measurement:${b.measurementKey || ''}`;
        return <div className="as-row on" key={b.propertyKey}><div className="as-row-line"><span className="as-row-name"><strong>{p?.name || humanize(b.propertyKey)}</strong><small>{b.propertyKey}</small></span><span className="as-row-sentence">Always copies <b>{sourceName(src, definition)}</b></span>
          <span className="as-row-btns"><button type="button" className="as-icon-danger" aria-label={`Delete value copy for ${b.propertyKey}`} disabled={!!busy} onClick={() => void run(b.propertyKey, () => twinApi.deleteBinding(assetId, b.propertyKey), 'Value copy deleted')}><Trash2 size={14} /></button></span></div></div>; })}</div>
        : !copyForm && <p className="as-empty">No value copies.</p>}
    </section>
  </>;
}
