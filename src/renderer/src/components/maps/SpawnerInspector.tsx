import { useMemo } from 'react'
import { Check, Compass, Crosshair, Gem, RefreshCw, Shield, Skull, Sliders, Trash2 } from 'lucide-react'
import type {
  CreatureDisposition,
  CreatureSpawner,
  SpawnerResetMode,
  SpawnerTriggerMode
} from '@shared/maps'
import type { StoredLootTable } from '@shared/game/lootTables'
import { showName } from '@shared/ids'
import type { WorldNpc } from '@shared/worldNpcs'
import { BrowsePick, Button, Field, NumberField, Segmented, SliderNumber, confirmDelete, type BrowseOption, type MenuItem } from '../ui'
import { useCompendiumList } from '../dnd/useCompendiumList'
import { FactionSelect } from '../factions/FactionSelect'
import { FlagSelect } from '../game/FlagSelect'
import { InteractionPoints } from '../game/InteractionPoints'
import { useMapPointPick } from './mapPointPick'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { InspectorShell, type InspectorTab } from './InspectorShell'

interface Props {
  spawner: CreatureSpawner
  world?: string
  isExpanded?: boolean
  onToggleExpand?: () => void
  onChange: (next: CreatureSpawner) => void
  onDelete: () => void
  onClose: () => void
}

const DISPOSITION_OPTIONS: { value: CreatureDisposition; label: string }[] = [
  { value: 'hostile', label: 'Hostile' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'friendly', label: 'Friendly' }
]

const SPAWN_WHEN_OPTIONS: BrowseOption[] = [
  { value: 'map_load', label: 'On Map Load (Stationed)', group: 'Activation' },
  { value: 'proximity', label: 'Proximity Ambush (Radius)', group: 'Activation' },
  { value: 'on_flag', label: 'On World Flag', group: 'Activation' },
  { value: 'action_only', label: 'Action / Script Only', group: 'Activation' }
]

const RESET_WHEN_OPTIONS: BrowseOption[] = [
  { value: 'never', label: 'Never (Unique / One-shot)', group: 'Respawn' },
  { value: 'on_rest', label: 'On Long Rest', group: 'Respawn' },
  { value: 'on_flag', label: 'On World Flag', group: 'Respawn' },
  { value: 'action_only', label: 'Action Only (reset_spawner)', group: 'Respawn' },
  { value: 'on_map_enter', label: 'Every Map Entry', group: 'Respawn' }
]

