import { useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Activity, BellRing, Box, Boxes, Building2, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsUpDown, Cog, Copy, Cpu, Eye, Factory, FlaskConical, Gauge, Layers3, LineChart, MapPin, MoreHorizontal, Pin, PinOff, Plus, Search, Thermometer, Workflow, X, Zap } from 'lucide-react';
import { assetPath, assets, byId, kindOf, parentTypes, type Asset, type HierarchyKind } from '../data';
import { useHierarchy } from '../api/hierarchy/queries';
import { apiErrorText } from '../api/application/client';
import { formatRul, useFleet, type FleetAsset } from '../api/twinState';
import { twinStateSocket } from '../api/twinStateSocket';
import './hierarchyCollapse.css';

// Health for every node comes from Twin State's /fleet endpoint (already polled by the
// Dashboard, so React Query shares one request). Machines use their own fleet row; every
// group above them takes the worst status of its children and sums alarms and counts.
type Status = 'critical' | 'warning' | 'offline' | 'healthy' | 'unknown';
type FilterId = 'all' | 'critical' | 'warning' | 'offline' | 'rul' | 'alarms';
type SortId = 'tree' | 'worst' | 'rul';
export type TwinView = '3D' | 'Graph' | 'What-if';
type Counts = Record<Status, number>;
type Roll = { status: Status; alarms: number; counts: Counts; minRul: number | null; machines: number; fleet?: FleetAsset };
type PathEdge = { depth: number; from: number; to: number };
type Props = {
  selected: string; onSelect: (id: string) => void; onAdd: (kind: HierarchyKind | 'MQTT Topic') => void; open: boolean; onClose: () => void;
  onOpenTwin?: (id: string, view: TwinView) => void; onOpenAlerts?: (ids: string[], label: string) => void; onOpenCondition?: (id: string) => void;
};

const RANK: Record<Status, number> = { critical: 4, warning: 3, offline: 2, healthy: 1, unknown: 0 };
const STATUS_LABEL: Record<Status, string> = { critical: 'Critical', warning: 'Warning', offline: 'Offline', healthy: 'Healthy', unknown: 'No data' };
const RUL_SOON = 7 * 86400;
const STALE_MS = 5 * 60_000;
const EXPANDED_KEY = 'predictaline.hierarchy.expanded.v1';
const PINNED_KEY = 'predictaline.hierarchy.pinned.v1';
const SORT_KEY = 'predictaline.hierarchy.sort.v1';
const COLLAPSED_KEY = 'predictaline.hierarchy.collapsed.v1';
const FILTERS: { id: FilterId; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'critical', label: 'Critical' }, { id: 'warning', label: 'Warning' },
  { id: 'offline', label: 'Offline' }, { id: 'rul', label: 'RUL < 7 d' }, { id: 'alarms', label: 'Alarms' },
];

const readStore = <T,>(key: string, fallback: T): T => { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; } };
const writeStore = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable: state stays in memory */ } };
const emptyCounts = (): Counts => ({ critical: 0, warning: 0, offline: 0, healthy: 0, unknown: 0 });
const kidsOf = (asset: Asset) => (asset.children || []).map(byId).filter((a): a is Asset => !!a);
const descendants = (asset: Asset): Asset[] => kidsOf(asset).flatMap(child => [child, ...descendants(child)]);
const isMachine = (asset: Asset) => asset.type === 'Machine';
const statusClass = (status: Status) => status === 'unknown' ? 'no-data' : status;
const rulTone = (rul: number | null) => rul == null ? '' : rul < 86400 ? 'critical' : rul < RUL_SOON ? 'warning' : 'healthy';
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const ago = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const prettyFault = (label?: string | null) => label ? label.replace(/_/g, ' ') : '';

const nodeIcon = (asset: Asset) => {
  if (asset.type === 'Sensor') return /temp/i.test(asset.sensorType || asset.name) ? Thermometer : /press/i.test(asset.sensorType || asset.name) ? Gauge : /current|battery/i.test(asset.sensorType || asset.name) ? Zap : Activity;
  return asset.type === 'Plant' ? Building2 : asset.type === 'Site' ? MapPin : asset.type === 'Area' ? Factory : asset.type === 'Line' ? Workflow : asset.type === 'Machine' ? Cpu : asset.type === 'Component' ? Cog : Boxes;
};
const addItems: { kind: HierarchyKind; icon: typeof Building2 }[] = [{ kind: 'Enterprise', icon: Building2 }, { kind: 'Site', icon: MapPin }, { kind: 'Area', icon: Factory }, { kind: 'Work Center', icon: Workflow }, { kind: 'Asset', icon: Cpu }];

