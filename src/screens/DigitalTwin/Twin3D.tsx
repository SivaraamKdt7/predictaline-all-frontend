import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  FileBox,
  FolderOpen,
  Grid3X3,
  Move3D,
  PanelRightOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  Rotate3D,
  Scale3D,
  Search,
  Settings2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Viewer from './Viewer';
import { deleteModel, getGeneratedModels, saveModel, uploadModel, type MeshAlertEffect, type MeshLabel, type UploadedModel } from './modelService';
import { assets, byId } from '../../data';
import { twinApi, useTwinState, twinDisplayValue, twinSeverity } from '../../api/twinState';
import './twinStateOverlay.css';
import './meshLabels.css';
import './lineAlign.css';
import './meshAlertEffects.css';

type Vector = [number, number, number];
type ScenePreset = 'Custom'|'Factory'|'Grass'|'Studio';
type Scene = {
  preset:ScenePreset;
  camera: "Perspective" | "Orthographic";
  background: string;
  floorColor:string;
  exposure: number;
  ambient:number;
  keyLight:number;
  fillLight:number;
  lightColor:string;
  grid: boolean;
  axes: boolean;
  shadows: boolean;
  orbit: boolean;
};
const sceneDefaults: Scene = {
  preset:'Custom',
  camera: "Perspective",
  background: "#1b2b38",
  floorColor:'#777f84',
  exposure: 1.2,
  ambient:1,
  keyLight:2.2,
  fillLight:.8,
  lightColor:'#ffffff',
  grid: true,
  axes: false,
  shadows: true,
  orbit: true,
};
const scenePresets:Record<Exclude<ScenePreset,'Custom'>,Partial<Scene>>={
  Factory:{background:'#27313b',floorColor:'#747d83',ambient:1.1,keyLight:2.6,fillLight:1.1,lightColor:'#fff4e7',grid:true,shadows:true},
  Grass:{background:'#86aec0',floorColor:'#4f7a48',ambient:1.3,keyLight:2.5,fillLight:1,lightColor:'#fff8dc',grid:false,shadows:true},
  Studio:{background:'#424b55',floorColor:'#a5aaac',ambient:1.2,keyLight:2.8,fillLight:1.5,lightColor:'#ffffff',grid:false,shadows:true},
};
const fileSize = (size: number) =>
  size < 1048576
    ? `${Math.round(size / 1024)} KB`
    : `${(size / 1048576).toFixed(1)} MB`;
async function isGlb(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return (
    file.name.toLowerCase().endsWith(".glb") &&
    bytes.length === 4 &&
    bytes[0] === 103 &&
    bytes[1] === 108 &&
    bytes[2] === 84 &&
    bytes[3] === 70
  );
}

// Last loaded 3D model list, so the scene appears at once when you come back to the Digital Twin.
let cachedModels: UploadedModel[] = [];

