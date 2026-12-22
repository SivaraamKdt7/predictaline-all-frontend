import type { GroundTruthPoint, PredictionPoint, SensorSeries } from '../../../api/historian';

/**
 * Diagnosis helpers for the Twin workspace.
 *
 * Everything here is derived from data the platform already has: historian buckets, simulator ground truth and
 * stored predictions. Nothing is invented; when a value is missing the helpers return null and the UI says so.
 */

export type Severity = 'ok' | 'warning' | 'critical' | 'unknown';
export type SensorKind = 'vibration' | 'temperature' | 'acoustic' | 'current' | 'voltage' | 'speed' | 'pressure' | 'flow' | 'other';

/**
 * Physics fault signatures, mirrored from simulator/physics.py FAULT_MODES (fraction of range added at full severity).
 * Used only to explain *why* a component looks unhealthy. The trained fault classifier is shown separately.
 */
export const FAULT_SIGNATURES: Record<string, Partial<Record<SensorKind, number>>> = {
  bearing_wear: { vibration: 0.55, temperature: 0.25, acoustic: 0.45, current: 0.05 },
  imbalance: { vibration: 0.45, acoustic: 0.15, current: 0.08 },
  misalignment: { vibration: 0.40, temperature: 0.15, current: 0.12 },
  overheating: { temperature: 0.55, current: 0.20 },
  electrical_fault: { current: 0.45, temperature: 0.30, voltage: -0.25, speed: -0.08 },
  cavitation: { pressure: -0.35, flow: -0.30, vibration: 0.25, acoustic: 0.35 },
};

/** First checks to do on site for each fault, shown with the diagnosis and copied into the work order. */
export const FAULT_CHECKS: Record<string, string> = {
  bearing_wear: 'Check bearing temperature and noise, take a vibration spectrum at the bearing housings, check lubrication.',
  imbalance: 'Check the rotor and fan for build-up or damage; confirm with a 1× running-speed peak in the spectrum.',
  misalignment: 'Check coupling alignment and soft foot; look for 2× running-speed vibration and axial movement.',
  overheating: 'Check cooling fan and fins for blockage, ambient temperature, and whether the load is above rating.',
  electrical_fault: 'Check supply voltage balance, terminal connections and insulation resistance.',
  cavitation: 'Check suction pressure, inlet strainer and fluid level; listen for gravel-like noise at the pump.',
};

export const humanize = (text: string) => { const t = text.replace(/[_\-.]+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : text; };
const HEALTHY = /^(healthy|normal|none|ok|no[_ ]?fault)$/i;
export const isHealthyCode = (code: string | null | undefined) => !code || HEALTHY.test(code);

export function sensorKind(measurementType: string | null | undefined): SensorKind {
  const t = (measurementType || '').toLowerCase();
  if (t.includes('vib')) return 'vibration';
  if (t.includes('temp')) return 'temperature';
  if (t.includes('acoust') || t.includes('sound') || t.includes('noise')) return 'acoustic';
  if (t.includes('curr') || t.includes('amp')) return 'current';
  if (t.includes('volt')) return 'voltage';
  if (t.includes('speed') || t.includes('rpm')) return 'speed';
  if (t.includes('press')) return 'pressure';
  if (t.includes('flow')) return 'flow';
  return 'other';
}

/** Nearest item at or before time t (items must be sorted by time). Falls back to the first item. */
export function atTime<T>(items: T[], time: (item: T) => number, t: number): T | undefined {
  if (!items.length) return undefined;
  let lo = 0, hi = items.length - 1;
  if (t >= time(items[hi])) return items[hi];
  if (t <= time(items[0])) return items[0];
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (time(items[mid]) <= t) lo = mid; else hi = mid; }
  return items[lo];
}

export type SensorHealth = {
  sensorId: string; kind: SensorKind; measurementType: string; unit: string; location: string | null; series: SensorSeries;
  value: number | null; mean: number | null; sd: number | null; z: number | null; severity: Severity; baselineFrom: 'healthy-runs' | 'early-window';
};

const severityOf = (z: number | null): Severity => z == null ? 'unknown' : Math.abs(z) >= 4 ? 'critical' : Math.abs(z) >= 2 ? 'warning' : 'ok';

/**
 * How far each sensor is from its own healthy baseline at time t, in standard deviations.
 * Baseline = buckets where the simulator says the asset was healthy and running; without ground truth it falls back
 * to the first 40 % of the window, which is weaker, and the UI labels it as such.
 */
