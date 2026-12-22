import { configurationRequest } from './client';
import type { AssetModel,AssetModelSummary,ModelDraft,SensorType } from './types';
export type ModelMigrationPreview={sourceModelId:string;targetModelId:string;assetUuids:string[];previewToken:string;requiredResolutions:string[];changes:{added:Array<{key:string;name:string;dataType:string}>;removed:Array<{key:string;name:string;dataType:string}>;typeChanged:Array<{key:string;from:string;to:string}>;renamed:Array<{key:string;from:string;to:string}>};twinImpacts:{bindings:unknown[];rules:unknown[];values:unknown[]}};
export type ModelMigrationResult={affectedAssetUuids:string[];updatedCount:number;archivedPropertyKeys:string[]};
const normalize=(model:AssetModel):AssetModel=>({...model,properties:model.properties||[],measurements:model.measurements||[]});
export async function listAssetModels(name?:string):Promise<AssetModelSummary[]>{return configurationRequest<AssetModelSummary[]>('/asset-models'+(name?'?name='+encodeURIComponent(name):''))}
export async function getAssetModel(id:string):Promise<AssetModel>{return normalize(await configurationRequest<AssetModel>('/asset-models/'+encodeURIComponent(id)))}
export async function createAssetModel(draft:ModelDraft):Promise<AssetModel>{return normalize(await configurationRequest<AssetModel>('/asset-models',{method:'POST',body:JSON.stringify(draft)}))}
export async function createAssetModelVersion(baseId:string,draft:ModelDraft):Promise<AssetModel>{return normalize(await configurationRequest<AssetModel>('/asset-models/'+encodeURIComponent(baseId)+'/versions',{method:'POST',body:JSON.stringify({measurements:draft.measurements,properties:draft.properties})}))}
const migrationPath=(sourceId:string,targetId:string)=>`/asset-models/${encodeURIComponent(sourceId)}/migrations/${encodeURIComponent(targetId)}`;
export async function previewModelMigration(sourceId:string,targetId:string):Promise<ModelMigrationPreview>{return configurationRequest<ModelMigrationPreview>(migrationPath(sourceId,targetId)+'/preview')}
export async function applyModelMigration(preview:ModelMigrationPreview,resolutions:string[]):Promise<ModelMigrationResult>{return configurationRequest<ModelMigrationResult>(migrationPath(preview.sourceModelId,preview.targetModelId)+'/apply',{method:'POST',body:JSON.stringify({sourceModelId:preview.sourceModelId,previewToken:preview.previewToken,resolutions:resolutions.map(propertyKey=>({propertyKey,action:'archive'}))})})}
export async function deleteAssetModel(id:string):Promise<void>{await configurationRequest<void>('/asset-models/'+encodeURIComponent(id),{method:'DELETE'})}
export async function listSensorTypes():Promise<SensorType[]>{return configurationRequest<SensorType[]>('/sensor-types')}
export const modelKey=(value:string)=>value.trim().replace(/[^a-zA-Z0-9]+/g,'_').replace(/^_|_$/g,'').replace(/^[0-9]/,'_$&');

