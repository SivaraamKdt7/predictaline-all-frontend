import { Activity, Gauge, Radio, TriangleAlert, Wrench } from 'lucide-react';
import type { EquipmentSnapshot } from '../../services/assetHealthService';
import type { AssetDetails } from '../../api/hierarchy/types';
import { type AssetTelemetryState, type TelemetryReading } from '../../services/telemetry/useAssetTelemetry';
import { twinDisplayValue, type TwinAlert, type TwinState } from '../../api/twinState';
import { MaintenanceNote } from './HealthShared';

function SignalPreview({readings,unit}:{readings:TelemetryReading[];unit:string}){
  const recent=readings.filter(reading=>typeof reading.value==='number').slice(-30);
  if(recent.length<2)return <div className="equipment-trend equipment-trend-empty"><small>RECENT SIGNAL</small><span>{recent.length?'Waiting for more samples':'No samples yet'}</span></div>;
  const values=recent.map(reading=>reading.value as number);
  const low=Math.min(...values),high=Math.max(...values),span=high-low||1;
  const points=values.map((value,index)=>`${4+index/(values.length-1)*192},${39-(value-low)/span*32}`).join(' ');
  const clock=(timestamp:string)=>new Date(timestamp).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  return <div className="equipment-trend"><div className="equipment-trend-head"><small>RECENT SIGNAL</small><span>{low.toLocaleString(undefined,{maximumFractionDigits:2})}–{high.toLocaleString(undefined,{maximumFractionDigits:2})} {unit}</span></div><svg viewBox="0 0 200 44" preserveAspectRatio="none" role="img" aria-label={`Live signal from ${clock(recent[0].timestamp)} to ${clock(recent[recent.length-1].timestamp)}`}><line x1="4" x2="196" y1="39" y2="39"/><line x1="4" x2="196" y1="23" y2="23"/><line x1="4" x2="196" y1="7" y2="7"/><polyline points={points}/></svg><div className="equipment-trend-times"><time dateTime={recent[0].timestamp}>{clock(recent[0].timestamp)}</time><time dateTime={recent[recent.length-1].timestamp}>{clock(recent[recent.length-1].timestamp)}</time></div></div>;
}

export default function EquipmentHealth({snapshot,detail,telemetry,twinState,twinAlerts,onSelect,compact=false}:{compact?:boolean;snapshot:EquipmentSnapshot;detail?:AssetDetails;telemetry:AssetTelemetryState;twinState:TwinState|null;twinAlerts:TwinAlert[];onSelect:(id:string)=>void;onOpenTwin:(id:string)=>void}){
  const sensors=detail?.sensors||[];
  const reporting=sensors.filter(sensor=>twinState?.[sensor.measurementKey||sensor.measurementName]!=null).length;
  const eventTimes=twinState?Object.values(twinState).map(value=>value.eventTime).filter((value):value is string=>!!value).sort():[];
  const latestTime=eventTimes[eventTimes.length-1];
  const activeAlerts=Object.entries(twinState||{}).filter(([key,value])=>/alert|alarm/i.test(key)&&(value.value===true||value.value==='alert'));
  const predictions=Object.entries(twinState||{}).filter(([,value])=>value.sourceKind==='prediction');
  return <div className="equipment-overview">
    {!compact&&<div className="asset-stat-grid">
      <div className="ops-panel asset-stat"><Gauge size={23}/><span>Telemetry</span><strong>{reporting?'Live':'Waiting'}</strong><small>From Twin State</small></div>
      <div className="ops-panel asset-stat"><Activity size={23}/><span>Connected signals</span><strong>{reporting} <small>/ {sensors.length}</small></strong><small>Reporting readings</small></div>
      <div className="ops-panel asset-stat"><TriangleAlert size={23}/><span>Active alerts</span><strong>{activeAlerts.length}</strong><small>From Twin State</small></div>
      <div className="ops-panel asset-stat"><Wrench size={23}/><span>Last received</span><strong className="telemetry-stat-time">{latestTime?new Date(latestTime).toLocaleTimeString():'—'}</strong><small>{latestTime?new Date(latestTime).toLocaleDateString():'Waiting for data'}</small></div>
    </div>}
    <div className="asset-detail-grid equipment-overview-grid">
      <section className="ops-panel"><div className="ops-panel-head"><h2><Radio size={16}/> Live sensor readings</h2></div>{detail?.assetTopic&&<div className="telemetry-topic">Asset topic: <code>{detail.assetTopic}</code></div>}{sensors.length?<div className="equipment-reading-cols">{sensors.map(sensor=>{const current=twinState?.[sensor.measurementKey||sensor.measurementName];const history=telemetry.history[sensor.id]||[];return <button className="asset-reading equipment-reading" key={sensor.id} onClick={()=>onSelect(sensor.id)}><div><strong>{sensor.name}</strong><span className="equipment-reading-meta"><span>{sensor.measurementType}</span><b>{twinDisplayValue(current)} <small>{sensor.unit}</small></b><span>{sensor.location||'General'}</span></span><small>{current?.eventTime?`Twin State · ${new Date(current.eventTime).toLocaleString()}`:sensor.mqttTopic}</small></div><SignalPreview readings={history} unit={sensor.unit}/><span className="telemetry-quality">{current?'Current':'No data'}</span></button>})}</div>:<p className="asset-empty">{detail?'No sensors attached.':'Loading asset sensors…'}</p>}</section>
      {!compact&&<section className="ops-panel"><div className="ops-panel-head"><h2><TriangleAlert size={16}/> Twin alerts</h2></div>{twinAlerts.length?twinAlerts.slice(0,5).map(alert=><div className="asset-reading" key={alert.id}><strong>{alert.propertyKey}</strong><span>{alert.active?'Triggered':'Cleared'} · {alert.eventTime?new Date(alert.eventTime).toLocaleString():''}</span></div>):<p className="asset-empty">No alert transitions yet.</p>}</section>}
      <MaintenanceNote note={snapshot.maintenanceNote}/>
    </div>
    {!compact&&predictions.length>0&&<section className="ops-panel"><div className="ops-panel-head"><h2>ML predictions</h2></div>{predictions.map(([key,value])=><div className="asset-reading" key={key}><strong>{key}</strong><span>{twinDisplayValue(value)} {value.modelVersion?`· model ${value.modelVersion}`:''}</span></div>)}</section>}
  </div>;
}
