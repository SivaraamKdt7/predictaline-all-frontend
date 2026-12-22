import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { TwinApiError, cachedTwinConfig, forgetTwinConfig, loadTwinConfig, twinApi, twinDisplayValue, useTwinState, type TwinBinding, type TwinDefinition, type TwinProperty, type TwinRule } from '../../api/twinState';
import './twinManage.css';
import './twinPropertyRules.css';

type Kind='number'|'string'|'boolean';
type Source='measurement'|'prediction';
const kindOf=(dataType:string):Kind=>/bool/i.test(dataType)?'boolean':/number|float|double|int|decimal/i.test(dataType)?'number':'string';
const numeric=(dataType:string)=>kindOf(dataType)==='number';
const measurementOptions=(definition:TwinDefinition)=>definition.sensors.filter(sensor=>numeric(sensor.data_type));

function PropertyRule({assetId,property,definition,rule,binding,onSaved}:{assetId:string;property:TwinProperty;definition:TwinDefinition;rule?:TwinRule;binding?:TwinBinding;onSaved:()=>Promise<void>}){
  const kind=kindOf(property.dataType);
  const queryClient=useQueryClient();
  const [open,setOpen]=useState(false);
  const [sourceKind,setSourceKind]=useState<Source>(rule?.sourceKind||'measurement');
  const [sourceKey,setSourceKey]=useState(rule?.sourceKey||'');
  const [operator,setOperator]=useState(rule?.operator||'>');
  const [threshold,setThreshold]=useState(rule?String(rule.threshold):'');
  const [enabled,setEnabled]=useState(rule?.enabled??true);
  const [whenTrue,setWhenTrue]=useState(String(rule?.whenTrue??(kind==='boolean'?true:kind==='string'?'alert':1)));
  const [whenFalse,setWhenFalse]=useState(String(rule?.whenFalse??(kind==='boolean'?false:kind==='string'?'normal':0)));
  const [isAlert,setIsAlert]=useState(rule?.isAlert??false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [fieldErrors,setFieldErrors]=useState<Record<string,string>>({});
  const [notice,setNotice]=useState('');
  const valid=sourceKey.trim()!==''&&threshold.trim()!==''&&Number.isFinite(Number(threshold))&&(kind!=='number'||(whenTrue.trim()!==''&&whenFalse.trim()!==''&&Number.isFinite(Number(whenTrue))&&Number.isFinite(Number(whenFalse))))&&(kind!=='string'||(whenTrue.trim()!==''&&whenFalse.trim()!==''));
  const save=async()=>{
    if(!valid||binding)return;
    setBusy(true);setError('');setFieldErrors({});setNotice('');
    const typed=(value:string)=>kind==='number'?Number(value):kind==='boolean'?value==='true':value;
    try{await twinApi.putRule(assetId,property.key,{sourceKind,sourceKey:sourceKey.trim(),operator,threshold:Number(threshold),enabled,whenTrue:typed(whenTrue),whenFalse:typed(whenFalse),isAlert});await onSaved();await queryClient.invalidateQueries({queryKey:['twin-state',assetId]});setNotice('Property configuration saved.')}
    catch(cause){if(cause instanceof TwinApiError){setFieldErrors(cause.fields);setError(cause.status===409?`This property has another configuration. Remove it before saving this rule. ${cause.message}`:cause.message)}else setError(cause instanceof Error?cause.message:'Could not save property configuration')}
    finally{setBusy(false)}
  };
  const remove=async()=>{
    setBusy(true);setError('');setFieldErrors({});setNotice('');
    try{await twinApi.deleteRule(assetId,property.key);await onSaved();await queryClient.invalidateQueries({queryKey:['twin-state',assetId]});setNotice('Property configuration removed.')}
    catch(cause){setError(cause instanceof Error?cause.message:'Could not remove property configuration')}
    finally{setBusy(false)}
  };
  return <article className="twin-rule-row"><div className="twin-rule-summary"><div><strong>{property.name||property.key}</strong><code>{property.key}</code></div><span className="twin-rule-type">{kind}</span><span className="twin-rule-status">{rule?rule.enabled?'Configured':'Paused':binding?'Direct binding':'Not configured'}</span><button type="button" className="twin-config-secondary" aria-expanded={open} onClick={()=>{setOpen(!open);setError('');setNotice('')}}>{open?'Close':'Configure'}</button></div>
    {open&&<div className="twin-rule-editor"><p>Set this property from a numeric measurement or ML result when the condition is met.</p>
      <fieldset className="twin-rule-source"><legend>Data source</legend><label><input type="radio" name={`source-${assetId}-${property.key}`} checked={sourceKind==='measurement'} onChange={()=>{setSourceKind('measurement');setSourceKey('')}}/> Measurement</label><label><input type="radio" name={`source-${assetId}-${property.key}`} checked={sourceKind==='prediction'} onChange={()=>{setSourceKind('prediction');setSourceKey('')}}/> ML prediction</label></fieldset>
      <div className="twin-config-form"><label>{sourceKind==='measurement'?'Numeric measurement':'Prediction kind'}{sourceKind==='measurement'?<select value={sourceKey} onChange={event=>setSourceKey(event.target.value)}><option value="">Select measurement</option>{measurementOptions(definition).map(sensor=><option key={sensor.node_id||sensor.measurement_key} value={sensor.measurement_key}>{sensor.measurement_key} · {sensor.measurement_type}</option>)}</select>:<input value={sourceKey} onChange={event=>setSourceKey(event.target.value)} placeholder="e.g. anomaly"/>}{fieldErrors.sourceKey&&<small className="twin-config-error">{fieldErrors.sourceKey}</small>}</label>
        <label>Condition<select value={operator} onChange={event=>setOperator(event.target.value)}><option value=">">Greater than</option><option value=">=">Greater than or equal</option><option value="<">Less than</option><option value="<=">Less than or equal</option><option value="==">Equal to</option><option value="!=">Not equal to</option></select></label>
        <label>Threshold<input type="number" step="any" value={threshold} onChange={event=>setThreshold(event.target.value)}/>{fieldErrors.threshold&&<small className="twin-config-error">{fieldErrors.threshold}</small>}</label></div>
      <div className="twin-config-section-head"><div><h3>Property value</h3><p>Choose the value written when the condition is met or cleared.</p></div></div>
      {kind==='boolean'?<div className="twin-config-form"><label>When condition is met<select value={whenTrue} onChange={event=>setWhenTrue(event.target.value)}><option value="true">True</option><option value="false">False</option></select>{fieldErrors.whenTrue&&<small className="twin-config-error">{fieldErrors.whenTrue}</small>}</label><label>When condition clears<select value={whenFalse} onChange={event=>setWhenFalse(event.target.value)}><option value="false">False</option><option value="true">True</option></select>{fieldErrors.whenFalse&&<small className="twin-config-error">{fieldErrors.whenFalse}</small>}</label></div>:<div className="twin-config-form"><label>When condition is met<input type={kind==='number'?'number':'text'} step={kind==='number'?'any':undefined} value={whenTrue} onChange={event=>setWhenTrue(event.target.value)}/>{fieldErrors.whenTrue&&<small className="twin-config-error">{fieldErrors.whenTrue}</small>}</label><label>When condition clears<input type={kind==='number'?'number':'text'} step={kind==='number'?'any':undefined} value={whenFalse} onChange={event=>setWhenFalse(event.target.value)}/>{fieldErrors.whenFalse&&<small className="twin-config-error">{fieldErrors.whenFalse}</small>}</label></div>}
      {binding&&<p className="twin-rule-backend">This property already has a direct binding. Remove or migrate it before adding a condition.</p>}
      <div className="twin-rule-options"><label className="twin-config-toggle"><input type="checkbox" checked={isAlert} onChange={event=>setIsAlert(event.target.checked)}/> Record alert transitions</label><small>Use this only for an alert property. Ordinary value changes will stay out of alert history.</small></div>
      <div className="twin-config-footer"><label className="twin-config-toggle"><input type="checkbox" checked={enabled} onChange={event=>setEnabled(event.target.checked)}/> Enabled</label><div><button type="button" className="twin-config-primary" disabled={!valid||!!binding||busy} onClick={()=>void save()}>{busy?'Saving…':rule?'Update configuration':'Save configuration'}</button>{rule&&<button type="button" className="twin-config-secondary" disabled={busy} onClick={()=>void remove()}>Remove</button>}</div></div>
      {error&&<p className="twin-config-error" role="alert">{error}</p>}{notice&&<p className="twin-config-success" role="status">{notice}</p>}
    </div>}
  </article>;
}

export default function TwinManagePanel({assetId}:{assetId:string}){
  const queryClient=useQueryClient();
  const cached=cachedTwinConfig(queryClient,assetId);
  const [definition,setDefinition]=useState<TwinDefinition|null>(cached?.[0]||null);
  const [rules,setRules]=useState<TwinRule[]>(cached?.[2]||[]);
  const [bindings,setBindings]=useState<TwinBinding[]>(cached?.[1]||[]);
  const [error,setError]=useState('');
  const {state}=useTwinState(assetId,!!assetId);
  useEffect(()=>{let active=true;setError('');if(!cachedTwinConfig(queryClient,assetId))setDefinition(null);loadTwinConfig(queryClient,assetId).then(([def,configuredBindings,configuredRules])=>{if(active){setDefinition(def);setRules(configuredRules);setBindings(configuredBindings)}}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Could not load Twin State configuration')});return()=>{active=false}},[assetId,queryClient]);
  const reload=async()=>{setRules(await twinApi.rules(assetId));void forgetTwinConfig(queryClient,assetId)};
  return <section className="twin-manage" aria-label="Twin State property configuration"><header><div><span className="am-kicker">TWIN STATE</span><h2>Configure asset properties</h2><p>Measurements are managed with the asset’s sensors. Configure how each model property is updated here.</p></div><span className="twin-config-model">{definition?.modelId||'Loading model…'}</span></header>
    {error&&<p className="twin-config-error" role="alert">{error}</p>}{!definition&&!error&&<p>Loading model properties…</p>}
    {definition&&<><div className="twin-config-section-head"><div><h3>Properties</h3><p>Select Configure beside a property to choose its source, condition, and result.</p></div><span>{definition.properties.length} total</span></div>
      {definition.properties.length?<div className="twin-rule-list">{definition.properties.map(property=><div key={`${assetId}-${property.key}`}><PropertyRule assetId={assetId} property={property} definition={definition} rule={rules.find(item=>item.propertyKey===property.key)} binding={bindings.find(item=>item.propertyKey===property.key)} onSaved={reload}/>{state?.[property.key]&&<div className="twin-rule-current">Current value: <strong>{twinDisplayValue(state[property.key])}</strong></div>}</div>)}</div>:<p className="twin-config-empty">This model has no properties. Add properties to a new model version and update the asset.</p>}
    </>}
  </section>;
}
