import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Eye, Pin, Sparkles, UserPlus, Wand2 } from 'lucide-react'
import { showName } from '@shared/ids'
import { interpolateStoryVars, type StoryNode } from '@shared/game/storyboards'
import { actorLink } from '@shared/worldNpcs'
import { cn } from '../../../../../lib/cn'
import { engine } from '../../../../../lib/ipc'
import { failed } from '../../../../../lib/notify'
import { useData } from '../../../../../store/data'
import { toast } from '../../../../../store/toasts'
import { useKindEntries } from '../../../../../views/data/useKindEntries'
import { SheetCard } from '../../../../data/SheetCard'
import { SheetPortrait } from '../../../../data/SheetPortrait'
import { InsideSlateContext } from '../../../../entries/EntryCard'
import { useEntryPreview } from '../../../../entries/entryPreview'
import { Modal } from '../../../../ui/Modal'
import { bringHere } from '../../../bringHere'
import { CharacterCreationWalkthrough } from '../../../characterCreator/CharacterCreationWalkthrough'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import type { StoryboardEngine } from '../../StoryboardEngine'
import type { StageProps } from '../../types'

interface HeroChoice {
  id: string
  title: string
  summary?: string
  image?: string | null
  tags?: string[]
  pinned?: boolean
}

/**
 * Shared target-binding helper used by BOTH `character_setup` and `character_creator`:
 * binds the picked/created Character Sheet to World Player, Party Member, or any `{{var}}`
 * (setting `{{var}}`, `{{var}}.id`, `{{var}}.sheet`, `{{var}}.name`) and emits a canonical `@sheet:<id>` link.
 */
export async function applyCharacterSelectionBinding({
  sheetId,
  displayName,
  node,
  vm,
  world,
  isStandalone
}: {
  sheetId: string
  displayName: string
  node: StoryNode
  vm: StoryboardEngine
  world: string
  isStandalone: boolean
}): Promise<void> {
  const assignTarget = node.data.assignTarget ?? 'player'
  const targetVar = node.data.targetVarName?.trim() || 'chosen_character'
  const sheetLink = `@sheet:${sheetId}`
  const effectiveWorld = vm.effectiveWorld || world

  vm.addEntityRef(sheetLink)

  if (assignTarget === 'player') {
    if (!isStandalone && effectiveWorld) {
      await engine('worlds.setPlayer', { id: effectiveWorld, sheet: sheetId })
      await bringHere(effectiveWorld, sheetId)
    }
    vm.setFlagValue('player_sheet', sheetId)
    vm.setFlagValue('player_name', displayName)
    vm.recordBeat(`**Hero Selected:** ${sheetLink} (${displayName})`)
    toast.success('Hero Chosen', `Playing as ${displayName}`)
    return
  }

  if (assignTarget === 'party_member' || node.data.alsoAddToParty) {
    if (!isStandalone && effectiveWorld) {
      await engine('effects.run', {
        defs: [{ type: 'world.recruit', sheet: sheetId, mode: 'recruit' }],
        user: { sheet: sheetId },
        target: { sheet: sheetId },
        world: effectiveWorld
      }).catch(() => undefined)
    }
  }

  if (assignTarget === 'variable') {
    vm.setFlagValue(targetVar, sheetLink)
    vm.setFlagValue(`${targetVar}.id`, sheetId)
    vm.setFlagValue(`${targetVar}.sheet`, sheetId)
    vm.setFlagValue(`${targetVar}.name`, displayName)
    vm.recordBeat(`**Selected (${targetVar}):** ${sheetLink} (${displayName})`)
    toast.success('Character Selected', `${displayName} → {{${targetVar}}}`)
    return
  }

  vm.setFlagValue('party_added', sheetLink)
  vm.recordBeat(`**Party Member Added:** ${sheetLink} (${displayName})`)
  toast.success('Recruited', `${displayName} joined the party`)
}

