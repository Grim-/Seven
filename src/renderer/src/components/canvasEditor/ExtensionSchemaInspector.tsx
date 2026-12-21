import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { VfxColorStop, VfxColorValue, VfxCurveStop } from '@shared/vfx'
import {
  BrowsePick,
  ErrorBoundary,
  Input,
  RangeSlider,
  ScrubNumber,
  Segmented,
  Textarea,
  Toggle,
  VectorField,
  WeightRibbon
} from '../ui'
import { VfxColorField, VfxColorStopsField } from '../vfx/VfxColorField'
import { VfxPicker } from '../vfx/VfxPicker'
import { StoryboardSelect } from '../game/StoryboardSelect'
import { AudioAssetTilePicker, useAudioPreview } from '../shell/AudioCuePanel'
import { useData } from '../../store/data'
import { paramControlRegistry } from './paramControls'

function CollapsibleGroup({
  title,
  defaultOpen = true,
  children
}: {
  title: string
  defaultOpen?: boolean
  children: React.ReactNode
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
      </button>
      {open && <div className="mt-1.5 flex flex-col gap-2">{children}</div>}
    </div>
  )
}

function CurveMiniEditor({
  label,
  stops,
  min = 0,
  max = 2,
  onChange
}: {
  label: string
  stops: VfxCurveStop[]
  min?: number
  max?: number
  onChange: (next: VfxCurveStop[]) => void
}) {
  const start = stops[0]?.value ?? 1
  const mid = stops.length >= 3 ? stops[1]?.value ?? 1 : (start + (stops[stops.length - 1]?.value ?? 0)) / 2
  const end = stops[stops.length - 1]?.value ?? 0

  const setPoint = (idx: 0 | 1 | 2, val: number) => {
    const next: VfxCurveStop[] = [
      { t: 0, value: idx === 0 ? val : start },
      { t: 0.5, value: idx === 1 ? val : mid },
      { t: 1, value: idx === 2 ? val : end }
    ]
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="font-label text-[9px] font-bold caps-8 text-dim">{label}</span>
      <div className="grid grid-cols-3 gap-1">
        <ScrubNumber label="Start" value={start} min={min} max={max} step={0.05} onChange={(v) => setPoint(0, v)} />
        <ScrubNumber label="Mid" value={mid} min={min} max={max} step={0.05} onChange={(v) => setPoint(1, v)} />
        <ScrubNumber label="End" value={end} min={min} max={max} step={0.05} onChange={(v) => setPoint(2, v)} />
      </div>
    </div>
  )
}

function AudioEntityField({
  value,
  onChange
}: {
  value: string
  onChange: (next: string) => void
}) {
  const assets = useData((s) => s.assets)
  const audioAssets = useMemo(() => assets.filter((a) => a.kind === 'audio'), [assets])
  const preview = useAudioPreview()
  return (
    <AudioAssetTilePicker
      assets={audioAssets}
      selectedId={value || null}
      previewId={preview.previewId}
      onPreview={preview.toggle}
      onPick={(asset) => onChange(asset.id)}
      onClear={() => onChange('')}
    />
  )
}

