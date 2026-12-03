import type { ComponentType } from 'react'
import { Cpu, Gauge, Timer } from 'lucide-react'
import { ShellTabs, ViewHeader, type ShellTab } from '../components/ui'
import { useViewPlace } from '../lib/viewPlace'
import { MachineTab } from './hardware/MachineTab'
import { BenchTab } from './hardware/bench/BenchTab'
import { SpeedView } from './SpeedView'

const RankingTab = () => <SpeedView embedded />

const TABS: (ShellTab<string> & { View: ComponentType })[] = [
  { value: 'machine', label: 'Machine', icon: <Cpu />, View: MachineTab },
  { value: 'bench', label: 'Benchmarks', icon: <Timer />, View: BenchTab },
  { value: 'speed', label: 'Speed ranking', icon: <Gauge />, View: RankingTab }
]

export function HardwareView() {
  const [tab, setTab] = useViewPlace<string>('hardware.tab', 'machine')
  const { View } = TABS.find((t) => t.value === tab) ?? TABS[0]
  return (
    <div className="flex h-full flex-col gap-3 p-5 phone:p-3">
      <ViewHeader title="Hardware" />
      <ShellTabs value={tab} options={TABS} onChange={setTab} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <View />
      </div>
    </div>
  )
}