const HeroMonolithCard = memo(function HeroMonolithCard({
  hero,
  focused,
  onSelect,
  onInspect,
  onConfirm
}: {
  hero: HeroChoice
  focused: boolean
  onSelect: (id: string) => void
  onInspect: (hero: HeroChoice) => void
  onConfirm: (hero: HeroChoice) => void
}) {
  const preview = useEntryPreview(actorLink(hero.id))
  const entry = preview && !('missing' in preview) ? preview : null
  const displayName = showName(entry?.title || hero.title)
  const portrait = entry?.image || hero.image || null
  const summary = entry?.line || hero.summary || ''

  return (
    <div
      data-hero-id={hero.id}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(hero.id)}
      onDoubleClick={() => onConfirm(hero)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          if (focused) onConfirm(hero)
          else onSelect(hero.id)
        }
      }}
      className={cn(
        'group relative flex shrink-0 flex-col items-center cursor-pointer outline-none will-change-transform transition-transform duration-200 ease-out',
        focused
          ? '-translate-y-2.5 scale-[1.03] opacity-100 z-20'
          : 'opacity-80 hover:-translate-y-1.5 hover:opacity-100 z-10'
      )}
    >
      <div
        className={cn(
          'relative h-[288px] w-[184px] sm:h-[336px] sm:w-[210px] overflow-hidden border bg-bg',
          focused
            ? 'border-accent ring-1 ring-accent/70 shadow-2xl'
            : 'border-line/50 group-hover:border-accent/65 shadow-lg'
        )}
      >
        {portrait ? (
          <SheetPortrait
            image={portrait}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-panel/90 via-well/80 to-bg">
            <span className="font-display text-[52px] font-bold tracking-tight text-dim/35">
              {displayName.slice(0, 2).toUpperCase()}
            </span>
          </div>
        )}

        {hero.pinned && (
          <span
            title="Pinned character"
            className="pointer-events-none absolute left-2 top-2 z-10 flex h-5 w-5 items-center justify-center border border-tint-cyan/60 tone-panel-90 text-tint-cyan"
          >
            <Pin className="h-3 w-3" />
          </span>
        )}

        <button
          type="button"
          title={`Inspect ${displayName}'s full Character Sheet`}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(hero.id)
            onInspect(hero)
          }}
          className="absolute right-2 top-2 z-10 inline-flex h-6 items-center gap-1 border border-line/60 tone-panel-90 px-1.5 font-ui text-[9.5px] font-semibold text-dim opacity-0 group-hover:opacity-100 hover:border-accent hover:text-accent cursor-pointer transition-opacity"
        >
          <Eye className="h-3 w-3" />
          <span>Sheet</span>
        </button>

        {focused && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-accent" />
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg via-bg/85 to-transparent px-3.5 pb-3.5 pt-12">
          <span className="block truncate font-display text-[17px] font-bold leading-tight text-ink">
            {displayName}
          </span>
          {summary && (
            <p className="mt-1 line-clamp-2 font-serif text-[11.5px] leading-snug text-dim">
              {summary}
            </p>
          )}
        </div>
      </div>
    </div>
  )
})

/**
 * Character Picker Stage — Decoupled from `@player` so it can assign to World Player,
 * Party Member, or any `{{var}}` (rival, companion, starter creature, etc.), with optional
 * inline Guided Character Sheet Creation Walkthrough and AI Persona Forge.
 */
