import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Cpu, Radio, Save, Trash2 } from 'lucide-react';
import { assetPath, assets, byId, type Asset } from '../../data';
import { sensorLocations as locationOptions, topicSlug } from '../../services/assetModelService';
import { createAsset, updateAsset } from '../../api/hierarchy/hierarchy';
import { hierarchyKeys, useHierarchyAsset } from '../../api/hierarchy/queries';
import { apiErrorText, apiFieldErrors } from '../../api/application/client';
import { useAssetModel, useAssetModels } from '../../api/configuration/queries';
import type { AssetDetails, CreateAssetInput } from '../../api/hierarchy/types';
import type { AssetPreview } from './AssetForm';

type Props = { asset?: Asset; selectedId: string; onSaved: (asset: Asset) => void; onDelete: (id: string) => void; onCancel: () => void; onPreview: (preview: AssetPreview) => void };
const parents = () => assets.filter(node => node.type === 'Line');
function initialParent(selectedId: string, asset?: Asset) {
  if (asset?.parent) return asset.parent;
  let node = byId(selectedId);
  while (node && node.type !== 'Line') node = node.parent ? byId(node.parent) : undefined;
  return node?.id || parents()[0]?.id || '';
}
function suggested(parentId: string, assetName: string, location: string, sensorKey: string) {
  const parent = byId(parentId);
  return [...(parent ? assetPath(parent) : []).map(node => topicSlug(node.code || node.name)), topicSlug(assetName || 'asset'), ...(location === 'General' ? [] : [topicSlug(location)]), topicSlug(sensorKey)].filter(Boolean).join('/');
}
const asLocalAsset = (saved: AssetDetails): Asset => ({ id: saved.id, name: saved.name, type: 'Machine', parent: saved.parentId, health: saved.status === 'critical' ? 'Critical' : saved.status === 'warning' ? 'Warning' : 'Healthy', code: saved.assetId, modelId: saved.modelId, children: saved.sensors.map(sensor => sensor.id) });

