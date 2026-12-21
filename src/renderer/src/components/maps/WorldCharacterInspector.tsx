import type { ComponentDef } from '@shared/game/core'
import { InteractionPoints } from '../game/InteractionPoints'
import { useEffect, useState } from 'react'
import {
  Crosshair,
  ExternalLink,
  Flag,
  GitBranch,
  Heart,
  Shield,
  Trash2,
  UserCheck,
  Users,
  MapPin,
  Footprints
} from 'lucide-react'
import type { PlaceVisitor, Standing } from '@shared/maps'
import type { WorldEntity } from '@shared/world'
import type { StoredFaction } from '@shared/game/factions'
import { recordHealth, recordStat } from '@shared/game/components'
import { getFactionStance, STANCE_BADGE } from '@shared/game/factions'
import { showName } from '@shared/ids'
import { splitNpcRef } from '@shared/worldNpcs'
import { BrowsePick, type BrowseOption, type MenuItem } from '../ui'
import { InspectorShell, type InspectorTab } from './InspectorShell'
import { SheetPortrait } from '../data/SheetPortrait'
import { useGameCatalog } from '../game/useGameCatalog'
import { buffChips } from '../play/battle/buffChips'
import { placeName } from './placeShapes'
import { openSevenLink } from '../../lib/links'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { cn } from '../../lib/cn'
import { FactionSelect } from '../factions/FactionSelect'
import { NpcRolesEditor } from '../play/NpcRolesEditor'
import type { StoryboardBinding } from '@shared/game/storyboards'
import { StoryboardBindingEditor } from '../worlds/StoryboardBindingEditor'

interface Props {
  visitor: PlaceVisitor
  world: string
  places: Record<string, WorldEntity>
  regions?: Record<string, WorldEntity>
  isPlayer: boolean
  interactionPoints?: ComponentDef[]
  onInteractionPoints?: (points: ComponentDef[]) => void
  standing?: Standing
  currentPlaceKey: string | null
  currentRegionKey?: string | null
  isExpanded?: boolean
  onToggleExpand?: () => void
  onFocusToken?: () => void
  onSetPlayer: () => void
  onSetFaction: (factionId: string | null) => void
  onMoveToPlace: (placeKey: string | null) => void
  onRemoveFromMap: () => void
  onClose: () => void
}

