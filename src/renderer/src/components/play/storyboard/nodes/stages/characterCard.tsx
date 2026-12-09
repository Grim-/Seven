import { useCallback, useEffect, useState } from 'react'
import { showName } from '@shared/ids'
import {
  interpolateStoryVars,
  isDynamicActorRef,
  resolveDynamicActorFallbackName,
  resolveDynamicActorSheet
} from '@shared/game/storyboards'
import { actorLink } from '@shared/worldNpcs'
import { engine } from '../../../../../lib/ipc'
import { useEntryPreview } from '../../../../entries/entryPreview'
import { activeStageLayoutId, stageLayout } from '../../layouts'
import '../../layouts/all'
import type { CharacterSplashProps } from '../../layouts/characterSplashParts'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

/**
 * Full-bleed Character Splash Card Stage; its look is a registered `character_card` stage layout (Hades Plaque,
 * Slash Freeze, Manga Impact, Clean, Noir, Calling Card).
 * Pulls live portrait, display name, and summary from any Character Sheet, World NPC, or
 * dynamic `@player` / `@party:*` reference, with optional custom epithet, tagline, traits, and art.
 */
function CharacterCardStage({
  node,
  engine: vm,
  save,
  playerSheet,
  mergedFlags,
  dayPhase,
  activeMoodScope,
  activeWeather
}: StageProps) {
  const d = node.data
  const Layout = stageLayout<CharacterSplashProps>('character_card', activeStageLayoutId('character_card', d))
  const rawSheet = interpolateStoryVars(d.speakerSheet?.trim() || '', mergedFlags)
    .trim()
    .replace(/^@sheet:/i, '')
  const isDyn = isDynamicActorRef(rawSheet)
  const resolvedSheet = rawSheet
    ? resolveDynamicActorSheet(rawSheet, {
        playerSheet,
        party: save?.party,
        flags: mergedFlags,
        seed: node.id
      })
    : null
  const sheetPreview = useEntryPreview(resolvedSheet ? actorLink(resolvedSheet) : '')
  const sheetEntry = sheetPreview && !('missing' in sheetPreview) ? sheetPreview : null

  const [liveSheetFields, setLiveSheetFields] = useState<{ title: string; fields: { key: string; value: string }[] } | null>(null)
  useEffect(() => {
    if (!resolvedSheet || resolvedSheet.includes(':')) {
      setLiveSheetFields(null)
      return
    }
    let cancelled = false
    void engine('sheets.get', { id: resolvedSheet })
      .then((sheet) => {
        if (cancelled || !sheet) return
        const fields = (sheet.fields ?? [])
          .map((k) => ({ key: k, value: (sheet.values?.[k] ?? '').trim() }))
          .filter((f) => Boolean(f.value))
          .slice(0, 6)
        setLiveSheetFields({ title: sheet.title, fields })
      })
      .catch(() => {
        if (!cancelled) setLiveSheetFields(null)
      })
    return () => {
      cancelled = true
    }
  }, [resolvedSheet])

  const portrait = d.speakerImage || sheetEntry?.image || null
  const displayName = interpolateStoryVars(
    d.speakerName?.trim() ||
      (liveSheetFields?.title ? showName(liveSheetFields.title) : '') ||
      (sheetEntry ? showName(sheetEntry.title) : '') ||
      (isDyn ? resolveDynamicActorFallbackName(rawSheet, mergedFlags) : '') ||
      node.title,
    mergedFlags
  ).trim()
  const epithet = interpolateStoryVars(d.epithet?.trim() || '', mergedFlags).trim()
  const tagline = interpolateStoryVars(d.caption?.trim() || sheetEntry?.line || '', mergedFlags).trim()
  const traits = (d.traitChips ?? []).map((t) => interpolateStoryVars(t, mergedFlags).trim()).filter(Boolean)

  const advance = useCallback(() => {
    vm.recordBeat(`**Character Intro — ${displayName}${epithet ? ` (${epithet})` : ''}**${tagline ? `: ${tagline}` : ''}`)
    vm.advanceFromStage(node, 'next')
  }, [vm, displayName, epithet, tagline, node])

  useAutoAdvance(d.autoAdvanceMs, advance)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        advance()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance])

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      ambientImage={portrait}
      darken="medium"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer items-center justify-center overflow-hidden bg-bg px-6 py-8 select-none"
    >
      {Layout && (
        <Layout
          portrait={portrait}
          displayName={displayName}
          epithet={epithet}
          tagline={tagline}
          traits={traits}
          fields={liveSheetFields?.fields ?? []}
          onExit={() => vm.handleExit()}
        />
      )}
    </StageShell>
  )
}
registerStoryNode({ kind: 'character_card', Stage: CharacterCardStage })
