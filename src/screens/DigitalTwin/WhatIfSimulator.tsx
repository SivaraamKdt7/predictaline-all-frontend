import { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CalendarClock, FlaskConical, Gauge, Info, TrendingDown, TrendingUp } from 'lucide-react';
import { byId } from '../../data';
import { fleetApi, formatRul, useFleet, type FleetAsset } from '../../api/twinState';
import { healthColor } from '../Dashboard';
import '../fleet.css';
import './twin.css';

const SCENARIOS = [0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3];
const pct = (value: number) => `${Math.round(value * 100)}%`;
/** Physics used by the simulator and the Twin State API: wear grows with the cube of load. */
const lifeAt = (baseline: number, current: number, scenario: number) => baseline * Math.pow(current / scenario, 3);

function machineFor(selected: string) {
  const node = byId(selected);
  if (node?.type === 'Machine') return node.id;
  const parent = node?.parent ? byId(node.parent) : undefined;
  return parent?.type === 'Machine' ? parent.id : '';
}

function LifeCurve({ baseline, current, scenario }: { baseline: number; current: number; scenario: number }) {
  const W = 560, H = 220, L = 52, R = 14, T = 14, B = 30;
  const min = 0.5, max = 1.4;
  const points = Array.from({ length: 46 }, (_, i) => min + (i * (max - min)) / 45);
  const top = lifeAt(baseline, current, min);
  const x = (load: number) => L + ((load - min) / (max - min)) * (W - L - R);
  const y = (life: number) => T + (1 - Math.min(life, top) / top) * (H - T - B);
  const path = points.map((load, i) => `${i ? 'L' : 'M'}${x(load).toFixed(1)},${y(lifeAt(baseline, current, load)).toFixed(1)}`).join(' ');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => f * top);
  return <svg className="wi-curve" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Remaining life against load">
    {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="wi-grid" /><text x={L - 6} y={y(t) + 3} textAnchor="end">{formatRul(t)}</text></g>)}
    {[0.5, 0.7, 0.9, 1.1, 1.3].map(t => <text key={t} x={x(t)} y={H - 10} textAnchor="middle">{pct(t)}</text>)}
    <path d={`${path} L${x(max)},${H - B} L${x(min)},${H - B} Z`} className="wi-area" />
    <path d={path} className="wi-line" />
    <line x1={x(current)} x2={x(current)} y1={T} y2={H - B} className="wi-now" />
    <circle cx={x(current)} cy={y(baseline)} r={5} className="wi-dot-now" />
    <line x1={x(scenario)} x2={x(scenario)} y1={T} y2={H - B} className="wi-scn" />
    <circle cx={x(scenario)} cy={y(lifeAt(baseline, current, scenario))} r={6} className="wi-dot-scn" />
  </svg>;
}

