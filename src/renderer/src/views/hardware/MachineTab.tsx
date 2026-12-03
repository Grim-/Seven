import { RefreshCw } from 'lucide-react'
import { Button, Fact, FactGrid, LogBox, Panel } from '../../components/ui'
import { formatBytes, formatRelative } from '../../lib/format'
import { useSystemStats } from '../../lib/systemStats'
import { HardwareCard } from './HardwareCard'
import { useMachineFacts } from './useMachineFacts'

const LIVE_EVERY = 2000

const share = (part: number | null, whole: number | null) => (part !== null && whole ? part / whole : null)
const used = (part: number | null, whole: number | null) => (part !== null && whole ? `${formatBytes(part)} / ${formatBytes(whole)}` : '—')

export function MachineTab() {
  const { facts, reading, refresh } = useMachineFacts()
  const live = useSystemStats(LIVE_EVERY)
  const gpus = facts?.gpus ?? []
  const vram = { value: share(live?.vramUsed ?? null, live?.vramTotal ?? null), text: used(live?.vramUsed ?? null, live?.vramTotal ?? null) }
  const cpu = facts?.cpu
  const cpuNow = live?.cpu ?? null

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
        <HardwareCard
          label="Processor"
          title={cpu?.model ?? '…'}
          detail={cpu ? [`${cpu.cores} threads`, cpu.speedMhz ? `${(cpu.speedMhz / 1000).toFixed(1)} GHz` : null, `${cpu.platform} ${cpu.arch}`].filter(Boolean).join(' · ') : undefined}
          meter={{ value: cpuNow === null ? null : cpuNow / 100, text: cpuNow === null ? '—' : `${cpuNow}%` }}
        />
        <HardwareCard
          label="Memory"
          title={facts ? formatBytes(facts.ramTotal) : '…'}
          detail={live ? `Seven uses ${formatBytes(live.engineRss)}` : undefined}
          meter={{ value: share(live?.ramUsed ?? null, live?.ramTotal ?? null), text: used(live?.ramUsed ?? null, live?.ramTotal ?? null) }}
        />
        {gpus.map((g, i) => (
          <HardwareCard
            key={`${g.name}-${i}`}
            label={gpus.length > 1 ? `GPU ${i + 1}` : 'GPU'}
            title={g.name}
            detail={g.memoryBytes ? `${formatBytes(g.memoryBytes)} memory` : undefined}
            meter={gpus.length === 1 ? vram : undefined}
          />
        ))}
        {gpus.length > 1 && <HardwareCard label="GPU memory" title="All GPUs" meter={vram} />}
        {facts && !gpus.length && <HardwareCard label="GPU" title="No NVIDIA driver found" detail="Other devices show under Devices" />}
      </div>

      <Panel
        title="Software"
        meta={facts ? `read ${formatRelative(facts.readAt)}` : undefined}
        loading={!facts || reading}
        actions={
          <Button variant="ghost" size="sm" icon={<RefreshCw />} disabled={reading} onClick={refresh} title="Read the drivers and build again">
            Refresh
          </Button>
        }
      >
        {facts && (
          <FactGrid>
            <Fact label="llama-server">{facts.build?.label ?? 'None active'}</Fact>
            <Fact label="llama-bench">{facts.benchProgram ? 'Included' : 'Missing from this build'}</Fact>
            <Fact label="Driver CUDA">{facts.cuda ? facts.cuda.join('.') : '—'}</Fact>
            <Fact label="Compute capability">{facts.computeCaps.length ? facts.computeCaps.join(', ') : '—'}</Fact>
            <Fact label="Vulkan">{facts.vulkan ? 'Yes' : 'No'}</Fact>
          </FactGrid>
        )}
      </Panel>

      {facts?.devices && (
        <Panel title="Devices" meta={facts.build?.label ?? undefined} collapsible defaultOpen={false}>
          <LogBox lines={facts.devices.split(/\r?\n/)} />
        </Panel>
      )}
    </div>
  )
}
