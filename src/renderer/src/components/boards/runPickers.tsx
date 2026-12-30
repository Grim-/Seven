import { useMemo } from 'react'
import { boardFlags } from '@shared/game/logicBoards/boardFlags'
import type { Storyboard } from '@shared/game/storyboards'
import { useWorldFlagNames } from '../game/useWorldFlagNames'
import { actorOptions, useWorldActors } from '../nodeGraph/portEditors/logic/worldActors'
import { BrowsePick, ChipInput } from '../ui'

/** Who or what sets a run off: anyone and anything of a World (of every World with none given), or the id of something only there in play. */
export function TriggererPick({ world, value, placeholder, onChange }: { world: string; value: string; placeholder: string; onChange: (id: string) => void }) {
  const actors = useWorldActors()
  const options = useMemo(() => actorOptions(world ? actors.filter((a) => a.world === world) : actors), [actors, world])
  return <BrowsePick value={value || null} options={options} placeholder={placeholder} searchable allowCustom onChange={(id) => onChange(id?.trim() ?? '')} />
}

/** The flags that are on in a test run: the board's own are offered first, then its World's; any other can be typed. */
export function RunFlagsPick({ board, world, value, onChange }: { board: Storyboard; world: string; value: string[]; onChange: (flags: string[]) => void }) {
  const own = useMemo(() => boardFlags(board), [board])
  const known = useWorldFlagNames(world || undefined)
  const suggestions = useMemo(() => [...new Set([...own, ...known])], [own, known])
  return <ChipInput value={value} suggestions={suggestions} limit={suggestions.length} placeholder="Flags that are on" onChange={onChange} />
}
