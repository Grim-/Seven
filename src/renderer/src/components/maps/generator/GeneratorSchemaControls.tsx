import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, BookmarkCheck, ChevronDown, ChevronRight, Plus, RotateCcw, Trash2 } from 'lucide-react'
import {
  BUILTIN_AUTOMATA,
  BUILTIN_CORRIDOR_STYLES,
  type AutomataPassSpec,
  type CorridorStyleWeight
} from 'agent_map_gen'
import type { MapGeneratorArchetype, MapGeneratorFieldSpec } from '@shared/extensions/mapGen/registry'
import { pairMinMaxFields, type PairedMinMax, type SingleFieldEntry } from '@shared/extensions/mapGen/archetypeFields'
import { Button, CountStepper, RangeSlider, ScrubNumber, Toggle, VectorField, WeightRibbon } from '../../ui'

const LAYOUT_SHAPES = [
  { id: 'blob', label: 'Blob', hint: 'Organic noise-deformed landmass' },
  { id: 'circular', label: 'Circle', hint: 'Rounded island / clearing' },
  { id: 'cross', label: 'Cross', hint: 'Cruciform ridge / keep' },
  { id: 'rectangle', label: 'Rect', hint: 'Blocky / structured plateau' }
] as const

function CompactSection({
  title,
  badge,
  defaultOpen = true,
  children
}: {
  title: string
  badge?: string
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-line/35 pb-2 last:border-b-0 last:pb-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1 py-1 text-left font-label text-[9.5px] font-bold caps-10 text-dim hover:text-ink cursor-pointer"
      >
        {open ? <ChevronDown className="h-3 w-3 shrink-0 text-accent" /> : <ChevronRight className="h-3 w-3 shrink-0 text-faint" />}
        <span>{title}</span>
        {badge && <span className="ml-auto font-data text-[9px] text-faint">{badge}</span>}
      </button>
      {open && <div className="mt-1.5 flex flex-col gap-2">{children}</div>}
    </div>
  )
}

function OverworldSchemaControls({
  archetype,
  config,
  savedDefaults,
  onChange,
  onReset,
  onSaveDefaults
}: {
  archetype: MapGeneratorArchetype
  config: Record<string, unknown>
  savedDefaults?: Record<string, unknown>
  onChange: (patch: Record<string, unknown>) => void
  onReset: () => void
  onSaveDefaults: () => void
}) {
  const effectiveDefaults = useMemo(
    () => ({ ...archetype.defaultConfig, ...(savedDefaults ?? {}) }),
    [archetype.defaultConfig, savedDefaults]
  )

  const groups = useMemo(() => {
    const map = new Map<string, MapGeneratorFieldSpec[]>()
    for (const f of archetype.fields) {
      if (f.kind === 'weights') continue
      const g = f.group || 'General'
      const list = map.get(g) ?? []
      list.push(f)
      map.set(g, list)
    }
    return [...map.entries()].map(([name, fields]) => ({
      name,
      entries: pairMinMaxFields(fields)
    }))
  }, [archetype.fields])

  const hasLayouts = 'layouts' in archetype.defaultConfig || 'layouts' in config
  const defaultLayouts = (effectiveDefaults.layouts as Record<string, number> | undefined) ?? {
    blob: 6,
    circular: 3,
    cross: 1,
    rectangle: 0
  }
  const layouts = ((config.layouts ?? defaultLayouts) as Record<string, number> | undefined) ?? defaultLayouts

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 border-b border-line/35 pb-1.5">
        <span className="truncate font-ui text-[11px] font-semibold text-ink">{archetype.label}</span>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            icon={<BookmarkCheck className="h-3 w-3 text-accent" />}
            onClick={onSaveDefaults}
            title="Save current settings as your default for this archetype"
          >
            Keep
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw className="h-3 w-3" />}
            onClick={onReset}
            title="Reset to defaults"
          />
        </div>
      </div>

      {hasLayouts && (
        <CompactSection title="Stamp Shape Mix" defaultOpen>
          <WeightRibbon
            items={LAYOUT_SHAPES.map((s) => ({
              id: s.id,
              label: s.label,
              weight: Number(layouts[s.id] ?? 0),
              hint: s.hint
            }))}
            onChange={(id, nextWeight) => onChange({ layouts: { ...layouts, [id]: nextWeight } })}
            onReset={() => onChange({ layouts: { ...defaultLayouts } })}
          />
        </CompactSection>
      )}

      {groups.map((group) => {
        const ranges = group.entries.filter((e): e is PairedMinMax => e.kind === 'range')
        const singles = group.entries.filter((e): e is SingleFieldEntry => e.kind === 'single')
        return (
          <CompactSection key={group.name} title={group.name} defaultOpen>
            {ranges.map((entry) => {
              const { minField, maxField } = entry
              const defLo = Number(effectiveDefaults[minField.id] ?? minField.min ?? 0)
              const defHi = Number(effectiveDefaults[maxField.id] ?? maxField.max ?? defLo)
              const lo = typeof config[minField.id] === 'number' ? (config[minField.id] as number) : defLo
              const hi = typeof config[maxField.id] === 'number' ? (config[maxField.id] as number) : defHi
              return (
                <RangeSlider
                  key={entry.key}
                  label={entry.label}
                  hint={minField.description || maxField.description}
                  min={minField.min ?? 0}
                  max={maxField.max ?? 100}
                  step={minField.step ?? 1}
                  value={[lo, Math.max(lo, hi)]}
                  defaultValue={[defLo, Math.max(defLo, defHi)]}
                  onChange={([nextLo, nextHi]) => onChange({ [minField.id]: nextLo, [maxField.id]: nextHi })}
                />
              )
            })}
            {singles.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5">
                {singles.map(({ field }) => {
                  const defVal = Number(effectiveDefaults[field.id] ?? field.min ?? 0)
                  const val = typeof config[field.id] === 'number' ? (config[field.id] as number) : defVal
                  return (
                    <ScrubNumber
                      key={field.id}
                      label={field.label}
                      title={field.description}
                      value={val}
                      min={field.min ?? 0}
                      max={field.max ?? 100}
                      step={field.step ?? 1}
                      defaultValue={defVal}
                      onChange={(next) => onChange({ [field.id]: next })}
                    />
                  )
                })}
              </div>
            )}
          </CompactSection>
        )
      })}
    </div>
  )
}

