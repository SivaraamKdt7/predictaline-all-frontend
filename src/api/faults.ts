import { MlOpsError } from './mlOps';

const base=(import.meta.env.VITE_ML_API_URL||'http://localhost:18080/api/v1').replace(/\/$/,'');
const qs=(input:Record<string,string|number|undefined>)=>{const value=new URLSearchParams();Object.entries(input).forEach(([key,item])=>{if(item!==undefined&&item!=='')value.set(key,String(item))});return value.toString()};
async function request<T>(path:string,init?:RequestInit):Promise<T>{
  let response:Response;
  try{response=await fetch(base+path,{...init,headers:{...(init?.body?{'Content-Type':'application/json'}:{}),...init?.headers}})}catch{throw new MlOpsError('ML API is unavailable.',0)}
  if(!response.ok){const body=await response.json().catch(()=>null) as {detail?:unknown;message?:string}|null;const detail=body?.detail;throw new MlOpsError(typeof detail==='string'?detail:body?.message||`Request failed (${response.status})`,response.status)}
  return response.json() as Promise<T>;
}
export type SilverSeries={asset_uuid:string;model_id:string;from:string;to:string;resolution_ms:number;series:Array<{sensor_id:string;measurement_type:string;unit:string;points:Array<{time:string;value:number;quality:string}>}>;total_readings:number;truncated:boolean};
export type FaultDefinition={id?:string;code:string;name:string;component_type?:string|null;description:string;required_measurements:string[];missing_required_measurements?:string[];compatible?:boolean;status:'draft'|'approved';model_type?:string;evidence?:Array<{measurement_key:string|null;sensor_type:string|null;feature_of_interest:string;required:boolean}>};
export type FaultEvent={id:string;asset_uuid:string;component_id:string|null;fault_code:string;start_at:string;end_at:string|null;start_uncertainty_seconds:number|null;status:'suspected'|'confirmed'|'rejected'|'resolved';notes:string;work_order_id:string|null;updated_at:string};
export type HealthyInterval={id:string;asset_uuid:string;start_at:string;end_at:string;status:'verified'|'draft';notes:string};
export type LabelReadiness={model_id:string;eligible:boolean;silver_snapshot_id:string|null;fault_event_count:number;verified_healthy_intervals:number;class_event_counts:Record<string,number>;excluded_windows:number;issues:string[];compatible_sensor_types:string[]};
export type GoldDataset={id:string;model_id:string;status:string;silver_snapshot_id:string;fault_catalog_version:string;feature_contract_version:string;label_policy_version:string;row_count:number|null;class_counts:Record<string,number>;excluded_windows:number|null;artifact_key:string|null;created_at:string};
export type DatasetDetail=GoldDataset&{error:string|null};
export type FaultTrainingRun={id:string;dataset_id:string;model_id:string;status:'queued'|'running'|'promoted'|'rejected_by_quality_gate'|'failed';metrics:{per_class?:Record<string,{precision:number;recall:number;'f1-score':number;support:number}>;confusion_matrix?:number[][];class_map?:Record<string,number>;n_train?:number;n_test?:number;train_evidence_count?:number;test_evidence_count?:number;split_strategy?:'asset_holdout'|'event_holdout';coverage?:number;accuracy?:number};registry:string|null;version:string|null;error:string|null;created_at:string};
export type DraftFaultDefinition=Omit<FaultDefinition,'status'>&{model_id:string;source_document_ref?:string};
export const faultApi={
  silver:(assetUuid:string,from:string,to:string)=>request<SilverSeries>('/ops/silver/series?'+qs({asset_uuid:assetUuid,from,to,max_points_per_sensor:300})),
  catalog:(modelId:string)=>request<{items:FaultDefinition[];version:string}>('/ops/faults/catalog?'+qs({model_id:modelId})),
  proposeFault:(body:DraftFaultDefinition)=>request<FaultDefinition>('/ops/faults/catalog',{method:'POST',body:JSON.stringify(body)}),
  events:(assetUuid:string)=>request<{items:FaultEvent[]}>('/ops/faults/events?'+qs({asset_uuid:assetUuid,limit:100})),
  addEvent:(body:Omit<FaultEvent,'id'|'updated_at'>)=>request<FaultEvent>('/ops/faults/events',{method:'POST',body:JSON.stringify(body)}),
  healthy:(assetUuid:string)=>request<{items:HealthyInterval[]}>('/ops/faults/healthy-intervals?'+qs({asset_uuid:assetUuid})),
  addHealthy:(body:Omit<HealthyInterval,'id'>)=>request<HealthyInterval>('/ops/faults/healthy-intervals',{method:'POST',body:JSON.stringify(body)}),
  readiness:(modelId:string)=>request<LabelReadiness>('/ops/faults/datasets/readiness?'+qs({model_id:modelId})),
  datasets:(modelId:string)=>request<{items:GoldDataset[]}>('/ops/faults/datasets?'+qs({model_id:modelId})),
  build:(modelId:string)=>request<{job_id:string;status:string}>('/ops/faults/datasets',{method:'POST',body:JSON.stringify({model_id:modelId})}),
  dataset:(jobId:string)=>request<DatasetDetail>('/ops/faults/datasets/'+encodeURIComponent(jobId)),
  train:(modelId:string,datasetId:string)=>request<{run_id:string;status:string}>('/ops/faults/training-runs',{method:'POST',body:JSON.stringify({contract_id:'fault_clf_v1',model_id:modelId,dataset_id:datasetId})}),
  trainingRun:(runId:string)=>request<FaultTrainingRun>('/ops/faults/training-runs/'+encodeURIComponent(runId)),
};
