import { DoorOpen } from 'lucide-react'
import type { CharacterSheet } from '@shared/types'
import { Button, askConfirm } from '../../ui'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { failed } from '../../../lib/notify'
import { cn } from '../../../lib/cn'

export function InSave({ sheet, className }: { sheet: CharacterSheet; className?: string }) {
  const save = useLive(() => engine('saves.get', { id: sheet.save ?? '' }), 'saves.changed')
  const worlds = useLive(() => engine('worlds.list'), 'worlds.changed')
  const world = worlds?.find((w) => w.id === save?.world)
  const takeOut = () =>
    askConfirm(
      `Take ${sheet.title} out of ${save?.name ?? 'the save'}?`,
      'Their game state comes with them onto this sheet, and they leave that world.',
      'Take out',
      () => void engine('saves.takeOut', { sheet: sheet.id }).catch(failed('Could not take them out'))
    )
  return (
    <div className={cn('flex min-w-0 items-center gap-2 border border-tint-purple/40 bg-tint-purple/[0.05] px-3 py-1 text-[12px]', className)}>
      <span className="text-dim">Playing in</span>
      <span className="truncate font-semibold text-ink">{save?.name ?? sheet.save}</span>
      {world && <span className="truncate text-dim">· {world.name}</span>}
      <span className="flex-1" />
      <Button size="sm" variant="ghost" icon={<DoorOpen />} onClick={takeOut}>
        Take out of this save
      </Button>
    </div>
  )
}
