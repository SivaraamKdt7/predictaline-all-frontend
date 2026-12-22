export type NodeType = 'enterprise' | 'site' | 'area' | 'work_center' | 'asset' | 'sensor';
export type NodeStatus = 'healthy' | 'warning' | 'critical' | 'offline' | 'unknown';
export type PathItem = { id: string; type: NodeType; name: string };
export type HierarchyNode = {
  id: string; type: NodeType; name: string; parentId: string | null;
  status: NodeStatus; childCount: number; path: PathItem[];
  children?: HierarchyNode[]; details?: Record<string, unknown>;
};
export type CreateNodeInput = { type: 'enterprise' | 'site' | 'area' | 'work_center'; name: string; parentId: string | null };
export type SensorMapping = { measurementName: string; mqttTopic: string; location: string | null };
export type CreateAssetInput = { name: string; assetId: string; parentId: string; modelId: string; sensorMappings: SensorMapping[] };
export type AssetSensor = { id: string; name: string; measurementName: string; measurementKey?: string | null; measurementType: string; dataType: string; unit: string; mqttTopic: string; location: string | null };
export type AssetDetails = { id: string; type: 'asset'; name: string; assetId: string; assetTopic: string; parentId: string; modelId: string; status: NodeStatus; properties: Record<string, unknown>[]; sensors: AssetSensor[] };