function buildRollups(roots: Asset[], fleet: Map<string, FleetAsset>) {
  const rolls = new Map<string, Roll>();
  const visit = (node: Asset, parentFleet?: FleetAsset): Roll => {
    let roll: Roll;
    if (isMachine(node)) {
      const row = fleet.get(node.id);
      const status: Status = row ? row.status : 'unknown';
      const counts = emptyCounts(); counts[status]++;
      roll = { status, alarms: row?.activeAlerts.length || 0, counts, minRul: row?.rulSeconds ?? null, machines: 1, fleet: row };
      kidsOf(node).forEach(child => visit(child, row));
    } else if (node.type === 'Sensor') {
      // A sensor turns amber/red only when an active alarm on its machine names its measurement.
      const key = (node.measurementKey || node.metric || '').toLowerCase();
      const hit = !!parentFleet && !!key && parentFleet.activeAlerts.some(alert => alert.propertyKey.toLowerCase().includes(key));
      const status: Status = !parentFleet ? 'unknown' : parentFleet.status === 'offline' ? 'offline' : hit ? (parentFleet.status === 'critical' ? 'critical' : 'warning') : 'healthy';
      roll = { status, alarms: 0, counts: emptyCounts(), minRul: null, machines: 0 };
    } else {
      const childRolls = kidsOf(node).map(child => visit(child, parentFleet));
      const counts = emptyCounts(); let alarms = 0, machines = 0, minRul: number | null = null;
      for (const child of childRolls) {
        (Object.keys(counts) as Status[]).forEach(key => { counts[key] += child.counts[key]; });
        alarms += child.alarms; machines += child.machines;
        if (child.minRul != null) minRul = minRul == null ? child.minRul : Math.min(minRul, child.minRul);
      }
      const status = childRolls.reduce<Status>((worst, child) => RANK[child.status] > RANK[worst] ? child.status : worst, 'unknown');
      roll = { status, alarms, counts, minRul, machines };
    }
    rolls.set(node.id, roll);
    return roll;
  };
  roots.forEach(root => visit(root));
  return rolls;
}
const machineMatches = (roll: Roll, filter: FilterId) => filter === 'all' || (filter === 'rul' ? roll.minRul != null && roll.minRul < RUL_SOON : filter === 'alarms' ? roll.alarms > 0 : roll.status === filter);

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), intervalMs); return () => window.clearInterval(timer); }, [intervalMs]);
  return now;
}

type Ctx = {
  selected: string; selectedPath: string[]; orderIndex: Map<string, number>; pathEdges: PathEdge[]; rolls: Map<string, Roll>; flash: Set<string>; pinned: Set<string>; now: number;
  isVisible: (id: string) => boolean; isExpanded: (asset: Asset) => boolean; toggle: (id: string) => void; children: (asset: Asset) => Asset[];
  select: (id: string) => void; openMenu: (id: string, x: number, y: number) => void; openAlerts?: (asset: Asset) => void;
};

function Badges({ asset, roll, onAlarms }: { asset: Asset; roll?: Roll; onAlarms?: () => void }) {
  if (!roll) return null;
  const machine = isMachine(asset);
  return <span className="hierarchy-badges">
    {roll.alarms > 0 && (onAlarms
      ? <button type="button" className="hierarchy-alarm" onClick={onAlarms} title={`${plural(roll.alarms, 'active alarm')}. Open alerts`}><BellRing size={9} />{roll.alarms}</button>
      : <span className="hierarchy-alarm" title={plural(roll.alarms, 'active alarm')}><BellRing size={9} />{roll.alarms}</span>)}
    {machine && roll.minRul != null && <span className={'hierarchy-rul ' + rulTone(roll.minRul)} title="Remaining useful life">{formatRul(roll.minRul)}</span>}
    {!machine && asset.type !== 'Sensor' && (roll.counts.critical + roll.counts.warning + roll.counts.offline > 0) && <span className="hierarchy-counts" title={`${roll.counts.critical} critical · ${roll.counts.warning} warning · ${roll.counts.offline} offline · ${roll.counts.healthy} healthy`}>
      {roll.counts.critical > 0 && <b className="critical">{roll.counts.critical}</b>}
      {roll.counts.warning > 0 && <b className="warning">{roll.counts.warning}</b>}
      {roll.counts.offline > 0 && <b className="offline">{roll.counts.offline}</b>}
    </span>}
  </span>;
}

