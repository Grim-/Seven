import { useState } from 'react'
import { heldItems } from '@shared/game/components'
import { GameEntity, type Catalog, type EntityRecord } from '@shared/game/core'
import type { StoryNode, StoryScrollChoice } from '@shared/game/storyboards'
import { engine } from '../../../../lib/ipc'
import { failed } from '../../../../lib/notify'
import { STORY_STATE, useStoryKeys } from '../../../../lib/storyKeys'
import { pickerKeys } from '../../../../store/keybinds'
import type { StageDayPhase } from '../../stageVisuals'
import type { MoodScopeState } from '../types'

export interface StoryScrollRollFeedback {
  choiceLabel: string
  passed: boolean
  total: number
  roll: number
  bonus: number
  label: string
  dc: number
  isChance?: boolean
}

export interface StoryScrollViewProps {
  world: string
  node: StoryNode
  flags: Record<string, string | number | boolean>
  playerSheet: string | null
  playerGame: EntityRecord | null
  catalog: Catalog | null
  dayPhase?: StageDayPhase
  activeMoodScope?: MoodScopeState | null
  activeWeather?: string | null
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
  return heldItems(ent).some((item) => item.comps.some((c) => c.type === compType))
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
        const note = res.passed ? choice.outcomeText : choice.failOutcomeText
        if (note) setOutcomeNote(note)
        setPendingPort({ portId: `choice:${choice.id}:${res.passed ? 'pass' : 'fail'}`, choice, roll: fb })
        return
      }
      if (choice.chancePercent && choice.chancePercent > 0) {
        const pct = Math.max(1, Math.min(99, Math.round(choice.chancePercent)))
        const roll = 1 + Math.floor(Math.random() * 100)
        const passed = roll <= pct
        const fb: StoryScrollRollFeedback = {
          choiceLabel: choice.label,
          passed,
          total: roll,
          roll,
          bonus: 0,
          label: `${pct}% Chance`,
          dc: pct,
          isChance: true
        }
        setRollBanner(fb)
        const note = passed ? choice.outcomeText : choice.failOutcomeText
        if (note) setOutcomeNote(note)
        setPendingPort({ portId: `choice:${choice.id}:${passed ? 'pass' : 'fail'}`, choice, roll: fb })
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

  useStoryKeys(
    {
      next: pendingPort ? () => void commitPending() : undefined,
      more: pendingPort ? [] : pickerKeys(STORY_STATE, { pick: (n) => n >= 1 && n <= visibleChoices.length && void handleChoice(visibleChoices[n - 1]) })
    },
    !busy
  )
  return { busy, rollBanner, outcomeNote, pendingPort, visibleChoices, handleChoice, commitPending }
}