export default function Twin3D({selectedAssetId}:{selectedAssetId:string}) {
  const [models, setModels] = useState<UploadedModel[]>(() => cachedModels);
  const modelsRef = useRef<UploadedModel[]>(cachedModels);
  const saveTimers = useRef(new Map<string,ReturnType<typeof setTimeout>>());
  const labelSaveQueue = useRef(new Map<string,Promise<void>>());
  const [selected, setSelected] = useState<string[]>([]);
  const [alignAxis,setAlignAxis]=useState<'x'|'y'|'z'>('x');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [propertiesOpen,setPropertiesOpen]=useState(false);
  const [showLabels,setShowLabels]=useState(true);
  const [panel, setPanel] = useState<"models" | "scene" | null>(null);
  const [upload, setUpload] = useState(false);
  const [search, setSearch] = useState("");
  const [tool, setTool] = useState<"select" | "rotate" | "scale">(
    "select",
  );
  const [meshSelection,setMeshSelection]=useState<{modelId:string;meshPath:string;meshName:string}|null>(null);
  const [labelChoice,setLabelChoice]=useState('');
  const [alertChoice,setAlertChoice]=useState('');
  const [alertColor,setAlertColor]=useState('#ff5b45');
  const [alertPulse,setAlertPulse]=useState(true);
  const [showLabelAlert,setShowLabelAlert]=useState(false);
  const [editingLabelId,setEditingLabelId]=useState<string|null>(null);
  const [scene, setScene] = useState<Scene>(sceneDefaults);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [assetId, setAssetId] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState("");
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [lastMesh, setLastMesh] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const filtered = models.filter((m) =>
    `${m.name} ${m.assetId} ${m.tags}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const active = models.find((m) => m.id === activeId);
  const selectedAsset=byId(selectedAssetId);
  const selectedMachine=selectedAsset?.type==='Machine'?selectedAsset:selectedAsset?.parent&&byId(selectedAsset.parent)?.type==='Machine'?byId(selectedAsset.parent):null;
  const twinAsset=active?.assetId?(byId(active.assetId)||{id:active.assetId,name:active.name}):selectedMachine;
  const {state:twinState}=useTwinState(twinAsset?.id||'',!!twinAsset,3000);
  const twinStatus=twinSeverity(twinState);
  const activeDefinition=useQuery({queryKey:['twin-definition',active?.assetId],queryFn:()=>twinApi.definition(active!.assetId),enabled:!!active?.assetId,staleTime:60_000});
  const activeRules=useQuery({queryKey:['twin-rules',active?.assetId],queryFn:()=>twinApi.rules(active!.assetId),enabled:!!active?.assetId,staleTime:15_000});
  const persistMeshSettings=(id:string,change:{labels?:MeshLabel[];alertEffects?:MeshAlertEffect[]})=>{
    const timer=saveTimers.current.get(id);if(timer)clearTimeout(timer);saveTimers.current.delete(id);
    const next=modelsRef.current.map(model=>model.id===id?{...model,...change}:model);
    const changed=next.find(model=>model.id===id);if(!changed)return;
    modelsRef.current=next;setModels(next);
    const pending=labelSaveQueue.current.get(id)||Promise.resolve();
    const save=pending.catch(()=>undefined).then(async()=>{await saveModel(changed)}).catch(cause=>{setApiError(cause instanceof Error?cause.message:'Could not save mesh labels');void refreshModels()});
    labelSaveQueue.current.set(id,save);
  };
  const persistLabels=(id:string,labels:MeshLabel[])=>persistMeshSettings(id,{labels});
  const persistAlertEffects=(id:string,alertEffects:MeshAlertEffect[])=>persistMeshSettings(id,{alertEffects});
  const addMeshLabel=()=>{
    if(!active||!meshSelection||!labelChoice)return;
    const [kind,propertyKey]=labelChoice.split(':',2);
    if(!propertyKey||(kind!=='property'&&kind!=='measurement'))return;
    const labels=active.labels||[];
    if(labels.some(label=>label.id!==editingLabelId&&label.meshPath===meshSelection.meshPath&&label.kind===kind&&label.propertyKey===propertyKey)){setApiError('This field is already attached to the selected mesh.');return}
    const next:MeshLabel={id:editingLabelId||`${Date.now()}-${Math.random().toString(36).slice(2)}`,meshPath:meshSelection.meshPath,meshName:meshSelection.meshName,kind,propertyKey,...(showLabelAlert&&alertChoice?{alertPropertyKey:alertChoice,alertColor,alertPulse}:{})};
    persistLabels(active.id,editingLabelId?labels.map(label=>label.id===editingLabelId?next:label):[...labels,next]);
    setLabelChoice('');setAlertChoice('');setShowLabelAlert(false);setEditingLabelId(null);
  };
  const editMeshLabel=(label:MeshLabel)=>{if(!active)return;setActiveId(active.id);setPropertiesOpen(true);setMeshSelection({modelId:active.id,meshPath:label.meshPath,meshName:label.meshName});setEditingLabelId(label.id);setLabelChoice(`${label.kind}:${label.propertyKey}`);setShowLabelAlert(!!label.alertPropertyKey);setAlertChoice(label.alertPropertyKey||'');setAlertColor(label.alertColor||'#ff5b45');setAlertPulse(label.alertPulse??true)};
  const refreshModels = useCallback(async () => {
    setLoading(!modelsRef.current.length); setApiError('');
    try {
      const items = await getGeneratedModels();
      cachedModels = items; modelsRef.current = items; setModels(items);
      setSelected(previous => previous.filter(id => items.some(m => m.id === id)).length ? previous.filter(id => items.some(m => m.id === id)) : items[0] ? [items[0].id] : []);
      setActiveId(previous => previous && items.some(m => m.id === previous) ? previous : items[0]?.id || null);
    } catch (cause) { setApiError(cause instanceof Error ? cause.message : 'Failed to load models'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refreshModels(); return () => { saveTimers.current.forEach(clearTimeout); }; }, [refreshModels]);
  const update = (id: string, change: Partial<UploadedModel>) => {
    const next=modelsRef.current.map(m => m.id===id ? {...m,...change} : m);
    modelsRef.current=next; setModels(next);
    const existing=saveTimers.current.get(id);if(existing)clearTimeout(existing);
    const updated=next.find(m=>m.id===id);if(!updated)return;
    saveTimers.current.set(id,setTimeout(()=>{void saveModel(updated).catch(cause=>setApiError(cause instanceof Error?cause.message:'Could not save model settings'));saveTimers.current.delete(id)},350));
  };
  const updateVector = (
    key: "position" | "rotation" | "scale",
    index: number,
    value: string,
  ) => {
    if (!active) return;
    const next = [...active[key]] as Vector;
    next[index] = Number(value) || 0;
    update(active.id, { [key]: next });
  };
  const choose = (id: string, checked: boolean) => {
    setMeshSelection(null);
    setSelected((ids) => checked ? [...new Set([...ids, id])] : ids.filter((x) => x !== id));
    if (checked) {setActiveId(id);setPropertiesOpen(true)}
  };
  const alignSelected=()=>{
    const axis=alignAxis==='x'?0:alignAxis==='y'?1:2;
    const crossAxes=[0,1,2].filter(index=>index!==axis);
    const items=modelsRef.current.filter(model=>selected.includes(model.id)).sort((a,b)=>a.position[axis]-b.position[axis]);
    if(items.length<2)return;
    const center=items.reduce((sum,model)=>sum+model.position[axis],0)/items.length;
    const crossCenters=crossAxes.map(cross=>items.reduce((sum,model)=>sum+model.position[cross],0)/items.length);
    const spacing=4.5;
    items.forEach((model,index)=>{
      const position=[...model.position] as Vector;
      position[axis]=center+(index-(items.length-1)/2)*spacing;
      crossAxes.forEach((cross,index)=>{position[cross]=crossCenters[index]});
      update(model.id,{position});
    });
  };
  const resetSelectedTransforms = () => {
    const selectedModels=modelsRef.current.filter(model=>selected.includes(model.id));
    const otherModels=modelsRef.current.filter(model=>!selected.includes(model.id));
    const spacing=3.5;
    const columns=Math.ceil(Math.sqrt(selectedModels.length));
    const rows=Math.ceil(selectedModels.length/columns);
    const localPositions=selectedModels.map((_,index):Vector=>[
      (index%columns-(columns-1)/2)*spacing,
      0,
      (Math.floor(index/columns)-(rows-1)/2)*spacing,
    ]);
    const offsets:[number,number][]= [[0,0]];
    for(let ring=1;ring<=Math.max(4,modelsRef.current.length);ring++){
      for(let x=-ring;x<=ring;x++)for(let z=-ring;z<=ring;z++){
        if(Math.max(Math.abs(x),Math.abs(z))===ring)offsets.push([x*spacing,z*spacing]);
      }
    }
    offsets.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b));
    const [offsetX,offsetZ]=offsets.find(([x,z])=>localPositions.every(position=>otherModels.every(model=>
      Math.hypot(position[0]+x-model.position[0],position[2]+z-model.position[2])>=spacing-.2,
    )))??[0,0];
    selectedModels.forEach((model,index)=>update(model.id,{
      position:[localPositions[index][0]+offsetX,0,localPositions[index][2]+offsetZ],
      rotation:[0,0,0],
      scale:[1,1,1],
    }));
    setTool('select');
  };
  const removeSelected = async () => {
    try {
      selected.forEach(id=>{const timer=saveTimers.current.get(id);if(timer)clearTimeout(timer);saveTimers.current.delete(id)});
      await Promise.all(selected.map(deleteModel));
      const next=modelsRef.current.filter(m=>!selected.includes(m.id));modelsRef.current=next;setModels(next);
      if(activeId&&selected.includes(activeId))setActiveId(null);
      setSelected([]);
      setMeshSelection(null);
    } catch(cause) { setApiError(cause instanceof Error?cause.message:'Could not remove models'); }
  };
  const openUpload = () => {
    setFile(null);
    setName("");
    setAssetId("");
    setDescription("");
    setTags("");
    setError("");
    setUpload(true);
  };
  const add = async () => {
    if (!file) {
      setError("Choose a GLB file.");
      return;
    }
    if (!(await isGlb(file))) {
      setError("This is not a valid binary GLB file.");
      return;
    }
    setUploading(true);setError('');
    try {
      const model=await uploadModel(file,{name:name.trim(),assetId:assetId.trim(),description:description.trim(),tags:tags.trim()});
      const next=[...modelsRef.current,model];modelsRef.current=next;setModels(next);
      setSelected([model.id]);setActiveId(model.id);setPropertiesOpen(true);setMeshSelection(null);setPanel('models');setUpload(false);
    } catch(cause) { setError(cause instanceof Error?cause.message:'Upload failed'); }
    finally { setUploading(false); }
  };
  const duplicate = async () => {
    if(!active)return;
    try {
      const copy=await fetch(`/api/models/${active.id}/duplicate`,{method:'POST'});
      if(!copy.ok)throw new Error('Could not duplicate model');
      const model=await copy.json() as UploadedModel;
      const next=[...modelsRef.current,model];modelsRef.current=next;setModels(next);setSelected([model.id]);setActiveId(model.id);setPropertiesOpen(true);setMeshSelection(null);
    } catch(cause) { setApiError(cause instanceof Error?cause.message:'Could not duplicate model'); }
  };

  return (
    <div
      className="twin-3d-blank twin-editor"
      aria-label="3D view workspace"
      style={{ background: scene.background }}
    >
      <Viewer models={models} selectedIds={selected} tool={tool} sceneOptions={scene} showLabels={showLabels}
        onSelect={(id,additive)=>{setSelected(ids=>additive?(ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]):[id]);setActiveId(id);setPropertiesOpen(true);setMeshSelection(null)}}
        onClear={()=>{setSelected([]);setMeshSelection(null)}}
        onTransform={changes=>changes.forEach(({id,position,rotation,scale})=>update(id,{position,rotation,scale}))}
        onMeshClick={(modelId,meshPath,meshName)=>{setLastMesh(meshName);setMeshSelection({modelId,meshPath,meshName});setLabelChoice('');setSelected([]);setActiveId(modelId);setPropertiesOpen(true);setPanel(null)}}/>
      {twinAsset&&twinState&&<div className="twin-live-overlay"><strong>{twinAsset.name} · {twinStatus}</strong>{Object.entries(twinState).slice(0,4).map(([key,value])=><span key={key}>{key}: {twinDisplayValue(value)}</span>)}</div>}
      {meshSelection&&<div className="twin-whole-model-action"><span>Mesh: {meshSelection.meshName||'unnamed'}</span><button onClick={()=>{setSelected([meshSelection.modelId]);setActiveId(meshSelection.modelId);setPropertiesOpen(true);setMeshSelection(null);setTool('select')}}><Box size={14}/> Whole model</button></div>}
      {selected.length>0&&!meshSelection&&<button className="twin-transform-reset" type="button" onClick={resetSelectedTransforms} title="Arrange selected models around the world origin; reset rotation and scale"><RotateCcw size={14}/> Reset transform{selected.length>1?` (${selected.length})`:''}</button>}
      {apiError&&<div className="twin-api-error" role="alert">{apiError}<button onClick={()=>setApiError('')} aria-label="Dismiss error"><X size={14}/></button></div>}
      <div className="twin-editor-toolbar">
        <button
          className={"twin-tool-button " + (panel === "models" ? "active" : "")}
          onClick={() => setPanel(panel === "models" ? null : "models")}
          aria-expanded={panel === "models"}
        >
          <FolderOpen size={16} /> Models <b>{models.length}</b>
          <ChevronDown size={13} />
        </button>
        <button
          className={"twin-tool-button " + (panel === "scene" ? "active" : "")}
          onClick={() => setPanel(panel === "scene" ? null : "scene")}
          aria-expanded={panel === "scene"}
        >
          <Settings2 size={16} /> Scene
        </button>
        <i className="twin-tool-divider" />
        {(
          [
            ["select", Move3D],
            ["rotate", Rotate3D],
            ["scale", Scale3D],
          ] as const
        ).map(([value, Icon]) => (
          <button
            className={"twin-icon-tool " + (tool === value ? "active" : "")}
            key={value}
            onClick={() => setTool(value)}
            aria-label={value==='select'?'Position tool':`${value} tool`}
            title={value==='select'?'Position: drag the selected model freely':`${value} tool`}
            aria-pressed={tool === value}
          >
            <Icon size={16} />
            <span>{value==='select'?'Position':value[0].toUpperCase() + value.slice(1)}</span>
          </button>
        ))}
        {active&&<button className={'twin-icon-tool twin-details-tool '+(propertiesOpen?'active':'')} type="button" onClick={()=>{setPanel(null);setPropertiesOpen(open=>!open)}} aria-label="Model details" title="Model details" aria-pressed={propertiesOpen}><PanelRightOpen size={16}/><span>Details</span></button>}
        <button className={'twin-icon-tool '+(showLabels?'active':'')} type="button" onClick={()=>setShowLabels(value=>!value)} aria-label={showLabels?'Hide mesh labels':'Show mesh labels'} title={showLabels?'Hide mesh labels':'Show mesh labels'} aria-pressed={showLabels}>{showLabels?<Eye size={16}/>:<EyeOff size={16}/>}<span>Labels</span></button>
      </div>

      {panel === "models" && (
        <div className="twin-models-panel">
          <div className="twin-panel-heading">
            <div>
              <strong>3D Models</strong>
              <small>{loading?'Loading…':`${models.length} saved models`}</small>
            </div>
            <button className="twin-refresh-button" onClick={()=>void refreshModels()} disabled={loading} title="Refresh model list" aria-label="Refresh model list"><RefreshCw size={15}/></button>
            <button
              className="twin-add-button"
              onClick={openUpload}
              title="Upload GLB model"
              aria-label="Upload GLB model"
            >
              <Plus size={17} />
            </button>
          </div>
          <div className="twin-model-search">
            <Search size={14} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search models or assets"
            />
          </div>
          {models.length > 0 && (
            <div className="twin-bulk-row">
              <label>
                <input
                  type="checkbox"
                  checked={
                    filtered.length > 0 &&
                    filtered.every((m) => selected.includes(m.id))
                  }
                  onChange={() => {
                    setMeshSelection(null);
                    setSelected(
                      filtered.length &&
                        filtered.every((m) => selected.includes(m.id))
                        ? []
                        : filtered.map((m) => m.id),
                    );
                  }}
                />{" "}
                Select all
              </label>
              <span>{selected.length} selected</span>
            </div>
          )}
          <div className="twin-model-list">
            {filtered.length ? (
              filtered.map((m) => (
                <div
                  className={
                    "twin-model-row " + (activeId === m.id ? "active" : "")
                  }
                  key={m.id}
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(m.id)}
                    onChange={(e) => choose(m.id, e.target.checked)}
                    aria-label={`Select ${m.name}`}
                  />
                  <button onClick={() => {setActiveId(m.id);setSelected([m.id]);setMeshSelection(null);setPropertiesOpen(true);setPanel(null)}}>
                    <FileBox size={18} />
                    <span>
                      <strong>{m.name}</strong>
                      <small>
                        {m.assetId || m.componentName} · {fileSize(m.size)}
                      </small>
                    </span>
                  </button>
                  <button
                    className="twin-row-eye"
                    onClick={() => update(m.id, { visible: !m.visible })}
                    title={m.visible ? "Hide model" : "Show model"}
                    aria-label={m.visible ? `Hide ${m.name}` : `Show ${m.name}`}
                  >
                    {m.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>
                </div>
              ))
            ) : (
              <div className="twin-model-empty">
                <FileBox size={26} />
                <strong>
                  {models.length ? "No matches" : "No models yet"}
                </strong>
                <span>
                  {models.length
                    ? "Try another search."
                    : "Use + to upload a GLB file."}
                </span>
              </div>
            )}
          </div>
          {selected.length > 0 && (
            <div className="twin-bulk-actions">
              {selected.length>1&&<div className="twin-line-align"><select aria-label="Line alignment axis" value={alignAxis} onChange={event=>setAlignAxis(event.target.value as 'x'|'y'|'z')}><option value="x">X axis</option><option value="y">Y axis</option><option value="z">Z axis</option></select><button type="button" onClick={alignSelected} title="Arrange selected models in a line around their current position"><Move3D size={14}/> Align line</button></div>}
              <button className="danger" onClick={removeSelected}>
                <Trash2 size={14} /> Remove
              </button>
            </div>
          )}
        </div>
      )}

      {panel === "scene" && (
        <div className="twin-scene-panel">
          <div className="twin-panel-heading">
            <div>
              <strong>Scene settings</strong>
              <small>Presets and lighting</small>
            </div>
            <Settings2 size={17} />
          </div>
          <div className="twin-panel-scroll">
            <div className="twin-scene-presets" role="group" aria-label="Scene preset">{(['Custom','Factory','Grass','Studio'] as const).map(preset=><button key={preset} type="button" className={scene.preset===preset?'active':''} onClick={()=>setScene(current=>preset==='Custom'?{...current,preset}:({...current,...scenePresets[preset],preset}))}><i className={'twin-preset-swatch '+preset.toLowerCase()}/>{preset}</button>)}</div>
            <label className="twin-field">
              Camera
              <select
                value={scene.camera}
                onChange={(e) =>
                  setScene({
                    ...scene,
                    camera: e.target.value as Scene["camera"],
                  })
                }
              >
                <option>Perspective</option>
                <option>Orthographic</option>
              </select>
            </label>
            <label className="twin-field">
              Background
              <div className="twin-color-field">
                <input
                  type="color"
                  value={scene.background}
                  onChange={(e) =>
                    setScene({ ...scene, background: e.target.value })
                  }
                />
                <code>{scene.background}</code>
              </div>
            </label>
            {scene.preset!=='Custom'&&<label className="twin-field">Floor color<div className="twin-color-field"><input type="color" value={scene.floorColor} onChange={event=>setScene({...scene,floorColor:event.target.value})}/><code>{scene.floorColor}</code></div></label>}
            <label className="twin-field">
              Exposure <span>{scene.exposure.toFixed(1)}</span>
              <input
                type="range"
                min="0.2"
                max="2"
                step="0.1"
                value={scene.exposure}
                onChange={(e) =>
                  setScene({ ...scene, exposure: Number(e.target.value) })
                }
              />
            </label>
            {([['ambient','Ambient light',0,2],['keyLight','Key light',0,4],['fillLight','Fill light',0,3]] as const).map(([key,label,min,max])=><label className="twin-field" key={key}>{label} <span>{scene[key].toFixed(1)}</span><input type="range" min={min} max={max} step="0.1" value={scene[key]} onChange={event=>setScene({...scene,[key]:Number(event.target.value)})}/></label>)}
            <label className="twin-field">Light color<div className="twin-color-field"><input type="color" value={scene.lightColor} onChange={event=>setScene({...scene,lightColor:event.target.value})}/><code>{scene.lightColor}</code></div></label>
            <div className="twin-switch-list">
              {(
                [
                  ["grid", "Grid"],
                  ["axes", "Axes"],
                  ["shadows", "Shadows"],
                  ["orbit", "Orbit controls"],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  <Grid3X3 size={14} />
                  {label}
                  <input
                    type="checkbox"
                    checked={scene[key]}
                    onChange={(e) =>
                      setScene({ ...scene, [key]: e.target.checked })
                    }
                  />
                </label>
              ))}
            </div>
            <button
              className="twin-reset-button"
              onClick={() => setScene(sceneDefaults)}
            >
              Reset scene settings
            </button>
          </div>
        </div>
      )}

      {active && propertiesOpen && panel !== "scene" && (
        <div className="twin-properties-panel">
          <div className="twin-panel-heading">
            <div>
              <strong>{active.name}</strong>
              <small>Model properties</small>
            </div>
            <button
              onClick={() => setPropertiesOpen(false)}
              aria-label="Close properties"
            >
              <X size={16} />
            </button>
          </div>
          <div className="twin-panel-scroll">
            <label className="twin-field">
              Name
              <input
                value={active.name}
                onChange={(e) => update(active.id, { name: e.target.value })}
              />
            </label>
            <label className="twin-field">
              Linked asset
              <select value={active.assetId} onChange={(e) => update(active.id, { assetId: e.target.value })}>
                <option value="">No asset link</option>
                {active.assetId&&!assets.some(item=>item.type==='Machine'&&item.id===active.assetId)&&<option value={active.assetId}>Legacy link: {active.assetId}</option>}
                {assets.filter(item=>item.type==='Machine').map(item=><option value={item.id} key={item.id}>{item.name} · {item.id}</option>)}
              </select>
            </label>
            <div className="twin-mesh-config">
              <strong>Mesh display</strong>
              <p>Pick a mesh in the 3D view, choose its live value, then add an optional alert style.</p>
              {!active.assetId&&<small>Link this model to an asset above to enable live mesh display.</small>}
              {active.assetId&&activeDefinition.isPending&&<small>Loading Twin State fields…</small>}
              {active.assetId&&activeDefinition.isError&&<small className="twin-mesh-error">{activeDefinition.error.message}</small>}
              {active.assetId&&activeRules.isError&&<small className="twin-mesh-error">{activeRules.error.message}</small>}
              {active.assetId&&meshSelection?.modelId!==active.id&&<div className="twin-label-empty">Click a part of the model to add a label, or edit a saved label below.</div>}
              {meshSelection?.modelId===active.id&&activeDefinition.data&&<div className="twin-mesh-target twin-label-editor"><span>SELECTED MESH</span><b>{meshSelection.meshName||'Unnamed mesh'}</b><label className="twin-field">Label value<select value={labelChoice} onChange={event=>setLabelChoice(event.target.value)}><option value="">Choose a property or measurement</option><optgroup label="Model properties">{activeDefinition.data.properties.map(property=><option key={`property:${property.key}`} value={`property:${property.key}`}>{property.name||property.key} · {property.dataType}</option>)}</optgroup><optgroup label="Measurements">{activeDefinition.data.sensors.map(sensor=><option key={`measurement:${sensor.measurement_key}`} value={`measurement:${sensor.measurement_key}`}>{sensor.measurement_key} · {sensor.measurement_type}</option>)}</optgroup></select></label><label className="twin-label-alert-toggle"><input type="checkbox" checked={showLabelAlert} onChange={event=>{setShowLabelAlert(event.target.checked);if(!event.target.checked)setAlertChoice('')}}/> Change this label when an alert triggers <small>Optional</small></label>{showLabelAlert&&<div className="twin-label-alert-fields"><label className="twin-field">Alert property<select value={alertChoice} onChange={event=>setAlertChoice(event.target.value)}><option value="">Choose configured alert</option>{activeDefinition.data.properties.filter(property=>activeRules.data?.some(rule=>rule.propertyKey===property.key&&rule.isAlert)).map(property=><option key={property.key} value={property.key}>{property.name||property.key}</option>)}</select></label><div className="twin-alert-options"><label>Alert color <input type="color" value={alertColor} onChange={event=>setAlertColor(event.target.value)}/></label><label><input type="checkbox" checked={alertPulse} onChange={event=>setAlertPulse(event.target.checked)}/> Pulse label and mesh</label></div>{!activeRules.isPending&&!activeRules.data?.some(rule=>rule.isAlert)&&<small>Configure an alert rule in Asset Manage first.</small>}</div>}<button type="button" className="twin-mesh-add" disabled={!labelChoice||!meshSelection.meshPath||(!editingLabelId&&(active.labels||[]).length>=50)||(showLabelAlert&&!alertChoice)} onClick={addMeshLabel} >{editingLabelId?'Save label':'Add label'}</button>{editingLabelId&&<button type="button" className="twin-label-cancel" onClick={()=>{setEditingLabelId(null);setLabelChoice('');setAlertChoice('');setShowLabelAlert(false)}}>Cancel editing</button>}</div>}
              {((active.labels||[]).length>0||(active.alertEffects||[]).length>0)&&<div className="twin-mesh-bindings"><strong>Saved labels</strong>{(active.labels||[]).map(label=><div key={label.id}><span><b>{label.propertyKey}</b><small>{label.meshName||'Mesh'}{label.alertPropertyKey?` · Alert: ${label.alertPropertyKey}`:''}</small></span><button type="button" className="twin-label-edit-button" onClick={()=>editMeshLabel(label)} aria-label={`Edit ${label.propertyKey} label`}>Edit</button><button type="button" onClick={()=>persistLabels(active.id,(active.labels||[]).filter(item=>item.id!==label.id))} aria-label={`Remove ${label.propertyKey} label`}><X size={13}/></button></div>)}{(active.alertEffects||[]).map(effect=><div key={effect.meshPath}><span><b>{effect.meshName||'Mesh'} · Alert effect</b><small>{effect.propertyKey} · {effect.pulse?'pulsing':'steady'} color</small></span><button type="button" onClick={()=>persistAlertEffects(active.id,(active.alertEffects||[]).filter(item=>item.meshPath!==effect.meshPath))} aria-label={`Remove alert effect from ${effect.meshName}`}><X size={13}/></button></div>)}</div>}
            </div>
            <label className="twin-field">
              Description
              <textarea
                rows={2}
                value={active.description}
                onChange={(e) =>
                  update(active.id, { description: e.target.value })
                }
              />
            </label>
            <label className="twin-field">
              Tags
              <input
                value={active.tags}
                onChange={(e) => update(active.id, { tags: e.target.value })}
                placeholder="Comma separated"
              />
            </label>
            <div className="twin-file-meta">
              <span>Source file</span>
                  <strong>{active.modelUrl.split('/').pop()}</strong>
                  <small>{fileSize(active.size)} · GLB</small>
            </div>
            {(["position", "rotation", "scale"] as const).map((key) => (
              <div className="twin-vector" key={key}>
                <strong>
                  {key[0].toUpperCase() + key.slice(1)}{" "}
                  {key === "rotation" ? "(°)" : ""}
                </strong>
                <div>
                  {["X", "Y", "Z"].map((axis, i) => (
                    <label key={axis}>
                      <span>{axis}</span>
                      <input
                        type="number"
                        step={key === "scale" ? "0.1" : "0.01"}
                        value={active[key][i]}
                        onChange={(e) => updateVector(key, i, e.target.value)}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <div className="twin-switch-list">
              {(
                [
                  ["visible", "Visible"],
                  ["wireframe", "Wireframe"],
                  ["castShadow", "Cast shadow"],
                  ["receiveShadow", "Receive shadow"],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  <Box size={14} />
                  {label}
                  <input
                    type="checkbox"
                    checked={active[key]}
                    onChange={(e) =>
                      update(active.id, { [key]: e.target.checked })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="twin-property-actions">
              <button onClick={duplicate}>
                <Copy size={14} /> Duplicate
              </button>
              <button
                className="danger"
                onClick={() => {const id=active.id;const timer=saveTimers.current.get(id);if(timer)clearTimeout(timer);saveTimers.current.delete(id);void deleteModel(id).then(()=>{const next=modelsRef.current.filter(m=>m.id!==id);modelsRef.current=next;setModels(next);setSelected(ids=>ids.filter(x=>x!==id));setActiveId(null)}).catch(cause=>setApiError(cause instanceof Error?cause.message:'Could not remove model'))}}
              >
                <Trash2 size={14} /> Remove
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="twin-viewport-status">
        {models.length} models · {selected.length} selected · {tool} tool{lastMesh?` · mesh: ${lastMesh}`:''}
      </div>
      <div className="twin-selection-hint">
        {meshSelection ? 'Choose Whole model above to select the complete model.' : selected.length===0 ? 'Click a mesh, then choose Whole model; or select a model in the Models list.' : selected.length===1 ? `${models.find(m=>m.id===selected[0])?.name||'Model'} selected · drag the model freely to reposition it.` : `${selected.length} whole models selected · drag any selected model to move the group.`}
      </div>
      {upload && (
        <div
          className="twin-upload-backdrop"
          onMouseDown={() => setUpload(false)}
        >
          <div
            className="twin-upload-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Upload 3D model"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="twin-upload-heading">
              <div>
                <Upload size={18} />
                <h2>Add 3D model</h2>
              </div>
              <button
                onClick={() => setUpload(false)}
                aria-label="Close upload"
              >
                <X size={17} />
              </button>
            </div>
            <p>Choose a binary GLB file and add its details.</p>
            <input
              ref={inputRef}
              type="file"
              accept=".glb,model/gltf-binary"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setFile(f);
                setName(f?.name.replace(/\.glb$/i, "") || "");
                setError("");
              }}
            />
            <button
              className="twin-file-picker"
              onClick={() => inputRef.current?.click()}
            >
              <FileBox size={24} />
              <strong>{file?.name || "Choose a .glb file"}</strong>
              <small>{file ? fileSize(file.size) : "Local GLB upload"}</small>
            </button>
            <div className="twin-upload-grid">
              <label>
                Name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Display name"
                />
              </label>
              <label>
                Linked asset
                <select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
                  <option value="">No asset link</option>
                  {assets.filter(item=>item.type==='Machine').map(item=><option value={item.id} key={item.id}>{item.name} · {item.id}</option>)}
                </select>
              </label>
            </div>
            <label className="twin-upload-label">
              Description
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <label className="twin-upload-label">
              Tags
              <input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="factory, machine, line 1"
              />
            </label>
            {error && <div className="twin-upload-error">{error}</div>}
            <div className="twin-upload-actions">
              <button onClick={() => setUpload(false)}>Cancel</button>
              <button className="primary" onClick={add} disabled={!file||uploading}>
                <Plus size={15} /> {uploading?'Uploading…':'Add model'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
