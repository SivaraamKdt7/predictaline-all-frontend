import { useEffect, useState } from 'react';
import { Box, GitBranch, ScanEye } from 'lucide-react';
import TwinGraph from './TwinGraphDynamic';
import Twin3D from './Twin3D';
import { TwinInsights } from './TwinInsights';
import { TwinWorkspace, type WorkspaceTab } from './workspace/TwinWorkspace';
import './twin.css';

/** Views the rest of the app can ask for (hierarchy quick actions use these names). */
type RequestedView = '3D' | 'Graph' | 'What-if';
type View = 'Twin' | 'Plant' | 'Scene';
type Props = { selected: string; select: (id: string) => void; initialView?: RequestedView; viewRequest?: number };

const VIEWS: { id: View; label: string; icon: typeof Box; hint: string }[] = [
  { id: 'Twin', label: 'Twin', icon: ScanEye, hint: 'Live machine: diagnose, predict, simulate, act' },
  { id: 'Plant', label: 'Plant', icon: GitBranch, hint: 'Plant hierarchy and connections' },
  { id: 'Scene', label: 'Scene editor', icon: Box, hint: 'Place 3D models and bind sensors to parts' },
];
const toView = (requested: RequestedView): View => requested === 'Graph' ? 'Plant' : 'Twin';
const toTab = (requested: RequestedView): WorkspaceTab => requested === 'What-if' ? 'simulate' : 'diagnose';

export default function DigitalTwin({ selected, select, initialView = '3D', viewRequest = 0 }: Props) {
  const [view, setView] = useState<View>(toView(initialView));
  const [tab, setTab] = useState<WorkspaceTab>(toTab(initialView));
  // A quick action in the hierarchy (e.g. "Run what-if") can ask for a view while this screen is open.
  useEffect(() => { setView(toView(initialView)); setTab(toTab(initialView)); }, [initialView, viewRequest]);
  const hint = VIEWS.find(v => v.id === view)?.hint;
  return <div className={'twin-screen dt-screen ' + (view === 'Twin' ? 'is-twin' : view === 'Scene' ? 'is-3d' : 'is-graph')}>
    <div className="dt-topbar">
      <div className="dt-title"><small>DIGITAL TWIN</small><span>{hint}</span></div>
      <div className="twin-view-switch" role="group" aria-label="Digital Twin view">
        {VIEWS.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={view === id ? 'active' : ''} aria-pressed={view === id} onClick={() => setView(id)}><Icon size={13} /> {label}</button>)}
      </div>
    </div>
    {view === 'Twin' && <TwinWorkspace key={`${tab}-${viewRequest}`} selected={selected} select={select} initialTab={tab} onEditScene={() => setView('Scene')} />}
    {view === 'Scene' && <div className="dt-stage"><div className="dt-canvas"><Twin3D selectedAssetId={selected} /></div></div>}
    {view === 'Plant' && <div className="dt-graph">
      <TwinGraph selected={selected} select={select} />
      <TwinInsights selected={selected} select={select} layout="strip" />
    </div>}
  </div>;
}
