import { useQuery } from '@tanstack/react-query';
import type { GroundTruthPoint } from '../../../api/historian';

const baseUrl = (import.meta.env.VITE_HISTORIAN_API_URL || 'http://localhost:18085').replace(/\/$/, '');
const CHUNK_MINUTES = 60;
const MAX_POINTS = 900;

async function truthChunk(assetId: string, from: Date, to: Date): Promise<GroundTruthPoint[]> {
  const query = new URLSearchParams({ asset_id: assetId, from: from.toISOString(), to: to.toISOString() });
  let response: Response;
  try { response = await fetch(`${baseUrl}/ground-truth?${query}`); } catch { throw new Error('Historian API is unavailable (default port 18085).'); }
  if (!response.ok) throw new Error(`Historian request failed (${response.status}).`);
  return response.json() as Promise<GroundTruthPoint[]>;
}

/**
 * Simulator ground truth for a window of any length.
 * The historian returns at most 5000 rows per call starting from the oldest, so a long window is fetched in
 * one-hour slices and thinned to about 900 points. Failures and fault onsets are always kept so replay markers
 * stay exact. (A bucketed /ground-truth endpoint would make this one call: listed as a backend follow-up.)
 */
export async function fetchGroundTruth(assetId: string, minutes: number): Promise<GroundTruthPoint[]> {
  const end = Date.now(), start = end - minutes * 60_000;
  const slices: Promise<GroundTruthPoint[]>[] = [];
  for (let t = start; t < end; t += CHUNK_MINUTES * 60_000) slices.push(truthChunk(assetId, new Date(t), new Date(Math.min(end, t + CHUNK_MINUTES * 60_000))));
  const rows = (await Promise.all(slices)).flat();
  if (rows.length <= MAX_POINTS) return rows;
  const step = rows.length / MAX_POINTS;
  return rows.filter((row, i) => {
    if (Math.floor(i / step) !== Math.floor((i - 1) / step)) return true;
    const previous = rows[i - 1];
    return !!previous && (previous.faultCode !== row.faultCode || previous.running !== row.running || row.health - previous.health > 0.3);
  });
}

export const useGroundTruthWindow = (assetId: string, minutes: number, live: boolean) => useQuery({
  queryKey: ['twin-workspace', 'ground-truth', assetId, minutes], queryFn: () => fetchGroundTruth(assetId, minutes),
  enabled: !!assetId, refetchInterval: live ? 15_000 : false, placeholderData: previous => previous, retry: 1,
});
