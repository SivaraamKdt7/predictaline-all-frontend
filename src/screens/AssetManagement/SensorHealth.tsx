import { Activity, Radio } from 'lucide-react';
import type { SensorSnapshot } from '../../services/assetHealthService';
import type { AssetDetails } from '../../api/hierarchy/types';
import { type AssetTelemetryState } from '../../services/telemetry/useAssetTelemetry';
import { twinDisplayValue, type TwinAlert, type TwinState } from '../../api/twinState';
import { MaintenanceNote, TwinRelationships } from './HealthShared';

export default function SensorHealth({snapshot,detail,telemetry,twinState,twinAlerts,onOpenTwin}:{snapshot:SensorSnapshot;detail?:AssetDetails;telemetry:AssetTelemetryState;twinState:TwinState|null;twinAlerts:TwinAlert[];onSelect?:(id:string)=>void;onOpenTwin:(id:string)=>void}){
  const {node}=snapshot;
  const sensor=detail?.sensors.find(item=>item.id===node.id);
  const latest=sensor?twinState?.[sensor.measurementKey||sensor.measurementName]:undefined;
  const points=(telemetry.history[node.id]||[]).filter(point=>typeof point.value==='number');
  const values=points.map(point=>point.value as number);
  const low=values.length?Math.min(...values):0;
  const high=values.length?Math.max(...values):1;
  const span=high-low||1;
  const line=points.map((point,index)=>`${index?'L':'M'}${22+index/(points.length-1||1)*716} ${145-((point.value as number)-low)/span*112}`).join(' ');
  const average=values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
  return <div className="sensor-detail-layout">
    <section className="ops-panel health-signal-panel"><div className="ops-panel-head"><h2><Activity size={16}/> Live signal trace</h2><span className="health-demo-tag">{latest?'Twin State current value':'Waiting for Twin State'}</span></div>
      <div className="health-signal-body"><div className="health-current"><div><small>LATEST READING</small><strong>{twinDisplayValue(latest)} <span>{sensor?.unit||''}</span></strong></div><div><small>UPDATED</small><strong className="health-time">{latest?.eventTime?new Date(latest.eventTime).toLocaleString():'Waiting for Twin State'}</strong><small>Chart history from MQTT</small></div></div>
        {points.length>1&&<div className="health-chart"><svg viewBox="0 0 760 170" preserveAspectRatio="none" role="img" aria-label={`${node.name} live signal trend`}>{[35,75,115,145].map(y=><line className="health-grid-line" key={y} x1="22" x2="738" y1={y} y2={y}/>)}<path className="health-signal-path" d={line}/></svg><div><span>{new Date(points[0].timestamp).toLocaleTimeString()}</span><span>{new Date(points[points.length-1].timestamp).toLocaleTimeString()}</span></div></div>}
        <div className="health-chart-key"><span><i className="signal"/> MQTT chart history</span><span>{points.length} live points</span></div></div>
    </section>
    <aside className="sensor-detail-side"><section className="ops-panel health-panel"><div className="ops-panel-head"><h2><Radio size={16}/> Sensor details</h2></div><div className="health-source"><span>Type</span><strong>{sensor?.measurementType||node.sensorType||'—'}</strong><span>Location</span><strong>{sensor?.location||'General'}</strong><span>Unit</span><strong>{sensor?.unit||'—'}</strong><span>MQTT topic</span><code>{sensor?.mqttTopic||'Loading…'}</code><span>Average of chart history</span><strong>{average===null?'—':average.toFixed(2)} {sensor?.unit||''}</strong><span>Range of chart history</span><strong>{values.length?`${low.toFixed(2)}–${high.toFixed(2)}`:'—'} {sensor?.unit||''}</strong></div></section>
      <TwinRelationships asset={node} onOpenTwin={onOpenTwin}/></aside>
    <div className="sensor-detail-bottom"><section className="ops-panel"><div className="ops-panel-head"><h2>Asset alert history</h2></div>{twinAlerts.length?twinAlerts.slice(0,5).map(alert=><div className="asset-reading" key={alert.id}><strong>{alert.propertyKey}</strong><span>{alert.active?'Triggered':'Cleared'} · {alert.eventTime?new Date(alert.eventTime).toLocaleString():''}</span></div>):<p className="asset-empty">No alert transitions yet.</p>}</section><MaintenanceNote note={snapshot.maintenanceNote}/></div>
  </div>;
}
