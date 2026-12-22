import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AssetDetails } from '../../api/hierarchy/types';
import { twinApi, useTwinState } from '../../api/twinState';

/**
 * Live sensor values for one asset, delivered by the Twin State WebSocket.
 * The browser no longer connects to the MQTT broker directly: one live path,
 * no broker credentials in the browser, and values already validated by the backend.
 */
export type TelemetrySource = 'asset' | 'sensor';
export type TelemetryConnection = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export type TelemetryReading = {
  sensorId: string;
  value: number | string | boolean | null;
  unit: string;
  quality: string;
  timestamp: string;
  location: string;
  source: TelemetrySource;
  topic: string;
  receivedAt: string;
};
type SourceReadings = { asset?: TelemetryReading; sensor?: TelemetryReading };

export const telemetrySourceLabel = (source: TelemetrySource) => source === 'asset' ? 'Asset stream' : 'Sensor stream';
export const latestReading = (sources?: SourceReadings): TelemetryReading | undefined => sources?.asset || sources?.sensor;

const HISTORY_POINTS = 120;
// Recent readings per asset, kept for the whole session so sparklines don't restart when you switch screens.
const historyCache = new Map<string, { history: Record<string, TelemetryReading[]>; lastReceivedAt: string | null }>();

export function useAssetTelemetry(asset: AssetDetails | undefined, selectedSensorId?: string) {
  const id = asset?.id || '';
  const twin = useTwinState(id, !!id, 3000, 'full');
  const definition = useQuery({ queryKey: ['twin-definition', id], queryFn: () => twinApi.definition(id), enabled: !!id, staleTime: 60_000 });
  const [history, setHistory] = useState<Record<string, TelemetryReading[]>>(() => historyCache.get(id)?.history || {});
  const [lastReceivedAt, setLastReceivedAt] = useState<string | null>(() => historyCache.get(id)?.lastReceivedAt || null);

  // sensor node id -> measurement key used by Twin State
  const keyBySensor = useMemo(() => {
    const map = new Map<string, string>();
    for (const sensor of definition.data?.sensors || []) if (sensor.node_id) map.set(sensor.node_id, sensor.measurement_key);
    return map;
  }, [definition.data]);

  const readings = useMemo(() => {
    const result: Record<string, SourceReadings> = {};
    if (!asset || !twin.state) return result;
    const now = new Date().toISOString();
    for (const sensor of asset.sensors) {
      if (selectedSensorId && sensor.id !== selectedSensorId) continue;
      const entry = twin.state[keyBySensor.get(sensor.id) || sensor.measurementName];
      if (!entry || entry.sourceKind !== 'measurement') continue;
      const value = entry.value;
      if (value !== null && typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean') continue;
      result[sensor.id] = { asset: {
        sensorId: sensor.id, value: value ?? null, unit: sensor.unit, quality: 'good',
        timestamp: entry.eventTime || now, location: sensor.location || 'General',
        source: 'asset', topic: asset.assetTopic, receivedAt: entry.updatedAt || now,
      } };
    }
    return result;
  }, [asset, twin.state, keyBySensor, selectedSensorId]);

  useEffect(() => {
    const items = Object.values(readings).map(item => item.asset!).filter(Boolean);
    if (!items.length) return;
    setLastReceivedAt(new Date().toISOString());
    setHistory(previous => {
      const next = { ...previous };
      for (const reading of items) {
        const series = next[reading.sensorId] || [];
        if (series[series.length - 1]?.timestamp === reading.timestamp) continue;
        next[reading.sensorId] = [...series, reading].slice(-HISTORY_POINTS);
      }
      return next;
    });
  }, [readings]);

  useEffect(() => { const saved = historyCache.get(id); setHistory(saved?.history || {}); setLastReceivedAt(saved?.lastReceivedAt || null); }, [id]);
  useEffect(() => { if (id && Object.keys(history).length) historyCache.set(id, { history, lastReceivedAt }); }, [id, history, lastReceivedAt]);

  const connection: TelemetryConnection = !id ? 'disconnected' : twin.live ? 'connected' : twin.error ? 'reconnecting' : 'connecting';
  return { connection, connectionError: twin.error, lastReceivedAt, readings, history, mqttUrl: 'Twin State WebSocket' };
}
export type AssetTelemetryState = ReturnType<typeof useAssetTelemetry>;
