/**
 * Anomaly scores come from the ML service as either a normalised 0–1 value or a raw model score
 * (for example 13.2). Both are shown as a plain number (0.62, not 62%); 0.5 means unusual and 0.9 very abnormal,
 * and relative to the alert threshold when an anomaly rule defines one.
 */
export type AnomalyView = { text: string; detail: string; ratio: number | null; level: 'ok' | 'warning' | 'critical' | 'unknown' };

const num = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;

export function anomalyView(raw: unknown, threshold?: number | null): AnomalyView {
  const score = num(raw);
  if (score == null) return { text: '—', detail: 'No anomaly score yet', ratio: null, level: 'unknown' };
  const limit = threshold != null && Number.isFinite(threshold) && threshold > 0 ? threshold : null;
  const normalised = score >= 0 && score <= 1 && (limit == null || limit <= 1);
  if (limit != null) {
    const ratio = score / limit;
    return {
      text: score.toFixed(score >= 100 ? 0 : 2),
      detail: `${ratio.toFixed(1)}× alert threshold (${limit.toFixed(2)})`,
      ratio, level: ratio >= 1.5 ? 'critical' : ratio >= 1 ? 'warning' : 'ok',
    };
  }
  if (normalised) return { text: score.toFixed(2), detail: score >= 0.9 ? 'Very abnormal (0.9+ on a 0–1 scale)' : score >= 0.5 ? 'Unusual (0.5+ on a 0–1 scale)' : 'Normal range (below 0.5)', ratio: score, level: score >= 0.9 ? 'critical' : score >= 0.5 ? 'warning' : 'ok' };
  return { text: score.toFixed(score >= 100 ? 0 : 2), detail: 'Raw model score (no threshold set)', ratio: null, level: 'unknown' };
}
