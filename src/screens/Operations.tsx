import { useState } from 'react';
import { Maintenance } from './Maintenance';
import { Production } from './Production';

/** Operations = what to repair (work orders) + how the machines are producing (OEE). */
export function Operations({ select }: { select: (id: string) => void }) {
  const [tab, setTab] = useState<'Maintenance' | 'Production'>('Maintenance');
  return <>
    <div className="subtabs scroll-tabs">{(['Maintenance', 'Production'] as const).map(x =>
      <button className={tab === x ? 'on' : ''} onClick={() => setTab(x)} key={x}>{x === 'Maintenance' ? 'Maintenance · work orders' : 'Production · OEE'}</button>)}</div>
    {tab === 'Maintenance' ? <Maintenance select={select} /> : <Production select={select} />}
  </>;
}
