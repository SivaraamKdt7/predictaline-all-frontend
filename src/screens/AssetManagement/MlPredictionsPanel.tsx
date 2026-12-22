import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { cachedTwinConfig, forgetTwinConfig, loadTwinConfig, twinApi, useTwinState, type TwinBinding, type TwinDefinition, type TwinRule } from '../../api/twinState';
import { configurationKeys } from '../../api/configuration/queries';
import './mlPredictions.css';

const predictions=[
  {key:'anomaly_score',kind:'anomaly',label:'Anomaly'},
  {key:'fault_class',kind:'fault',label:'Fault'},
  {key:'rul_estimate',kind:'rul',label:'RUL'},
] as const;

export default function MlPredictionsPanel({assetId,onChanged}:{assetId:string;onChanged:()=>void}){
  const queryClient=useQueryClient();
  const {state}=useTwinState(assetId,!!assetId);
  const cached=cachedTwinConfig(queryClient,assetId);
  const [definition,setDefinition]=useState<TwinDefinition|null>(cached?.[0]||null);
  const [bindings,setBindings]=useState<TwinBinding[]>(cached?.[1]||[]);
  const [rules,setRules]=useState<TwinRule[]>(cached?.[2]||[]);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{let active=true;setError('');if(!cachedTwinConfig(queryClient,assetId)){setDefinition(null);setBindings([]);setRules([])}loadTwinConfig(queryClient,assetId).then(([nextDefinition,nextBindings,nextRules])=>{if(active){setDefinition(nextDefinition);setBindings(nextBindings);setRules(nextRules);void queryClient.invalidateQueries({queryKey:configurationKeys.model(nextDefinition.modelId)})}}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Could not load ML prediction settings')});return()=>{active=false}},[assetId,queryClient]);
  const toggle=async(key:string,kind:string,enabled:boolean)=>{setBusy(key);setError('');try{if(enabled)await twinApi.putBinding(assetId,key,{sourceKind:'prediction',predictionKind:kind});else await twinApi.deleteBinding(assetId,key);setBindings(await twinApi.bindings(assetId));void forgetTwinConfig(queryClient,assetId);await queryClient.invalidateQueries({queryKey:['twin-state',assetId]});onChanged()}catch(cause){setError(cause instanceof Error?cause.message:'Could not update prediction binding')}finally{setBusy('')}};
  const missing=predictions.filter(item=>!definition?.properties.some(property=>property.key===item.key&&property.dataType.toLowerCase()==='number'));
  return <section className="ml-predictions am-card" aria-label="ML Predictions"><header><div><span className="am-kicker">TWIN STATE</span><h2>ML Predictions</h2><p>Enable model predictions for this asset. Values update from the shared live Twin State.</p></div><span>{definition?.modelId||'Loading…'}</span></header>
    {error&&<p className="am-error" role="alert">{error}</p>}
    {!definition&&!error&&<p className="ml-predictions-note">Loading model properties…</p>}
    {definition&&<><div className="ml-predictions-list">{predictions.map(item=>{const property=definition.properties.find(row=>row.key===item.key);const numeric=property?.dataType.toLowerCase()==='number';const binding=bindings.find(row=>row.propertyKey===item.key);const enabled=binding?.sourceKind==='prediction'&&binding.predictionKind===item.kind;const rule=rules.find(row=>row.propertyKey===item.key);const value=state?.[item.key]?.value;return <div className="ml-predictions-row" key={item.key}><div><strong>{property?.name||item.label}</strong><small>{item.key} · {property?property.dataType:'Not in asset model'}</small></div><div className="ml-predictions-value">{typeof value==='number'&&Number.isFinite(value)?value:'No prediction yet'}</div><label><input type="checkbox" checked={!!enabled} disabled={!numeric||!!rule||!!(binding&&!enabled)||!!busy} onChange={event=>void toggle(item.key,item.kind,event.target.checked)}/> Enable</label><small className="ml-predictions-status">{!property?'Add this property to the asset model first':!numeric?'Property must be numeric':rule?'Remove its rule before binding':binding&&!enabled?'Remove its current binding first':item.kind!=='anomaly'?'Waiting for model':enabled?'Binding enabled':'Anomaly binding available'}</small></div>})}</div>
      {missing.length>0&&<p className="ml-predictions-note">Missing numeric model properties: <strong>{missing.map(item=>item.key).join(', ')}</strong>. In Configuration → Asset Models, create a new version with these numeric properties, then preview and apply its migration to this asset. No prediction binding is created until the property exists.</p>}
      <p className="ml-predictions-note">To create an alert from a prediction, configure a separate threshold rule on an alert property below.</p></>}
  </section>;
}
