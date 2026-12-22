import { useMemo, useState } from 'react';
import type { SeriesPoint } from '../../api/historian';

export type Band = { from: number; to: number; color: string; label?: string };
type Props = { points: SeriesPoint[]; height?: number; unit?: string; bands?: Band[]; lines?: { value: number; color: string; label: string }[];
  overlay?: { t: string; value: number }[]; overlayLabel?: string; compact?: boolean };

/** SVG trend: min/max envelope, average line, optional zones, limit lines and a 0..1 overlay (e.g. anomaly score). */
export function TrendChart({ points, height = 220, unit = '', bands = [], lines = [], overlay = [], overlayLabel = '', compact = false }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 800, pad = compact ? 4 : 36;
  const geometry = useMemo(() => {
    if (!points.length) return null;
    const times = points.map(p => Date.parse(p.t));
    const t0 = Math.min(...times), t1 = Math.max(...times, t0 + 1);
    let lo = Math.min(...points.map(p => p.min), ...lines.map(l => l.value));
    let hi = Math.max(...points.map(p => p.max), ...lines.map(l => l.value));
    if (hi === lo) { hi += 1; lo -= 1; }
    const margin = (hi - lo) * 0.08; lo -= margin; hi += margin;
    const x = (t: number) => pad + (t - t0) / (t1 - t0) * (width - pad * 2);
    const y = (v: number) => height - pad / 2 - (v - lo) / (hi - lo) * (height - pad);
    return { x, y, lo, hi, t0, t1, times };
  }, [points, lines, height, pad]);
  if (!geometry) return <div className="chart-empty" style={{ height }}>No data in this time range</div>;
  const { x, y, lo, hi, times } = geometry;
  const avg = points.map((p, i) => `${x(times[i])},${y(p.avg)}`).join(' ');
  const envelope = points.map((p, i) => `${x(times[i])},${y(p.max)}`).join(' ') + ' ' +
    [...points].reverse().map((p, i) => `${x(times[points.length - 1 - i])},${y(p.min)}`).join(' ');
  const overlayPts = overlay.filter(o => Number.isFinite(o.value)).map(o => {
    const tx = Date.parse(o.t); return `${x(Math.min(Math.max(tx, geometry.t0), geometry.t1))},${height - pad / 2 - Math.min(Math.max(o.value, 0), 1) * (height - pad)}`;
  }).join(' ');
  const hp = hover != null ? points[hover] : null;
  return <div className="trend-chart">
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ width: '100%', height }}
      onMouseLeave={() => setHover(null)}
      onMouseMove={event => {
        const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width * width;
        let best = 0; times.forEach((t, i) => { if (Math.abs(x(t) - px) < Math.abs(x(times[best]) - px)) best = i; });
        setHover(best);
      }}>
      {bands.map((band, i) => {
        const top = y(Math.min(band.to, hi)), bottom = y(Math.max(band.from, lo));
        return bottom > top ? <rect key={i} x={pad} width={width - pad * 2} y={top} height={bottom - top} fill={band.color} opacity={0.13} /> : null;
      })}
      {!compact && [0, 0.25, 0.5, 0.75, 1].map(f => { const v = lo + (hi - lo) * f; return <g key={f}>
        <line x1={pad} x2={width - pad} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="3 4" />
        <text x={2} y={y(v) + 4} fontSize="11" fill="var(--muted)">{v.toFixed(Math.abs(hi - lo) < 10 ? 2 : 0)}</text></g>; })}
      <polygon points={envelope} fill="var(--green)" opacity={0.15} />
      <polyline points={avg} fill="none" stroke="var(--green)" strokeWidth={compact ? 1.6 : 2} vectorEffect="non-scaling-stroke" />
      {lines.map(line => <g key={line.label}><line x1={pad} x2={width - pad} y1={y(line.value)} y2={y(line.value)} stroke={line.color} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
        {!compact && <text x={width - pad - 4} y={y(line.value) - 4} fontSize="11" textAnchor="end" fill={line.color}>{line.label}</text>}</g>)}
      {overlayPts && <polyline points={overlayPts} fill="none" stroke="var(--amber)" strokeWidth={1.5} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />}
      {hp && <line x1={x(times[hover!])} x2={x(times[hover!])} y1={0} y2={height} stroke="var(--muted)" vectorEffect="non-scaling-stroke" />}
    </svg>
    {hp && !compact && <div className="chart-tip">{new Date(hp.t).toLocaleTimeString()} · avg <b>{hp.avg.toFixed(2)}</b> {unit} · min {hp.min.toFixed(2)} · max {hp.max.toFixed(2)}</div>}
    {!compact && overlayPts && <div className="chart-legend"><span className="lg avg" /> average <span className="lg env" /> min–max <span className="lg ovl" /> {overlayLabel}</div>}
  </div>;
}