function renderFieldControl(
  field: ExtensionParamField,
  values: Record<string, unknown>,
  onChange: (patch: Record<string, unknown>) => void
) {
  const raw = values[field.id]

  if (field.kind === 'number') {
    const val = typeof raw === 'number' ? raw : field.default
    return (
      <ScrubNumber
        key={field.id}
        label={field.label}
        unit={field.unit}
        title={field.hint}
        value={val}
        min={field.min}
        max={field.max}
        step={field.step ?? 1}
        defaultValue={field.default}
        onChange={(next) => onChange({ [field.id]: next })}
      />
    )
  }

  if (field.kind === 'range') {
    const pair = field.keys
      ? ([
          typeof values[field.keys[0]] === 'number' ? (values[field.keys[0]] as number) : field.default[0],
          typeof values[field.keys[1]] === 'number' ? (values[field.keys[1]] as number) : field.default[1]
        ] as [number, number])
      : Array.isArray(raw) && raw.length >= 2
        ? ([Number(raw[0]), Number(raw[1])] as [number, number])
        : field.default
    return (
      <RangeSlider
        key={field.id}
        label={field.label}
        hint={field.hint}
        unit={field.unit}
        min={field.min}
        max={field.max}
        step={field.step ?? 1}
        value={pair}
        defaultValue={field.default}
        onChange={(next) =>
          field.keys ? onChange({ [field.keys[0]]: next[0], [field.keys[1]]: next[1] }) : onChange({ [field.id]: next })
        }
      />
    )
  }

  if (field.kind === 'vec2') {
    const val: [number, number] = field.keys
      ? [
          typeof values[field.keys[0]] === 'number' ? (values[field.keys[0]] as number) : field.default[0],
          typeof values[field.keys[1]] === 'number' ? (values[field.keys[1]] as number) : field.default[1]
        ]
      : Array.isArray(raw) && raw.length >= 2
        ? [Number(raw[0]), Number(raw[1])]
        : field.default
    return (
      <div key={field.id} className="flex flex-col gap-1" title={field.hint}>
        <span className="font-label text-[9px] font-bold caps-8 text-dim">{field.label}</span>
        <VectorField
          value={val}
          labels={field.labels ?? ['X', 'Y']}
          min={field.min}
          max={field.max}
          step={field.step ?? 1}
          unit={field.unit}
          proportional={field.proportional}
          linkable={field.linkable ?? true}
          defaultValue={field.default}
          onChange={([a, b]) =>
            field.keys ? onChange({ [field.keys[0]]: a, [field.keys[1]]: b }) : onChange({ [field.id]: [a, b] })
          }
        />
      </div>
    )
  }

  if (field.kind === 'boolean') {
    const checked = typeof raw === 'boolean' ? raw : field.default
    return (
      <Toggle
        key={field.id}
        checked={checked}
        onChange={(next) => onChange({ [field.id]: next })}
        label={field.label}
      />
    )
  }

  if (field.kind === 'choice') {
    const val = typeof raw === 'string' ? raw : field.default
    const control = field.control ? paramControlRegistry.get(field.control.id) : undefined
    if (control) {
      const Control = control.component
      return (
        <div key={field.id} className="flex flex-col gap-1" title={field.hint}>
          <span className="font-label text-[9px] font-bold caps-8 text-dim">{field.label}</span>
          <ErrorBoundary compact scope="extensions" label={field.label} resetKey={control.id}>
            <Control
              value={val}
              label={field.label}
              args={field.control?.args}
              options={field.options}
              onChange={(next) => onChange({ [field.id]: next })}
            />
          </ErrorBoundary>
        </div>
      )
    }
    if (field.options.length <= 4) {
      return (
        <div key={field.id} className="flex flex-col gap-1" title={field.hint}>
          <span className="font-label text-[9px] font-bold caps-8 text-dim">{field.label}</span>
          <Segmented
            value={val}
            onChange={(next) => onChange({ [field.id]: next })}
            options={field.options.map((o) => ({ value: o.value, label: o.label }))}
          />
        </div>
      )
    }
    return (
      <div key={field.id} className="flex flex-col gap-1" title={field.hint}>
        <span className="font-label text-[9px] font-bold caps-8 text-dim">{field.label}</span>
        <BrowsePick
          value={val}
          onChange={(next) => onChange({ [field.id]: next })}
          options={field.options.map((o) => ({
            value: o.value,
            label: o.label,
            group: field.group ?? field.label,
            note: o.hint
          }))}
          placeholder={`Pick ${field.label}…`}
        />
      </div>
    )
  }

  if (field.kind === 'weights') {
    const map = (raw && typeof raw === 'object' ? (raw as Record<string, number>) : field.default) ?? field.default
    return (
      <WeightRibbon
        key={field.id}
        label={field.label}
        maxWeight={field.maxWeight ?? 10}
        items={field.items.map((it) => ({
          id: it.id,
          label: it.label,
          hint: it.hint,
          weight: Number(map[it.id] ?? 0)
        }))}
        onChange={(id, nextWeight) => onChange({ [field.id]: { ...map, [id]: nextWeight } })}
        onReset={() => onChange({ [field.id]: { ...field.default } })}
      />
    )
  }

  if (field.kind === 'color') {
    const val = (typeof raw === 'string' ? raw : field.default) as VfxColorValue
    return (
      <VfxColorField
        key={field.id}
        label={field.label}
        value={val}
        onChange={(next) => onChange({ [field.id]: next })}
      />
    )
  }

  if (field.kind === 'colorStops') {
    const stops = (Array.isArray(raw) ? raw : field.default) as VfxColorStop[]
    return (
      <VfxColorStopsField
        key={field.id}
        fallbackColor="accent"
        stops={stops}
        onChange={(next) => onChange({ [field.id]: next })}
      />
    )
  }

  if (field.kind === 'curve') {
    const stops = (Array.isArray(raw) ? raw : field.default) as VfxCurveStop[]
    return (
      <CurveMiniEditor
        key={field.id}
        label={field.label}
        stops={stops}
        min={field.min}
        max={field.max}
        onChange={(next) => onChange({ [field.id]: next })}
      />
    )
  }

  if (field.kind === 'text') {
    const val = typeof raw === 'string' ? raw : field.default
    const control = field.control ? paramControlRegistry.get(field.control.id) : undefined
    if (control) {
      const Control = control.component
      return (
        <div key={field.id} className="flex flex-col gap-1" title={field.hint}>
          <span className="font-label text-[9px] font-bold caps-8 text-dim">{field.label}</span>
          <ErrorBoundary compact scope="extensions" label={field.label} resetKey={control.id}>
            <Control value={val} label={field.label} args={field.control?.args} onChange={(next) => onChange({ [field.id]: next })} />
          </ErrorBoundary>
        </div>
      )
    }
    return (
      <div key={field.id} className="flex flex-col gap-1" title={field.hint}>
        <span className="font-label text-[9px] font-bold caps-8 text-dim">{field.label}</span>
        {field.multiline ? (
          <Textarea
            value={val}
            rows={3}
            placeholder={field.placeholder}
            onChange={(e) => onChange({ [field.id]: e.target.value })}
            className="text-[11px]"
          />
        ) : (
          <Input
            value={val}
            placeholder={field.placeholder}
            onChange={(e) => onChange({ [field.id]: e.target.value })}
            className="h-7 text-[11px]"
          />
        )}
      </div>
    )
  }

  if (field.kind === 'entity') {
    const val = typeof raw === 'string' ? raw : field.default ?? ''
    return (
      <div key={field.id} className="flex flex-col gap-1" title={field.hint}>
        <span className="font-label text-[9px] font-bold caps-8 text-dim">{field.label}</span>
        {field.entityKind === 'vfx' ? (
          <VfxPicker value={val || undefined} onChange={(next) => onChange({ [field.id]: next ?? '' })} />
        ) : field.entityKind === 'storyboard' ? (
          <StoryboardSelect value={val || undefined} onChange={(next) => onChange({ [field.id]: next ?? '' })} />
        ) : field.entityKind === 'audio' ? (
          <AudioEntityField value={val} onChange={(next) => onChange({ [field.id]: next })} />
        ) : (
          <Input
            value={val}
            placeholder={`@${field.entityKind}:id`}
            onChange={(e) => onChange({ [field.id]: e.target.value })}
            className="h-7 text-[11px]"
          />
        )}
      </div>
    )
  }

  return null
}

