import { useMemo, useState, type MouseEvent } from 'react'
import {
  Award,
  Check,
  GitBranch,
  Lock,
  Search,
  Sparkles,
  Unlock,
  X
} from 'lucide-react'
import { Classes, type CharacterClass } from '@shared/game/components'
import { createComponent } from '@shared/game/core'
import { parseClassTemplateDef, type ClassTemplateDef } from '@shared/game/defs/classes'
import { CLASS_TEMPLATES } from '@shared/game/templateKinds'
import { ShellFace } from '../../ui'
import { GameArtTile } from '../../../game/ui'
import { AssetMedia } from '../../pictures/AssetMedia'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { cn } from '../../../lib/cn'
import { toast } from '../../../store/toasts'
import { openArtMenu } from '../stageVisuals'
import { registerGameScreen, type ScreenProps } from './registry'

type NodeStatus = 'held' | 'restricted' | 'awakening' | 'available' | 'locked'

interface CallingNode {
  def: ClassTemplateDef
  held: CharacterClass | null
  status: NodeStatus
  reasons: string[]
  awakeningPrompt: string | null
  parent: CallingNode | null
  children: CallingNode[]
}

function summarizeReward(r: ClassTemplateDef['rewards'][number]): string {
  if (r.summary?.trim()) return r.summary.trim()
  const parts: string[] = []
  if (r.stats) {
    for (const [k, v] of Object.entries(r.stats)) parts.push(`${v >= 0 ? '+' : ''}${v} ${k}`)
  }
  if (r.skills) {
    for (const [k, v] of Object.entries(r.skills)) parts.push(`${v >= 0 ? '+' : ''}${v} ${k}`)
  }
  if (r.traits?.length) parts.push(...r.traits)
  if (r.abilities?.length) parts.push(...r.abilities)
  return parts.join(', ') || 'Calling milestone'
}

function cardColorFor(status: NodeStatus): string {
  if (status === 'awakening') return 'var(--color-accent)'
  if (status === 'held') return 'var(--color-tint-cyan)'
  if (status === 'restricted') return 'var(--color-alert)'
  if (status === 'available') return 'var(--color-tint-purple)'
  return 'var(--color-faint)'
}

async function persistClassArt(classId: string, assetId: string | null): Promise<void> {
  try {
    const existing = await engine('game.get', { type: CLASS_TEMPLATES, id: classId })
    if (!existing) {
      toast.info('Calling Art', 'This calling does not have a saved catalog template yet.')
      return
    }
    await engine('game.save', {
      type: CLASS_TEMPLATES,
      def: {
        ...existing,
        values: {
          ...existing.values,
          image: assetId ?? ''
        }
      },
      previousId: existing.id
    })
    toast.success(existing.name, assetId ? 'Updated calling card artwork' : 'Cleared calling artwork')
  } catch (err) {
    failed('Could not save calling artwork')(err)
  }
}

/**
 * Illustrated Tarot / Calling Card Spread built with Seven's physical `ShellFace` card UI.
 * Displays Callings, Specializations, and Awakenings as tactile 5:7 illustrated cards with
 * 1-click AI art generation, lineage links, and direct Awakening/Unlock actions.
 */
