import type { QueryClient } from '@tanstack/react-query';
import { twinApi, type TwinAlert, type TwinState, type TwinValue } from './twinState';

export type SubscriptionMode='summary'|'full';
type Subscription={assetUuid:string;mode:SubscriptionMode};
type Listener=()=>void;
function flattenChanges(changes:Record<string,unknown>,updatedAt?:string):TwinState{
  const grouped=['properties','measurements','predictions'];
  if(!grouped.some(key=>key in changes))return changes as TwinState;
  const values:TwinState={};
  for(const [group,sourceKind] of [['properties','rule'],['measurements','measurement'],['predictions','prediction']] as const){
    const entries=changes[group];
    if(!entries||typeof entries!=='object'||Array.isArray(entries))continue;
    for(const [key,entry] of Object.entries(entries))values[key]=entry&&typeof entry==='object'&&'value' in entry?entry as TwinValue:{value:entry,sourceKind,eventTime:updatedAt,updatedAt};
  }
  return values;
}
const socketUrl=new URL(import.meta.env.VITE_TWIN_STATE_API_URL || 'http://localhost:18082');
socketUrl.protocol=socketUrl.protocol==='https:'?'wss:':'ws:';
socketUrl.pathname=`${socketUrl.pathname.replace(/\/$/,'')}/ws`;
socketUrl.search='';
socketUrl.hash='';

class TwinStateSocket {
  private socket:WebSocket|null=null;
  private clients=new Map<string,{assetUuid:string;mode:SubscriptionMode}>();
  private revisions=new Map<string,number>();
  private ready=new Set<string>();
  private listeners=new Set<Listener>();
  private reconnectTimer:number|undefined;
  private reconnectAttempt=0;
  private queryClient:QueryClient|null=null;
  private message='';
  private connected=false;
  private confirmed=false;
  private syncedModes=new Map<string,SubscriptionMode>();