function tooltip(asset: Asset, roll: Roll | undefined, now: number) {
  const status = roll?.status || 'unknown';
  const fleet = roll?.fleet;
  return [
    `${kindOf(asset)} · ${STATUS_LABEL[status]}`,
    fleet && `Health index ${fleet.healthIndex.toFixed(0)}`,
    fleet?.anomalyScore != null && `Anomaly score ${fleet.anomalyScore.toFixed(2)} (raw model score)`,
    fleet?.faultLabel && `Likely fault: ${prettyFault(fleet.faultLabel)}${fleet.faultLabelSource === 'simulated' ? ' (simulated)' : ''}`,
    roll?.minRul != null && `${isMachine(asset) ? 'Remaining life' : 'Lowest remaining life'} ${formatRul(roll.minRul)}`,
    roll && roll.alarms > 0 && plural(roll.alarms, 'active alarm'),
    roll && !isMachine(asset) && roll.machines > 0 && `${plural(roll.machines, 'asset')}: ${roll.counts.healthy} healthy, ${roll.counts.warning} warning, ${roll.counts.critical} critical, ${roll.counts.offline} offline`,
    fleet?.updatedAt && `Updated ${ago(now - Date.parse(fleet.updatedAt))}`,
    asset.topic && `Topic ${asset.topic}`,
  ].filter(Boolean).join('\n');
}

function Row({ asset, depth, ctx }: { asset: Asset; depth: number; ctx: Ctx }) {
  if (!ctx.isVisible(asset.id)) return null;
  const kids = ctx.children(asset);
  const open = kids.length > 0 && ctx.isExpanded(asset);
  const Icon = nodeIcon(asset);
  const roll = ctx.rolls.get(asset.id);
  const status = roll?.status || 'unknown';
  const fleet = roll?.fleet;
  const rowIndex = ctx.orderIndex.get(asset.id) ?? -1;
  const activeColumns = ctx.pathEdges.filter(edge => rowIndex > edge.from && rowIndex <= edge.to && depth >= edge.depth);
  const sub = fleet ? [fleet.faultLabel ? `${fleet.faultLabelSource === 'simulated' ? 'Sim: ' : ''}${prettyFault(fleet.faultLabel)}` : null, fleet.anomalyScore != null ? `Anomaly ${fleet.anomalyScore.toFixed(2)}` : null, `HI ${fleet.healthIndex.toFixed(0)}`].filter(Boolean).join(' · ') : '';
  const classes = ['hierarchy-row', ctx.selected === asset.id && 'selected', ctx.selectedPath.includes(asset.id) && 'in-path', sub && 'has-sub', ctx.flash.has(asset.id) && 'flash flash-' + status].filter(Boolean).join(' ');
  return <div className="hierarchy-node">
    <div data-id={asset.id} className={classes} data-depth={depth} data-status={status} style={{ paddingLeft: 8 + depth * 12, '--depth': depth } as CSSProperties}
      onContextMenu={event => { event.preventDefault(); ctx.openMenu(asset.id, event.clientX, event.clientY); }}>
      {activeColumns.map(edge => <span key={edge.depth} className="hierarchy-active-guides" style={{ left: 4 + (edge.depth - 1) * 12, width: 12 }} aria-hidden="true" />)}
      <button type="button" className="hierarchy-expand" onClick={() => kids.length && ctx.toggle(asset.id)} tabIndex={kids.length ? 0 : -1} aria-expanded={kids.length ? open : undefined} aria-label={(open ? 'Collapse ' : 'Expand ') + asset.name}>
        {kids.length ? <ChevronRight className={'hierarchy-chevron' + (open ? ' open' : '')} size={13} /> : <span />}
      </button>
      <button type="button" className="hierarchy-select" onClick={() => ctx.select(asset.id)} title={tooltip(asset, roll, ctx.now)}>
        <Icon className={'hierarchy-node-icon ' + asset.type.toLowerCase()} size={15} />
        <span className="hierarchy-label"><span className="hierarchy-name">{asset.name}</span>{sub && <small className="hierarchy-sub">{sub}</small>}</span>
        {ctx.pinned.has(asset.id) && <Pin className="hierarchy-pin-mark" size={10} aria-label="Pinned" />}
      </button>
      <Badges asset={asset} roll={roll} onAlarms={ctx.openAlerts ? () => ctx.openAlerts?.(asset) : undefined} />
      <i className={'status-dot ' + statusClass(status)} title={STATUS_LABEL[status]} />
      <button type="button" className="hierarchy-more" aria-label={'Actions for ' + asset.name} onClick={event => { const box = event.currentTarget.getBoundingClientRect(); ctx.openMenu(asset.id, box.right - 4, box.bottom); }}><MoreHorizontal size={14} /></button>
    </div>
    {kids.length > 0 && <div className={'hierarchy-children' + (open ? ' open' : '')} inert={!open}>
      <div className="hierarchy-children-inner">{kids.map(child => <Row key={child.id} asset={child} depth={depth + 1} ctx={ctx} />)}</div>
    </div>}
  </div>;
}