function CharacterSetupStage({
  node,
  engine: vm,
  world,
  isStandalone,
  mergedFlags,
  dayPhase,
  activeMoodScope,
  activeWeather
}: StageProps) {
  const kindSheets = useKindEntries('sheet') ?? []
  const pages = useData((s) => s.pages)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const allowPresets = node.data.allowPresets !== false
  const allowSynthesis = node.data.allowAgentSynthesis !== false
  const allowWalkthrough = Boolean(node.data.allowSheetWalkthrough)
  const assignTarget = node.data.assignTarget ?? 'player'

  const heroSheets = useMemo<HeroChoice[]>(() => {
    const byId = new Map<string, HeroChoice>()
    for (const h of kindSheets) {
      byId.set(h.id, {
        id: h.id,
        title: h.title,
        summary: h.summary || h.excerpt,
        tags: h.tags ?? []
      })
    }
    for (const p of pages) {
      if (p.type !== 'sheet') continue
      const existing = byId.get(p.id)
      if (existing) {
        if (!existing.image && p.image) existing.image = p.image
        if (!existing.summary && p.summary) existing.summary = p.summary
      } else {
        byId.set(p.id, { id: p.id, title: p.title, summary: p.summary, image: p.image, tags: [] })
      }
    }

    const excludeSet = new Set(node.data.excludeSheets?.filter(Boolean) ?? [])
    const pinnedList = (node.data.pinnedSheets?.filter(Boolean) ?? []).filter((id) => !excludeSet.has(id))
    const pinnedSet = new Set(pinnedList)
    const curated = (node.data.presetSheets?.filter(Boolean) ?? []).filter((id) => !excludeSet.has(id))
    const tagFilter = new Set((node.data.includeTags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean))

    const pinnedChoices: HeroChoice[] = []
    for (const id of pinnedList) {
      const h = byId.get(id)
      if (h) pinnedChoices.push({ ...h, pinned: true })
    }

    let pool: HeroChoice[]
    if (curated.length > 0) {
      pool = curated
        .filter((id) => !pinnedSet.has(id))
        .map((id) => byId.get(id))
        .filter((s): s is HeroChoice => Boolean(s))
    } else {
      pool = [...byId.values()].filter((s) => {
        if (excludeSet.has(s.id) || pinnedSet.has(s.id)) return false
        if (tagFilter.size > 0) {
          return (s.tags ?? []).some((t) => tagFilter.has(t.toLowerCase()))
        }
        return true
      })
    }

    return [...pinnedChoices, ...pool]
  }, [kindSheets, pages, node.data.presetSheets, node.data.includeTags, node.data.excludeSheets, node.data.pinnedSheets])

  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [inspectHero, setInspectHero] = useState<HeroChoice | null>(null)
  const [walkthroughOpen, setWalkthroughOpen] = useState(false)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [synthName, setSynthName] = useState('')
  const [synthPrompt, setSynthPrompt] = useState('')
  const [busy, setBusy] = useState(false)

  const title = interpolateStoryVars(node.title, mergedFlags)
  const eyebrow =
    interpolateStoryVars(node.data.pickerHeading ?? '', mergedFlags).trim() ||
    (assignTarget === 'player'
      ? 'Choose Your Hero'
      : assignTarget === 'party_member'
        ? 'Recruit Party Member'
        : `Choose ${node.data.targetVarName || 'Character'}`)

  const effectiveFocus =
    focusedId &&
    (focusedId === '__custom__' || focusedId === '__walkthrough__' || heroSheets.some((h) => h.id === focusedId))
      ? focusedId
      : allowPresets && heroSheets.length > 0
        ? heroSheets[0].id
        : allowWalkthrough
          ? '__walkthrough__'
          : allowSynthesis
            ? '__custom__'
            : null

  const focusedHero =
    effectiveFocus && effectiveFocus !== '__custom__' && effectiveFocus !== '__walkthrough__'
      ? (heroSheets.find((h) => h.id === effectiveFocus) ?? null)
      : null
  const focusedPreview = useEntryPreview(focusedHero ? actorLink(focusedHero.id) : '')
  const focusedEntry = focusedPreview && !('missing' in focusedPreview) ? focusedPreview : null

  const syncScrollButtons = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  const showLineup = (allowPresets && heroSheets.length > 0) || allowSynthesis || allowWalkthrough

  useEffect(() => {
    syncScrollButtons()
    window.addEventListener('resize', syncScrollButtons)
    return () => window.removeEventListener('resize', syncScrollButtons)
  }, [syncScrollButtons, heroSheets.length, allowSynthesis, allowWalkthrough])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault()
        el.scrollLeft += e.deltaY
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [showLineup, walkthroughOpen])

  const scrollByAmount = useCallback((delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: 'smooth' })
  }, [])

  const selectHero = useCallback((id: string) => {
    setFocusedId(id)
    const card = scrollerRef.current?.querySelector<HTMLElement>(`[data-hero-id="${CSS.escape(id)}"]`)
    card?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
  }, [])

  const confirmHero = useCallback(
    async (hero: HeroChoice) => {
      if (busy) return
      setBusy(true)
      try {
        await applyCharacterSelectionBinding({
          sheetId: hero.id,
          displayName: showName(hero.title),
          node,
          vm,
          world,
          isStandalone
        })
        vm.advanceFromStage(node, 'next')
      } catch (err) {
        failed('Could not select character')(err)
        setBusy(false)
      }
    },
    [busy, isStandalone, world, vm, node]
  )

  const confirmCustomPersona = useCallback(() => {
    const cleanPrompt = synthPrompt.trim()
    const cleanName = synthName.trim()
    const varKey = assignTarget === 'variable' ? (node.data.targetVarName?.trim() || 'chosen_character') : 'player'
    if (cleanName) {
      vm.setFlagValue(assignTarget === 'variable' ? `${varKey}.name` : 'player_name', cleanName)
      if (assignTarget === 'variable') vm.setFlagValue(varKey, cleanName)
    }
    if (cleanPrompt) {
      vm.setFlagValue(assignTarget === 'variable' ? `${varKey}_prompt` : 'opening_character_prompt', cleanPrompt)
      vm.recordBeat(`**Custom Persona (${varKey}):** ${cleanName ? `${cleanName} — ` : ''}${cleanPrompt}`)
    } else if (cleanName) {
      vm.recordBeat(`**Character Named (${varKey}):** ${cleanName}`)
    }
    vm.advanceFromStage(node, 'next')
  }, [synthPrompt, synthName, assignTarget, vm, node])

  useEffect(() => {
    if (walkthroughOpen || inspectHero) return
    const ids: string[] = [
      ...(allowPresets ? heroSheets.map((h) => h.id) : []),
      ...(allowWalkthrough ? ['__walkthrough__'] : []),
      ...(allowSynthesis ? ['__custom__'] : [])
    ]
    if (!ids.length) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const curIdx = effectiveFocus ? ids.indexOf(effectiveFocus) : 0
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        selectHero(ids[(Math.max(0, curIdx) + 1) % ids.length])
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        selectHero(ids[(Math.max(0, curIdx) - 1 + ids.length) % ids.length])
      } else if (e.key === 'Enter') {
        if (focusedHero) {
          e.preventDefault()
          void confirmHero(focusedHero)
        } else if (effectiveFocus === '__walkthrough__') {
          e.preventDefault()
          setWalkthroughOpen(true)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [walkthroughOpen, inspectHero, allowPresets, allowWalkthrough, allowSynthesis, heroSheets, effectiveFocus, focusedHero, selectHero, confirmHero])

  const focusedDisplayName = focusedHero ? showName(focusedEntry?.title || focusedHero.title) : ''
  const confirmButtonText = focusedHero
    ? node.data.pickerActionLabel?.trim()
      ? interpolateStoryVars(node.data.pickerActionLabel, { ...mergedFlags, name: focusedDisplayName })
      : assignTarget === 'player'
        ? `Play as ${focusedDisplayName} →`
        : assignTarget === 'party_member'
          ? `Recruit ${focusedDisplayName} →`
          : `Choose ${focusedDisplayName} →`
    : ''

  if (walkthroughOpen) {
    return (
      <StageShell
        node={node}
        dayPhase={dayPhase}
        activeMoodScope={activeMoodScope}
        activeWeather={activeWeather}
        darken="deep"
        className="relative flex h-full w-full flex-col overflow-hidden bg-bg px-6 py-5"
      >
        <CharacterCreationWalkthrough
          heading={eyebrow}
          enabledSteps={node.data.creatorSteps}
          onCancel={() => setWalkthroughOpen(false)}
          onComplete={async (created) => {
            await applyCharacterSelectionBinding({
              sheetId: created.id,
              displayName: showName(created.title),
              node,
              vm,
              world,
              isStandalone
            })
            vm.advanceFromStage(node, 'next')
          }}
        />
      </StageShell>
    )
  }

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      darken="deep"
      className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-bg px-6 py-5 select-none"
    >
      {/* Top Minimal Header */}
      <header className="relative z-10 flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="font-label text-[10px] font-bold caps-12 text-accent">{eyebrow}</span>
          <h1 className="font-display text-[24px] font-bold tracking-tight text-ink">{title}</h1>
        </div>
        <button
          type="button"
          onClick={vm.handleExit}
          className="px-2.5 py-1 font-ui text-[11.5px] font-semibold text-dim hover:text-ink cursor-pointer"
        >
          Cancel
        </button>
      </header>

      {/* Center Stage: Smooth Horizontal Scrollable Character Monolith Lineup */}
      <main className="relative z-10 flex min-h-0 flex-1 items-center">
        {canScrollLeft && (
          <button
            type="button"
            title="Scroll left"
            onClick={() => scrollByAmount(-420)}
            className="shell-slate absolute left-1 top-1/2 z-30 flex h-11 w-9 -translate-y-1/2 items-center justify-center border border-accent/55 text-accent hover:bg-accent hover:text-on-accent cursor-pointer shadow-xl"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {showLineup && (
          <div
            ref={scrollerRef}
            onScroll={syncScrollButtons}
            className="w-full overflow-x-auto overflow-y-hidden py-6"
          >
            <div className="mx-auto flex w-max items-end gap-5 px-8 sm:gap-6">
              {allowPresets &&
                heroSheets.map((hero) => (
                  <HeroMonolithCard
                    key={hero.id}
                    hero={hero}
                    focused={effectiveFocus === hero.id}
                    onSelect={selectHero}
                    onInspect={setInspectHero}
                    onConfirm={confirmHero}
                  />
                ))}

              {allowWalkthrough && (
                <div
                  data-hero-id="__walkthrough__"
                  role="button"
                  tabIndex={0}
                  onClick={() => selectHero('__walkthrough__')}
                  onDoubleClick={() => setWalkthroughOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setWalkthroughOpen(true)
                    }
                  }}
                  className={cn(
                    'group relative flex shrink-0 flex-col items-center cursor-pointer outline-none will-change-transform transition-transform duration-200 ease-out',
                    effectiveFocus === '__walkthrough__'
                      ? '-translate-y-2.5 scale-[1.03] opacity-100 z-20'
                      : 'opacity-80 hover:-translate-y-1.5 hover:opacity-100 z-10'
                  )}
                >
                  <div
                    className={cn(
                      'relative flex h-[288px] w-[184px] sm:h-[336px] sm:w-[210px] flex-col items-center justify-center gap-3 overflow-hidden border border-dashed bg-gradient-to-b from-panel/80 via-well/70 to-bg p-5 text-center',
                      effectiveFocus === '__walkthrough__'
                        ? 'border-accent ring-1 ring-accent/70 shadow-2xl'
                        : 'border-line/55 group-hover:border-accent/65 shadow-lg'
                    )}
                  >
                    <div className="flex h-14 w-14 items-center justify-center border border-accent/50 bg-accent/12 text-accent">
                      <UserPlus className="h-6 w-6" />
                    </div>
                    <span className="font-display text-[17px] font-bold text-ink">Create Sheet</span>
                    <span className="font-serif text-[12px] leading-snug text-dim">
                      Step-by-step portrait, calling, attributes &amp; gear builder.
                    </span>
                  </div>
                </div>
              )}

              {allowSynthesis && (
                <div
                  data-hero-id="__custom__"
                  role="button"
                  tabIndex={0}
                  onClick={() => selectHero('__custom__')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      selectHero('__custom__')
                    }
                  }}
                  className={cn(
                    'group relative flex shrink-0 flex-col items-center cursor-pointer outline-none will-change-transform transition-transform duration-200 ease-out',
                    effectiveFocus === '__custom__'
                      ? '-translate-y-2.5 scale-[1.03] opacity-100 z-20'
                      : 'opacity-80 hover:-translate-y-1.5 hover:opacity-100 z-10'
                  )}
                >
                  <div
                    className={cn(
                      'relative flex h-[288px] w-[184px] sm:h-[336px] sm:w-[210px] flex-col items-center justify-center gap-3 overflow-hidden border border-dashed bg-gradient-to-b from-panel/80 via-well/70 to-bg p-5 text-center',
                      effectiveFocus === '__custom__'
                        ? 'border-tint-cyan ring-1 ring-tint-cyan/70 shadow-2xl'
                        : 'border-line/55 group-hover:border-tint-cyan/65 shadow-lg'
                    )}
                  >
                    <div className="flex h-14 w-14 items-center justify-center border border-tint-cyan/50 bg-tint-cyan/12 text-tint-cyan">
                      <Wand2 className="h-6 w-6" />
                    </div>
                    <span className="font-display text-[17px] font-bold text-ink">Forge Your Own</span>
                    <span className="font-serif text-[12px] leading-snug text-dim">
                      Describe a custom character, origin, and calling.
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {canScrollRight && (
          <button
            type="button"
            title="Scroll right"
            onClick={() => scrollByAmount(420)}
            className="shell-slate absolute right-1 top-1/2 z-30 flex h-11 w-9 -translate-y-1/2 items-center justify-center border border-accent/55 text-accent hover:bg-accent hover:text-on-accent cursor-pointer shadow-xl"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </main>

      {/* Bottom Action Plaque */}
      <footer className="relative z-10 mx-auto flex w-full max-w-2xl flex-col gap-2.5">
        {focusedHero ? (
          <div className="shell-slate flex flex-wrap items-center justify-between gap-3 border-t-2 border-t-accent px-5 py-3.5 shadow-2xl">
            <div className="min-w-0 flex-1">
              <div className="font-display text-[16px] font-bold text-ink">{focusedDisplayName}</div>
              {(focusedEntry?.line || focusedHero.summary) && (
                <p className="line-clamp-2 font-serif text-[13px] text-dim">
                  {focusedEntry?.line || focusedHero.summary}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setInspectHero(focusedHero)}
                className="shell-slate inline-flex h-10 items-center gap-1.5 border border-line/60 px-3.5 font-display text-[12px] font-bold text-ink hover:border-accent hover:text-accent cursor-pointer"
              >
                <Eye className="h-4 w-4 text-accent" />
                <span>View Full Sheet</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void confirmHero(focusedHero)}
                className="shell-slate inline-flex h-10 shrink-0 items-center gap-2 border-l-2 border-l-accent bg-accent/15 px-5 font-display text-[13px] font-bold text-accent hover:bg-accent hover:text-on-accent disabled:opacity-40 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>{confirmButtonText}</span>
              </button>
            </div>
          </div>
        ) : effectiveFocus === '__walkthrough__' && allowWalkthrough ? (
          <div className="shell-slate flex flex-wrap items-center justify-between gap-3 border-t-2 border-t-accent px-5 py-3.5 shadow-2xl">
            <div className="min-w-0 flex-1">
              <div className="font-display text-[16px] font-bold text-ink">Guided Character Sheet Builder</div>
              <p className="font-serif text-[13px] text-dim">
                Create and save a full Character Sheet with portrait, calling, attributes, and gear.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWalkthroughOpen(true)}
              className="shell-slate inline-flex h-10 shrink-0 items-center gap-2 border-l-2 border-l-accent bg-accent/15 px-5 font-display text-[13px] font-bold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>Open Walkthrough →</span>
            </button>
          </div>
        ) : allowSynthesis ? (
          <div className="shell-slate flex flex-col gap-2.5 border-t-2 border-t-tint-cyan p-4 shadow-2xl">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={synthName}
                onChange={(e) => setSynthName(e.target.value)}
                placeholder="Character name (optional)…"
                className="h-8 w-56 border border-line/60 tone-well-80 px-2.5 font-display text-[13px] font-bold text-ink placeholder:text-faint focus:border-accent focus:outline-none"
              />
              <span className="font-ui text-[11px] text-faint">Custom Origin</span>
            </div>
            <textarea
              rows={2}
              value={synthPrompt}
              onChange={(e) => setSynthPrompt(e.target.value)}
              placeholder={
                interpolateStoryVars(node.data.promptPlaceholder ?? '', mergedFlags) ||
                'Describe the character, calling, and past…'
              }
              className="resize-none border border-line/60 tone-well-80 p-2.5 font-serif text-[14px] leading-relaxed text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={confirmCustomPersona}
                className="shell-slate inline-flex h-9 items-center gap-2 border-l-2 border-l-tint-cyan bg-tint-cyan/15 px-5 font-display text-[12.5px] font-bold text-ink hover:text-tint-cyan cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-tint-cyan" />
                <span>{synthPrompt.trim() || synthName.trim() ? 'Weave Character & Continue →' : 'Continue →'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="shell-slate flex items-center justify-between px-5 py-3 text-[12px] text-dim">
            <span>No characters available on this stage yet.</span>
            <button
              type="button"
              onClick={() => vm.advanceFromStage(node, 'next')}
              className="font-display font-bold text-accent hover:underline cursor-pointer"
            >
              Continue →
            </button>
          </div>
        )}
      </footer>

      {/* Full Character Sheet Slate Preview Modal (confirm or dismiss back to selection) */}
      <Modal
        open={Boolean(inspectHero)}
        title={inspectHero ? `${showName(inspectHero.title)} — Full Character Sheet` : 'Character Sheet'}
        onClose={() => setInspectHero(null)}
        wide
        bodyClassName="p-4"
        footer={
          inspectHero ? (
            <>
              <button
                type="button"
                onClick={() => setInspectHero(null)}
                className="inline-flex h-9 items-center gap-1.5 border border-line/60 tone-well-70 px-4 font-ui text-[12px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
              >
                Back to Selection
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const chosen = inspectHero
                  setInspectHero(null)
                  void confirmHero(chosen)
                }}
                className="inline-flex h-9 items-center gap-2 border border-accent bg-accent/15 px-5 font-display text-[12.5px] font-bold text-accent hover:bg-accent hover:text-on-accent disabled:opacity-40 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>
                  {node.data.pickerActionLabel?.trim()
                    ? interpolateStoryVars(node.data.pickerActionLabel, {
                        ...mergedFlags,
                        name: showName(inspectHero.title)
                      })
                    : assignTarget === 'player'
                      ? `Play as ${showName(inspectHero.title)} →`
                      : assignTarget === 'party_member'
                        ? `Recruit ${showName(inspectHero.title)} →`
                        : `Choose ${showName(inspectHero.title)} →`}
                </span>
              </button>
            </>
          ) : undefined
        }
      >
        {inspectHero && (
          <InsideSlateContext.Provider value={true}>
            <SheetCard id={inspectHero.id} />
          </InsideSlateContext.Provider>
        )}
      </Modal>
    </StageShell>
  )
}
registerStoryNode({ kind: 'character_setup', Stage: CharacterSetupStage })