export function sensorHealth(series: SensorSeries[], truth: GroundTruthPoint[], t: number | null, liveValues: Record<string, number | null> = {}): SensorHealth[] {
  const truthTime = (p: GroundTruthPoint) => Date.parse(p.t);
  return series.map(s => {
    const points = s.points.filter(p => Number.isFinite(p.avg));
    let baseline = truth.length ? points.filter(p => { const g = atTime(truth, truthTime, Date.parse(p.t)); return g && g.running && isHealthyCode(g.faultCode) && g.health > 0.6; }) : [];
    const baselineFrom: SensorHealth['baselineFrom'] = baseline.length >= 8 ? 'healthy-runs' : 'early-window';
    if (baseline.length < 8) baseline = points.slice(0, Math.max(3, Math.floor(points.length * 0.4)));
    const values = baseline.map(p => p.avg);
    const mean = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    const rawSd = mean == null ? null : Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
    const sd = mean == null || rawSd == null ? null : Math.max(rawSd, Math.abs(mean) * 0.02, 1e-6);
    const kind = sensorKind(s.measurementType);
    const bucket = t == null ? points[points.length - 1] : atTime(points, p => Date.parse(p.t), t);
    const live = t == null ? liveValues[kind] ?? liveValues[s.measurementType] ?? null : null;
    const value = live ?? bucket?.avg ?? null;
    const z = value == null || mean == null || sd == null ? null : (value - mean) / sd;
    return { sensorId: s.sensorId, kind, measurementType: s.measurementType, unit: s.unit, location: s.location, series: s,
      value, mean, sd, z, severity: severityOf(z), baselineFrom };
  });
}

export type FaultMatch = { code: string; score: number; evidence: { kind: SensorKind; z: number }[] };

/**
 * Compare the pattern of deviations with each physics fault signature (cosine similarity over the sensor kinds this
 * asset actually has). Only reported when at least one sensor is 2σ or more away from normal.
 */
export function matchFaults(sensors: SensorHealth[]): FaultMatch[] {
  const byKind = new Map<SensorKind, number>();
  for (const s of sensors) if (s.z != null && s.kind !== 'other') {
    const previous = byKind.get(s.kind);
    if (previous == null || Math.abs(s.z) > Math.abs(previous)) byKind.set(s.kind, s.z);
  }
  if (![...byKind.values()].some(z => Math.abs(z) >= 2)) return [];
  const results: FaultMatch[] = [];
  for (const [code, signature] of Object.entries(FAULT_SIGNATURES)) {
    const kinds = [...byKind.keys()];
    const covered = kinds.filter(k => signature[k] != null);
    if (!covered.length) continue;
    let dot = 0, a = 0, b = 0;
    for (const k of kinds) {
      const observed = Math.max(-6, Math.min(6, byKind.get(k)!)); const expected = signature[k] ?? 0;
      dot += observed * expected; a += observed ** 2; b += expected ** 2;
    }
    const score = a && b ? dot / Math.sqrt(a * b) : 0;
    // A signature with sensors this asset does not have can't be confirmed: scale by how much of it we can see.
    const visible = covered.reduce((sum, k) => sum + Math.abs(signature[k]!), 0) / Object.values(signature).reduce((sum, v) => sum + Math.abs(v!), 0);
    const final = Math.max(0, score) * (0.5 + 0.5 * visible);
    if (final > 0.3) results.push({ code, score: final, evidence: covered.map(kind => ({ kind, z: byKind.get(kind)! })).filter(e => Math.abs(e.z) >= 1.5).sort((x, y) => Math.abs(y.z) - Math.abs(x.z)) });
  }
  return results.sort((x, y) => y.score - x.score).slice(0, 3);
}

export type TimelineEvent = { t: number; kind: 'run_start' | 'fault_onset' | 'failure' | 'alert' | 'work_order'; label: string };

/** Run-to-failure story from simulator ground truth: run starts, fault onsets and failures. */
export function truthEvents(truth: GroundTruthPoint[]): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  for (let i = 1; i < truth.length; i++) {
    const before = truth[i - 1], now = truth[i]; const t = Date.parse(now.t);
    if (isHealthyCode(before.faultCode) && !isHealthyCode(now.faultCode)) events.push({ t, kind: 'fault_onset', label: `Fault starts: ${humanize(now.faultCode)}` });
    if (before.running && !now.running) events.push({ t, kind: 'failure', label: `Failure${isHealthyCode(before.faultCode) ? '' : `: ${humanize(before.faultCode)}`}` });
    if (now.health - before.health > 0.3) events.push({ t, kind: 'run_start', label: 'Repaired, new run' });
  }
  return events;
}

/** Group predictions by kind, sorted by time, numeric only. */
export function predictionsByKind(rows: PredictionPoint[]) {
  const out: Record<string, { t: number; value: number }[]> = {};
  for (const row of rows) {
    const value = Number(row.value); if (!Number.isFinite(value)) continue;
    (out[row.kind] ||= []).push({ t: Date.parse(row.t), value });
  }
  for (const list of Object.values(out)) list.sort((a, b) => a.t - b.t);
  return out;
}

/** Wear grows with the cube of load (same law as the simulator and the Twin State what-if endpoint). */
export const LOAD_EXPONENT = 3;
export const lifeAtLoad = (baselineSeconds: number, currentLoad: number, scenarioLoad: number) => baselineSeconds * Math.pow(currentLoad / scenarioLoad, LOAD_EXPONENT);

export const severityColor = (s: Severity) => s === 'critical' ? '#ff5b45' : s === 'warning' ? '#ffb020' : s === 'ok' ? '#3ddc97' : '#8a97a3';
export const worst = (list: Severity[]): Severity => list.includes('critical') ? 'critical' : list.includes('warning') ? 'warning' : list.includes('ok') ? 'ok' : 'unknown';
