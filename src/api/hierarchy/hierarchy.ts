import { applicationRequest } from '../application/client';
import type { AssetDetails, CreateAssetInput, CreateNodeInput, HierarchyNode } from './types';

export function listHierarchy(params: { enterpriseId?: string; search?: string } = {}): Promise<HierarchyNode[]> {
  const query = new URLSearchParams();
  if (params.enterpriseId) query.set('enterpriseId', params.enterpriseId);
  if (params.search) query.set('search', params.search);
  return applicationRequest<HierarchyNode[]>('/hierarchy' + (query.size ? `?${query}` : ''));
}
export function getHierarchyNode(id: string): Promise<HierarchyNode> {
  return applicationRequest<HierarchyNode>(`/hierarchy/nodes/${encodeURIComponent(id)}`);
}
export function createHierarchyNode(input: CreateNodeInput): Promise<HierarchyNode> {
  return applicationRequest<HierarchyNode>('/hierarchy/nodes', { method: 'POST', body: JSON.stringify(input) });
}
export function createAsset(input: CreateAssetInput): Promise<AssetDetails> {
  return applicationRequest<AssetDetails>('/assets', { method: 'POST', body: JSON.stringify(input) });
}
export function getAsset(id: string): Promise<AssetDetails> {
  return applicationRequest<AssetDetails>(`/assets/${encodeURIComponent(id)}`);
}
export function updateAsset(id: string, input: CreateAssetInput): Promise<AssetDetails> {
  return applicationRequest<AssetDetails>(`/assets/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) });
}
export function deleteHierarchyNode(id: string): Promise<void> {
  return applicationRequest<void>(`/hierarchy/nodes/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
