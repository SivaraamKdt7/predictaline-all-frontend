import { useQuery } from '@tanstack/react-query';

const baseUrl = (import.meta.env.VITE_HISTORIAN_API_URL || 'http://localhost:18085').replace(/\/$/, '');
export type SeriesPoint = { t: string; min: number; avg: number; max: number; n: number };
export type SensorSeries = { sensorId: string; measurementType: string; unit: string; location: string | null; points: SeriesPoint[] };
export type SeriesResponse = { from: string; to: string; bucketSeconds: number; sensors: SensorSeries[] };
export type PredictionPoint = { kind: string; t: string; value: number; modelVersion: string | null };
export type GroundTruthPoint = { t: string; health: number; faultCode: string; severity: number; running: boolean; load: number | null; rulSeconds: number | null };

async function get<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]));
  let response: Response;
  try { response = await fetch(`${baseUrl}${path}?${query}`); } catch { throw new Error('Historian API is unavailable (default port 18085).'); }
  if (!response.ok) throw new Error(`Historian request failed (${response.status}).`);
  return response.json() as Promise<T>;
}

export const historianApi = {
  series: (assetId: string, minutes: number, points = 240, sensorId?: string) => get<SeriesResponse>('/series', { asset_id: assetId, minutes, points, sensor_id: sensorId }),
  predictions: (assetId: string, minutes: number) => get<PredictionPoint[]>('/predictions', { asset_id: assetId, minutes }),
  groundTruth: (assetId: string, minutes: number) => get<GroundTruthPoint[]>('/ground-truth', { asset_id: assetId, minutes }),
};

export const useSeries = (assetId: string, minutes: number, live: boolean) => useQuery({
  queryKey: ['historian', 'series', assetId, minutes], queryFn: () => historianApi.series(assetId, minutes),
  enabled: !!assetId, refetchInterval: live ? 5000 : false, placeholderData: previous => previous,
});
export const usePredictions = (assetId: string, minutes: number, live: boolean) => useQuery({
  queryKey: ['historian', 'predictions', assetId, minutes], queryFn: () => historianApi.predictions(assetId, minutes),
  enabled: !!assetId, refetchInterval: live ? 10000 : false,
});
export const useGroundTruth = (assetId: string, minutes: number, live: boolean) => useQuery({
  queryKey: ['historian', 'ground-truth', assetId, minutes], queryFn: () => historianApi.groundTruth(assetId, minutes),
  enabled: !!assetId, refetchInterval: live ? 10000 : false,
});

/** Mean and standard deviation of bucket averages: the "learned normal" band for a window. */
export function stats(points: SeriesPoint[]) {
  const values = points.map(p => p.avg).filter(Number.isFinite);
  if (!values.length) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  const half = Math.floor(values.length / 2);
  const first = values.slice(0, half), last = values.slice(half);
  const avg = (list: number[]) => list.length ? list.reduce((a, b) => a + b, 0) / list.length : mean;
  return { mean, sd, min: Math.min(...points.map(p => p.min)), max: Math.max(...points.map(p => p.max)),
    latest: values[values.length - 1], trendPct: avg(first) ? (avg(last) - avg(first)) / Math.abs(avg(first)) * 100 : 0 };
}

/** ISO 10816-3 style zones for vibration velocity RMS in mm/s (medium machines, rigid foundation). */
export const ISO_VIBRATION = { good: 2.3, satisfactory: 4.5, unsatisfactory: 7.1 };
