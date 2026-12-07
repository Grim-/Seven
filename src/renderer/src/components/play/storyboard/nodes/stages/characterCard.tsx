import { useCallback, useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { showName } from '@shared/ids'
import {
  interpolateStoryVars,
  isDynamicActorRef,
  resolveDynamicActorFallbackName,
  resolveDynamicActorSheet
} from '@shared/game/storyboards'
import { actorLink } from '@shared/worldNpcs'
import { cn } from '../../../../../lib/cn'
import { engine } from '../../../../../lib/ipc'
import { Markdown } from '../../../../chat/Markdown'
import { useEntryPreview } from '../../../../entries/entryPreview'
import { CharacterStandee } from '../../../stageVisuals'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

/**
 * Full-bleed Character Splash Card Stage (Hades Plaque / Borderlands Slash / Manga Impact).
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
  const style = d.splashStyle ?? 'hades'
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
      {/* Manga Speedlines / Radial Burst Graphic Backdrop */}
      {style === 'manga' && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-[1] opacity-30"
          style={{
            backgroundImage:
              'repeating-conic-gradient(from 0deg at 36% 50%, color-mix(in srgb, var(--color-accent) 26%, transparent) 0deg 2deg, transparent 2deg 9deg)'
          }}
        />
      )}

      {/* Borderlands Angled Kinetic Slash Band */}
      {style === 'borderlands' && (
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-12 top-1/2 z-[1] h-52 -translate-y-1/2 -rotate-3 border-y-2 border-accent/70 bg-gradient-to-r from-bg/95 via-panel/90 to-accent/18 shadow-2xl"
        />
      )}

      <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-6 md:grid-cols-[minmax(260px,42%)_1fr]">
        {/* Left: Full-Bleed Unboxed Character Standee */}
        <div className="relative flex h-[340px] items-end justify-center md:h-[460px]">
          {portrait ? (
            <div className="h-full w-full max-w-[380px]">
              <CharacterStandee image={portrait} name={displayName} align="center" />
            </div>
          ) : (
            <div className="shell-slate flex h-64 w-52 items-center justify-center border border-accent/45">
              <span className="font-display text-[64px] font-bold text-accent/45">
                {displayName.slice(0, 2).toUpperCase()}
              </span>
            </div>
          )}
        </div>

        {/* Right: Sculpted Title / Epithet / Bio Plaque */}
        <div
          className={cn(
            'flex flex-col gap-3',
            style === 'borderlands' && '-rotate-1',
            style === 'manga' && 'border-l-4 border-l-accent pl-5'
          )}
        >
          {epithet && (
            <span
              className={cn(
                'self-start font-label text-[11px] font-bold caps-14',
                style === 'borderlands'
                  ? 'bg-accent px-3 py-1 text-on-accent shadow-lg'
                  : 'text-accent'
              )}
            >
              {epithet}
            </span>
          )}

          <h1
            className={cn(
              'font-display font-bold leading-none tracking-tight text-ink',
              style === 'borderlands'
                ? 'text-[42px] uppercase sm:text-[54px]'
                : style === 'manga'
                  ? 'text-[40px] sm:text-[50px]'
                  : 'text-[36px] sm:text-[46px]'
            )}
          >
            {displayName}
          </h1>

          <div className="h-[2px] w-28 bg-gradient-to-r from-accent to-transparent" />

          {traits.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {traits.map((trait, ti) => (
                <span
                  key={`${trait}-${ti}`}
                  className="shell-slate border border-accent/45 px-2.5 py-0.5 font-label text-[10px] font-bold caps-8 text-accent"
                >
                  {trait}
                </span>
              ))}
            </div>
          )}

          {tagline && (
            <div
              className={cn(
                'mt-1 max-w-xl',
                style === 'hades' && 'shell-slate border-l-2 border-l-accent px-5 py-3.5 shadow-xl'
              )}
            >
              <Markdown text={tagline} className="font-serif text-[16px] leading-relaxed text-ink/95" />
            </div>
          )}

          {liveSheetFields && liveSheetFields.fields.length > 0 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="shell-slate mt-1 grid max-h-48 max-w-xl grid-cols-1 gap-2 overflow-y-auto border border-line/50 p-3 sm:grid-cols-2"
            >
              {liveSheetFields.fields.map((f) => (
                <div key={f.key} className="flex flex-col gap-0.5 border-l-2 border-l-accent/55 pl-2">
                  <span className="font-label text-[9px] font-bold caps-10 text-accent">{f.key}</span>
                  <span className="line-clamp-3 font-ui text-[11.5px] leading-snug text-ink/90">{f.value}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-2 flex items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                vm.handleExit()
              }}
              className="font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
            >
              Exit
            </button>
            <span className="inline-flex items-center gap-1 font-display text-[12.5px] font-bold text-accent">
              <span>Continue</span>
              <ChevronRight className="h-4 w-4 animate-pulse" />
            </span>
          </div>
        </div>
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'character_card', Stage: CharacterCardStage })