/** What-if simulation for one machine: how operating load and running hours change its remaining life. */
export function WhatIfSimulator({ selected, select }: { selected: string; select: (id: string) => void }) {
  const fleet = useFleet();
  const rows = fleet.data || [];
  const fromTree = machineFor(selected);
  const [picked, setPicked] = useState('');
  const assetUuid = (fromTree && rows.some(r => r.assetUuid === fromTree) ? fromTree : '') || picked
    || rows.find(r => r.rulSeconds != null)?.assetUuid || rows[0]?.assetUuid || '';
  const row = rows.find(r => r.assetUuid === assetUuid);
  const [current, setCurrent] = useState(1);
  const [scenario, setScenario] = useState(0.8);
  const [hours, setHours] = useState(24);
  const check = useMutation({ mutationFn: (args: { id: string; s: number; c: number }) => fleetApi.whatIf(args.id, args.s, args.c) });
  useEffect(() => { if (assetUuid && row?.rulSeconds != null) check.mutate({ id: assetUuid, s: scenario, c: current }); },
    // re-run when the machine or the inputs settle, not on every fleet refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assetUuid, row?.rulSeconds == null]);
  const run = () => assetUuid && check.mutate({ id: assetUuid, s: scenario, c: current });
  const choose = (item: FleetAsset) => { setPicked(item.assetUuid); select(item.assetUuid); };

  const baseline = row?.rulSeconds ?? null;
  const result = useMemo(() => {
    if (baseline == null) return null;
    const scale = 24 / hours; // RUL counts running time; fewer hours a day stretches it over more calendar days
    const life = lifeAt(baseline, current, scenario);
    return { now: baseline * scale, then: life * scale, change: life / baseline - 1,
      date: new Date(Date.now() + life * scale * 1000) };
  }, [baseline, current, scenario, hours]);

  return <div className="wi-layout">
    <aside className="fleet-panel wi-assets">
      <h2><Gauge size={16} /> Machines <small>{rows.length}</small></h2>
      <div className="wi-asset-list">
        {rows.map(item => <button key={item.assetUuid} className={item.assetUuid === assetUuid ? 'active' : ''} onClick={() => choose(item)}>
          <i style={{ background: healthColor(item.healthIndex) }} />
          <span><b>{item.name}</b><small>{item.rulSeconds == null ? 'no life prediction' : `life ${formatRul(item.rulSeconds)}`}</small></span>
          <strong>{item.healthIndex.toFixed(0)}</strong>
        </button>)}
        {rows.length === 0 && <div className="fleet-empty">{fleet.isError ? 'Twin State service is not reachable.' : 'No machines with live data yet.'}</div>}
      </div>
    </aside>

    <div className="wi-main">
      <section className="fleet-panel">
        <h2><FlaskConical size={16} /> What-if simulation {row && <small>{row.name}</small>}</h2>
        <div className="wi-controls">
          <label><span>Current load <b>{pct(current)}</b></span>
            <input type="range" min={0.5} max={1.3} step={0.05} value={current} onChange={e => setCurrent(Number(e.target.value))} onPointerUp={run} onKeyUp={run} /></label>
          <label><span>Scenario load <b>{pct(scenario)}</b></span>
            <input type="range" min={0.5} max={1.4} step={0.05} value={scenario} onChange={e => setScenario(Number(e.target.value))} onPointerUp={run} onKeyUp={run} /></label>
          <label><span>Running hours per day <b>{hours} h</b></span>
            <input type="range" min={4} max={24} step={1} value={hours} onChange={e => setHours(Number(e.target.value))} /></label>
        </div>
        {!row ? <div className="fleet-empty">Pick a machine on the left.</div> : baseline == null ?
          <div className="fleet-empty">{row.name} has no remaining-life prediction yet. Start the simulator with the physics model, or train and promote the RUL model, then come back.</div> :
          <>
            <div className="wi-kpis">
              <div><span>Life now</span><strong>{formatRul(result!.now)}</strong><small>at {pct(current)} load</small></div>
              <div className={result!.change >= 0 ? 'good' : 'bad'}><span>Life in scenario</span><strong>{formatRul(result!.then)}</strong><small>at {pct(scenario)} load</small></div>
              <div className={result!.change >= 0 ? 'good' : 'bad'}><span>Change</span>
                <strong>{result!.change >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />} {result!.change >= 0 ? '+' : ''}{Math.round(result!.change * 100)}%</strong><small>{formatRul(Math.abs(result!.then - result!.now))} {result!.change >= 0 ? 'gained' : 'lost'}</small></div>
              <div><span>Projected failure</span><strong><CalendarClock size={16} /> {result!.date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</strong><small>{result!.date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })} · {hours} h/day</small></div>
            </div>
            <div className="wi-chart">
              <div className="wi-legend"><span><i className="now" /> Today</span><span><i className="scn" /> Scenario</span><span className="muted">Remaining life against operating load</span></div>
              <LifeCurve baseline={baseline} current={current} scenario={scenario} />
            </div>
            {check.data && <div className="wi-reco"><Info size={14} /> {check.data.recommendation}</div>}
            {check.isError && <div className="wi-reco bad"><Info size={14} /> {(check.error as Error).message}</div>}
          </>}
      </section>

      {row && baseline != null && <section className="fleet-panel">
        <h2><TrendingDown size={16} /> Scenario comparison</h2>
        <table className="wi-table"><thead><tr><th>Load</th><th>Remaining life</th><th>Change</th><th>Wear rate</th><th /></tr></thead>
          <tbody>{SCENARIOS.map(load => { const life = lifeAt(baseline, current, load) * (24 / hours); const change = lifeAt(baseline, current, load) / baseline - 1;
            return <tr key={load} className={Math.abs(load - scenario) < 0.001 ? 'on' : ''} onClick={() => { setScenario(load); if (assetUuid) check.mutate({ id: assetUuid, s: load, c: current }); }}>
              <td>{pct(load)}</td><td>{formatRul(life)}</td><td className={change >= 0 ? 'good' : 'bad'}>{change >= 0 ? '+' : ''}{Math.round(change * 100)}%</td>
              <td>{Math.pow(load / current, 3).toFixed(2)}×</td><td><button className="link">Use</button></td></tr>; })}</tbody></table>
      </section>}

      <section className="fleet-panel wi-help">
        <h2><Info size={16} /> How this is calculated</h2>
        <p>The twin uses the same physics as the simulator: wear rate grows with the cube of load, so running 20% lighter roughly doubles the remaining life, and running 20% harder nearly halves it. The starting point is the live remaining-life prediction for this machine.</p>
        <p>To replay a full run-to-failure at different loads and compare the sensor curves, run <code>python simulate.py whatif --type motor --loads 0.7 0.85 1.0 1.15</code> in the simulator folder.</p>
      </section>
    </div>
  </div>;
}
