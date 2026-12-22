import { assets, machines, sensors, type Asset, type Health } from '../../data';
import type { AssetDetails, HierarchyNode, NodeStatus } from './types';

const health = (status: NodeStatus): Health => status === 'critical' ? 'Critical' : status === 'warning' ? 'Warning' : 'Healthy';
const type = (kind: HierarchyNode['type']) => ({ enterprise: 'Plant', site: 'Site', area: 'Area', work_center: 'Line', asset: 'Machine', sensor: 'Sensor' })[kind];

export function applyHierarchyTree(tree: HierarchyNode[]): void {
  const next: Asset[] = [];
  const walk = (node: HierarchyNode) => {
    const details = node.details || {};
    next.push({
      id: node.id, name: node.name, type: type(node.type), parent: node.parentId || undefined,
      health: health(node.status), children: node.children?.map(child => child.id) || [],
      code: typeof details.assetId === 'string' ? details.assetId : undefined,
      modelId: typeof details.modelId === 'string' ? details.modelId : undefined,
      topic: typeof details.mqttTopic === 'string' ? details.mqttTopic : undefined,
      measurementKey: typeof details.measurementKey === 'string' ? details.measurementKey : typeof details.measurementName === 'string' ? details.measurementName : undefined,
      sensorType: typeof details.measurementType === 'string' ? details.measurementType : undefined,
      unit: typeof details.unit === 'string' ? details.unit : undefined,
      sensorLocation: typeof details.location === 'string' ? details.location : undefined,
    });
    node.children?.forEach(walk);
  };
  tree.forEach(walk);
  assets.splice(0, assets.length, ...next);
  sensors.splice(0, sensors.length, ...next.filter(node => node.type === 'Sensor'));
  machines.splice(0, machines.length, ...next.filter(node => node.type === 'Machine'));
}

export function applyNodeDetails(node: HierarchyNode): void {
  const item = assets.find(asset => asset.id === node.id);
  if (!item) return;
  const details = node.details || {};
  item.code = typeof details.assetId === 'string' ? details.assetId : item.code;
  item.modelId = typeof details.modelId === 'string' ? details.modelId : item.modelId;
  item.topic = typeof details.mqttTopic === 'string' ? details.mqttTopic : item.topic;
}

export function applyAssetDetails(detail: AssetDetails): void {
  const item = assets.find(asset => asset.id === detail.id);
  if (!item) return;
  item.code = detail.assetId;
  item.modelId = detail.modelId;
  item.children = detail.sensors.map(sensor => sensor.id);
  for (const sensor of detail.sensors) {
    const child = assets.find(asset => asset.id === sensor.id);
    if (!child) continue;
    child.topic = sensor.mqttTopic;
    child.measurementKey = sensor.measurementKey || sensor.measurementName;
    child.metric = sensor.measurementKey || sensor.measurementName;
    child.sensorType = sensor.measurementType;
    child.dataType = sensor.dataType;
    child.unit = sensor.unit;
    child.sensorLocation = sensor.location || 'General';
  }
}
