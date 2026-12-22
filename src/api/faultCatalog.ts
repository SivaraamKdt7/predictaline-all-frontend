import { MlOpsError } from './mlOps';

const base=(import.meta.env.VITE_ML_API_URL||'http://localhost:18080/api/v1').replace(/\/$/,'');
async function request<T>(path:string,init?:RequestInit):Promise<T>{
  let response:Response;
  try{response=await fetch(base+path,{...init,headers:{...(init?.body?{'Content-Type':'application/json'}:{}),...init?.headers}})}catch{throw new MlOpsError('ML API is unavailable.',0)}
  if(!response.ok){const body=await response.json().catch(()=>null) as {detail?:unknown;message?:string}|null;const detail=body?.detail;throw new MlOpsError(typeof detail==='string'?detail:body?.message||`Request failed (${response.status})`,response.status)}
  return response.json() as Promise<T>;
}
export type EvidenceInput={measurement_key:string|null;sensor_type:string|null;feature_of_interest:string;required:boolean};
export type MappingInput={model_type:string;evidence:EvidenceInput[]};
export type FaultDraft={code:string;name:string;description:string;source_document_ref:string|null;model_mappings:MappingInput[]};
export type FaultRecord=Omit<FaultDraft,'model_mappings'>&{id:string;status:'draft'|'approved';created_at:string;updated_at:string;model_mappings:Array<MappingInput&{id:string;evidence:Array<EvidenceInput&{id:string}>}>};
export type ModelType={model_type:string;versions:Array<{model_id:string;measurements:Array<{key:string;name:string;sensorType:string;dataType:string;unit:string}>}>};
export const faultCatalogApi={
  modelTypes:()=>request<{items:ModelType[]}>('/fault-catalog/model-types'),
  list:(filters:{q:string;status:string;modelType:string})=>{const query=new URLSearchParams({limit:'100'});if(filters.q)query.set('q',filters.q);if(filters.status)query.set('status',filters.status);if(filters.modelType)query.set('model_type',filters.modelType);return request<{items:FaultRecord[]}>('/fault-catalog/faults?'+query)},
  detail:(id:string)=>request<FaultRecord>('/fault-catalog/faults/'+encodeURIComponent(id)),
  create:(body:FaultDraft)=>request<FaultRecord>('/fault-catalog/faults',{method:'POST',body:JSON.stringify(body)}),
  update:(id:string,body:Omit<FaultDraft,'code'>)=>request<FaultRecord>('/fault-catalog/faults/'+encodeURIComponent(id),{method:'PUT',body:JSON.stringify(body)}),
};
