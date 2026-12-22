import { useEffect, useRef, useState } from 'react';
import { Activity, ChevronRight, Cpu, GitBranch, Layers3, ZoomIn, ZoomOut } from 'lucide-react';
import { assetPath, assets, byId, kindOf, type Asset } from '../../data';
import { Card, Spark } from '../../components/ui';
import { getDerivedStatus } from '../../services/assetHealthService';
import { useTwinState, twinDisplayValue, twinSeverity } from '../../api/twinState';

type Position={asset:Asset;x:number;y:number};
function GraphNodeContents({item,fallback}:{item:Asset;fallback:string}){
  const {state}=useTwinState(item.type==='Machine'?item.id:'',item.type==='Machine');
  const live=twinSeverity(state);
  const status=live==='unknown'?fallback:live;
  return <><span className={'node-icon '+status}>{item.type==='Sensor'?<Activity size={18}/>:item.type==='Machine'||item.type==='Component'?<Cpu size={19}/>:<Layers3 size={18}/>}</span><span><small>{kindOf(item)}</small><strong>{item.name}</strong></span><span className={'status-dot '+status}/></>;
}
function GraphListContents({item,fallback}:{item:Asset;fallback:string}){
  const {state}=useTwinState(item.type==='Machine'?item.id:'',item.type==='Machine');
  const live=twinSeverity(state);
  return <><span className={'status-dot '+(live==='unknown'?fallback:live)}/><strong>{item.name}</strong><span>{kindOf(item)}</span><ChevronRight size={15}/></>;
}
export default function TwinGraphDynamic({selected,select}:{selected:string;select:(id:string)=>void}){
  const root=byId(selected)||assets.find(item=>!item.parent);
  if(!root)return <Card><p className="muted">No assets yet. Create the hierarchy in the left panel.</p></Card>;
  return <TwinGraphInner key={root.id===selected?'sel':'root'} asset={root} selected={selected} select={select}/>;
}
function TwinGraphInner({asset,selected,select}:{asset:Asset;selected:string;select:(id:string)=>void}){
  const [zoom,setZoom]=useState(1);const [mode,setMode]=useState<'Graph'|'List'>('Graph');
  const viewport=useRef<HTMLDivElement>(null);
  const liveAsset=asset.type==='Machine'?asset:asset.parent&&byId(asset.parent)?.type==='Machine'?byId(asset.parent):null;
  const {state:twinState}=useTwinState(liveAsset?.id||'',!!liveAsset,3000);
  const liveSeverity=twinSeverity(twinState);
  const path=assetPath(asset);
  const children=(asset.children||[]).map(byId).filter((item):item is Asset=>!!item);
  const childY=path.length*112+22;
  const graphNodes:Position[]=[...path.map((item,index)=>({asset:item,x:370,y:index*112+22})),...children.map((item,index)=>({asset:item,x:Math.max(10,Math.min(740,(index+.5)*(900/children.length)-80)),y:childY}))];
  const height=childY+(children.length?110:20);
  const coordinates=new Map(graphNodes.map(node=>[node.asset.id,node]));
  const edges=graphNodes.filter(node=>node.asset.parent&&coordinates.has(node.asset.parent)).map(node=>({from:coordinates.get(node.asset.parent!)!,to:node}));
  const directSensors=(asset.type==='Sensor'?[asset]:(asset.children||[]).map(byId).filter((item):item is Asset=>!!item&&item.type==='Sensor')).slice(0,4);
  useEffect(()=>{if(mode==='Graph'&&viewport.current)viewport.current.scrollTop=Math.max(0,(coordinates.get(asset.id)?.y||0)*zoom-230)},[selected,mode,zoom]);
  return <div className="twin-layout"><Card className="graph-card"><div className="graph-toolbar"><div className="segmented compact">{(['Graph','List'] as const).map(item=><button className={mode===item?'on':''} onClick={()=>setMode(item)} key={item}>{item}</button>)}</div><div className="graph-actions"><button className="icon-button" onClick={()=>setZoom(Math.max(.7,zoom-.1))} title="Zoom out"><ZoomOut size={17}/></button><button className="icon-button" onClick={()=>setZoom(Math.min(1.4,zoom+.1))} title="Zoom in"><ZoomIn size={17}/></button><button className="quiet-button" onClick={()=>setZoom(1)}>Fit</button></div></div>{mode==='Graph'?<div className="graph-viewport" ref={viewport}><div className="graph-stage" style={{height,width:920,transform:`scale(${zoom})`}}><svg className="graph-lines" viewBox={`0 0 920 ${height}`} style={{width:920,height}} aria-hidden="true">{edges.map(edge=><g key={edge.to.asset.id}><line x1={edge.from.x+80} y1={edge.from.y+72} x2={edge.to.x+80} y2={edge.to.y} stroke="var(--graph-line)" strokeWidth="2"/><circle cx={(edge.from.x+edge.to.x)/2+80} cy={(edge.from.y+edge.to.y)/2+36} r="3" fill="var(--green)"/></g>)}</svg>{graphNodes.map(node=>{const item=node.asset;const status=item.id===liveAsset?.id&&liveSeverity!=='unknown'?liveSeverity:getDerivedStatus(item).toLowerCase().replace(' ','-');return <button key={item.id} style={{left:node.x,top:node.y}} className={'graph-node '+(selected===item.id?'active':'')} onClick={()=>select(item.id)}><GraphNodeContents item={item} fallback={status}/></button>})}</div></div>:<div className="graph-list">{graphNodes.map(node=><button key={node.asset.id} onClick={()=>select(node.asset.id)}><GraphListContents item={node.asset} fallback={node.asset.id===liveAsset?.id&&liveSeverity!=='unknown'?liveSeverity:getDerivedStatus(node.asset).toLowerCase().replace(' ','-')}/></button>)}</div>}<div className="graph-legend"><span><i className="dot healthy"/> Healthy</span><span><i className="dot warning"/> Warning</span><span><i className="dot critical"/> Critical</span><span className="legend-note">Showing selected path and direct children · contains</span></div></Card><Card className="inspector"><div className="inspector-head"><div><div className="kicker">SELECTED {kindOf(asset).toUpperCase()}</div><h2>{asset.name}</h2><p>{asset.topic||byId(asset.parent||'')?.name||'Demo'}</p></div><span className={'pill '+(liveSeverity!=='unknown'?liveSeverity:getDerivedStatus(asset).toLowerCase().replace(' ','-'))}>{liveSeverity!=='unknown'?liveSeverity:getDerivedStatus(asset)}</span></div>{twinState&&<><h3>Live twin state</h3>{Object.entries(twinState).map(([key,value])=><div className="reading" key={key}><div><span>{key}</span><strong>{twinDisplayValue(value)}</strong></div></div>)}</>}<h3>Connected readings</h3>{directSensors.map((sensor,index)=><div className="reading" key={sensor.id}><div><span>{sensor.name}</span><strong>{twinDisplayValue(twinState?.[sensor.measurementKey||sensor.metric||''])!=='—'?twinDisplayValue(twinState?.[sensor.measurementKey||sensor.metric||'']):`${sensor.value||'—'} ${sensor.unit||''}`}</strong></div><Spark index={index} warn={sensor.health==='Warning'}/></div>)}{!directSensors.length&&<p className="muted">Select a connected sensor to see readings.</p>}<h3>Relationships</h3><div className="related">{[...(asset.parent?[asset.parent]:[]),...(asset.children||[])].map(id=>{const related=byId(id);return related?<button key={id} onClick={()=>select(id)}><GitBranch size={14}/><span>{related.name}</span><ChevronRight size={14}/></button>:null})}</div></Card></div>;
}
