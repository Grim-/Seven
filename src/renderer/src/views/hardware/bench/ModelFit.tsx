import type { MachineFacts, ModelEntry } from '@shared/types'
import { Meter } from '../../../components/ui'
import { formatBytes } from '../../../lib/format'
import { modelBytes } from '../../../store/models'

/** How the model's file compares with the GPU's memory, which decides how much of it can be offloaded. */
export function ModelFit({ model, facts }: { model: ModelEntry; facts: MachineFacts | null }) {
  const size = modelBytes(model)
  const gpu = facts?.gpus?.[0]?.memoryBytes ?? null
  const layers = model.info?.layers ?? null
  return (
    <div className="grid min-w-0 flex-1 grid-cols-[auto_minmax(10rem,1fr)] items-center gap-x-5 gap-y-1 phone:grid-cols-1">
      <span className="flex gap-4 font-ui text-[12px] text-dim">
        <span>
          <span className="font-data text-ink">{formatBytes(size)}</span> file
        </span>
        {layers !== null && (
          <span>
            <span className="font-data text-ink">{layers}</span> layers
          </span>
        )}
      </span>
      {gpu ? (
        <Meter label="Of GPU memory" value={Math.min(1, size / gpu)} text={size > gpu ? `${(size / gpu).toFixed(1)}× the ${formatBytes(gpu)} GPU` : `${formatBytes(size)} / ${formatBytes(gpu)}`} />
      ) : (
        <span className="font-ui text-[12px] text-faint">{facts ? 'No NVIDIA GPU found' : '…'}</span>
      )}
    </div>
  )
}
