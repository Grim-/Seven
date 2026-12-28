import { useState } from 'react'
import { Pencil, Trash2, Zap } from 'lucide-react'
import { describeTriggerSummary, triggerBadgeLabel, type TriggerDef } from '@shared/game/triggers'
import type { WorldMeta } from '@shared/world'
import { changeThingsHolding, thingsInSpaces } from '@shared/mapLayers/completeMap'
import { engine } from '../../lib/ipc'
import { changeWorldMapOutline } from '../maps/worldMapOutline'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { toast } from '../../store/toasts'
import { useStoryboardOptions } from '../game/StoryboardSelect'
import { TriggerEditor } from '../play/triggers/TriggerEditor'
import { Button, EmptyState, Modal, Select, confirmDelete } from '../ui'

interface Props {
  world: WorldMeta
}

type TriggerFilter = 'all' | 'board' | 'object' | 'enter' | 'exit' | 'interact'

const FILTER_OPTIONS: { value: TriggerFilter; label: string }[] = [
  { value: 'all', label: 'All Triggers' },
  { value: 'board', label: 'Runs Board' },
  { value: 'object', label: 'Links Object' },
  { value: 'enter', label: 'Step In' },
  { value: 'exit', label: 'Step Out' },
  { value: 'interact', label: 'Interact' }
]

const TRIGGER_FILTERS: Record<TriggerFilter, (t: TriggerDef) => boolean> = {
  all: () => true,
  board: (t) => t.targets.some((x) => x.kind === 'board'),
  object: (t) => t.targets.some((x) => x.kind === 'object'),
  enter: (t) => t.fires === 'enter',
  exit: (t) => t.fires === 'exit',
  interact: (t) => t.fires === 'interact'
}

export function WorldTriggers({ world }: Props) {
  const [filterMap, setFilterMap] = useState<string>('all')
  const [filterMode, setFilterMode] = useState<TriggerFilter>('all')
  const [editingTrigger, setEditingTrigger] = useState<{ trigger: TriggerDef; mapId: string } | null>(null)

  const uses = useLive(() => engine('worlds.outlineUses', { id: world.id }), 'worlds.changed', [world.id]) ?? []
  const { boards } = useStoryboardOptions(world.id)

  const placedTriggers: { trigger: TriggerDef; mapId: string }[] = []
  for (const u of uses) {
    for (const t of thingsInSpaces(u.instance, 'triggers')) {
      placedTriggers.push({ trigger: t, mapId: u.map })
    }
  }

  /** Changes the triggers of the map layer holding `trigger` on map `mapId`. */
  const changeTriggers = (mapId: string, trigger: string, edit: (list: TriggerDef[]) => TriggerDef[]) =>
    changeWorldMapOutline(world.id, mapId, (use) => ({ ...use, instance: changeThingsHolding(use.instance, 'triggers', trigger, edit) }))

  const mapOptions = [{ value: 'all', label: 'All Maps' }, ...uses.map((u) => ({ value: u.map, label: `Map: ${u.map}` }))]
  const filtered = placedTriggers.filter((item) => {
    if (filterMap !== 'all' && item.mapId !== filterMap) return false
    return TRIGGER_FILTERS[filterMode](item.trigger)
  })

  const handleSaveTrigger = async (next: TriggerDef, mapId: string) => {
    await changeTriggers(mapId, next.id, (list) => list.map((t) => (t.id === next.id ? next : t)))
    toast.success('Trigger Saved', next.name)
    setEditingTrigger(null)
  }

  const handleDeleteTrigger = (trigger: TriggerDef, mapId: string) => {
    confirmDelete(
      `Delete trigger "${trigger.name}"?`,
      `It will be removed from map "${mapId}".`,
      async () => {
        await changeTriggers(mapId, trigger.id, (list) => list.filter((t) => t.id !== trigger.id))
        toast.success('Trigger Deleted', trigger.name)
      }
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 font-ui select-none">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-secondary-ink" />
          <span className="text-[12px] font-bold caps-5 text-ink">WORLD TRIGGERS</span>
          <span className="text-[11px] text-dim">
            ({placedTriggers.length} trigger{placedTriggers.length === 1 ? '' : 's'} across {uses.length} map
            {uses.length === 1 ? '' : 's'})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Select value={filterMap} options={mapOptions} onChange={setFilterMap} className="h-7 w-36 text-[11px]" />
          <Select
            value={filterMode}
            options={FILTER_OPTIONS}
            onChange={(v) => setFilterMode(v as TriggerFilter)}
            className="h-7 w-40 text-[11px]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No triggers found">
          {placedTriggers.length === 0
            ? 'No triggers have been placed on maps in this world yet. Place spatial trigger zones in the World Atlas Editor.'
            : 'No triggers match the selected filters.'}
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(({ trigger: t, mapId }) => {
            const summary = describeTriggerSummary(t, {
              boardTitle: (id) => boards.find((b) => b.id === id)?.title ?? id
            })

            return (
              <div
                key={`${mapId}-${t.id}`}
                className="flex flex-col justify-between border border-line/60 tone-well-60 p-3 hover:border-line"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate text-[13px] font-bold text-ink">{t.name}</span>
                    <span className="shrink-0 border border-secondary-ink/40 bg-secondary-ink/15 px-1.5 py-0.5 text-[9px] font-bold text-secondary-ink caps-5">
                      {triggerBadgeLabel(t)}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="border border-line/40 bg-line/10 px-1 text-dim">on {t.fires}</span>
                    {t.once && <span className="border border-alert/40 bg-alert/15 px-1 text-alert">once</span>}
                    {t.conditions.length > 0 && (
                      <span className="border border-accent/40 bg-accent/10 px-1 text-accent">
                        {t.conditions.length} cond
                      </span>
                    )}
                    <span className="text-faint">Map: {mapId}</span>
                  </div>

                  <div className="mt-2 text-[10.5px] leading-snug text-dim">{summary}</div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-line/40 pt-2 text-[10.5px]">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Pencil className="h-3 w-3" />}
                    onClick={() => setEditingTrigger({ trigger: t, mapId })}
                    className="h-6 px-2 text-[10px]"
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 className="h-3 w-3" />}
                    onClick={() => handleDeleteTrigger(t, mapId)}
                    className="h-6 px-2 text-[10px] text-faint hover:text-alert"
                  >
                    Delete
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {editingTrigger && (
        <Modal
          title={`Edit Trigger: ${editingTrigger.trigger.name}`}
          open={true}
          onClose={() => setEditingTrigger(null)}
          wide={true}
        >
          <TriggerEditor
            start={editingTrigger.trigger}
            world={world.id}
            onSave={(next) => handleSaveTrigger(next, editingTrigger.mapId).catch(failed('Could not save the trigger'))}
          />
        </Modal>
      )}
    </div>
  )
}
