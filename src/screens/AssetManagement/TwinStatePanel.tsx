import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { cachedTwinConfig, forgetTwinConfig, loadTwinConfig, twinApi, twinDisplayValue, useTwinAlerts, useTwinState, type TwinBinding, type TwinDefinition, type TwinRule } from '../../api/twinState';
import './twinState.css';
import TwinStateHealth from './TwinStateHealth';

const entries=<T,>(value:T[]|Record<string,T>|undefined):T[]=>Array.isArray(value)?value:value&&typeof value==='object'?Object.entries(value).map(([key,item])=>typeof item==='object'&&item!==null?{key,...item}:item as T):[];
const propKey=(item:{key?:string;propertyKey?:string;name?:string})=>item.key||item.propertyKey||item.name||'';
const isBoolean=(type:string)=>type.toLowerCase().includes('bool');
const isNumeric=(type:string)=>['number','float','double','int','decimal'].some(value=>type.toLowerCase().includes(value));

export default function TwinStatePanel({assetId,mode}:{assetId:string;mode:'manage'|'health'}){
  return mode==='health'?<TwinStateHealth assetId={assetId}/>:<TwinStateConfig assetId={assetId} mode={mode}/>;
}

function TwinStateConfig({assetId,mode}:{assetId:string;mode:'manage'|'health'}){
  const {state,error:stateError}=useTwinState(assetId,mode==='health');
  const queryClient=useQueryClient();
  const cached=cachedTwinConfig(queryClient,assetId);
  const [definition,setDefinition]=useState<TwinDefinition|null>(cached?.[0]||null);
  const [bindings,setBindings]=useState<TwinBinding[]>(entries(cached?.[1]));
  const [rules,setRules]=useState<TwinRule[]>(entries(cached?.[2]));
  const {alerts}=useTwinAlerts(assetId,mode==='health');
  const [error,setError]=useState('');const [notice,setNotice]=useState('');const [busy,setBusy]=useState('');
  const [bindingSource,setBindingSource]=useState<Record<string,'measurement'|'prediction'>>({});
  const [bindingKey,setBindingKey]=useState<Record<string,string>>({});
  const [ruleSource,setRuleSource]=useState<Record<string,'measurement'|'prediction'>>({});
  const [ruleKey,setRuleKey]=useState<Record<string,string>>({});
  const [ruleOperator,setRuleOperator]=useState<Record<string,string>>({});
  const [ruleThreshold,setRuleThreshold]=useState<Record<string,string>>({});
  useEffect(()=>{let active=true;setError('');setNotice('');if(!cachedTwinConfig(queryClient,assetId))setDefinition(null);
    const load=async()=>{try{const [def,bind,configuredRules]=await loadTwinConfig(queryClient,assetId);if(active){setDefinition(def);setBindings(entries(bind));setRules(entries(configuredRules))}}catch(cause){if(active)setError(cause instanceof Error?cause.message:'Could not load twin configuration')}};
    void load();return()=>{active=false};
  },[assetId,queryClient]);
  const properties=entries(definition?.properties).map(item=>({...item,key:propKey(item)})).filter(item=>item.key);
  const sensors=entries(definition?.sensors);
  const measurements=sensors.filter(sensor=>isNumeric(sensor.data_type)).map(sensor=>sensor.measurement_key).filter(Boolean);
  const run=async(key:string,action:()=>Promise<unknown>,reload:()=>Promise<void>)=>{setBusy(key);setError('');setNotice('');try{await action();await reload();setNotice(`${key} saved`)}catch(cause){setError(cause instanceof Error?cause.message:'Could not save configuration')}finally{setBusy('')}};
  const reloadBindings=async()=>{setBindings(entries(await twinApi.bindings(assetId)));void forgetTwinConfig(queryClient,assetId)};
  const reloadRules=async()=>{setRules(entries(await twinApi.rules(assetId)));void forgetTwinConfig(queryClient,assetId)};
  return <section className="twin-state-panel" aria-label="Twin state">
    <header><div><span className="am-kicker">TWIN STATE</span><h2>{mode==='manage'?'Property bindings and alert rules':'Live asset properties'}</h2></div><small>Asset UUID: {assetId}</small></header>
    {error&&<p className="twin-state-error" role="alert">{error}</p>}{stateError&&mode==='health'&&<p className="twin-state-error" role="alert">{stateError}</p>}{notice&&<p className="twin-state-notice" role="status">{notice}</p>}
    {!definition&&!error&&<p>Loading twin definition…</p>}
    {mode==='health'?<>
      {state&&<div className="twin-state-groups">{(['property','measurement','prediction'] as const).map(group=><div key={group}><h3>{group[0].toUpperCase()+group.slice(1)}s</h3>{Object.entries(state).filter(([key,value])=>group==='property'?value.sourceKind==='rule'||properties.some(item=>item.key===key):value.sourceKind===group).length?Object.entries(state).filter(([key,value])=>group==='property'?value.sourceKind==='rule'||properties.some(item=>item.key===key):value.sourceKind===group).map(([key,value])=><div className="twin-state-value" key={key}><span>{key}</span><strong>{twinDisplayValue(value)}</strong><small>{value.eventTime?new Date(value.eventTime).toLocaleString():''}{value.modelVersion?` · model ${value.modelVersion}`:''}</small></div>):<p>No {group} values yet.</p>}</div>)}</div>}
      <h3>Alert history</h3>{alerts.length?<div className="twin-state-alerts">{alerts.map((alert,index)=><div key={alert.id||index}><strong>{alert.propertyKey||'Alert'}</strong><span>{alert.active?'Triggered':'Cleared'}</span><small>{alert.eventTime?new Date(alert.eventTime).toLocaleString():''}</small></div>)}</div>:<p>No alert transitions yet.</p>}
    </>:definition&&<><p>Bindings copy numeric sensor measurements or ML predictions into model properties. Rules write a boolean alert property when its source crosses a threshold.</p>
      <h3>Property bindings</h3><div className="twin-state-rows">{properties.filter(property=>isNumeric(property.dataType)).map(property=>{const current=bindings.find(binding=>binding.propertyKey===property.key);const source=bindingSource[property.key]||current?.sourceKind||'measurement';const value=bindingKey[property.key]??(source==='measurement'?current?.measurementKey:current?.predictionKind)??'';return <div className="twin-state-row" key={property.key}><strong>{property.name||property.key}<small>{property.key} · {property.dataType}</small></strong><label>Source<select value={source} onChange={event=>{setBindingSource({...bindingSource,[property.key]:event.target.value as 'measurement'|'prediction'});setBindingKey({...bindingKey,[property.key]:''})}}><option value="measurement">Measurement</option><option value="prediction">ML prediction</option></select></label><label>{source==='measurement'?'Measurement key':'Prediction kind'}{source==='measurement'?<select value={value} onChange={event=>setBindingKey({...bindingKey,[property.key]:event.target.value})}><option value="">Choose measurement</option>{measurements.map(key=><option key={key} value={key}>{key}</option>)}</select>:<input value={value} onChange={event=>setBindingKey({...bindingKey,[property.key]:event.target.value})} placeholder="e.g. anomaly"/>}</label><div className="twin-state-actions"><button disabled={!value||busy===property.key} onClick={()=>void run(property.key,()=>twinApi.putBinding(assetId,property.key,source==='measurement'?{sourceKind:source,measurementKey:value}:{sourceKind:source,predictionKind:value}),reloadBindings)}>Save</button>{current&&<button disabled={!!busy} onClick={()=>void run(property.key,()=>twinApi.deleteBinding(assetId,property.key),reloadBindings)}>Remove</button>}</div></div>})}</div>
      <h3>Alert rules</h3><div className="twin-state-rows">{properties.filter(property=>isBoolean(property.dataType)||property.dataType.toLowerCase()==='string').map(property=>{const current=rules.find(rule=>rule.propertyKey===property.key);const source=ruleSource[property.key]||current?.sourceKind||'measurement';const value=ruleKey[property.key]??(current?.sourceKind===source?current.sourceKey:'')??'';const operator=ruleOperator[property.key]||current?.operator||'>';const threshold=ruleThreshold[property.key]??(current?String(current.threshold):'');return <div className="twin-state-row" key={property.key}><strong>{property.name||property.key}<small>{property.key} · {property.dataType} alert/normal</small></strong><label>Source<select value={source} onChange={event=>{setRuleSource({...ruleSource,[property.key]:event.target.value as 'measurement'|'prediction'});setRuleKey({...ruleKey,[property.key]:''})}}><option value="measurement">Measurement</option><option value="prediction">ML prediction</option></select></label><label>{source==='measurement'?'Measurement key':'Prediction kind'}{source==='measurement'?<select value={value} onChange={event=>setRuleKey({...ruleKey,[property.key]:event.target.value})}><option value="">Choose measurement</option>{measurements.map(key=><option key={key} value={key}>{key}</option>)}</select>:<input value={value} onChange={event=>setRuleKey({...ruleKey,[property.key]:event.target.value})} placeholder="e.g. anomaly"/>}</label><label>Operator<select value={operator} onChange={event=>setRuleOperator({...ruleOperator,[property.key]:event.target.value})}>{['>','>=','<','<=','==','!='].map(item=><option key={item}>{item}</option>)}</select></label><label>Threshold<input type="number" value={threshold} onChange={event=>setRuleThreshold({...ruleThreshold,[property.key]:event.target.value})}/></label><div className="twin-state-actions"><button disabled={!value||threshold===''||busy===property.key} onClick={()=>void run(property.key,()=>twinApi.putRule(assetId,property.key,{sourceKind:source,sourceKey:value,operator,threshold:Number(threshold),enabled:true}),reloadRules)}>Save</button>{current&&<button disabled={!!busy} onClick={()=>void run(property.key,()=>twinApi.deleteRule(assetId,property.key),reloadRules)}>Remove</button>}</div></div>})}</div>
      {!properties.length&&<p>This asset has no model properties. Add properties to its asset model before configuring twin state.</p>}
    </>}
  </section>;
}