  get status(){return {connected:this.connected,confirmed:this.confirmed,message:this.message};}
  isReady(id:string){
    const requested=this.subscriptions().find(item=>item.assetUuid===id)?.mode;
    return this.connected&&this.ready.has(id)&&!!requested&&(requested==='summary'||this.syncedModes.get(id)==='full');
  }
  listen(listener:Listener){this.listeners.add(listener);return ()=>{this.listeners.delete(listener);};}
  private notify(){this.listeners.forEach(listener=>listener());}
  register(clientKey:string,assetUuid:string,mode:SubscriptionMode,queryClient:QueryClient){
    this.queryClient=queryClient;
    this.clients.set(clientKey,{assetUuid,mode});
    this.connect();
    this.replaceSubscriptions();
    this.notify();
    return ()=>{this.clients.delete(clientKey);this.replaceSubscriptions();if(!this.clients.size)this.disconnect();this.notify();};
  }
  private subscriptions():Subscription[]{
    const assets=new Map<string,SubscriptionMode>();
    for(const {assetUuid,mode} of this.clients.values())if(assetUuid)assets.set(assetUuid,mode==='full'||assets.get(assetUuid)==='full'?'full':'summary');
    return [...assets].slice(0,100).map(([assetUuid,mode])=>({assetUuid,mode}));
  }
  private replaceSubscriptions(){
    const current=new Set(this.subscriptions().map(item=>item.assetUuid));
    for(const id of this.ready)if(!current.has(id)){this.ready.delete(id);this.revisions.delete(id);this.syncedModes.delete(id);}
    if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'replace_subscriptions',assets:this.subscriptions()}));
  }
  private connect(){
    if(!this.clients.size||this.socket||this.reconnectTimer!==undefined)return;
    try{
      const socket=new WebSocket(socketUrl.href);
      this.socket=socket;
      socket.onopen=()=>{if(this.socket!==socket)return;this.connected=true;this.confirmed=false;this.message='';this.reconnectAttempt=0;this.ready.clear();this.revisions.clear();this.replaceSubscriptions();this.notify();};
      socket.onmessage=event=>{if(this.socket!==socket)return;try{this.handle(JSON.parse(String(event.data)) as Record<string,unknown>);}catch{this.message='Invalid Twin State live message';this.notify();}};
      socket.onerror=()=>{if(this.socket===socket){this.message='Twin State live connection failed; using REST fallback';this.notify();}};
      socket.onclose=()=>{if(this.socket!==socket)return;this.socket=null;this.connected=false;this.confirmed=false;this.ready.clear();this.notify();if(this.clients.size)this.scheduleReconnect();};
    }catch{this.message='Twin State live connection unavailable; using REST fallback';this.scheduleReconnect();this.notify();}
  }
  private scheduleReconnect(){
    if(this.reconnectTimer!==undefined)return;
    const delay=Math.min(30000,1000*2**Math.min(this.reconnectAttempt++,5));
    this.reconnectTimer=window.setTimeout(()=>{this.reconnectTimer=undefined;this.connect();},delay+Math.random()*500);
  }
  private disconnect(){
    if(this.reconnectTimer!==undefined)window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer=undefined;
    const socket=this.socket;this.socket=null;socket?.close();
    this.connected=false;this.confirmed=false;this.ready.clear();this.revisions.clear();
  }
  private async resync(id:string){
    this.ready.delete(id);this.notify();
    try{const state=await twinApi.state(id);if(!this.ready.has(id))this.queryClient?.setQueryData(['twin-state',id],state);}catch{/* Polling remains active. */}
    this.replaceSubscriptions();
  }
  private handle(event:Record<string,unknown>){
    const id=typeof event.assetUuid==='string'?event.assetUuid:'';
    const revision=typeof event.revision==='number'?event.revision:NaN;
    switch(event.type){
      case 'subscription_ack':{
        this.confirmed=true;
        const rejected=Array.isArray(event.rejected)?event.rejected:[];
        this.message=rejected.length?`${rejected.length} Twin State subscription(s) rejected; using REST fallback`:'';
        for(const item of rejected){const rejectedId=typeof item==='string'?item:(item&&typeof item==='object'&&'assetUuid' in item?String(item.assetUuid):'');this.ready.delete(rejectedId);}
        this.notify();break;
      }
      case 'asset_snapshot':{
        if(!id||!event.state||typeof event.state!=='object'||Array.isArray(event.state))break;
        const previous=this.revisions.get(id);
        if(previous!==undefined&&Number.isFinite(revision)&&revision<previous)break;
        if(Number.isFinite(revision))this.revisions.set(id,revision);
        void this.queryClient?.cancelQueries({queryKey:['twin-state',id]});
        this.queryClient?.setQueryData<TwinState>(['twin-state',id],flattenChanges(event.state as Record<string,unknown>,typeof event.updatedAt==='string'?event.updatedAt:undefined));
        this.syncedModes.set(id,event.mode==='full'?'full':'summary');
        this.ready.add(id);this.notify();break;
      }
      case 'asset_state_changed':{
        if(!id||!Number.isFinite(revision)||!event.changes||typeof event.changes!=='object'||Array.isArray(event.changes))break;
        const previous=this.revisions.get(id);
        if(previous===undefined||!this.ready.has(id)||revision>previous+1){void this.resync(id);break;}
        if(revision<=previous)break;
        this.revisions.set(id,revision);
        this.queryClient?.setQueryData<TwinState>(['twin-state',id],old=>({...old,...flattenChanges(event.changes as Record<string,unknown>,typeof event.updatedAt==='string'?event.updatedAt:undefined)}));
        break;
      }
      case 'alert_changed':{
        if(!id)break;
        const alert=(event.alert&&typeof event.alert==='object'?event.alert:event) as TwinAlert;
        this.queryClient?.setQueryData<TwinAlert[]>(['twin-alerts',id],old=>{
          const current=old||[];
          if(alert.id!=null&&current.some(item=>item.id===alert.id))return current;
          return [alert,...current].slice(0,50);
        });
        break;
      }
      case 'error':this.message=typeof event.message==='string'?event.message:'Twin State live stream error';this.notify();break;
      case 'heartbeat':break;
    }
  }
}

export const twinStateSocket=new TwinStateSocket();
