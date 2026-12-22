import { useQuery } from '@tanstack/react-query';

const baseUrl = (import.meta.env.VITE_TWIN_STATE_API_URL || 'http://localhost:18082').replace(/\/$/, '');
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(`${baseUrl}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } }); }
  catch { throw new Error('Operations API (Twin State service) is unavailable.'); }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: unknown } | null;
    throw new Error(typeof body?.detail === 'string' ? body.detail : `Request failed (${response.status}).`);
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export type WorkOrder = { id: string; number: number; assetUuid: string; assetName: string; title: string; description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent'; status: 'open' | 'scheduled' | 'in_progress' | 'done' | 'cancelled';
  kind: 'corrective' | 'predictive' | 'preventive' | 'inspection'; faultCode: string | null; sourceAlertId: number | null;
  assignee: string | null; dueAt: string | null; createdAt: string; updatedAt: string; closedAt: string | null;
  downtimeMinutes: number | null; notes: { at: string; text: string }[] };
export type WorkOrderInput = { asset_uuid: string; title: string; description?: string; priority?: string; kind?: string;
  fault_code?: string | null; source_alert_id?: number | null; assignee?: string | null; due_at?: string | null };
export type MaintenanceSummary = { open: number; overdue: number; inProgress: number; closed30d: number; mttrHours: number | null; mtbfHours: number | null; byPriority: Record<string, number> };
export type OeeRow = { assetUuid: string; assetName: string; state: string; stateReason: string | null; availability: number; performance: number;
  quality: number; oee: number; runningMinutes: number; downMinutes: number; idleMinutes: number; goodCount: number; rejectCount: number;
  downtimeReasons: { reason: string; minutes: number }[] };
export type OeeResponse = { from: string; to: string; assets: OeeRow[]; plant: { availability: number; performance: number; quality: number; oee: number; goodCount: number; rejectCount: number } | null };
export type TagMap = { address: string; sensorId: string; scale: number; offset: number };
export type Connector = { id: string; name: string; protocol: 'opcua' | 'modbus_tcp' | 'fanuc_focas' | 'mqtt' | 's7'; endpoint: string; assetUuid: string;
  pollMs: number; enabled: boolean; tags: TagMap[]; options: Record<string, unknown>; status: string; lastError: string | null; lastSeen: string | null };
export type Settings = Record<string, string | number | boolean>;

export const opsApi = {
  workOrders: () => call<WorkOrder[]>('/work-orders'),
  createWorkOrder: (body: WorkOrderInput) => call<WorkOrder>('/work-orders', { method: 'POST', body: JSON.stringify(body) }),
  updateWorkOrder: (id: string, body: Record<string, unknown>) => call<WorkOrder>(`/work-orders/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  summary: () => call<MaintenanceSummary>('/maintenance/summary'),
  oee: (hours: number) => call<OeeResponse>(`/production/oee?hours=${hours}`),
  connectors: () => call<Connector[]>('/connectors'),
  saveConnector: (c: Connector) => call<Connector>(`/connectors/${c.id}`, { method: 'PUT', body: JSON.stringify({ name: c.name, protocol: c.protocol, endpoint: c.endpoint,
    asset_uuid: c.assetUuid, poll_ms: c.pollMs, enabled: c.enabled, tags: c.tags, options: c.options }) }),
  deleteConnector: (id: string) => call<void>(`/connectors/${id}`, { method: 'DELETE' }),
  settings: () => call<Settings>('/settings'),
  saveSettings: (values: Settings) => call<Settings>('/settings', { method: 'PUT', body: JSON.stringify(values) }),
};
export const useWorkOrders = () => useQuery({ queryKey: ['work-orders'], queryFn: opsApi.workOrders, refetchInterval: 10000 });
export const useMaintenanceSummary = () => useQuery({ queryKey: ['maintenance-summary'], queryFn: opsApi.summary, refetchInterval: 10000 });
export const useOee = (hours: number) => useQuery({ queryKey: ['oee', hours], queryFn: () => opsApi.oee(hours), refetchInterval: 10000 });
export const useConnectors = () => useQuery({ queryKey: ['connectors'], queryFn: opsApi.connectors, refetchInterval: 15000 });
export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: opsApi.settings });
