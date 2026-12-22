import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Cpu } from 'lucide-react';
import { byId, kindOf } from '../../data';
import { getAssetHealth, type HealthSnapshot } from '../../services/assetHealthService';
import { useHierarchyAsset } from '../../api/hierarchy/queries';
import { useAssetTelemetry } from '../../services/telemetry/useAssetTelemetry';
import { useTwinAlerts, useTwinState, twinSeverity } from '../../api/twinState';
import SensorHealth from './SensorHealth';
import { RecommendedAction } from './RecommendedAction';
import TwinStateHealth, { TwinAlertHistory } from './TwinStateHealth';
import EquipmentHealth from './EquipmentHealth';
import GroupHealth from './GroupHealth';
import { BranchHealth } from './BranchOverview';
import './assetHealth.css';

type Props={id:string;back:()=>void;select:(id:string)=>void;openTwin:(id:string)=>void};
export default function AssetHealth({id,back,select,openTwin}:Props){
  // Cached per asset: coming back to this page shows the last snapshot at once and refreshes in the background.
  const health=useQuery({queryKey:['asset-health',id],queryFn:()=>getAssetHealth(id),staleTime:30_000,enabled:!!id});
  const snapshot:HealthSnapshot|null=health.data||null;
  const error=health.error?(health.error instanceof Error?health.error.message:'Could not load health data.'):'';
  const node=snapshot?.node||byId(id);const parent=node?.parent?byId(node.parent):undefined;
  const assetId=node?.type==='Machine'?node.id:node?.type==='Sensor'&&parent?.type==='Machine'?parent.id:'';
  const assetQuery=useHierarchyAsset(assetId);
  const telemetry=useAssetTelemetry(assetQuery.data,node?.type==='Sensor'?node.id:undefined);
  const {state:twinState,error:twinError}=useTwinState(assetId,!!assetId);
  const {alerts:twinAlerts}=useTwinAlerts(assetId,!!assetId);
  const twinStatus=twinSeverity(twinState);
  const eventTimes=twinState?Object.values(twinState).map(item=>item.eventTime).filter((value):value is string=>!!value).sort():[];
  const lastTwinEvent=eventTimes[eventTimes.length-1];
  if(!node)return <div className="health-loading">Asset not found.</div>;
  const isBranch=['Plant','Site','Area','Line'].includes(node.type);
  return <div className="asset-detail"><div className="asset-crumb"><button onClick={back}><ArrowLeft size={15}/> Dashboard</button><ChevronRight size={13}/>{parent?.name||'Hierarchy'}<ChevronRight size={13}/><strong>{node.name}</strong></div><div className="asset-hero"><div className="asset-hero-icon"><Cpu size={34}/></div><div><div className="kicker">{snapshot?.kind==='sensor'?'SENSOR HEALTH':kindOf(node).toUpperCase()+' OVERVIEW'}</div><h1>{node.name}</h1><p>{parent?.name||'Enterprise root'} · {node.description||'Condition and connected signals'}</p></div><span className={'health-status '+(twinStatus==='unknown'?'no-data':twinStatus)}>{twinStatus==='unknown'?'No twin data':twinStatus}</span></div>{assetId&&<div className="telemetry-bar"><span className={'telemetry-connection '+(twinError?'disconnected':twinState?'connected':'connecting')}><i/>{twinError?'Twin State unavailable':twinState?'Twin State connected':'Waiting for twin state'}</span><span>Last state event: {lastTwinEvent?new Date(lastTwinEvent).toLocaleString():'Waiting for data'}</span><span>Live stream: {telemetry.connection==='connected'?'WebSocket push':telemetry.connection}</span>{telemetry.connectionError&&<span className="telemetry-error" title={telemetry.connectionError}>History: {telemetry.connectionError}</span>}</div>}{twinError&&<p className="health-error" role="alert">{twinError}</p>}{assetQuery.isError&&<p className="health-error" role="alert">{assetQuery.error.message}</p>}{error&&<p className="health-error" role="alert">{error}</p>}{node.type==='Machine'&&<><RecommendedAction assetId={node.id} onOpenTwin={openTwin}/><TwinStateHealth assetId={node.id} showValues={false} showAlerts={false}/></>}{isBranch?<BranchHealth nodeId={node.id} onSelect={select} onOpenTwin={openTwin}/>:!snapshot&&!error?<div className="health-loading">Loading health view…</div>:snapshot?.kind==='sensor'?<SensorHealth snapshot={snapshot} detail={assetQuery.data} telemetry={telemetry} twinState={twinState} twinAlerts={twinAlerts} onSelect={select} onOpenTwin={openTwin}/>:snapshot?.kind==='equipment'?<><EquipmentHealth compact={node.type==='Machine'} snapshot={snapshot} detail={assetQuery.data} telemetry={telemetry} twinState={twinState} twinAlerts={twinAlerts} onSelect={select} onOpenTwin={openTwin}/>{node.type==='Machine'&&<TwinAlertHistory assetId={node.id}/>}</>:snapshot?.kind==='group'?<GroupHealth snapshot={snapshot} onSelect={select} onOpenTwin={openTwin}/>:null}</div>;
}