/**
 * Schema-driven rich parameter inspector shared by Graph Nodes, VFX Layers/Behaviors/Shapes/Motions,
 * Canvas Tools, and custom Module extensions.
 * Automatically groups fields into collapsible sections and packs `number` fields into dense 2-col `ScrubNumber` grids.
 */
export function ExtensionSchemaInspector({
  fields,
  values,
  onChange,
  onReset,
  flat = false
}: {
  fields: readonly ExtensionParamField[]
  values: Record<string, unknown>
  onChange: (patch: Record<string, unknown>) => void
  onReset?: () => void
  /** When true, omits group accordion headers (ideal inside a single behavior/shape card). */
  flat?: boolean
}) {
  const grouped = useMemo(() => {
    const map = new Map<string, ExtensionParamField[]>()
    for (const f of fields) {
      const g = f.group ?? 'Parameters'
      const list = map.get(g) ?? []
      list.push(f)
      map.set(g, list)
    }
    return [...map.entries()]
  }, [fields])

  if (fields.length === 0) {
    return <div className="text-[10.5px] text-faint">No configurable parameters.</div>
  }

  const renderGroupBody = (list: ExtensionParamField[]) => {
    const numbers = list.filter((f) => f.kind === 'number')
    const others = list.filter((f) => f.kind !== 'number')
    return (
      <div className="flex flex-col gap-2">
        {numbers.length > 0 && (
          <div className={numbers.length === 1 ? 'grid grid-cols-1 gap-1.5' : 'grid grid-cols-2 gap-1.5'}>
            {numbers.map((f) => renderFieldControl(f, values, onChange))}
          </div>
        )}
        {others.map((f) => renderFieldControl(f, values, onChange))}
      </div>
    )
  }

  if (flat || grouped.length === 1) {
    return (
      <div className="flex flex-col gap-2">
        {onReset && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onReset}
              title="Reset parameters to defaults"
              className="inline-flex items-center gap-1 text-[10px] text-dim hover:text-accent cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>
        )}
        {renderGroupBody(fields as ExtensionParamField[])}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {onReset && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onReset}
            title="Reset parameters to defaults"
            className="inline-flex items-center gap-1 text-[10px] text-dim hover:text-accent cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>
      )}
      {grouped.map(([groupName, list]) => (
        <CollapsibleGroup key={groupName} title={groupName} defaultOpen>
          {renderGroupBody(list)}
        </CollapsibleGroup>
      ))}
    </div>
  )
}