type MenuAction = { key: string; label: string; icon: typeof Eye; run: () => void; hint?: string };
function NodeMenu({ asset, roll, x, y, actions, close }: { asset: Asset; roll?: Roll; x: number; y: number; actions: MenuAction[][]; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const closeRef = useRef(close);
  closeRef.current = close;
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    setPos({ left: Math.max(8, Math.min(x, window.innerWidth - box.width - 8)), top: Math.max(8, Math.min(y + 4, window.innerHeight - box.height - 8)) });
  }, [x, y]);
  useEffect(() => {
    const close = () => closeRef.current();
    const onDown = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) close(); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button') || [])];
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        event.preventDefault();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    ref.current?.querySelector('button')?.focus();
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', close); };
  }, []);
  const status = roll?.status || 'unknown';
  return createPortal(<div ref={ref} className="hierarchy-node-menu" role="menu" style={{ left: pos.left, top: pos.top }}>
    <div className="hierarchy-node-menu-head"><i className={'status-dot ' + statusClass(status)} /><div><strong>{asset.name}</strong><small>{kindOf(asset)} · {STATUS_LABEL[status]}{roll?.minRul != null ? ` · RUL ${formatRul(roll.minRul)}` : ''}</small></div></div>
    {actions.filter(group => group.length).map((group, index) => <div key={index} className="hierarchy-node-menu-group">
      {group.map(({ key, label, icon: Icon, run, hint }) => <button type="button" role="menuitem" key={key} onClick={() => { run(); close(); }}><Icon size={14} /><span>{label}</span>{hint && <em>{hint}</em>}</button>)}
    </div>)}
  </div>, document.body);
}

