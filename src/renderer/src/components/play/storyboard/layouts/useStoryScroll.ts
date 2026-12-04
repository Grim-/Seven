import { useState } from 'react'
import { Equipment, Inventory } from '@shared/game/components'
import { GameEntity, type Catalog, type EntityRecord } from '@shared/game/core'
import type { StoryNode, StoryScrollChoice } from '@shared/game/storyboards'
import { engine } from '../../../../lib/ipc'
import { failed } from '../../../../lib/notify'
import type { StageDayPhase } from '../../stageVisuals'

export interface StoryScrollRollFeedback {
  choiceLabel: string
  passed: boolean
  total: number
  roll: number
  bonus: number
  label: string
  dc: number
}

export interface StoryScrollViewProps {
  world: string
  node: StoryNode
  flags: Record<string, string | number | boolean>
  playerSheet: string | null
  playerGame: EntityRecord | null
  catalog: Catalog | null
  dayPhase?: StageDayPhase
  onPickPort: (portId: string, choice?: StoryScrollChoice, roll?: StoryScrollRollFeedback) => Promise<void>
  onImprovise?: (contextText: string) => void
  onUpdateImage?: (assetId: string) => void
  onClose?: () => void
}

function actorHasComponentType(game: EntityRecord | null, catalog: Catalog | null, compType: string): boolean {
  if (!compType) return true
  if (!game) return false
  if (game.comps.some((c) => c.type === compType)) return true
  if (!catalog) return false
  const ent = GameEntity.fromRecord(game, catalog)
  const bag = ent.comp(Inventory)?.items ?? []
  const worn = ent.comp(Equipment)?.comps ?? []
  return [...bag, ...worn].some((item) => item.comps.some((c) => c.type === compType))
}

/** Picking, rolling and page-turning for a Story Scroll, shared by every layout that draws one. */
export function useStoryScroll({
  world,
  node,
  flags,
  playerSheet,
  playerGame,
  catalog,
  onPickPort
}: Pick<StoryScrollViewProps, 'world' | 'node' | 'flags' | 'playerSheet' | 'playerGame' | 'catalog' | 'onPickPort'>) {
  const [busy, setBusy] = useState(false)
  const [rollBanner, setRollBanner] = useState<StoryScrollRollFeedback | null>(null)
  const [outcomeNote, setOutcomeNote] = useState<string | null>(null)
  const [pendingPort, setPendingPort] = useState<{
    portId: string
    choice?: StoryScrollChoice
    roll?: StoryScrollRollFeedback
  } | null>(null)

  const visibleChoices = (node.data.choices ?? []).filter((c) => {
    if (c.requireFlag && !flags[c.requireFlag]) return false
    if (c.requireComponent && !actorHasComponentType(playerGame, catalog, c.requireComponent)) return false
    return true
  })

  const handleChoice = async (choice: StoryScrollChoice): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      if (choice.checkId && (choice.dc ?? 0) > 0) {
        const res = await engine('storyboards.rollCheck', {
          world,
          actorSheet: playerSheet ?? '',
          checkId: choice.checkId,
          dc: choice.dc!
        })
        const fb: StoryScrollRollFeedback = { choiceLabel: choice.label, ...res }
        setRollBanner(fb)
        if (choice.outcomeText && res.passed) setOutcomeNote(choice.outcomeText)
        setPendingPort({ portId: `choice:${choice.id}:${res.passed ? 'pass' : 'fail'}`, choice, roll: fb })
        return
      }
      if (choice.outcomeText) {
        setOutcomeNote(choice.outcomeText)
        setPendingPort({ portId: `choice:${choice.id}`, choice })
        return
      }
      await onPickPort(`choice:${choice.id}`, choice)
    } catch (err) {
      failed('Could not resolve choice')(err)
    } finally {
      setBusy(false)
    }
  }

  const commitPending = async (): Promise<void> => {
    if (!pendingPort || busy) return
    setBusy(true)
    try {
      const p = pendingPort
      setPendingPort(null)
      setRollBanner(null)
      setOutcomeNote(null)
      await onPickPort(p.portId, p.choice, p.roll)
    } finally {
      setBusy(false)
    }
  }

  return { busy, rollBanner, outcomeNote, pendingPort, visibleChoices, handleChoice, commitPending }
}