export function SpawnerInspector({
  spawner,
  world = '',
  isExpanded = false,
  onToggleExpand,
  onChange,
  onDelete,
  onClose
}: Props) {
  const lootTables: StoredLootTable[] = useLive(() => engine('lootTables.list'), 'lootTables.changed') ?? []
  const templateNpcs: WorldNpc[] =
    useLive(() => engine('npcs.list', { world: world || null, layer: 'template' }), 'npcs.changed', [world]) ?? []
  const { refs: monsters } = useCompendiumList('monster')

  const templateOptions: BrowseOption[] = useMemo(() => {
    const npcOpts: BrowseOption[] = templateNpcs.map((n) => {
      const wId = n.worldId || world
      return {
        value: `@world:${wId}/npc/${n.id}`,
        label: showName(n.title),
        group: n.archetype ? 'World Archetypes' : 'World NPCs',
        note: n.id
      }
    })
    const monsterOpts: BrowseOption[] = monsters.map((m) => ({
      value: m.id,
      label: m.name,
      group: 'Bestiary Creatures',
      note: m.facts?.cr !== undefined ? `CR ${m.facts.cr}` : undefined
    }))
    return [...npcOpts, ...monsterOpts]
  }, [templateNpcs, monsters, world])

  const lootOptions: BrowseOption[] = useMemo(
    () =>
      lootTables.map((t) => ({
        value: t.id,
        label: t.name,
        note: `${t.entries.length} drops`,
        group: 'Loot Tables'
      })),
    [lootTables]
  )

  const tabs: InspectorTab[] = [
    {
      id: 'config',
      label: 'Lifecycle & Posture',
      icon: <Sliders />,
      body: (
        <div className="flex flex-col gap-3.5">
          <Field label="Spawned Archetype / Creature">
            <BrowsePick
              value={spawner.monsterId}
              options={templateOptions}
              placeholder="Pick World Archetype or Bestiary Creature…"
              clearable={false}
              onChange={(next) => {
                if (next) onChange({ ...spawner, monsterId: next })
              }}
            />
          </Field>

          <InteractionPoints
            value={spawner.interactionPoints}
            origin={spawner.at}
            onChange={(interactionPoints) => onChange({ ...spawner, interactionPoints })}
          />

          <div className="flex flex-col gap-2 border-t border-line/40 pt-2.5">
            <div className="flex items-center justify-between gap-2 border border-line/45 tone-well-40 px-2.5 py-1.5">
              <span className="font-data text-[11px] text-dim">
                At {Math.round(spawner.at.x)}, {Math.round(spawner.at.y)}
              </span>
              <Button
                size="sm"
                variant="secondary"
                icon={<Crosshair className="h-3 w-3 text-accent" />}
                onClick={() =>
                  useMapPointPick.getState().arm({
                    label: `${spawner.name || 'Spawner'} position`,
                    origin: spawner.at,
                    onPick: (at) => onChange({ ...spawner, at })
                  })
                }
              >
                Move on map
              </Button>
            </div>
            <div className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-1.5">
              <span className="font-label text-[10.5px] caps-5 text-faint">Facing °</span>
              <SliderNumber
                value={spawner.facing ?? 0}
                min={0}
                max={359}
                step={1}
                onChange={(facing) => onChange({ ...spawner, facing })}
                className="w-full"
              />
              <span className="font-label text-[10.5px] caps-5 text-faint">Scale</span>
              <SliderNumber
                value={spawner.scale ?? 1}
                min={0.5}
                max={3}
                step={0.1}
                onChange={(scale) => onChange({ ...spawner, scale })}
                className="w-full"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-line/40 pt-2.5">
            <span className="flex items-center gap-1 font-label text-[10px] font-bold caps-8 text-dim">
              <Shield className="h-3 w-3 text-secondary-ink" /> Posture &amp; Faction
            </span>
            <Field label="Disposition">
              <Segmented
                value={spawner.disposition}
                options={DISPOSITION_OPTIONS}
                onChange={(d) => onChange({ ...spawner, disposition: d as CreatureDisposition })}
              />
            </Field>
            <Field label="Faction">
              <FactionSelect
                worldId={world || undefined}
                value={spawner.faction ?? null}
                onChange={(faction) => onChange({ ...spawner, faction: faction ?? undefined })}
              />
            </Field>
          </div>

          <div className="flex flex-col gap-2 border border-line/60 tone-panel-40 p-2.5">
            <span className="flex items-center gap-1.5 font-label text-[10.5px] font-bold caps-8 text-secondary-ink">
              <Compass className="h-3.5 w-3.5" /> 1. Spawn When
            </span>
            <BrowsePick
              value={spawner.spawnWhen}
              options={SPAWN_WHEN_OPTIONS}
              placeholder="Spawn trigger…"
              clearable={false}
              onChange={(sw) => sw && onChange({ ...spawner, spawnWhen: sw as SpawnerTriggerMode })}
            />
            {spawner.spawnWhen === 'proximity' && (
              <div className="flex items-center gap-2 border-t border-line/30 pt-1.5">
                <span className="text-[10px] caps text-dim">Radius:</span>
                <NumberField
                  min={32}
                  max={800}
                  step={32}
                  value={spawner.triggerRadius ?? 128}
                  onChange={(v) => v !== undefined && onChange({ ...spawner, triggerRadius: Math.round(v) })}
                  className="h-7 w-20 text-[11.5px]"
                />
                <span className="text-[10px] text-faint">
                  px ({Math.round((spawner.triggerRadius ?? 128) / 32)} tiles)
                </span>
              </div>
            )}
            {spawner.spawnWhen === 'on_flag' && (
              <div className="flex flex-col gap-1 border-t border-line/30 pt-1.5">
                <span className="text-[10px] caps text-dim">Required World Flag</span>
                <FlagSelect
                  world={world}
                  value={spawner.spawnFlag}
                  onChange={(f) => onChange({ ...spawner, spawnFlag: f || undefined })}
                  placeholder="Select or enter flag key…"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2 border border-line/60 tone-panel-40 p-2.5">
            <span className="flex items-center gap-1.5 font-label text-[10.5px] font-bold caps-8 text-accent">
              <RefreshCw className="h-3.5 w-3.5" /> 2. Reset When
            </span>
            <BrowsePick
              value={spawner.resetWhen}
              options={RESET_WHEN_OPTIONS}
              placeholder="Reset trigger…"
              clearable={false}
              onChange={(rw) => rw && onChange({ ...spawner, resetWhen: rw as SpawnerResetMode })}
            />
            {spawner.resetWhen === 'on_flag' && (
              <div className="flex flex-col gap-1 border-t border-line/30 pt-1.5">
                <span className="text-[10px] caps text-dim">Reset World Flag</span>
                <FlagSelect
                  world={world}
                  value={spawner.resetFlag}
                  onChange={(f) => onChange({ ...spawner, resetFlag: f || undefined })}
                  placeholder="Flag that resets this spawner…"
                />
              </div>
            )}
          </div>
        </div>
      )
    },
    {
      id: 'rewards',
      label: 'Drops & Loot',
      icon: <Gem />,
      body: (
        <div className="flex flex-col gap-2 border border-line/50 tone-panel-40 p-3">
          <span className="flex items-center gap-1.5 font-label text-[11px] font-bold caps-8 text-ink">
            <Gem className="h-3.5 w-3.5 text-secondary-ink" /> Defeat Drop Table
          </span>
          <span className="text-[11px] text-dim">
            Rolled automatically when this creature is defeated.
          </span>
          <BrowsePick
            value={spawner.lootTableId ?? null}
            options={lootOptions}
            placeholder="Default monster drop (None)"
            onChange={(lootTableId) => onChange({ ...spawner, lootTableId: lootTableId ?? undefined })}
          />
        </div>
      )
    }
  ]

  const actions: MenuItem[] = [
    { label: 'Done', icon: <Check />, onSelect: onClose },
    {
      label: 'Delete Spawner',
      icon: <Trash2 />,
      danger: true,
      onSelect: () => confirmDelete(`Delete ${spawner.name}?`, 'This removes the spawner from the map.', async () => onDelete())
    }
  ]

  return (
    <InspectorShell
      icon={<Skull className="text-alert" />}
      title={spawner.name}
      onRename={(name) => onChange({ ...spawner, name })}
      place="spawner"
      tabs={tabs}
      actions={actions}
      isExpanded={isExpanded}
      onToggleExpand={onToggleExpand}
      onClose={onClose}
    />
  )
}
