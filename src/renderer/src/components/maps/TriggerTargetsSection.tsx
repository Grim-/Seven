import { AlertTriangle, ArrowDown, ArrowUp, Box, Cpu, Film, Radio, Trash2 } from 'lucide-react'
import { describeTriggerSummary, type TriggerDef, type TriggerTarget } from '@shared/game/triggers'
import { mapThingKey, PROP_THING, type ObjectLayerData } from '@shared/maps'
import { cn } from '../../lib/cn'
import { BoardBadge, boardToneStyle } from '../boards/BoardBadge'
import { BoardBindingEditor } from '../boards/BoardBindingEditor'
import { useStoryboardOptions } from '../game/StoryboardSelect'
import { BrowsePick, Button, Input } from '../ui'

interface Props {
  trigger: TriggerDef
  world: string
  mapObjects?: ObjectLayerData[]
  onChange: (next: TriggerDef) => void
  onFlush?: () => void
}

/**
 * Multi-target list for a TriggerZone: links directly to map objects/props and/or
 * runs one or more Storyboards (amber) & Logic Boards (blue) sequentially with
 * inline per-instance inputs and gentle broken-reference warnings.
 */
export function TriggerTargetsSection({
  trigger,
  world,
  mapObjects = [],
  onChange
}: Props) {
  const { boards } = useStoryboardOptions(world)

  const objectByKey = new Map<string, ObjectLayerData>()
  for (const o of mapObjects) objectByKey.set(mapThingKey(PROP_THING, o.id), o)

  const boardById = new Map(boards.map((b) => [b.id, b]))

  const objectChoices = mapObjects.map((o) => ({
    value: mapThingKey(PROP_THING, o.id),
    label: o.name || o.id,
    group: 'Map Objects',
    note: o.comps?.length ? `${o.comps.length} piece${o.comps.length === 1 ? '' : 's'}` : 'Prop'
  }))

  const setTargets = (targets: TriggerTarget[]) => onChange({ ...trigger, targets })

  const addObjectTarget = () => {
    const firstKey = objectChoices[0]?.value ?? ''
    setTargets([...trigger.targets, { id: crypto.randomUUID(), kind: 'object', targetKey: firstKey }])
  }

  const addBoardTarget = (boardKind: 'storyboard' | 'logic') => {
    const firstId = boards[0]?.id ?? ''
    setTargets([...trigger.targets, { id: crypto.randomUUID(), kind: 'board', boardId: firstId, boardKind }])
  }

  const addSignalTarget = () => {
    setTargets([...trigger.targets, { id: crypto.randomUUID(), kind: 'signal', signal: '' }])
  }

  const move = (index: number, delta: number) => {
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= trigger.targets.length) return
    const next = [...trigger.targets]
    ;[next[index], next[nextIdx]] = [next[nextIdx], next[index]]
    setTargets(next)
  }

  const updateTarget = (id: string, fn: (t: TriggerTarget) => TriggerTarget) =>
    setTargets(trigger.targets.map((t) => (t.id === id ? fn(t) : t)))

  const summary = describeTriggerSummary(trigger, {
    objectName: (key) => objectByKey.get(key)?.name ?? key,
    boardTitle: (id) => boardById.get(id)?.title ?? id
  })

  return (
    <div className="flex flex-col gap-2.5 font-ui">
      {/* 1-line Plain-English Summary */}
      <div className="border border-line/45 tone-well-40 px-2.5 py-1.5 text-[11px] leading-snug text-dim">
        <span className="font-label text-[9.5px] font-bold caps-10 text-faint">In plain English: </span>
        <span className="text-ink/90">{summary}</span>
      </div>

      {trigger.targets.length === 0 ? (
        <div className="border border-dashed border-line/60 tone-well-30 p-3 text-center text-[11.5px] text-dim">
          No targets linked yet. Link a map object/prop or add a Logic Board or Storyboard below.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {trigger.targets.map((target, idx) => {
            if (target.kind === 'object') {
              const foundObj = target.targetKey ? objectByKey.get(target.targetKey) ?? null : null
              const isMissing = Boolean(target.targetKey && mapObjects.length > 0 && !foundObj)
              return (
                <div
                  key={target.id}
                  className={cn(
                    'flex flex-col gap-1.5 border border-l-2 p-2',
                    isMissing
                      ? 'border-alert/60 border-l-alert bg-alert/5'
                      : 'border-line/50 border-l-tint-cyan tone-panel-40'
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex shrink-0 items-center gap-1 border border-tint-cyan/40 bg-tint-cyan/10 px-1.5 py-0.5 font-label text-[9px] font-bold caps-8 text-tint-cyan">
                      <Box className="h-2.5 w-2.5" />
                      Object
                    </span>
                    <div className="min-w-0 flex-1">
                      <BrowsePick
                        value={target.targetKey || null}
                        options={objectChoices}
                        placeholder="Pick map object / prop…"
                        onChange={(val) =>
                          updateTarget(target.id, (t) =>
                            t.kind === 'object' ? { ...t, targetKey: val ?? '' } : t
                          )
                        }
                      />
                    </div>
                    <Button size="sm" variant="ghost" disabled={idx === 0} onClick={() => move(idx, -1)} title="Move up">
                      <ArrowUp className="h-3 w-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === trigger.targets.length - 1}
                      onClick={() => move(idx, 1)}
                      title="Move down"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setTargets(trigger.targets.filter((t) => t.id !== target.id))}
                      title="Remove target"
                    >
                      <Trash2 className="h-3 w-3 text-alert" />
                    </Button>
                  </div>
                  {isMissing && (
                    <div className="flex items-center gap-1.5 text-[10.5px] text-alert">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span>Linked object is missing from this map — pick a replacement above.</span>
                    </div>
                  )}
                </div>
              )
            }

            if (target.kind === 'signal') {
              const listeners = target.signal
                ? boards.filter((b) => b.trigger.signals?.includes(target.signal)).length
                : 0
              return (
                <div
                  key={target.id}
                  className="flex flex-col gap-1 border border-l-2 border-line/50 border-l-tint-blue tone-panel-40 p-2"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex shrink-0 items-center gap-1 border border-tint-blue/40 bg-tint-blue/10 px-1.5 py-0.5 font-label text-[9px] font-bold caps-8 text-tint-blue">
                      <Radio className="h-2.5 w-2.5" />
                      Signal
                    </span>
                    <Input
                      value={target.signal}
                      onChange={(e) =>
                        updateTarget(target.id, (t) =>
                          t.kind === 'signal' ? { ...t, signal: e.target.value.trim() } : t
                        )
                      }
                      placeholder="e.g. lever_pulled, alarm_raised…"
                      className="h-7 min-w-0 flex-1 text-[11px]"
                    />
                    <Button size="sm" variant="ghost" disabled={idx === 0} onClick={() => move(idx, -1)} title="Move up">
                      <ArrowUp className="h-3 w-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === trigger.targets.length - 1}
                      onClick={() => move(idx, 1)}
                      title="Move down"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setTargets(trigger.targets.filter((t) => t.id !== target.id))}
                      title="Remove target"
                    >
                      <Trash2 className="h-3 w-3 text-alert" />
                    </Button>
                  </div>
                  {target.signal && (
                    <span className="text-[10px] text-dim">
                      Listened by <strong className="text-ink">{listeners}</strong> logic board{listeners === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
              )
            }

            const isLogic = target.boardKind === 'logic'
            const boardKind = isLogic ? 'logic' : 'storyboard'
            const tone = boardToneStyle(boardKind)
            const linkedBoard = !target.inlineBoard && target.boardId ? boardById.get(target.boardId) ?? null : null
            const isMissing = Boolean(!target.inlineBoard && target.boardId && boards.length > 0 && !linkedBoard)

            return (
              <div
                key={target.id}
                className={cn(
                  'flex flex-col gap-2 border border-l-2 p-2',
                  isMissing ? 'border-alert/60 border-l-alert bg-alert/5' : cn('border-line/50 tone-panel-40', tone.rail)
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <BoardBadge kind={boardKind} short />
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" disabled={idx === 0} onClick={() => move(idx, -1)} title="Move up">
                      <ArrowUp className="h-3 w-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === trigger.targets.length - 1}
                      onClick={() => move(idx, 1)}
                      title="Move down"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setTargets(trigger.targets.filter((t) => t.id !== target.id))}
                      title="Remove target"
                    >
                      <Trash2 className="h-3 w-3 text-alert" />
                    </Button>
                  </div>
                </div>

                {isMissing && (
                  <div className="flex items-center gap-1.5 text-[10.5px] text-alert">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span>Missing board &ldquo;{target.boardId}&rdquo; — click the picker below to re-link.</span>
                  </div>
                )}

                <BoardBindingEditor
                  worldId={world}
                  allowInline
                  defaultInlineTitle={trigger.name || 'Trigger Board'}
                  placeholder={isLogic ? 'Pick a Logic Board…' : 'Pick a Storyboard…'}
                  value={{
                    boardId: target.boardId,
                    boardKind,
                    ...(target.propertyOverrides ? { propertyOverrides: target.propertyOverrides } : {}),
                    ...(target.inlineBoard ? { inlineBoard: target.inlineBoard } : {})
                  }}
                  onChange={(next) => {
                    if (!next) {
                      updateTarget(target.id, (t) =>
                        t.kind === 'board'
                          ? { id: t.id, kind: 'board', boardId: '', boardKind: t.boardKind }
                          : t
                      )
                      return
                    }
                    updateTarget(target.id, (t) =>
                      t.kind === 'board'
                        ? {
                            id: t.id,
                            kind: 'board',
                            boardId: next.boardId,
                            boardKind: next.boardKind ?? t.boardKind,
                            ...(next.propertyOverrides ? { propertyOverrides: next.propertyOverrides } : {}),
                            ...(next.inlineBoard ? { inlineBoard: next.inlineBoard } : {})
                          }
                        : t
                    )
                  }}
                />
              </div>
            )
          })}
        </div>
      )}

      {/* Add Target Buttons */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <Button
          size="sm"
          variant="secondary"
          disabled={mapObjects.length === 0}
          icon={<Box className="h-3 w-3 text-tint-cyan" />}
          onClick={addObjectTarget}
          title={mapObjects.length === 0 ? 'Place a prop/object on this map first' : 'Link this zone to a map object or prop'}
        >
          Link Object
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<Cpu className="h-3 w-3 text-tint-blue" />}
          onClick={() => addBoardTarget('logic')}
        >
          Logic Board
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<Film className="h-3 w-3 text-accent" />}
          onClick={() => addBoardTarget('storyboard')}
        >
          Storyboard
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<Radio className="h-3 w-3 text-tint-blue" />}
          onClick={addSignalTarget}
          title="Emit a named World Signal to any listening Logic Boards"
        >
          Emit Signal
        </Button>
      </div>
    </div>
  )
}
