import { addHierarchyAsset, assets, byId, sensors, machines, updateHierarchyAsset, deleteHierarchyAsset, persistModelAssets, type Asset } from '../data';
import { getAssetModel } from '../api/configuration/assetModels';
export type { AssetModel, ModelDraft, ModelMeasurement, ModelProperty, SensorType } from '../api/configuration/types';
export { modelKey } from '../api/configuration/assetModels';
export type AssetInstanceInput={modelId:string;parentId:string;name:string;code:string;topics:Record<string,string>;sensorLocations:Record<string,string>;propertyValues:Record<string,string>;aiEnabled:boolean};
export const sensorLocations=['General','Bearing','Shaft','Motor winding','Housing','Inlet','Outlet','Impeller','Gearbox','Conveyor belt','Hydraulic line','Electrical panel','Other'] as const;
export const topicSlug=(value:string)=>value.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export async function saveAssetInstance(input:AssetInstanceInput,existingId?:string):Promise<Asset>{
  const model=await getAssetModel(input.modelId);if(!model)throw new Error('Select an available model.');
  const parent=byId(input.parentId);if(!parent||!['Line','Area'].includes(parent.type))throw new Error('Select an area or work center parent.');
  if(!input.name.trim())throw new Error('Enter an asset name.');
  if(!input.code.trim())throw new Error('Enter an Asset ID.');
  if(assets.some(item=>item.type==='Machine'&&item.code?.toLowerCase()===input.code.trim().toLowerCase()&&item.id!==existingId))throw new Error('Asset ID is already in use.');
  if(existingId&&byId(existingId)?.code&&byId(existingId)?.code!==input.code.trim())throw new Error('Asset ID cannot be changed after creation.');
  for(const property of model.properties){const value=input.propertyValues[property.key]?.trim()||'';if(value&&property.dataType==='number'&&!Number.isFinite(Number(value)))throw new Error(property.name+' must be a number.')}
  const ownChildren=existingId?new Set((byId(existingId)?.children||[]).map(byId).filter((child):child is Asset=>!!child?.measurementKey).map(child=>child.id)):new Set<string>();
  const topics=model.measurements.map(measurement=>input.topics[measurement.key]?.trim()||'');
  if(topics.some(topic=>!topic))throw new Error('Enter an MQTT topic for each sensor.');
  if(new Set(topics).size!==topics.length)throw new Error('Each sensor needs a different MQTT topic.');
  if(topics.some(topic=>assets.some(asset=>asset.type==='Sensor'&&asset.topic===topic&&!ownChildren.has(asset.id))))throw new Error('An MQTT topic is already mapped to another sensor.');
  const common={name:input.name.trim(),code:input.code.trim(),parent:input.parentId,modelId:model.id,propertyValues:{...input.propertyValues},aiEnabled:input.aiEnabled};
  let asset:Asset;
  if(existingId){const current=byId(existingId);if(!current)throw new Error('Asset not found.');
    if(current.modelId!==model.id){const generated=(current.children||[]).map(byId).filter((item):item is Asset=>!!item&&!!item.measurementKey);
      if(generated.some(sensor=>sensor.value&&sensor.value!=='—'))throw new Error('This asset already has sensor readings. Create a new asset to use another model.');
      generated.forEach(sensor=>deleteHierarchyAsset(sensor.id));
    }
    asset=updateHierarchyAsset(existingId,common)}
  else {asset=addHierarchyAsset({...common,type:'Machine'});machines.push(asset)}
  for(const measurement of model.measurements){
    const location=input.sensorLocations[measurement.key]||'General';
    const displayName=location==='General'?measurement.name:`${measurement.name} · ${location}`;
    const previous=(asset.children||[]).map(byId).find(child=>child?.measurementKey===measurement.key);
    const sensorDetails={name:displayName,type:'Sensor',parent:asset.id,health:'Healthy' as const,topic:input.topics[measurement.key].trim(),value:'',unit:measurement.unit,sensorType:measurement.sensorType,metric:measurement.name,measurementKey:measurement.key,modelId:model.id,sensorLocation:location,dataType:measurement.dataType};
    if(previous)updateHierarchyAsset(previous.id,{name:displayName,topic:sensorDetails.topic,unit:measurement.unit,sensorType:measurement.sensorType,metric:measurement.name,sensorLocation:location,dataType:measurement.dataType});
    else {const child=addHierarchyAsset(sensorDetails);sensors.push(child)}
  }
  persistModelAssets();return asset;
}
