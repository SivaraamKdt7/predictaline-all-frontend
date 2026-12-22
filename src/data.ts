export type Health = 'Healthy' | 'Warning' | 'Critical';
export type Asset = { id: string; name: string; type: string; parent?: string; health: Health; topic?: string; value?: string; unit?: string; children?: string[]; code?: string; description?: string; sensorType?: string; metric?: string; qos?: number; payloadFormat?: string; direction?: string; aiEnabled?: boolean; modelId?: string; measurementKey?: string; attributeValues?: Record<string,string>; propertyValues?: Record<string,string>; createdLocally?: boolean; manufacturer?: string; serialNumber?: string; modelNumber?: string; installedAt?: string; sensorLocation?: string; dataType?: string };
// Filled from the Application API hierarchy (see api/hierarchy/bridge.ts). No demo data.
export const assets: Asset[] = [];
const modelAssetsStorageKey='predictaline.modelAssets.v1';
export function persistModelAssets(){try{localStorage.setItem(modelAssetsStorageKey,JSON.stringify(assets.filter(asset=>asset.modelId||asset.createdLocally)))}catch{/* Demo data still works in memory. */}}export const byId = (id: string) => assets.find(a => a.id === id);
export type HierarchyKind = 'Enterprise'|'Site'|'Area'|'Work Center'|'Asset'|'Component'|'Sensor';
export const kindOf = (asset:Asset):HierarchyKind|'Enterprise' => asset.type==='Plant'?'Enterprise':asset.type==='Line'?'Work Center':asset.type==='Machine'?'Asset':asset.type as HierarchyKind;
export const parentTypes:Record<HierarchyKind,string[]> = {Enterprise:[],Site:['Plant'],Area:['Site'], 'Work Center':['Area'],Asset:['Line'],Component:['Machine','Component'],Sensor:['Machine','Component']};
export const typeForKind = (kind:HierarchyKind) => kind==='Enterprise'?'Plant':kind==='Work Center'?'Line':kind==='Asset'?'Machine':kind;
export const assetPath = (asset:Asset):Asset[] => {const path:Asset[]=[];let node:Asset|undefined=asset;while(node){path.unshift(node);node=node.parent?byId(node.parent):undefined}return path};
export function addHierarchyAsset(details:Omit<Asset,'id'|'health'|'children'>):Asset {
  const parent=details.parent?byId(details.parent):undefined;
  if(!parent&&details.type!=='Plant')throw new Error('Choose a parent asset.');
  const asset:Asset={...details,id:globalThis.crypto?.randomUUID?.()||`asset-${Date.now()}`,health:'Healthy',children:[],createdLocally:true};
  assets.push(asset);if(parent)parent.children=[...(parent.children||[]),asset.id];persistModelAssets();return asset;
}
export function updateHierarchyAsset(id:string,change:Partial<Asset>):Asset {
  const asset=byId(id);if(!asset)throw new Error('Asset not found.');
  if(change.parent&&change.parent!==asset.parent){
    const parent=byId(change.parent);if(!parent)throw new Error('Parent not found.');
    const previous=asset.parent?byId(asset.parent):undefined;
    if(previous)previous.children=(previous.children||[]).filter(child=>child!==id);
    parent.children=[...(parent.children||[]),id];
  }
  Object.assign(asset,change);if(asset.modelId||asset.createdLocally)persistModelAssets();return asset;
}
export function deleteHierarchyAsset(id:string):{nextId:string;count:number} {
  const asset=byId(id);if(!asset)throw new Error('Asset not found.');
  const parent=asset.parent?byId(asset.parent):undefined;
  if(!parent&&assets.filter(a=>a.type==='Plant'&&!a.parent).length===1)throw new Error('Keep at least one enterprise in the hierarchy.');
  const ids=new Set<string>();
  const collect=(node:Asset)=>{ids.add(node.id);(node.children||[]).forEach(childId=>{const child=byId(childId);if(child)collect(child)})};
  collect(asset);
  if(parent)parent.children=(parent.children||[]).filter(childId=>childId!==id);
  for(const list of [assets,sensors,machines])for(let index=list.length-1;index>=0;index--)if(ids.has(list[index].id))list.splice(index,1);
  for(let index=alerts.length-1;index>=0;index--)if(ids.has(alerts[index].assetId))alerts.splice(index,1);
  persistModelAssets();return {nextId:parent?.id||assets.find(a=>a.type==='Plant'&&!a.parent)?.id||'',count:ids.size};
}
export const sensors = assets.filter(a => a.type === 'Sensor');
export const machines = assets.filter(a => a.type === 'Machine' || a.id === 'motor');
export const alerts: {id:number;asset:string;assetId:string;severity:string;message:string;time:string;read:boolean}[] = [];
export function addTopic(path: string): Asset {
  const clean = path.trim().replace(/^\/+|\/+$/g, '');
  const existing = assets.find(a => a.topic === clean);
  if (existing) return existing;
  const lower = clean.toLowerCase();
  const parentId = lower.includes('bearing-01') ? 'bearing' : lower.includes('conveyor-01') ? 'conveyor' : lower.includes('crusher-01') && !lower.includes('motor-01') ? 'crusher' : 'motor';
  const parent = byId(parentId);
  if (!parent) throw new Error('Create the asset in the hierarchy first, then attach topics to it.');
  const name = clean.split('/').pop()?.replace(/[-_]/g, ' ') || 'New topic';
  const asset: Asset = { id: 'topic-' + Date.now(), name: name.charAt(0).toUpperCase() + name.slice(1), type: 'Sensor', parent: parentId, health: 'Healthy', topic: clean, value: '—', unit: '' };
  assets.push(asset);
  parent.children = [...(parent.children || []), asset.id];
  return asset;
}
