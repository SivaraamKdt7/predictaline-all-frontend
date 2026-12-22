import { useQuery } from '@tanstack/react-query';
import { getAsset, getHierarchyNode, listHierarchy } from './hierarchy';

export const hierarchyKeys = {
  all: ['hierarchy'] as const,
  tree: (enterpriseId = '', search = '') => ['hierarchy', 'tree', enterpriseId, search] as const,
  node: (id: string) => ['hierarchy', 'node', id] as const,
  asset: (id: string) => ['hierarchy', 'asset', id] as const,
};
export function useHierarchy(enterpriseId = '', search = '') {
  return useQuery({ queryKey: hierarchyKeys.tree(enterpriseId, search), queryFn: () => listHierarchy({ enterpriseId, search }), staleTime: 15_000 });
}
export function useHierarchyNode(id: string) {
  return useQuery({ queryKey: hierarchyKeys.node(id), queryFn: () => getHierarchyNode(id), enabled: !!id, staleTime: 15_000 });
}
export function useHierarchyAsset(id: string) {
  return useQuery({ queryKey: hierarchyKeys.asset(id), queryFn: () => getAsset(id), enabled: !!id, staleTime: 15_000 });
}
