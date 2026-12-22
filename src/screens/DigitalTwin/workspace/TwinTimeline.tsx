import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Pause, Play, Radio } from 'lucide-react';
import type { GroundTruthPoint } from '../../../api/historian';
import type { TimelineEvent } from './diagnostics';

type Props = {
  from: number; to: number; cursor: number | null; onCursor: (t: number | null) => void;
  truth: GroundTruthPoint[]; anomaly: { t: number; value: number }[]; events: TimelineEvent[];
  windowMinutes: number; onWindow: (minutes: number) => void; windows: number[];
};
const W = 1000, H = 96, TOP = 14, BOTTOM = 20;
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const EVENT_ICON: Record<TimelineEvent['kind'], string> = { run_start: '↻', fault_onset: '!', failure: '✕', alert: '⚑', work_order: '✎' };

/**
 * Replay strip: simulator health (area), anomaly score (line), run-to-failure events and a scrubber.
 * Dragging or playing moves the twin back in time; "Live" returns to the current state.
 */
export function TwinTimeline({ from, to, cursor, onCursor, truth, anomaly, events, windowMinutes, onWindow, windows }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [playing, setPlaying] = useState(false);
  const span = Math.max(1, to - from);
  const x = (t: number) => ((t - from) / span) * W;
  const y = (v: number) => TOP + (1 - Math.max(0, Math.min(1, v))) * (H - TOP - BOTTOM);

  const healthPath = useMemo(() => {
    const pts = truth.map(p => [x(Date.parse(p.t)), y(p.health)] as const).filter(([px]) => px >= 0 && px <= W);
    if (pts.length < 2) return '';
    return `M${pts[0][0]},${H - BOTTOM} ` + pts.map(([px, py]) => `L${px.toFixed(1)},${py.toFixed(1)}`).join(' ') + ` L${pts[pts.length - 1][0]},${H - BOTTOM} Z`;
    // x/y depend only on from/to
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [truth, from, to]);
  const faultBands = useMemo(() => {
    const bands: { a: number; b: number }[] = []; let start: number | null = null;
    for (const p of truth) {
      const faulty = !!p.faultCode && !/^(healthy|normal|none)$/i.test(p.faultCode); const t = Date.parse(p.t);
      if (faulty && start == null) start = t;
      if (!faulty && start != null) { bands.push({ a: start, b: t }); start = null; }
    }
    if (start != null) bands.push({ a: start, b: to });
    return bands;
  }, [truth, to]);
  const anomalyPath = useMemo(() => anomaly.filter(p => p.t >= from && p.t <= to)
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.value).toFixed(1)}`).join(' '),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [anomaly, from, to]);

  // Playback: sweep the whole window in about 40 seconds, then return to live.
  useEffect(() => {
    if (!playing) return;
    const started = performance.now(); const begin = cursor ?? from; const speed = span / 40_000;
    let frame = 0;
    const tick = (now: number) => {
      const t = begin + (now - started) * speed;
      if (t >= to) { setPlaying(false); onCursor(null); return; }
      onCursor(t); frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // restart only when play is toggled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const scrub = (event: PointerEvent<SVGSVGElement>) => {
    const box = svg.current?.getBoundingClientRect(); if (!box) return;
    const t = from + ((event.clientX - box.left) / box.width) * span;
    setPlaying(false);
    onCursor(t >= to - span * 0.005 ? null : Math.max(from, t));
  };
  const cursorX = cursor == null ? W : x(cursor);
  const ticks = Array.from({ length: 7 }, (_, i) => from + (i * span) / 6);

  return <section className="tw-timeline" aria-label="Replay timeline">
    <div className="tw-timeline-bar">
      <button type="button" className="tw-play" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause replay' : 'Play replay'}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
      <button type="button" className={'tw-live' + (cursor == null ? ' on' : '')} onClick={() => { setPlaying(false); onCursor(null); }}><Radio size={13} /> Live</button>
      <span className="tw-timeline-at">{cursor == null ? 'Showing live state' : `Replaying ${new Date(cursor).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })}`}</span>
      <div className="tw-legend">
        <span><i className="h" /> Simulator health</span><span><i className="a" /> Anomaly score</span><span><i className="f" /> Fault active</span>
      </div>
      <div className="tw-window" role="group" aria-label="Time window">
        {windows.map(m => <button type="button" key={m} className={m === windowMinutes ? 'on' : ''} onClick={() => onWindow(m)}>{m < 60 ? `${m}m` : `${m / 60}h`}</button>)}
      </div>
    </div>
    <svg ref={svg} className="tw-timeline-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
      onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); scrub(event); }}
      onPointerMove={event => { if (event.buttons === 1) scrub(event); }}>
      {faultBands.map(b => <rect key={b.a} x={x(b.a)} y={TOP} width={Math.max(1, x(b.b) - x(b.a))} height={H - TOP - BOTTOM} className="tw-fault-band" />)}
      {[0.25, 0.5, 0.75].map(v => <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} className="tw-grid" />)}
      {healthPath && <path d={healthPath} className="tw-health" />}
      {anomalyPath && <path d={anomalyPath} className="tw-anomaly" />}
      {events.filter(e => e.t >= from && e.t <= to).map((e, i) => <g key={`${e.kind}-${e.t}-${i}`} className={`tw-event is-${e.kind}`} transform={`translate(${x(e.t)},0)`}>
        <line y1={TOP - 2} y2={H - BOTTOM} /><circle cy={TOP - 4} r={6} /><text y={TOP - 1.5} textAnchor="middle">{EVENT_ICON[e.kind]}</text><title>{`${clock(e.t)} · ${e.label}`}</title>
      </g>)}
      {ticks.map(t => <text key={t} x={Math.min(W - 24, Math.max(24, x(t)))} y={H - 5} textAnchor="middle" className="tw-tick">{clock(t)}</text>)}
      <rect x={cursorX} y={0} width={W - cursorX} height={H - BOTTOM} className="tw-future" />
      <line x1={cursorX} x2={cursorX} y1={0} y2={H - BOTTOM} className="tw-cursor" />
      {!truth.length && <text x={W / 2} y={H / 2} textAnchor="middle" className="tw-tick">No simulator ground truth in this window. Anomaly and events still replay.</text>}
    </svg>
  </section>;
}
