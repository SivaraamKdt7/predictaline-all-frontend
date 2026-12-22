const baseUrl=(import.meta.env.VITE_ML_API_URL||'http://localhost:18080/api/v1').replace(/\/$/,'');

export class MlOpsError extends Error {constructor(message:string,public status:number){super(message);this.name='MlOpsError'}}
async function request<T>(path:string,init?:RequestInit,expectedStatus?:number):Promise<T>{
  let response:Response;
  try{response=await fetch(baseUrl+path,{...init,headers:{...(init?.body?{'Content-Type':'application/json'}:{}),...init?.headers}})}
  catch{throw new MlOpsError('MLOps API could not be reached. Check its URL and network connection.',0)}
  if(!response.ok||expectedStatus&&response.status!==expectedStatus){
    const body=await response.json().catch(()=>null) as {detail?:unknown;message?:string}|null;
    const detail=body?.detail;
    const message=typeof detail==='string'?detail:Array.isArray(detail)?detail.map((item:{msg?:string;loc?:unknown[]})=>`${item.loc?.join('.')||'Field'}: ${item.msg||'Invalid value'}`).join('; '):body?.message;
    throw new MlOpsError(message||`MLOps request failed (${response.status}).`,response.status);
  }
  return response.json() as Promise<T>;
}
const query=(values:Record<string,string|number|undefined>)=>{const params=new URLSearchParams();Object.entries(values).forEach(([key,value])=>{if(value!==undefined&&value!=='')params.set(key,String(value))});return params.toString()};
const dagPath=(id:string)=>`/ops/dags/${encodeURIComponent(id)}`;

export type DagSummary={dag_id:string;description:string|null;is_paused:boolean;timetable_summary:string|null;next_dagrun:string|null};
export type DagRun={dag_id:string;run_id:string;state:string;run_type:string|null;started_at:string|null;ended_at:string|null;conf:Record<string,unknown>};
export type DagRunList={items:DagRun[];total:number};
export type DagRunDetail=DagRun&{tasks:Array<{task_id:string;state:string|null;try_number:number|null;started_at:string|null;ended_at:string|null}>};
export type ModelVersion={registry:string;version:string;aliases:string[];status:string;pipeline_run_id:string|null;contract_id:string|null;asset_model_id:string|null;test_score:number|null;creation_timestamp_ms:number|null};
export type EltBatch={stage:'bronze'|'silver';source:'simulator'|'application';batch_id:string;model_id:string|null;row_count:number|null;accepted:number|null;rejected:number|null;artifact_key:string;committed_at:string|null};
export type EltBatchList={items:EltBatch[]};
export type ArtifactList={prefix:string;items:Array<{key:string;size_bytes:number;last_modified:string|null}>;next_token:string|null};
export const mlOpsApi={
  dags:()=>request<DagSummary[]>('/ops/dags'),
  dag:(id:string)=>request<DagSummary>(dagPath(id)),
  pause:(id:string,is_paused:boolean)=>request<DagSummary>(dagPath(id)+'/pause',{method:'POST',body:JSON.stringify({is_paused})}),
  runs:(id:string,offset=0)=>request<DagRunList>(dagPath(id)+'/runs?'+query({limit:20,offset})),
  run:(id:string,runId:string)=>request<DagRunDetail>(dagPath(id)+'/runs/'+encodeURIComponent(runId)),
  trigger:(id:string,conf:Record<string,unknown>)=>request<DagRun>(dagPath(id)+'/runs',{method:'POST',body:JSON.stringify(conf)},202),
  versions:(contractId:string,modelId:string)=>request<ModelVersion[]>('/ops/registry/versions?'+query({contract_id:contractId,asset_model_id:modelId,limit:50})),
  batches:(stage:'bronze'|'silver')=>request<EltBatchList>('/ops/elt/batches?'+query({stage,limit:50})),
  artifacts:(prefix:string,nextToken?:string)=>request<ArtifactList>('/ops/artifacts?'+query({prefix,limit:50,next_token:nextToken})),
};
