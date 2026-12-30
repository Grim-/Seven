import { X } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { showName } from '@shared/ids'
import { failed } from '../../../lib/notify'
import { allWork, cancelWork, useWork } from '../../../store/work'
import { Button } from '../../ui/Button'
import { LoadingScreen } from '../../ui/LoadingScreen'
import { useShownWork, workAmount, workProgress } from '../../work/shownWork'

/**
 * Covers the entire map studio canvas and floating slates (`z-[60]`) with `LoadingScreen` while heavy
 * map-mutating work (`blocking: true`) is running on `mapId`:
 * - Explicit heavy actions (`immediate: true`, e.g. Mutate, Generate, Stamp) show immediately (0ms) so the
 *   UI never looks frozen on slower PCs.
 * - Background/batched actions (e.g. bulk tile painting) show once they exceed `WORK_SHOWN_AFTER_MS` (400ms)
 *   so fast small edits never flash it.
 */
export function MapBusyOverlay({ mapId, mapName, heading }: { mapId: string; mapName: string; heading?: string }) {
  const immediate = useWork(
    useShallow((s) =>
      allWork(s).filter((item) => item.blocking && item.immediate && item.state === 'running' && item.subject === mapId)
    )
  )
  const delayed = useShownWork((item) => item.blocking && item.state === 'running' && item.subject === mapId)

  // Merge immediate + delayed running items without duplicates, preferring detailed engine progress items when active.
  const byId = new Map(immediate.map((i) => [i.id, i]))
  for (const item of delayed) byId.set(item.id, item)
  const allRunning = [...byId.values()]
  if (!allRunning.length) return null

  const detailed = allRunning.filter((i) => i.total !== null || i.cancellable)
  const shown = detailed.length > 0 ? detailed : allRunning
  const cancellable = allRunning.filter((item) => item.cancellable)

  return (
    <LoadingScreen
      title={showName(mapName)}
      heading={heading ?? `Updating ${showName(mapName)}`}
      progress={workProgress(shown)}
      className="absolute inset-0 z-[60] tone-ground/85 backdrop-blur-xs"
      steps={shown.map((item) => ({
        label: item.label,
        done: false,
        detail: [workAmount(item), item.phase].filter(Boolean).join(' · ') || undefined
      }))}
      actions={
        cancellable.length > 0 ? (
          <Button
            size="sm"
            variant="danger"
            icon={<X className="h-3.5 w-3.5" />}
            onClick={() => {
              for (const item of cancellable) void cancelWork(item).catch(failed(`Could not stop ${item.label}`))
            }}
          >
            Stop
          </Button>
        ) : undefined
      }
    />
  )
}