function ClassesScreen({ entity, catalog, act }: ScreenProps) {
  const classesComp = entity.comp(Classes)
  const heldList = classesComp?.held ?? []
  const pendingList = classesComp?.pendingUnlocks ?? []

  const allDefs = useMemo<ClassTemplateDef[]>(() => {
    const raw = catalog.templates?.(CLASS_TEMPLATES) ?? {}
    return Object.entries(raw)
      .map(([id, def]) => parseClassTemplateDef({ ...(def as Record<string, unknown>), id }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [catalog])

  const [filter, setFilter] = useState<'all' | 'held' | 'available'>('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(
    pendingList[0]?.classId ?? heldList[0]?.id ?? allDefs[0]?.id ?? null
  )

  const { orderedNodes, nodeById, counts } = useMemo(() => {
    const map = new Map<string, CallingNode>()
    let heldCount = 0
    let availCount = 0

    for (const def of allDefs) {
      const held = classesComp?.byId(def.id) ?? null
      const pending = pendingList.find((p) => p.classId === def.id) ?? null
      let status: NodeStatus = 'locked'
      let reasons: string[] = []

      if (held) {
        heldCount++
        const res = held.restrictionReasons()
        status = res.length ? 'restricted' : 'held'
        reasons = res
      } else if (pending) {
        availCount++
        status = 'awakening'
      } else if (classesComp) {
        const check = classesComp.canUnlock(def.id)
        if (check.ok) {
          availCount++
          status = 'available'
        } else {
          status = 'locked'
          reasons = check.reasons
        }
      } else if (!def.parentClass && def.unlockWhen.length === 0) {
        availCount++
        status = 'available'
      }

      map.set(def.id, {
        def,
        held,
        status,
        reasons,
        awakeningPrompt: pending?.prompt ?? null,
        parent: null,
        children: []
      })
    }

    for (const node of map.values()) {
      const parent = node.def.parentClass ? (map.get(node.def.parentClass) ?? null) : null
      if (parent && parent !== node) {
        node.parent = parent
        parent.children.push(node)
      }
    }

    const rank = (s: NodeStatus) =>
      s === 'awakening' ? 0 : s === 'held' ? 1 : s === 'restricted' ? 2 : s === 'available' ? 3 : 4

    const list = [...map.values()].sort((a, b) => {
      const d = rank(a.status) - rank(b.status)
      if (d !== 0) return d
      return a.def.label.localeCompare(b.def.label)
    })

    return {
      orderedNodes: list,
      nodeById: map,
      counts: { total: allDefs.length, held: heldCount, available: availCount }
    }
  }, [allDefs, classesComp, pendingList])

  const q = search.trim().toLowerCase()

  const visibleNodes = useMemo(() => {
    return orderedNodes.filter((n) => {
      if (filter === 'held' && n.status !== 'held' && n.status !== 'restricted') return false
      if (filter === 'available' && n.status !== 'awakening' && n.status !== 'available') return false
      if (q) {
        const hay = `${n.def.label} ${n.def.description} ${n.def.tags.join(' ')} ${n.parent?.def.label ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [orderedNodes, filter, q])

  const selectedNode = (selectedId ? nodeById.get(selectedId) : null) ?? visibleNodes[0] ?? orderedNodes[0] ?? null

  const acceptAwakening = (classId: string, label: string) => {
    act((e) => {
      const cls = e.comp(Classes)
      if (!cls) return 'character has no Classes component'
      const ok = cls.acceptUnlock(classId)
      if (!ok) return `Could not accept ${label}`
      toast.success('Calling Awakened', `${label} is now active!`)
      return true
    })
  }

  const dismissAwakening = (classId: string) => {
    act((e) => {
      const cls = e.comp(Classes)
      if (!cls) return 'character has no Classes component'
      cls.dismissUnlock(classId)
      return true
    })
  }

  const unlockClass = (classId: string, label: string) => {
    act((e) => {
      let cls = e.comp(Classes)
      if (!cls) {
        const created = createComponent({ type: 'classes', id: 'classes', name: 'Classes', params: {} })
        if (!(created instanceof Classes)) return 'could not initialize Classes'
        e.add(created)
        cls = created
      }
      const res = cls.grantClass(classId, { level: 1 })
      if (!res) return `Could not unlock ${label}`
      toast.success('Calling Unlocked', `${label} (Level 1) joined your build!`)
      return true
    })
  }

  const paintCallingArt = (e: MouseEvent, def: ClassTemplateDef) => {
    openArtMenu(e, {
      title: `${def.label} Tarot Art`,
      currentImage: def.image || null,
      prompt: `Ornate illustrated fantasy RPG tarot card art for the calling "${def.label}"${def.description ? ` — ${def.description.slice(0, 140)}` : ''}, iconic dramatic lighting, painterly fantasy illustration, rich arcane atmosphere, no text`,
      onPicked: async (assetId) => {
        await persistClassArt(def.id, assetId)
      }
    })
  }

  if (allDefs.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-dim">
        <GitBranch className="h-9 w-9 text-faint/45" />
        <p className="font-display text-[17px] font-semibold text-ink">No Callings Yet</p>
        <p className="max-w-[340px] font-body text-[13px] text-dim">
          Create Class or Specialization templates in Data — or let the DM weave a bespoke calling during your journey.
        </p>
      </div>
    )
  }

  const renderCardArt = (def: ClassTemplateDef) => (
    <div className="group/art relative h-full w-full overflow-hidden">
      {def.image ? (
        <AssetMedia id={def.image} className="h-full w-full object-cover object-top" />
      ) : (
        <GameArtTile
          image={null}
          label={def.label}
          category="class"
          size="fill"
          className="!border-0 !ring-0"
        />
      )}
      <button
        type="button"
        onClick={(e) => paintCallingArt(e, def)}
        title={`Generate or pick tarot art for ${def.label}`}
        className="absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-bg/75 text-dim opacity-0 backdrop-blur-md transition-opacity group-hover/art:opacity-100 hover:bg-bg hover:text-accent cursor-pointer"
      >
        <Sparkles className="h-3 w-3" />
      </button>
    </div>
  )

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 text-ink">
      {/* QUIET FILTER & SEARCH RIBBON */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1">
          {([
            { id: 'all' as const, label: 'All Callings', count: counts.total },
            { id: 'held' as const, label: 'Active', count: counts.held },
            { id: 'available' as const, label: 'Awakenings', count: counts.available }
          ]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors cursor-pointer',
                filter === t.id
                  ? 'bg-accent/18 text-accent'
                  : 'text-dim hover:bg-ink/[0.05] hover:text-ink'
              )}
            >
              <span>{t.label}</span>
              <span className="font-data text-[10px] opacity-75">{t.count}</span>
            </button>
          ))}
        </div>

        <div className="relative min-w-[150px] max-w-[230px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a calling…"
            className="h-7 w-full rounded-full bg-well/65 pl-8 pr-3 text-[11.5px] text-ink placeholder:text-faint focus:outline-none focus:ring-1 focus:ring-accent/55"
          />
        </div>
      </div>

      {/* MAIN TAROT SPREAD + SELECTED CALLING DETAILS */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-hidden lg:grid-cols-[minmax(0,1fr)_280px]">
        {/* LEFT: PHYSICAL SHELLFACE CALLING CARD SPREAD */}
        <div className="min-h-0 overflow-y-auto pr-1 pb-2">
          {visibleNodes.length === 0 ? (
            <div className="py-14 text-center font-body text-[13.5px] italic text-faint">
              No callings match that filter.
            </div>
          ) : (
            <div
              className="grid gap-4 p-1"
              style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(176px, 1fr))' }}
            >
              {visibleNodes.map((node) => {
                const isSelected = selectedNode?.def.id === node.def.id
                const tags: string[] = []
                if (node.status === 'awakening') tags.push('Awakening')
                else if (node.status === 'held') tags.push('Active')
                else if (node.status === 'restricted') tags.push('Dormant')
                else if (node.status === 'available') tags.push('Ready')
                else tags.push('Sealed')

                const highestMilestone = node.def.rewards.reduce((m, r) => Math.max(m, r.level), 0)
                const marks: string[] = []
                if (node.held) marks.push(`Lv ${node.held.level}`)
                else if (highestMilestone > 0) marks.push(`Up to Lv ${highestMilestone}`)

                const typeLine = node.parent
                  ? `Specialization · ${node.parent.def.label}`
                  : node.children.length > 0
                    ? `Calling · ${node.children.length} branch${node.children.length === 1 ? '' : 'es'}`
                    : 'Calling'

                const firstReward = node.def.rewards[0]
                const statsBar = [
                  ...(node.def.rewards.length > 0
                    ? [{ key: 'milestones', label: 'Tiers', value: String(node.def.rewards.length) }]
                    : []),
                  ...(node.children.length > 0
                    ? [{ key: 'branches', label: 'Paths', value: String(node.children.length) }]
                    : [])
                ]

                return (
                  <div
                    key={node.def.id}
                    data-on={isSelected ? 'true' : undefined}
                    onClick={() => setSelectedId(node.def.id)}
                    className={cn(
                      'group relative transition-transform duration-200 cursor-pointer',
                      isSelected ? '-translate-y-1 scale-[1.02]' : 'hover:-translate-y-1',
                      node.status === 'locked' && 'opacity-70 hover:opacity-95'
                    )}
                  >
                    <ShellFace
                      title={node.def.label}
                      tags={tags}
                      marks={marks}
                      art={renderCardArt(node.def)}
                      type={typeLine}
                      color={cardColorFor(node.status)}
                      body={
                        <div className="flex flex-col gap-1.5">
                          <p className="line-clamp-3 font-body text-[11.5px] italic leading-snug text-dim">
                            {node.awakeningPrompt || node.def.description || 'A path waiting to be walked.'}
                          </p>
                          {firstReward && (
                            <div className="truncate text-[10px] text-ink/85">
                              <span className="font-data font-bold text-accent">Lv {firstReward.level}</span>{' '}
                              {summarizeReward(firstReward)}
                            </div>
                          )}
                        </div>
                      }
                      stats={statsBar}
                      foot={node.def.tags.slice(0, 3).join(' · ') || undefined}
                      className={cn(
                        'card-face',
                        isSelected && 'ring-2 ring-accent shadow-[0_14px_34px_color-mix(in_srgb,var(--color-accent)_26%,transparent)]'
                      )}
                    />

                    {/* DIRECT CARD ACTION OVERLAY FOR AWAKENING / READY CALLINGS */}
                    {node.status === 'awakening' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          acceptAwakening(node.def.id, node.def.label)
                        }}
                        className="mt-1.5 flex h-7 w-full items-center justify-center gap-1.5 rounded-full bg-accent text-[11px] font-bold text-on-accent shadow-md transition-all hover:brightness-110 cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Awaken</span>
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* RIGHT: FRAMELESS CALLING CHRONICLE & MILESTONE TRACK */}
        <aside className="flex min-h-0 flex-col gap-3.5 overflow-y-auto border-l border-line/25 pl-4 pr-1">
          {selectedNode ? (
            <>
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-[22px] font-bold leading-tight text-ink">
                    {selectedNode.def.label}
                  </h2>
                  {selectedNode.held && (
                    <span className="font-data text-[12px] font-bold text-tint-cyan">
                      Lv {selectedNode.held.level}
                    </span>
                  )}
                </div>

                {selectedNode.parent && (
                  <button
                    type="button"
                    onClick={() => setSelectedId(selectedNode.parent!.def.id)}
                    className="self-start text-[11px] text-dim hover:text-accent transition-colors cursor-pointer"
                  >
                    Branch of <span className="font-semibold text-ink">{selectedNode.parent.def.label}</span>
                  </button>
                )}

                {selectedNode.def.description && (
                  <p className="mt-1 font-body text-[13px] leading-relaxed text-dim">
                    {selectedNode.def.description}
                  </p>
                )}
              </div>

              {/* PRIMARY AWAKENING / UNLOCK CALL TO ACTION */}
              {selectedNode.status === 'awakening' && (
                <div className="flex flex-col gap-2 border-l-2 border-accent pl-3 py-1">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Awakening Ready</span>
                  </span>
                  {selectedNode.awakeningPrompt && (
                    <p className="font-body text-[12.5px] italic text-ink/90">{selectedNode.awakeningPrompt}</p>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => acceptAwakening(selectedNode.def.id, selectedNode.def.label)}
                      className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-accent px-3 text-[11.5px] font-bold text-on-accent hover:brightness-110 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissAwakening(selectedNode.def.id)}
                      className="flex h-8 items-center justify-center gap-1 rounded-full bg-well/75 px-3 text-[11px] text-dim hover:text-ink cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Later</span>
                    </button>
                  </div>
                </div>
              )}

              {selectedNode.status === 'available' && (
                <button
                  type="button"
                  onClick={() => unlockClass(selectedNode.def.id, selectedNode.def.label)}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-full bg-accent px-4 text-[12px] font-bold text-on-accent shadow-md transition-all hover:brightness-110 cursor-pointer"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Unlock Calling</span>
                </button>
              )}

              {/* REQUIREMENTS / RESTRICTIONS */}
              {selectedNode.reasons.length > 0 && (
                <div className="flex flex-col gap-1 border-l-2 border-alert/60 pl-3 py-0.5 text-[11.5px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-alert">
                    <Lock className="h-3 w-3" />
                    <span>{selectedNode.status === 'restricted' ? 'Currently Dormant' : 'Path Sealed'}</span>
                  </span>
                  {selectedNode.reasons.map((r, i) => (
                    <span key={i} className="text-dim">
                      {r}
                    </span>
                  ))}
                </div>
              )}

              {/* LEVEL MILESTONE TRACK */}
              <div className="flex flex-col gap-2 border-t border-line/20 pt-3">
                <span className="font-display text-[14px] font-semibold text-ink">Level Milestones</span>
                {selectedNode.def.rewards.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {selectedNode.def.rewards.map((r, idx) => {
                      const earned = Boolean(selectedNode.held && selectedNode.held.level >= r.level)
                      return (
                        <div key={`${r.level}-${idx}`} className="flex items-start gap-2.5 text-[12px]">
                          <span
                            className={cn(
                              'mt-0.5 flex h-5 w-8 shrink-0 items-center justify-center rounded-full font-data text-[10px] font-bold',
                              earned ? 'bg-accent/20 text-accent' : 'bg-well/70 text-faint'
                            )}
                          >
                            {earned ? <Check className="h-3 w-3" /> : `L${r.level}`}
                          </span>
                          <span className={cn('leading-snug', earned ? 'text-ink' : 'text-dim')}>
                            {summarizeReward(r)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <span className="font-body text-[12px] italic text-faint">
                    No fixed milestones — traits and abilities evolve through story progression.
                  </span>
                )}
              </div>

              {/* SPECIALIZATION BRANCHES */}
              {selectedNode.children.length > 0 && (
                <div className="flex flex-col gap-1.5 border-t border-line/20 pt-3">
                  <span className="font-display text-[14px] font-semibold text-ink">Specializations</span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedNode.children.map((ch) => (
                      <button
                        key={ch.def.id}
                        type="button"
                        onClick={() => setSelectedId(ch.def.id)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-well/75 px-3 py-1 text-[11px] font-medium text-ink transition-colors hover:bg-accent/20 hover:text-accent cursor-pointer"
                      >
                        <Award className="h-3 w-3 text-accent" />
                        <span>{ch.def.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

registerGameScreen({
  id: 'classes',
  label: 'Classes',
  key: 'l',
  icon: <GitBranch />,
  order: 35,
  defaultSize: { w: 940, h: 600 },
  when: (_entity, catalog) => Object.keys(catalog.templates?.(CLASS_TEMPLATES) ?? {}).length > 0,
  badge: (entity) => {
    const cls = entity.comp(Classes)
    if (!cls) return null
    const pending = cls.pendingUnlocks.length
    return pending > 0 ? pending : null
  },
  Screen: ClassesScreen
})