export function WorldCharacterInspector({
  visitor,
  world,
  places,
  regions = {},
  isPlayer,
  standing,
  interactionPoints,
  onInteractionPoints,
  currentPlaceKey,
  currentRegionKey = null,
  isExpanded,
  onToggleExpand,
  onFocusToken,
  onSetPlayer,
  onSetFaction,
  onMoveToPlace,
  onRemoveFromMap,
  onClose
}: Props) {
  const catalog = useGameCatalog()
  const npcRef = splitNpcRef(visitor.sheet)
  const worldNpc = useLive(
    () => (npcRef ? engine('npcs.get', { id: npcRef.id, world: npcRef.world || world, layer: 'template' }).catch(() => null) : Promise.resolve(null)),
    'npcs.changed',
    [npcRef?.id, npcRef?.world, world]
  )
  const [optimisticBinding, setOptimisticBinding] = useState<{ npcId: string; at: number; binding: StoryboardBinding } | null>(null)
  useEffect(() => {
    setOptimisticBinding((prev) => {
      if (!prev || !worldNpc || prev.npcId !== worldNpc.id) return null
      if (worldNpc.updatedAt >= prev.at) return null
      return prev
    })
  }, [worldNpc?.id, worldNpc?.updatedAt])
  const liveBinding: StoryboardBinding =
    optimisticBinding && worldNpc && optimisticBinding.npcId === worldNpc.id
      ? optimisticBinding.binding
      : {
          storyboardId: worldNpc?.storyboardId,
          subInputs: worldNpc?.subInputs,
          graph: worldNpc?.graph
        }
  const factions: StoredFaction[] = useLive(() => engine('factions.list'), 'factions.changed') ?? []
  const playerFactionId = isPlayer ? (visitor.faction || 'player_party') : 'player_party'
  const targetFactionId = visitor.faction || (isPlayer ? 'player_party' : 'monsters')
  const stance = getFactionStance(factions, playerFactionId, targetFactionId)
  const stanceBadge = STANCE_BADGE[stance]

  const hp = recordHealth(visitor.game, catalog)
  const ac = recordStat(visitor.game, catalog, 'armour')
  const speed = recordStat(visitor.game, catalog, 'speed')
  const activeBuffs = visitor.game ? buffChips(visitor.game, catalog, 6) : []
  const hpPercent = hp && hp.max > 0 ? Math.max(0, Math.min(100, (hp.cur / hp.max) * 100)) : 100

  const placeOptions: BrowseOption[] = Object.keys(places)
    .sort((a, b) => placeName(places, a).localeCompare(placeName(places, b)))
    .map((k) => ({ value: k, label: placeName(places, k), group: 'Places' }))

  const currentZoneSummary = currentPlaceKey
    ? { kind: 'Place', label: placeName(places, currentPlaceKey), cls: 'border-accent/60 bg-accent/15 text-accent' }
    : currentRegionKey
      ? { kind: 'Region', label: placeName(regions, currentRegionKey), cls: 'border-tint-purple/60 bg-tint-purple/15 text-tint-purple-ink' }
      : { kind: 'Wilderness', label: 'Wilderness (outside all zones)', cls: 'border-line/60 tone-well-40 text-dim' }

  const tabs: InspectorTab[] = [
    {
      id: 'profile',
      label: 'Profile',
      icon: <Users />,
      body: (
        <div className="flex flex-col gap-3">
          {/* PROFILE CARD */}
          <div className="flex items-start gap-3 border border-line/40 tone-sidebar-40 p-3">
            <div className="relative shrink-0">
              <SheetPortrait
                image={visitor.image}
                className={cn('h-14 w-14 border', isPlayer ? 'border-accent' : 'border-line/60')}
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[13px] font-bold text-ink">{showName(visitor.name)}</span>
                {!isPlayer && (
                  <span
                    className={cn('border px-1.5 py-0.5 text-[9px] font-bold caps', stanceBadge.cls)}
                    title={`Stance toward party: ${stance.toUpperCase()}`}
                  >
                    {stanceBadge.label}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[10.5px]">
                {isPlayer ? (
                  <span className="font-bold text-accent">Active Player</span>
                ) : (
                  <span className="text-dim">NPC / Creature</span>
                )}
              </div>
              {standing?.at && (
                <div className="flex items-center gap-1 text-[10px] text-faint">
                  <MapPin className="h-3 w-3 text-secondary-ink" />
                  <span>
                    Token at: {standing.at.x}, {standing.at.y}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* VITALS & STATS */}
          <div className="flex flex-col gap-2 border border-line/40 tone-sidebar-20 p-2.5">
            <span className="text-[10px] font-bold caps-5 text-faint">Game Vitals</span>
            {hp ? (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 text-dim">
                    <Heart className="h-3.5 w-3.5 text-alert" /> Health
                  </span>
                  <span className="font-bold text-ink">
                    {hp.cur} / {hp.max} HP
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden border border-line/30 tone-panel-60">
                  <div
                    className={cn(
                      'h-full transition-all duration-300',
                      hpPercent > 50 ? 'bg-ok' : hpPercent > 20 ? 'bg-accent' : 'bg-alert'
                    )}
                    style={{ width: `${hpPercent}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-faint">Not joined to the Game tab yet.</div>
            )}
            {(ac !== null || speed !== null) && (
              <div className="grid grid-cols-2 gap-2 border-t border-line/20 pt-1">
                {ac !== null && (
                  <div className="flex items-center justify-between border border-line/30 tone-panel-30 px-2 py-1">
                    <span className="flex items-center gap-1 text-[10.5px] text-dim">
                      <Shield className="h-3 w-3 text-accent" /> Armour
                    </span>
                    <span className="text-[12px] font-bold text-ink">{Math.round(ac)}</span>
                  </div>
                )}
                {speed !== null && (
                  <div className="flex items-center justify-between border border-line/30 tone-panel-30 px-2 py-1">
                    <span className="flex items-center gap-1 text-[10.5px] text-dim">
                      <Footprints className="h-3 w-3 text-secondary-ink" /> Speed
                    </span>
                    <span className="text-[12px] font-bold text-ink">{Math.round(speed)} ft</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* FACTION ASSIGNMENT */}
          <div className="flex flex-col gap-1.5 border border-line/40 tone-sidebar-20 p-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold caps-5 text-faint">
              <Flag className="h-3 w-3 text-secondary-ink" />
              <span>Faction Allegiance</span>
            </div>
            <FactionSelect
              worldId={world}
              value={visitor.faction ?? null}
              onChange={onSetFaction}
              className="h-7 text-[11px]"
            />
          </div>

          {activeBuffs.length > 0 && (
            <div className="flex flex-col gap-1.5 border border-line/40 tone-sidebar-20 p-2.5">
              <span className="text-[10px] font-bold caps-5 text-accent">Active Buffs</span>
              <div className="flex flex-wrap gap-1">
                {activeBuffs.map((c) => (
                  <span
                    key={c}
                    className="border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold caps text-accent"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )
    },
    ...(!isPlayer
      ? [
          {
            id: 'roles',
            label: 'Roles',
            icon: <Shield />,
            body: (
              <div className="flex flex-col gap-3">
                {onInteractionPoints && (
                  <InteractionPoints
                    value={interactionPoints}
                    origin={standing?.at}
                    onChange={onInteractionPoints}
                  />
                )}
                <NpcRolesEditor
                  world={world}
                  sheet={visitor.sheet}
                  game={visitor.game}
                  catalog={catalog}
                  isCreature={'source' in visitor && (visitor as { source?: string }).source === 'creature'}
                />
              </div>
            )
          }
        ]
      : []),
    ...(!isPlayer && worldNpc && npcRef
      ? [
          {
            id: 'storyboard',
            label: 'Storyboard',
            icon: <GitBranch />,
            body: (
              <StoryboardBindingEditor
                worldId={npcRef.world || world}
                title={worldNpc.title}
                value={liveBinding}
                onChange={(binding) => {
                  const stamped = Date.now()
                  setOptimisticBinding({ npcId: worldNpc.id, at: stamped, binding })
                  void engine('npcs.save', {
                    world: npcRef.world || world,
                    previousId: worldNpc.id,
                    npc: {
                      ...worldNpc,
                      storyboardId: binding.storyboardId,
                      subInputs: binding.subInputs,
                      graph: binding.graph
                    }
                  }).catch(failed('Could not save NPC Storyboard'))
                }}
              />
            )
          }
        ]
      : []),
    {
      id: 'location',
      label: 'Location',
      icon: <MapPin />,
      body: (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 border border-line/40 tone-sidebar-20 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold caps-5 text-faint">
                <MapPin className="h-3 w-3 text-secondary-ink" />
                <span>Current Location</span>
              </div>
              <span className={cn('border px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-5', currentZoneSummary.cls)}>
                {currentZoneSummary.kind}
              </span>
            </div>
            <div className="text-[12px] font-semibold text-ink">{currentZoneSummary.label}</div>
            <BrowsePick
              value={currentPlaceKey}
              options={placeOptions}
              placeholder="Move to a Place…"
              onChange={(val) => onMoveToPlace(val)}
              className="w-full"
            />
          </div>
          {isPlayer && onInteractionPoints && (
            <InteractionPoints
              value={interactionPoints}
              origin={standing?.at}
              onChange={onInteractionPoints}
            />
          )}
        </div>
      )
    }
  ]

  const actions: MenuItem[] = [
    ...(onFocusToken ? [{ label: 'Focus', icon: <Crosshair />, onSelect: onFocusToken }] : []),
    ...(!isPlayer ? [{ label: 'Take Control', icon: <UserCheck />, onSelect: onSetPlayer }] : []),
    {
      label: 'Sheet',
      icon: <ExternalLink />,
      onSelect: () => openSevenLink(`seven:sheet/${encodeURIComponent(visitor.sheet)}`)
    },
    { label: 'Take Off Map', icon: <Trash2 />, danger: true, onSelect: onRemoveFromMap }
  ]

  return (
    <InspectorShell
      icon={<Users className="text-secondary-ink" />}
      title={showName(visitor.name)}
      place="worldCharacter"
      tabs={tabs}
      actions={actions}
      isExpanded={isExpanded}
      onToggleExpand={onToggleExpand}
      onClose={onClose}
    />
  )
}
