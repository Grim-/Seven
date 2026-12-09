import { ArrowUpRight, Clapperboard, Plus } from 'lucide-react'
import {
  handoffTarget,
  resolveVarOps,
  STORY_NODE_BY_KIND,
  storyActorDisplayLabel,
  type Storyboard,
  type StoryNode
} from '@shared/game/storyboards'
import { openArtMenu } from '../../play/stageVisuals'
import { isVisualDisplayNode, StoryNodeVisualPreview } from '../StoryNodeVisualPreview'

export function NodeCardBody({
  node: n,
  activeBoard,
  boardById,
  agents,
  updateNodeById
}: {
  node: StoryNode
  activeBoard: Storyboard
  boardById: Map<string, Storyboard>
  agents: readonly { id: string; name?: string }[]
  updateNodeById: (id: string, patch: Partial<StoryNode>, dataPatch?: Partial<StoryNode['data']>) => void
}) {

  const d = n.data
  const meta = STORY_NODE_BY_KIND[n.kind]

  if (isVisualDisplayNode(n.kind)) {
    return (
      <StoryNodeVisualPreview
        node={n}
        variant="node"
        onPickArt={(e) =>
          openArtMenu(e, {
            title: `Backdrop — ${n.title}`,
            prompt: d.text || d.caption || `${activeBoard.title} — ${n.title}`,
            currentImage: d.image || null,
            onPicked: (assetId) => updateNodeById(n.id, {}, { image: assetId || undefined })
          })
        }
      />
    )
  }

  if (n.kind === 'sub_storyboard') {
    const target = d.storyboardId ? boardById.get(d.storyboardId) : null
    const inputPairs = Object.entries(d.subInputs ?? {}).filter(([, v]) => v !== '')
    const overrideEntries = Object.entries(d.nodeOverrides ?? {}).flatMap(([, fields]) => Object.entries(fields))
    const previewChips = [
      ...inputPairs.slice(0, 2).map(([k, v]) => `${k}=${v}`),
      ...overrideEntries.slice(0, 2).map(([k, v]) => `${k}=${String(v)}`)
    ]
    const totalCustom = inputPairs.length + overrideEntries.length
    return (
      <div className="flex h-full flex-col justify-center gap-0.5">
        <span className="truncate font-display text-[11.5px] font-bold text-tint-cyan">
          {target ? target.title : 'Unlinked Sub-Graph'}
        </span>
        {previewChips.length > 0 ? (
          <span className="truncate font-data text-[9.5px] text-accent">
            {previewChips.slice(0, 2).join(' · ')}
            {totalCustom > 2 ? ` (+${totalCustom - 2})` : ''}
          </span>
        ) : (
          <span className="text-[10px] text-dim">
            {target
              ? `${target.nodes.length} node${target.nodes.length === 1 ? '' : 's'} · Double-click to enter`
              : 'Click + New below or pick in Inspector'}
          </span>
        )}
      </div>
    )
  }

  if (n.kind === 'set_var') {
    const ops = resolveVarOps(d)
    if (!ops.length) return <div className="text-[10.5px] text-dim">Add variables in Inspector</div>
    return (
      <div className="flex flex-col gap-0.5 font-data text-[10px] text-ok">
        {ops.slice(0, 2).map((o, oi) => (
          <span key={oi} className="truncate">
            {o.varName} {o.varOp} {o.varValue}
          </span>
        ))}
        {ops.length > 2 && <span className="text-[9.5px] text-dim">+{ops.length - 2} more</span>}
      </div>
    )
  }
  if (n.kind === 'card_swap') {
    const give = d.cardSwap?.give ?? []
    const take = d.cardSwap?.take ?? []
    return (
      <div className="line-clamp-2 text-[10.5px] text-ok">
        {give.length ? `+ ${give.join(', ')}` : ''}
        {give.length && take.length ? ' · ' : ''}
        {take.length ? `− ${take.join(', ')}` : ''}
        {!give.length && !take.length ? 'Configure give / take cards' : ''}
      </div>
    )
  }
  if (n.kind === 'trigger_damage') {
    const who = d.actorRef ? ` → ${storyActorDisplayLabel(d.actorRef)}` : ''
    return <div className="font-data text-[11px] text-alert">Deal {d.damageAmount || '10'} {d.damageType || 'damage'}{who}</div>
  }
  if (n.kind === 'trigger_heal') {
    const who = d.actorRef ? ` → ${storyActorDisplayLabel(d.actorRef)}` : ''
    return <div className="font-data text-[11px] text-ok">Heal {d.healAmount || '25'} HP{who}</div>
  }
  if (n.kind === 'trigger_buff') {
    const who = d.actorRef ? ` → ${storyActorDisplayLabel(d.actorRef)}` : ''
    return <div className="font-data text-[10.5px] text-accent">Apply buff: {d.buffId || '(unset)'}{who}</div>
  }
  if (n.kind === 'trigger_loot') {
    return <div className="font-data text-[10.5px] text-ok">Roll loot: {d.lootTableId || '(unset)'}</div>
  }
  if (n.kind === 'trigger_combat') {
    return <div className="font-data text-[10.5px] text-alert">Start combat{d.monsterId ? `: ${d.monsterId}` : ''}</div>
  }
  if (n.kind === 'skill_check') {
    return (
      <div className="font-data text-[11px] text-alert">
        Roll {d.checkId || 'd20'} vs DC {d.dc ?? 12}
      </div>
    )
  }
  if (n.kind === 'branch' || n.kind === 'gate') {
    return (
      <div className="text-[10.5px] text-ink">
        If <span className="font-data text-accent">{d.flag || '(unset)'}</span>{' '}
        {d.op && d.op !== 'is_set' ? `${d.op} ${d.expected ?? ''}` : ''}
      </div>
    )
  }
  if (n.kind === 'switch_var') {
    return (
      <div className="text-[10.5px] text-tint-cyan">
        Switch on <span className="font-data text-ink">{d.flag || 'var'}</span> ({(d.cases ?? []).length} cases)
      </div>
    )
  }
  if (n.kind === 'chance') {
    return <div className="font-data text-[11px] text-accent">{d.percent ?? 50}% chance to trigger</div>
  }
  if (n.kind === 'chat_handoff') {
    const dest = handoffTarget(d.targetView).label
    const targetAgent = agents.find((a) => a.id === d.agentId)?.name
    return (
      <div className="flex flex-col gap-0.5 text-[10.5px] leading-snug text-ok">
        <span className="font-semibold">
          → {dest}
          {d.targetView === 'play_view'
            ? d.targetWorldId
              ? ` · ${d.targetWorldId}`
              : ''
            : targetAgent
              ? ` · ${targetAgent}`
              : ''}
          {d.targetView !== 'play_view' && (d.newSession !== false ? ' · new chat' : ' · same chat')}
        </span>
        {d.openingPrompt && <span className="line-clamp-2 text-dim">{d.openingPrompt}</span>}
      </div>
    )
  }
  if (n.kind === 'option_select') {
    const opts = d.selectOptions ?? []
    return (
      <div className="flex flex-col gap-0.5 text-[10.5px] leading-snug">
        <span className="font-semibold text-accent">
          {opts.length} option{opts.length === 1 ? '' : 's'}
          {d.pickKind && ` + every ${d.pickKind}${d.pickTags?.length ? ` #${d.pickTags.join(' #')}` : ''}`}
        </span>
        {d.choiceVar && <span className="font-data text-dim">→ {`{{${d.choiceVar}}}`}</span>}
      </div>
    )
  }
  if (n.kind === 'world_mutation') {
    const count = d.mutations?.length ?? 0
    return <div className="line-clamp-2 text-[10.5px] text-ok">{count ? `${count} world mutation(s)` : 'Add mutations in Inspector'}</div>
  }
  return (
    <p className="line-clamp-3 text-[10.5px] leading-snug text-dim">
      {d.text || d.caption || d.openingLine || d.directorNote || d.boardMessage || d.placeKey || meta.description}
    </p>
  )

}

export function NodeCardFooter({
  node: n,
  boardById,
  openSubGraph,
  createAndLinkSubGraph,
  openSceneDirector
}: {
  node: StoryNode
  boardById: Map<string, Storyboard>
  openSubGraph: (targetBoardId: string) => void
  createAndLinkSubGraph: (node: StoryNode) => Promise<void>
  openSceneDirector?: (nodeId: string) => void
}) {

  if (n.kind === 'scene_line' && openSceneDirector) {
    return (
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => openSceneDirector(n.id)}
        className="flex w-full items-center justify-center gap-1 font-ui text-[10.5px] font-semibold text-accent hover:text-ink cursor-pointer"
      >
        <Clapperboard className="h-3 w-3" />
        Open Scene Director ↗
      </button>
    )
  }

  if (n.kind !== 'sub_storyboard') return null
  const linked = Boolean(n.data.storyboardId && boardById.has(n.data.storyboardId))
  return linked ? (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => openSubGraph(n.data.storyboardId!)}
      className="flex w-full items-center justify-center gap-1 font-ui text-[10.5px] font-semibold text-tint-cyan hover:text-ink cursor-pointer"
    >
      <ArrowUpRight className="h-3 w-3" />
      Open Sub-Graph
    </button>
  ) : (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => void createAndLinkSubGraph(n)}
      className="flex w-full items-center justify-center gap-1 font-ui text-[10.5px] font-semibold text-accent hover:text-ink cursor-pointer"
    >
      <Plus className="h-3 w-3" />
      New Sub-Graph
    </button>
  )

}
