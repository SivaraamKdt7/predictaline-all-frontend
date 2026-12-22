import { useQuery } from '@tanstack/react-query';
import { getAssetModel, listAssetModels, listSensorTypes } from './assetModels';
export const configurationKeys={
  all:['configuration'] as const,
  models:['configuration','asset-models'] as const,
  model:(id:string)=>['configuration','asset-models',id] as const,
  sensorTypes:['configuration','sensor-types'] as const,
};
export function useAssetModels(){return useQuery({queryKey:configurationKeys.models,queryFn:()=>listAssetModels(),staleTime:60_000})}
export function useAssetModel(id:string){return useQuery({queryKey:configurationKeys.model(id),queryFn:()=>getAssetModel(id),enabled:!!id,staleTime:60_000})}
export function useSensorTypes(){return useQuery({queryKey:configurationKeys.sensorTypes,queryFn:listSensorTypes,staleTime:5*60_000})}