function AutomataPassList({
  title,
  passes,
  onChange
}: {
  title: string
  passes: AutomataPassSpec[]
  onChange: (next: AutomataPassSpec[]) => void
}) {
  const allWorkers = Object.entries(BUILTIN_AUTOMATA)

  const addPass = (id: string) => {
    onChange([...passes, { automata: id, iterations: 1, order: passes.length + 1 }])
  }

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir
    if (target < 0 || target >= passes.length) return
    const copy = [...passes]
    ;[copy[idx], copy[target]] = [copy[target], copy[idx]]
    onChange(copy.map((p, i) => ({ ...p, order: i + 1 })))
  }

  return (
    <div className="flex flex-col gap-1.5 border border-line/40 tone-well-40 p-2">
      <span className="font-label text-[9px] font-bold caps-8 text-accent-soft">
        {title} ({passes.length})
      </span>

      {passes.length > 0 && (
        <div className="flex flex-col gap-1">
          {passes.map((p, i) => {
            const meta = BUILTIN_AUTOMATA[p.automata]
            return (
              <div
                key={`${p.automata}_${i}`}
                className="flex items-center justify-between gap-1.5 border border-line/40 tone-panel-60 px-2 py-0.5"
              >
                <span className="min-w-0 flex-1 truncate font-ui text-[10.5px] font-semibold text-ink">
                  {i + 1}. {meta?.label ?? p.automata}
                </span>
                <div className="flex shrink-0 items-center gap-0.5">
                  <CountStepper
                    value={p.iterations}
                    min={1}
                    max={6}
                    small
                    onChange={(iterations) =>
                      onChange(passes.map((x, j) => (j === i ? { ...x, iterations } : x)))
                    }
                  />
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                    className="p-0.5 text-dim hover:text-ink disabled:opacity-30 cursor-pointer"
                    title="Move earlier"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={i === passes.length - 1}
                    onClick={() => move(i, 1)}
                    className="p-0.5 text-dim hover:text-ink disabled:opacity-30 cursor-pointer"
                    title="Move later"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(passes.filter((_, j) => j !== i).map((x, j) => ({ ...x, order: j + 1 })))}
                    className="p-0.5 text-dim hover:text-alert cursor-pointer"
                    title="Remove pass"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-1">
        {allWorkers.map(([id, def]) => (
          <button
            key={id}
            type="button"
            onClick={() => addPass(id)}
            className="inline-flex items-center gap-1 border border-line/45 tone-panel-50 px-1.5 py-0.5 font-ui text-[9.5px] text-dim hover:border-accent hover:text-ink cursor-pointer"
          >
            <Plus className="h-2.5 w-2.5 text-accent" />
            {def.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function DungeonSchemaControls({
  archetype,
  config,
  savedDefaults,
  mapWidth,
  mapHeight,
  onChange,
  onReset,
  onSaveDefaults
}: {
  archetype: MapGeneratorArchetype
  config: Record<string, unknown>
  savedDefaults?: Record<string, unknown>
  mapWidth: number
  mapHeight: number
  onChange: (patch: Record<string, unknown>) => void
  onReset: () => void
  onSaveDefaults: () => void
}) {
  const sizeScale = Math.max(1, Math.round(Math.max(mapWidth, mapHeight) / 64))
  const maxMainCap = Math.min(240, Math.max(40, 28 * sizeScale))
  const maxSideCap = Math.min(160, Math.max(24, 18 * sizeScale))

  const baseDefaults = useMemo(
    () => ({ ...archetype.defaultConfig, ...(savedDefaults ?? {}) }),
    [archetype.defaultConfig, savedDefaults]
  )
  const merged = { ...baseDefaults, ...config }

  const defRooms = (Array.isArray(baseDefaults.roomamount) ? baseDefaults.roomamount : [5, 12]) as [number, number]
  const defSideRooms = (Array.isArray(baseDefaults.sideroomcount) ? baseDefaults.sideroomcount : [3, 6]) as [number, number]
  const defSideLen = (Array.isArray(baseDefaults.sidepathlength) ? baseDefaults.sidepathlength : [1, 3]) as [number, number]
  const defCorridors = (Array.isArray(baseDefaults.corridorstyles) ? baseDefaults.corridorstyles : []) as CorridorStyleWeight[]

  const roomAmount = (Array.isArray(merged.roomamount) ? merged.roomamount : defRooms) as [number, number]
  const sideRoomCount = (Array.isArray(merged.sideroomcount) ? merged.sideroomcount : defSideRooms) as [number, number]
  const sidePathLength = (Array.isArray(merged.sidepathlength) ? merged.sidepathlength : defSideLen) as [number, number]
  const roomSize = (Array.isArray(merged.roomsize) ? merged.roomsize : [8, 8]) as [number, number]
  const corridorWidth = Number(merged.corridoorwidth ?? 3)
  const mapMargin = Number(merged.mapmargin ?? 4)
  const smoothCorners = Boolean(merged.smoothcorridoorcorners ?? true)
  const allowHidden = Boolean(merged.allowhiddensidepaths ?? false)
  const hiddenChance = Number(merged.hiddensidepathchance ?? 0.3)
  const branchingChance = Number(merged.branchingchance ?? 0.7)
  const meanderingChance = Number(merged.meanderingchance ?? 0)
  const corridorStyles = (Array.isArray(merged.corridorstyles) ? merged.corridorstyles : defCorridors) as CorridorStyleWeight[]
  const earlyAutomata = (Array.isArray(merged.earlyautomata) ? merged.earlyautomata : []) as AutomataPassSpec[]
  const postAutomata = (Array.isArray(merged.postgenautomata) ? merged.postgenautomata : []) as AutomataPassSpec[]

  const weightOfCorridor = (style: string) => corridorStyles.find((c) => c.style === style)?.weight ?? 0
  const setCorridorWeight = (style: string, weight: number) => {
    const others = corridorStyles.filter((c) => c.style !== style)
    const next = weight > 0 ? [...others, { style, weight }] : others
    onChange({ corridorstyles: next.length > 0 ? next : [{ style: 'straight', weight: 1 }] })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 border-b border-line/35 pb-1.5">
        <span className="truncate font-ui text-[11px] font-semibold text-ink">{archetype.label}</span>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            icon={<BookmarkCheck className="h-3 w-3 text-accent" />}
            onClick={onSaveDefaults}
            title="Save current settings as your default for this dungeon archetype"
          >
            Keep
          </Button>
          <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3 w-3" />} onClick={onReset} title="Reset to defaults" />
        </div>
      </div>

      <CompactSection title="Rooms & Bounds" defaultOpen>
        <RangeSlider
          label="Main Rooms"
          min={2}
          max={maxMainCap}
          step={1}
          value={[roomAmount[0], Math.max(roomAmount[0], roomAmount[1])]}
          defaultValue={defRooms}
          onChange={(next) => onChange({ roomamount: next })}
        />
        <RangeSlider
          label="Side Rooms"
          min={0}
          max={maxSideCap}
          step={1}
          value={[sideRoomCount[0], Math.max(sideRoomCount[0], sideRoomCount[1])]}
          defaultValue={defSideRooms}
          onChange={(next) => onChange({ sideroomcount: next })}
        />
        <RangeSlider
          label="Branch Length"
          min={1}
          max={10}
          step={1}
          value={[sidePathLength[0], Math.max(sidePathLength[0], sidePathLength[1])]}
          defaultValue={defSideLen}
          onChange={(next) => onChange({ sidepathlength: next })}
        />
        <div className="flex flex-col gap-1">
          <span className="font-label text-[9px] font-bold caps-8 text-dim">Base Room Size</span>
          <VectorField
            value={[roomSize[0], roomSize[1] ?? roomSize[0]]}
            labels={['W', 'H']}
            min={4}
            max={28}
            step={1}
            unit="t"
            proportional
            defaultValue={
              Array.isArray(baseDefaults.roomsize)
                ? [Number(baseDefaults.roomsize[0]), Number(baseDefaults.roomsize[1] ?? baseDefaults.roomsize[0])]
                : [8, 8]
            }
            onChange={(next) => onChange({ roomsize: next })}
          />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <ScrubNumber
            label="Corridor"
            unit="t"
            value={corridorWidth}
            min={1}
            max={8}
            step={1}
            defaultValue={Number(baseDefaults.corridoorwidth ?? 3)}
            onChange={(v) => onChange({ corridoorwidth: v })}
          />
          <ScrubNumber
            label="Branch"
            unit="%"
            value={Math.round(branchingChance * 100)}
            min={0}
            max={100}
            step={5}
            defaultValue={Math.round(Number(baseDefaults.branchingchance ?? 0.7) * 100)}
            onChange={(v) => onChange({ branchingchance: v / 100 })}
          />
          <ScrubNumber
            label="Meander"
            unit="%"
            value={Math.round(meanderingChance * 100)}
            min={0}
            max={100}
            step={5}
            defaultValue={Math.round(Number(baseDefaults.meanderingchance ?? 0) * 100)}
            onChange={(v) => onChange({ meanderingchance: v / 100 })}
          />
          <ScrubNumber
            label="Margin"
            unit="t"
            value={mapMargin}
            min={1}
            max={16}
            step={1}
            defaultValue={Number(baseDefaults.mapmargin ?? 4)}
            onChange={(v) => onChange({ mapmargin: v })}
          />
          {allowHidden && (
            <ScrubNumber
              label="Hidden"
              unit="%"
              value={Math.round(hiddenChance * 100)}
              min={5}
              max={100}
              step={5}
              defaultValue={Math.round(Number(baseDefaults.hiddensidepathchance ?? 0.3) * 100)}
              onChange={(v) => onChange({ hiddensidepathchance: v / 100 })}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5">
          <Toggle checked={smoothCorners} onChange={(v) => onChange({ smoothcorridoorcorners: v })} label="Smooth Corners" />
          <Toggle checked={allowHidden} onChange={(v) => onChange({ allowhiddensidepaths: v })} label="Hidden Side Rooms" />
        </div>
      </CompactSection>

      <CompactSection title="Corridor Style Mix" badge={`${corridorStyles.length}`} defaultOpen>
        <WeightRibbon
          items={Object.entries(BUILTIN_CORRIDOR_STYLES).map(([id, def]) => ({
            id,
            label: def.label,
            weight: weightOfCorridor(id)
          }))}
          onChange={(id, w) => setCorridorWeight(id, w)}
          onReset={() => onChange({ corridorstyles: defCorridors })}
        />
      </CompactSection>

      <CompactSection title="Automata Passes" badge={`${earlyAutomata.length + postAutomata.length}`} defaultOpen={earlyAutomata.length + postAutomata.length > 0}>
        <AutomataPassList
          title="Early (Pre-Corridor)"
          passes={earlyAutomata}
          onChange={(next) => onChange({ earlyautomata: next })}
        />
        <AutomataPassList
          title="Post-Gen (Final Polish)"
          passes={postAutomata}
          onChange={(next) => onChange({ postgenautomata: next })}
        />
      </CompactSection>
    </div>
  )
}

export function GeneratorSchemaControls({
  archetype,
  config,
  savedDefaults,
  mapWidth,
  mapHeight,
  onChange,
  onReset,
  onSaveDefaults
}: {
  archetype: MapGeneratorArchetype
  config: Record<string, unknown>
  savedDefaults?: Record<string, unknown>
  mapWidth: number
  mapHeight: number
  onChange: (patch: Record<string, unknown>) => void
  onReset: () => void
  onSaveDefaults: () => void
}) {
  if (archetype.kind === 'dungeon') {
    return (
      <DungeonSchemaControls
        archetype={archetype}
        config={config}
        savedDefaults={savedDefaults}
        mapWidth={mapWidth}
        mapHeight={mapHeight}
        onChange={onChange}
        onReset={onReset}
        onSaveDefaults={onSaveDefaults}
      />
    )
  }
  return (
    <OverworldSchemaControls
      archetype={archetype}
      config={config}
      savedDefaults={savedDefaults}
      onChange={onChange}
      onReset={onReset}
      onSaveDefaults={onSaveDefaults}
    />
  )
}
