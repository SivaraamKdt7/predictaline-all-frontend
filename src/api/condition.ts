const base = (import.meta.env.VITE_ML_API_URL || 'http://localhost:18080/api/v1').replace(/\/$/, '') + '/condition';
const query = (values: Record<string, string | number | undefined>) => { const params = new URLSearchParams(); Object.entries(values).forEach(([key, value]) => { if (value !== undefined) params.set(key, String(value)); }); return params.toString(); };
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(base + path, { ...init, headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string | Array<{ loc?: Array<string | number>; msg?: string }>; message?: string } | null;
    const detail = body?.detail;
    throw new Error(Array.isArray(detail) ? detail.map(item => `${item.loc?.join('.') || 'Field'}: ${item.msg || 'Invalid value'}`).join('; ') : typeof detail === 'string' ? detail : body?.message || `Condition API request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}
export type Condition = 'normal' | 'warning' | 'critical' | 'no_data' | 'insufficient_data';
export type ConditionAsset = { asset_uuid: string; asset_id: string; model_id: string; model_type?: string; name?: string; available_sensor_count: number; latest_good_reading: string | null; condition: Condition; freshness_seconds?: number | null; coverage?: number; active_warning_count?: number; active_critical_count?: number; sensors?: Array<{ sensor_id: string; measurement_type: string; unit: string; location: string; latest_value: number | null; latest_timestamp: string | null; freshness_seconds: number | null; has_silver_readings: boolean }> };
export type AvailabilitySensor = { sensor_id: string; measurement_types: string[]; units: string[]; locations: string[]; quality_counts: Record<string, number>; sample_count: number; median_sampling_interval_seconds: number | null };
export type Availability = { snapshot_id: string | null; earliest: string | null; latest: string | null; total_readings: number; sensors: AvailabilitySensor[] };
export type SilverRow = { measurement_timestamp: string; ingestion_timestamp: string; sensor_id: string; measurement_type: string; location: string; unit: string; data_quality: string; value: number; asset_id: string; model_id: string; source_id?: number | string | null; message_id?: string | null; reading_id?: string | null };
export type SensorHealth = { expected_sampling_cadence_seconds?: number | null; missing_intervals?: Array<{ start: string; end: string; duration_seconds?: number }>; stale_intervals?: Array<{ start: string; end: string; duration_seconds?: number }>; stuck_intervals?: Array<{ start: string; end: string; duration_seconds?: number }>; ingestion_delay_seconds?: number | null; quality_counts?: Record<string, number>; quality_count_source?: string };
export type AnalysisSensor = { sensor_id: string; measurement_type: string; unit: string; sample_count: number; baseline: { available: boolean; unavailable_reason?: string; [key: string]: unknown }; statistics: { min: number | null; max: number | null; mean: number | null; count: number; aggregates: Array<{ from: string; to: string; min: number; max: number; mean: number; count: number }>; rolling_average: Array<{ timestamp: string; mean: number }>; rate_of_change_per_hour: number | null; trend_slope_per_hour: number | null; histogram: Array<{ min: number; max: number; count: number }>; box_plot: { min: number; q1: number; median: number; q3: number; max: number } | null; sample_count: number; sampled: boolean; health: SensorHealth } };
export type Analysis = { snapshot_id: string | null; from: string; to: string; sensors: AnalysisSensor[]; aligned_pairs: Array<Record<string, unknown>>; aligned_pair_count: number; aligned_pairs_sampled: boolean; operating_context: { available?: boolean; unavailable_reason?: string; [key: string]: unknown } | null; data_source?: string };
export type SignalResponse = { sample_count: number; truncated: boolean; snapshot_id: string; points: SilverRow[] };
export type SilverPage = { total_readings: number; snapshot_id: string; items: SilverRow[]; next_offset: number | null };
export type Finding = { id?: string; event_id?: string; condition_start?: string; condition_end?: string | null; kind: string; severity: Condition; sensor_id: string | null; measurement_type: string | null; rule_id: string | null; rule_version: number | null; observed_value: number | null; limit: number | null; baseline: unknown; first_occurrence: string; last_occurrence: string; duration_seconds: number; sample_count: number };
export type SensorResult = { sensor_id: string; measurement_type?: string; location?: string; unit?: string; condition: Condition; latest_value?: number | null; latest_at?: string | null; sample_count?: number; freshness_seconds?: number | null; health?: SensorHealth };
export type Overview = { condition: Condition; coverage: number | Record<string, unknown>; freshness_seconds: number | null; snapshot_id: string | null; sensors: SensorResult[]; findings: Finding[] };
export type LivePage = { snapshot_id: string | null; watermark: string | null; items: SilverRow[]; total_readings: number; next_offset: number | null; poll_after_seconds?: number };
export type ConditionRule = { id?: string; rule_id?: string; version?: number; status: 'draft' | 'approved'; model_type: string; asset_uuid: string | null; sensor_id: string | null; location: string | null; measurement_type: string; rule_kind: 'threshold' | 'trend' | 'pump_pair'; paired_measurement_type: string | null; paired_unit: string | null; pair_operation: 'difference' | 'ratio' | null; alignment_seconds: number | null; unit: string; direction: 'high' | 'low'; warning_limit: number; critical_limit: number; minimum_samples: number; minimum_duration_seconds: number; hysteresis: number; freshness_seconds: number; effective_from: string; effective_to: string | null; source: string };
const assetPath = (id: string) => `/assets/${encodeURIComponent(id)}`;
export const conditionApi = {
  assets: () => request<{ items: ConditionAsset[] } | ConditionAsset[]>('/assets'),
  availability: (id: string) => request<Availability>(assetPath(id) + '/availability'),
  overview: (id: string, from: string, to: string) => request<Overview>(assetPath(id) + '/overview?' + query({ from, to })),
  signal: (id: string, sensorId: string, from: string, to: string) => request<SignalResponse>(assetPath(id) + `/signals/${encodeURIComponent(sensorId)}?` + query({ from, to, max_points: 300 })),
  analysis: (id: string, sensorIds: string[], from: string, to: string) => request<Analysis>(assetPath(id) + '/analysis?' + query({ from, to, sensor_ids: sensorIds.join(',') })),
  silver: (id: string, from: string | undefined, to: string | undefined, offset: number) => request<SilverPage>(assetPath(id) + '/silver?' + query({ from, to, limit: 500, offset })),
  live: (id: string, since: string, offset: number) => request<LivePage>(assetPath(id) + '/live?' + query({ since, offset, limit: 500 })),
  rules: (modelType: string) => request<{ items: ConditionRule[] } | ConditionRule[]>('/rules?' + query({ model_type: modelType })),
  createRule: (body: Omit<ConditionRule, 'id' | 'rule_id' | 'version' | 'status'>) => request<ConditionRule>('/rules', { method: 'POST', body: JSON.stringify(body) }),
};