export default function SidebarNew({ selected, onSelect, onAdd, open, onClose, onOpenTwin, onOpenAlerts, onOpenCondition }: Props) {
  const [collapsed, setCollapsed] = useState(() => readStore<boolean>(COLLAPSED_KEY, false));
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim());
  const hierarchy = useHierarchy('', search);
  const fleet = useFleet();
  const [filter, setFilter] = useState<FilterId>('all');
  const [sort, setSort] = useState<SortId>(() => readStore<SortId>(SORT_KEY, 'tree'));
  const [menu, setMenu] = useState(false);
  const [nodeMenu, setNodeMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [addError, setAddError] = useState('');
  const [expanded, setExpanded] = useState<Set<string> | null>(() => { const saved = readStore<string[] | null>(EXPANDED_KEY, null); return Array.isArray(saved) ? new Set(saved) : null; });
  const [pinned, setPinned] = useState<Set<string>>(() => new Set(readStore<string[]>(PINNED_KEY, [])));
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [, setSocketTick] = useState(0);
  const treeRef = useRef<HTMLDivElement>(null);
  const previousStatus = useRef(new Map<string, Status>());
  const now = useNow(5000);

  useEffect(() => twinStateSocket.listen(() => setSocketTick(value => value + 1)), []);
  useEffect(() => writeStore(COLLAPSED_KEY, collapsed), [collapsed]);
  useEffect(() => writeStore(SORT_KEY, sort), [sort]);
  useEffect(() => writeStore(PINNED_KEY, [...pinned]), [pinned]);
  useEffect(() => { if (expanded) writeStore(EXPANDED_KEY, [...expanded]); }, [expanded]);

  // Rollups always use the full hierarchy, so badges and counts stay right while searching.
  const fleetRows = fleet.data || [];
  const fleetById = new Map(fleetRows.map(row => [row.assetUuid, row]));
  const roots = assets.filter(asset => !asset.parent || !byId(asset.parent));
  const rolls = buildRollups(roots, fleetById);
  const machineRolls = assets.filter(isMachine).map(asset => rolls.get(asset.id)).filter((roll): roll is Roll => !!roll);
  const chipCount: Record<FilterId, number> = {
    all: machineRolls.length,
    critical: machineRolls.filter(roll => roll.status === 'critical').length,
    warning: machineRolls.filter(roll => roll.status === 'warning').length,
    offline: machineRolls.filter(roll => roll.status === 'offline').length,
    rul: machineRolls.filter(roll => roll.minRul != null && roll.minRul < RUL_SOON).length,
    alarms: machineRolls.filter(roll => roll.alarms > 0).length,
  };
  const statusSignature = [...rolls].map(([id, roll]) => id + ':' + roll.status).join('|');
  useEffect(() => {
    const changed: string[] = [];
    rolls.forEach((roll, id) => { const before = previousStatus.current.get(id); if (before && before !== 'unknown' && before !== roll.status && roll.status !== 'unknown') changed.push(id); previousStatus.current.set(id, roll.status); });
    if (!changed.length) return;
    setFlash(new Set(changed));
    const timer = window.setTimeout(() => setFlash(new Set()), 2000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusSignature]);

  const plants = (hierarchy.data || []).map(node => byId(node.id)).filter((node): node is Asset => !!node);
  useEffect(() => {
    if (expanded === null && plants.length) setExpanded(new Set(assets.filter(asset => asset.children?.length && !isMachine(asset)).map(asset => asset.id)));
  }, [expanded, plants.length]);
  const expandedSet = expanded || new Set<string>();
  const branchIds = assets.filter(asset => asset.children?.length).map(asset => asset.id);
  const toggle = (id: string) => setExpanded(previous => { const next = new Set(previous || []); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const selectedAsset = byId(selected);
  const selectedRoll = selectedAsset ? rolls.get(selectedAsset.id) : undefined;

  const requestAdd = (kind: HierarchyKind) => {
    if (kind !== 'Enterprise' && (!selectedAsset || !parentTypes[kind].includes(selectedAsset.type))) {
      const allowed = parentTypes[kind].map(type => type === 'Plant' ? 'Enterprise' : type === 'Line' ? 'Work Center' : type).join(' or ');
      setAddError('Select a ' + allowed + ' in the hierarchy before adding ' + kind + '.'); return;
    }
    setAddError(''); onAdd(kind); setMenu(false); onClose();
  };

  const allowedIds = search ? new Set<string>() : undefined;
  if (allowedIds) { const collect = (nodes: typeof hierarchy.data) => nodes?.forEach(node => { allowedIds.add(node.id); collect(node.children); }); collect(hierarchy.data); }
  const filterIds = filter === 'all' ? null : (() => {
    const ids = new Set<string>();
    const walk = (node: Asset): boolean => {
      if (isMachine(node)) {
        const roll = rolls.get(node.id);
        const ok = !!roll && machineMatches(roll, filter);
        if (ok) [node, ...descendants(node)].forEach(item => ids.add(item.id));
        return ok;
      }
      const any = kidsOf(node).map(walk).some(Boolean);
      if (any) ids.add(node.id);
      return any;
    };
    plants.forEach(walk);
    return ids;
  })();
  const sortKids = (list: Asset[]) => sort === 'tree' ? list : [...list].sort((a, b) => {
    const ra = rolls.get(a.id), rb = rolls.get(b.id);
    if (!ra || !rb) return 0;
    if (sort === 'worst') return (RANK[rb.status] - RANK[ra.status]) || (rb.alarms - ra.alarms);
    return (ra.minRul ?? Number.MAX_VALUE) - (rb.minRul ?? Number.MAX_VALUE);
  });
  const sortedPlants = sortKids(plants);
  const selectedPath = selectedAsset ? assetPath(selectedAsset).map(node => node.id) : [];
  const ordered: string[] = [];
  const walkOrder = (node: Asset) => { ordered.push(node.id); sortKids(kidsOf(node)).forEach(walkOrder); };
  sortedPlants.forEach(walkOrder);
  const orderIndex = new Map(ordered.map((id, index) => [id, index]));
  const pathEdges: PathEdge[] = selectedPath.slice(1).map((id, index) => ({ depth: index + 1, from: orderIndex.get(selectedPath[index]) ?? -1, to: orderIndex.get(id) ?? -1 }));

  useEffect(() => { if (selectedAsset) setExpanded(previous => new Set([...(previous || []), ...assetPath(selectedAsset).slice(0, -1).map(node => node.id)])); }, [selected, selectedAsset]);
  // Bring the selected row into view once its branch has finished opening.
  useEffect(() => {
    if (!selected || collapsed) return;
    const timer = window.setTimeout(() => {
      const row = treeRef.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(selected)}"]`);
      row?.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [selected, collapsed]);

  const flash2s = (text: string) => { setNotice(text); window.setTimeout(() => setNotice(current => current === text ? '' : current), 2000); };
  const choose = (id: string) => { onSelect(id); onClose(); };
  const openAlertsFor = onOpenAlerts ? (asset: Asset) => { onOpenAlerts([asset.id, ...descendants(asset).map(item => item.id)], asset.name); onClose(); } : undefined;
  const ctx: Ctx = {
    selected, selectedPath, orderIndex, pathEdges, rolls, flash, pinned, now,
    isVisible: id => (!allowedIds || allowedIds.has(id)) && (!filterIds || filterIds.has(id)),
    isExpanded: asset => expandedSet.has(asset.id) || Boolean(search) || (filter !== 'all' && !isMachine(asset)),
    toggle, children: asset => sortKids(kidsOf(asset)), select: choose,
    openMenu: (id, x, y) => setNodeMenu({ id, x, y }), openAlerts: openAlertsFor,
  };

  const menuAsset = nodeMenu ? byId(nodeMenu.id) : undefined;
  const menuActions = (asset: Asset): MenuAction[][] => {
    const roll = rolls.get(asset.id);
    const branch = kidsOf(asset).length > 0;
    const isOpen = expandedSet.has(asset.id);
    const copyText = (text: string, label: string) => { void navigator.clipboard?.writeText(text).then(() => flash2s(`${label} copied`), () => flash2s('Copy failed')); };
    return [
      [
        { key: 'open', label: 'Open details', icon: Eye, run: () => choose(asset.id) },
        ...(onOpenTwin ? [{ key: 'twin', label: 'Open digital twin', icon: Box, run: () => { onOpenTwin(asset.id, isMachine(asset) ? '3D' : 'Graph'); onClose(); } }] : []),
        ...(onOpenTwin && isMachine(asset) ? [{ key: 'whatif', label: 'Run what-if', icon: FlaskConical, run: () => { onOpenTwin(asset.id, 'What-if'); onClose(); } }] : []),
        ...(openAlertsFor ? [{ key: 'alerts', label: 'View alerts', icon: BellRing, hint: roll?.alarms ? `${roll.alarms} active` : undefined, run: () => openAlertsFor(asset) }] : []),
        ...(onOpenCondition ? [{ key: 'condition', label: 'Condition monitoring', icon: LineChart, run: () => { onOpenCondition(asset.id); onClose(); } }] : []),
      ],
      [
        ...(branch ? [{ key: 'branch', label: isOpen ? 'Collapse branch' : 'Expand whole branch', icon: isOpen ? ChevronsDownUp : ChevronsUpDown, run: () => setExpanded(previous => {
          const next = new Set(previous || []);
          const ids = [asset, ...descendants(asset)].filter(item => item.children?.length).map(item => item.id);
          if (isOpen) ids.forEach(id => next.delete(id)); else ids.forEach(id => next.add(id));
          return next;
        }) }] : []),
        { key: 'pin', label: pinned.has(asset.id) ? 'Unpin' : 'Pin to top', icon: pinned.has(asset.id) ? PinOff : Pin, run: () => setPinned(previous => { const next = new Set(previous); if (next.has(asset.id)) next.delete(asset.id); else next.add(asset.id); return next; }) },
        ...(asset.topic ? [{ key: 'topic', label: 'Copy MQTT topic', icon: Copy, run: () => copyText(asset.topic!, 'MQTT topic') }] : []),
        { key: 'id', label: asset.code ? 'Copy asset ID' : 'Copy node ID', icon: Copy, run: () => copyText(asset.code || asset.id, asset.code ? 'Asset ID' : 'Node ID') },
      ],
    ];
  };

  const pinnedAssets = [...pinned].map(byId).filter((asset): asset is Asset => !!asset);
  const lastReading = fleetRows.reduce((latest, row) => row.updatedAt ? Math.max(latest, Date.parse(row.updatedAt)) : latest, 0);
  const stale = lastReading > 0 && now - lastReading > STALE_MS;
  const socketLive = twinStateSocket.status.connected;
  const live = fleet.isError ? { cls: 'critical', label: 'Unavailable', detail: 'Twin State API is not responding' }
    : !fleet.data ? { cls: 'no-data', label: 'Connecting…', detail: 'Waiting for Twin State' }
    : { cls: stale ? 'warning' : 'healthy', label: stale ? 'Stale data' : 'Online', detail: `${lastReading ? 'Last reading ' + ago(now - lastReading) : 'No readings yet'} · ${socketLive ? 'live stream on' : 'refresh every 5 s'}` };
  const sensorCount = assets.filter(asset => asset.type === 'Sensor').length;
  const openFiltered = (next: FilterId) => { setCollapsed(false); setFilter(next); };

  return <><div className={'sidebar-backdrop ' + (open ? 'show' : '')} onClick={onClose} />
    <aside className={'sidebar hierarchy-sidebar ' + (open ? 'open' : '') + (collapsed ? ' hierarchy-collapsed' : '')} aria-label="Asset hierarchy">
      <div className="hierarchy-header">
        <div><Layers3 size={17} /><strong>Asset Hierarchy</strong></div>
        <button type="button" className="hierarchy-collapse-toggle" onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? 'Open asset hierarchy' : 'Close asset hierarchy'} aria-expanded={!collapsed} title={collapsed ? 'Open asset hierarchy' : 'Close asset hierarchy'}><ChevronLeft className="hierarchy-collapse-icon" size={17} /></button>
        <button type="button" className="icon-button mobile-only" onClick={onClose} aria-label="Close hierarchy"><X size={17} /></button>
      </div>

      <div className="hierarchy-rail" inert={!collapsed} aria-hidden={!collapsed}>
        <span className={'status-dot ' + live.cls} title={`Twin State: ${live.label}`} />
        {(['critical', 'warning', 'offline'] as const).map(id => <button type="button" key={id} className={'hierarchy-rail-stat ' + id + (chipCount[id] ? '' : ' zero')} onClick={() => openFiltered(id)} title={`${chipCount[id]} ${STATUS_LABEL[id].toLowerCase()}. Show them`}><i className={'status-dot ' + id} /><b>{chipCount[id]}</b></button>)}
        <button type="button" className={'hierarchy-rail-stat alarms' + (chipCount.alarms ? '' : ' zero')} onClick={() => openFiltered('alarms')} title={`${chipCount.alarms} assets with alarms. Show them`}><BellRing size={13} /><b>{chipCount.alarms}</b></button>
      </div>

      <div className="hierarchy-body" inert={collapsed}>
        <div className="hierarchy-tools">
          <div className="search-box"><Search size={14} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search assets, sensors..." aria-label="Search hierarchy" />{query && <button type="button" className="hierarchy-clear" onClick={() => setQuery('')} aria-label="Clear search"><X size={12} /></button>}</div>
          <div className="hierarchy-add-wrap"><button type="button" className="add-small" aria-label="Add to hierarchy" aria-expanded={menu} onClick={() => { setMenu(!menu); setAddError(''); }}><Plus size={16} /></button>{menu && <div className="hierarchy-add-menu"><strong>Existing enterprises</strong>{plants.map(plant => <button type="button" key={plant.id} onClick={() => { onSelect(plant.id); setMenu(false); onClose(); }}><Building2 size={15} /> {plant.name}</button>)}<div className="menu-divider" /><strong>Add to hierarchy</strong>{addItems.map(({ kind, icon: Icon }) => <button type="button" key={kind} onClick={() => requestAdd(kind)}><Icon size={15} /> Add {kind}</button>)}<div className="menu-divider" /><button type="button" onClick={() => { setExpanded(new Set(branchIds)); setMenu(false); }}><ChevronsUpDown size={15} /> Expand all</button><button type="button" onClick={() => { setExpanded(new Set()); setMenu(false); }}><ChevronsDownUp size={15} /> Collapse all</button>{addError && <p className="hierarchy-add-error" role="alert">{addError}</p>}</div>}</div>
        </div>
        <div className="hierarchy-filters" role="toolbar" aria-label="Filter by condition">
          {FILTERS.map(({ id, label }) => <button type="button" key={id} className={'hierarchy-chip ' + id + (filter === id ? ' on' : '') + (id !== 'all' && !chipCount[id] ? ' zero' : '')} aria-pressed={filter === id} onClick={() => setFilter(filter === id && id !== 'all' ? 'all' : id)}>
            {id !== 'all' && id !== 'rul' && id !== 'alarms' && <i className={'status-dot ' + id} />}{label}<b>{chipCount[id]}</b>
          </button>)}
        </div>
        <div className="hierarchy-meta">
          <span>{plural(chipCount.all, 'asset')} · {plural(sensorCount, 'sensor')}</span>
          <label className="hierarchy-sort">Sort <select value={sort} onChange={event => setSort(event.target.value as SortId)} aria-label="Sort hierarchy"><option value="tree">Tree order</option><option value="worst">Worst first</option><option value="rul">Lowest RUL</option></select></label>
        </div>
        <div ref={treeRef} className={'tree hierarchy-tree' + (scrolled ? ' scrolled' : '')} onScroll={event => { setScrolled(event.currentTarget.scrollTop > 2); if (nodeMenu) setNodeMenu(null); }}>
          {pinnedAssets.length > 0 && <div className="hierarchy-pinned">
            <small>PINNED</small>
            {pinnedAssets.map(asset => { const Icon = nodeIcon(asset); const roll = rolls.get(asset.id); const status = roll?.status || 'unknown'; return <div key={asset.id} className={'hierarchy-row hierarchy-pinned-row' + (selected === asset.id ? ' selected' : '')} data-depth={0} onContextMenu={event => { event.preventDefault(); setNodeMenu({ id: asset.id, x: event.clientX, y: event.clientY }); }}>
              <button type="button" className="hierarchy-select" onClick={() => choose(asset.id)} title={tooltip(asset, roll, now)}><Icon className={'hierarchy-node-icon ' + asset.type.toLowerCase()} size={14} /><span className="hierarchy-label"><span className="hierarchy-name">{asset.name}</span><small className="hierarchy-sub">{assetPath(asset).slice(0, -1).map(node => node.name).join(' › ') || kindOf(asset)}</small></span></button>
              <Badges asset={asset} roll={roll} onAlarms={openAlertsFor ? () => openAlertsFor(asset) : undefined} />
              <i className={'status-dot ' + statusClass(status)} title={STATUS_LABEL[status]} />
              <button type="button" className="hierarchy-more" aria-label={'Actions for ' + asset.name} onClick={event => { const box = event.currentTarget.getBoundingClientRect(); setNodeMenu({ id: asset.id, x: box.right - 4, y: box.bottom }); }}><MoreHorizontal size={14} /></button>
            </div>; })}
          </div>}
          {hierarchy.isPending ? <div className="hierarchy-skeleton" aria-label="Loading hierarchy">{[0, 1, 2, 3, 4].map(index => <span key={index} style={{ marginLeft: index * 12 }} />)}</div>
            : hierarchy.isError ? <p className="hierarchy-add-error" role="alert">{apiErrorText(hierarchy.error)}</p>
            : sortedPlants.length && (!filterIds || filterIds.size) ? sortedPlants.map(plant => <Row key={plant.id} asset={plant} depth={0} ctx={ctx} />)
            : <div className="hierarchy-empty">{filterIds ? <>No assets match “{FILTERS.find(item => item.id === filter)?.label}”.<button type="button" onClick={() => setFilter('all')}>Show all</button></> : search ? 'No matching assets.' : 'No hierarchy yet. Use + to add an enterprise.'}</div>}
        </div>
        <div className="hierarchy-footer">
          <div className="hierarchy-selection"><small>SELECTED NODE</small><strong>{selectedAsset?.name || 'Nothing selected'}</strong>
            <span>{selectedAsset ? [kindOf(selectedAsset), STATUS_LABEL[selectedRoll?.status || 'unknown'], selectedRoll?.minRul != null ? 'RUL ' + formatRul(selectedRoll.minRul) : '', selectedRoll?.alarms ? plural(selectedRoll.alarms, 'alarm') : ''].filter(Boolean).join(' · ') : 'Pick a node in the tree'}</span></div>
          <div className={'hierarchy-live ' + live.cls} title={live.detail}><span className={'status-dot ' + live.cls} /><strong>Twin State</strong><span>{live.label}</span><small>{live.detail}</small></div>
        </div>
        <div className={'hierarchy-notice' + (notice ? ' show' : '')} role="status">{notice}</div>
      </div>
    </aside>
    {nodeMenu && menuAsset && <NodeMenu key={nodeMenu.id + nodeMenu.x + nodeMenu.y} asset={menuAsset} roll={rolls.get(menuAsset.id)} x={nodeMenu.x} y={nodeMenu.y} actions={menuActions(menuAsset)} close={() => setNodeMenu(null)} />}
  </>;
}