export default function ModelAssetForm({ asset, selectedId, onSaved, onDelete, onCancel, onPreview }: Props) {
  const queryClient = useQueryClient();
  const modelsQuery = useAssetModels();
  const assetQuery = useHierarchyAsset(asset?.id || '');
  const initializedId = useRef('');
  const [modelId, setModelId] = useState(asset?.modelId || '');
  const [parentId, setParentId] = useState(() => initialParent(selectedId, asset));
  const [name, setName] = useState(asset?.name || '');
  const [code, setCode] = useState(asset?.code || '');
  const [topics, setTopics] = useState<Record<string, string>>({});
  const [locations, setLocations] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const models = modelsQuery.data || [];

  useEffect(() => {
    const detail = assetQuery.data;
    if (!detail || initializedId.current === detail.id) return;
    initializedId.current = detail.id;
    setName(detail.name);
    setCode(detail.assetId);
    setParentId(detail.parentId);
    setModelId(detail.modelId);
    setTopics(Object.fromEntries(detail.sensors.map(sensor => [sensor.measurementName, sensor.mqttTopic])));
    setLocations(Object.fromEntries(detail.sensors.map(sensor => [sensor.measurementName, sensor.location || 'General'])));
  }, [assetQuery.data]);
  useEffect(() => {
    if (asset || modelId || !models.length) return;
    const latest = models.reduce((chosen, row) => !chosen || row.version > chosen.version ? row : chosen, models[0]);
    setModelId(latest.id);
  }, [asset, modelId, models]);

  const modelQuery = useAssetModel(modelId);
  const model = modelQuery.data;
  const topicFor = (key: string) => topics[key] ?? suggested(parentId, code || name, locations[key] || 'General', key);
  useEffect(() => onPreview({ parentId, name, kind: 'Asset', topic: model?.measurements[0] ? topicFor(model.measurements[0].name) : '' }), [parentId, name, code, model, topics, locations, onPreview]);

  const save = async () => {
    setError(''); setFieldErrors({});
    if (!model) return setError('Select an available model version.');
    if (!name.trim() || !code.trim() || !parentId) return setError('Complete the name, Asset ID, and parent.');
    const sensorMappings = model.measurements.map(row => ({ measurementName: row.name, mqttTopic: topicFor(row.name).trim(), location: locations[row.name] && locations[row.name] !== 'General' ? locations[row.name] : null }));
    if (sensorMappings.length !== model.measurements.length || sensorMappings.some(row => !row.mqttTopic)) return setError('Enter one MQTT topic for each model measurement.');
    const payload: CreateAssetInput = { name: name.trim(), assetId: code.trim(), parentId, modelId: model.id, sensorMappings };
    setSaving(true);
    try {
      const saved = asset ? await updateAsset(asset.id, payload) : await createAsset(payload);
      queryClient.setQueryData(hierarchyKeys.asset(saved.id), saved);
      await queryClient.invalidateQueries({ queryKey: hierarchyKeys.all });
      setName(saved.name); setCode(saved.assetId); setParentId(saved.parentId); setModelId(saved.modelId);
      setTopics(Object.fromEntries(saved.sensors.map(sensor => [sensor.measurementName, sensor.mqttTopic])));
      setLocations(Object.fromEntries(saved.sensors.map(sensor => [sensor.measurementName, sensor.location || 'General'])));
      onSaved(asLocalAsset(saved));
    } catch (cause) {
      setError(apiErrorText(cause));
      setFieldErrors(apiFieldErrors(cause));
    } finally { setSaving(false); }
  };

  return <section className="am-card am-form-card">
    <div className="am-card-head"><div><span className="am-kicker">{asset ? 'EDIT ASSET' : 'NEW MODEL-BASED ASSET'}</span><h2>{asset ? assetQuery.data?.name || asset.name : 'Add Asset'}</h2></div><span className="am-kind-badge">Asset</span></div>
    <div className="am-form-scroll">
      {assetQuery.isPending && asset && <p className="am-model-note">Loading saved asset…</p>}
      {assetQuery.isError && <p className="am-error" role="alert">{apiErrorText(assetQuery.error)}</p>}
      <div className="am-section-title"><Cpu size={16}/> Asset details</div>
      <div className="am-form-grid">
        <label>Name <b>*</b><input value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Pump-01"/>{fieldErrors.name && <small className="am-error">{fieldErrors.name}</small>}</label>
        <label>Asset ID <b>*</b><input value={code} onChange={event => setCode(event.target.value)} placeholder="e.g. pump_02"/>{fieldErrors.assetId && <small className="am-error">{fieldErrors.assetId}</small>}</label>
        <label className="am-span-2">Parent <b>*</b><select value={parentId} onChange={event => setParentId(event.target.value)}>{parents().map(node => <option key={node.id} value={node.id}>{assetPath(node).map(item => item.name).join(' / ')}</option>)}</select>{fieldErrors.parentId && <small className="am-error">{fieldErrors.parentId}</small>}</label>
        <label className="am-span-2">Model type <b>*</b><select value={modelId} onChange={event => { setModelId(event.target.value); setTopics({}); setLocations({}); }}><option value="">Select model version</option>{models.map(row => <option key={row.id} value={row.id}>{row.name} · v{row.version}</option>)}</select>{fieldErrors.modelId && <small className="am-error">{fieldErrors.modelId}</small>}</label>
        {asset && <label className="am-span-2">Asset topic<input value={assetQuery.data?.assetTopic || ''} readOnly aria-label="Generated asset topic"/><small>Generated by the backend from the hierarchy and Asset ID.</small></label>}
      </div>
      {modelsQuery.isError && <p className="am-error" role="alert">{apiErrorText(modelsQuery.error)}</p>}
      {modelQuery.isError && <p className="am-error" role="alert">{apiErrorText(modelQuery.error)}</p>}
      {model && <><div className="am-section-title"><Radio size={16}/> Sensor MQTT configuration</div><p className="am-model-note">One mapping for each measurement in {model.id}.</p>{fieldErrors.sensorMappings && <p className="am-error">{fieldErrors.sensorMappings}</p>}
        <div className="am-model-measurements">{model.measurements.map((row, index) => <div className="am-model-sensor" key={row.key}><div><strong>{row.name}</strong><small>{row.sensorType} · {row.dataType} · {row.unit || 'No unit'}</small></div>
          <label>Mounting location (optional)<select aria-label={`${row.name} location`} value={locations[row.name] || 'General'} onChange={event => setLocations({ ...locations, [row.name]: event.target.value })}>{locationOptions.map(location => <option key={location} value={location}>{location}</option>)}</select></label>
          <label className="am-model-topic">MQTT topic<input aria-label={`${row.name} MQTT topic`} value={topicFor(row.name)} onChange={event => setTopics({ ...topics, [row.name]: event.target.value })}/>{fieldErrors[`sensorMappings.${index}.mqttTopic`] && <small className="am-error">{fieldErrors[`sensorMappings.${index}.mqttTopic`]}</small>}{fieldErrors[`sensorMappings.${index}.measurementName`] && <small className="am-error">{fieldErrors[`sensorMappings.${index}.measurementName`]}</small>}{fieldErrors[`sensorMappings.${row.name}`] && <small className="am-error">{fieldErrors[`sensorMappings.${row.name}`]}</small>}</label>
        </div>)}</div></>}
      {error && <p className="am-error" role="alert">{error}</p>}
    </div>
    {confirmDelete && asset && <div className="am-delete-confirm" role="alertdialog" aria-label={`Delete ${asset.name}`}><span>Delete <strong>{asset.name}</strong>? The API only permits leaf deletion.</span><div><button type="button" onClick={() => setConfirmDelete(false)}>Cancel</button><button type="button" className="confirm" onClick={() => onDelete(asset.id)}>Delete</button></div></div>}
    <div className="am-form-actions">{asset && !asset.children?.length && <button type="button" className="am-delete-button" onClick={() => setConfirmDelete(true)}><Trash2 size={15}/> Delete</button>}<button type="button" className="am-secondary" onClick={onCancel}>Back</button><button type="button" className="am-primary" disabled={saving || !model || (!!asset && !assetQuery.data)} onClick={() => void save()}><Save size={15}/>{saving ? 'Saving…' : asset ? 'Save changes' : 'Create asset and sensors'}</button></div>
  </section>;
}
