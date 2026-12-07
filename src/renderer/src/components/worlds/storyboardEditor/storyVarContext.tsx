import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { extractStoryboardVars, formatStoryVarLabel, type Storyboard } from '@shared/game/storyboards'
import type { BrowseOption } from '../../ui'

export interface StoryVarHintEntry {
  key: string
  label: string
  source: 'Input' | 'Graph' | 'Actor' | 'Flag'
  detail?: string
}

const BUILTIN_ACTOR_VARS: readonly StoryVarHintEntry[] = [
  { key: 'player.name', label: 'Player Name', source: 'Actor', detail: 'Active hero display name' },
  { key: 'player.sheet', label: 'Player Sheet', source: 'Actor', detail: 'Active hero sheet ID' },
  { key: 'party.leader.name', label: 'Party Leader Name', source: 'Actor', detail: 'Leading party member name' },
  { key: 'party.count', label: 'Party Size', source: 'Actor', detail: 'Number of members in party' }
]

const StoryVarContext = createContext<readonly StoryVarHintEntry[]>(BUILTIN_ACTOR_VARS)

export function useStoryVarEntries(): readonly StoryVarHintEntry[] {
  return useContext(StoryVarContext)
}

export function buildStoryVarEntries(
  board: Storyboard | null | undefined,
  flagOptions: readonly BrowseOption[] = []
): StoryVarHintEntry[] {
  const seen = new Set<string>()
  const out: StoryVarHintEntry[] = []

  const add = (entry: StoryVarHintEntry) => {
    const k = entry.key.trim()
    if (!k || seen.has(k)) return
    seen.add(k)
    out.push({ ...entry, key: k })
  }

  // 1. Declared Board Inputs first
  for (const p of board?.inputs ?? []) {
    if (!p.key.trim()) continue
    add({
      key: p.key,
      label: p.label?.trim() || formatStoryVarLabel(p.key),
      source: 'Input',
      detail: p.defaultValue ? `Board input · default: ${p.defaultValue}` : `Board input (${p.kind})`
    })
  }

  // 2. Variables written or read in the current graph
  if (board) {
    for (const n of board.nodes) {
      if ((n.kind === 'character_setup' || n.kind === 'character_creator') && n.data.targetVarName?.trim()) {
        const vk = n.data.targetVarName.trim()
        add({ key: vk, label: formatStoryVarLabel(vk), source: 'Graph', detail: `Selected character from "${n.title}"` })
        add({ key: `${vk}.name`, label: `${formatStoryVarLabel(vk)} Name`, source: 'Graph', detail: `Display name of {{${vk}}}` })
        add({ key: `${vk}.sheet`, label: `${formatStoryVarLabel(vk)} Sheet`, source: 'Graph', detail: `Sheet ID of {{${vk}}}` })
      }
      if (n.kind === 'agent_turn') {
        const replyVar = n.data.outputVar?.trim() || 'agent_reply'
        const sheetVar = n.data.outputSheetVar?.trim() || 'created_sheet'
        add({ key: replyVar, label: formatStoryVarLabel(replyVar), source: 'Graph', detail: `Agent reply from "${n.title}"` })
        add({ key: sheetVar, label: formatStoryVarLabel(sheetVar), source: 'Graph', detail: `Sheet created by "${n.title}"` })
      }
    }
    const { reads, writes } = extractStoryboardVars(board)
    for (const k of writes) {
      add({ key: k, label: formatStoryVarLabel(k), source: 'Graph', detail: 'Written in this storyboard' })
    }
    for (const k of reads) {
      add({ key: k, label: formatStoryVarLabel(k), source: 'Graph', detail: 'Referenced in this storyboard' })
    }
  }

  // 3. Built-in actor expressions
  for (const b of BUILTIN_ACTOR_VARS) add(b)

  // 4. World / live flags
  for (const f of flagOptions) {
    if (!f.value.trim()) continue
    add({
      key: f.value,
      label: f.label || formatStoryVarLabel(f.value),
      source: 'Flag',
      detail: f.group || 'World flag'
    })
  }

  return out
}

export function StoryVarProvider({
  board,
  flagOptions,
  children
}: {
  board?: Storyboard | null
  flagOptions?: readonly BrowseOption[]
  children: ReactNode
}) {
  const entries = useMemo(() => buildStoryVarEntries(board, flagOptions), [board, flagOptions])
  return <StoryVarContext.Provider value={entries}>{children}</StoryVarContext.Provider>
}
