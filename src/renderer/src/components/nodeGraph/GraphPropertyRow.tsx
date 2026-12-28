import { ChevronRight, GripVertical, Plug } from 'lucide-react'
import { propertyInput, type GraphProperty } from '@shared/graphTypes'
import { cn } from '../../lib/cn'
import { PictureGridButton, type PictureChoice } from '../canvasEditor/PictureGrid'
import { IconActions, InlineEdit, OptionTile, ScrubNumber, SettingRow, openMenu, type MenuItem } from '../ui'
import { InlinePortEditor, hasPortEditor, portEditorRanged, portSpan } from './portEditors'
import { typeColor } from './propertyTypeChoices'

/** Drag data type of a graph property dragged onto a node graph canvas (`GraphCanvasDrop`): its id. */
export const GRAPH_PROPERTY_DRAG = 'application/x-seven-graph-property'

/**
 * One graph property in a properties list: its header (dragged onto the canvas to place it; click to open) and,
 * open, all its settings at full width: type, default, range, exposed, section and hint.
 */
export function GraphPropertyRow({
  property: p,
  types,
  open,
  actions,
  onToggle,
  onPatch
}: {
  property: GraphProperty
  types: readonly PictureChoice[]
  open: boolean
  actions: MenuItem[]
  onToggle: () => void
  onPatch: (change: Partial<GraphProperty>) => void
}) {
  const spec = propertyInput(p)
  const span = portSpan(spec)
  const typeLabel = types.find((t) => t.value === p.type)?.label ?? p.type
  return (
    <div onContextMenu={(e) => openMenu(e, p.name, actions)} className={cn('flex flex-col border-b border-line/40', open && 'tone-well-30')}>
      <div
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(GRAPH_PROPERTY_DRAG, p.id)
          e.dataTransfer.effectAllowed = 'copy'
        }}
        className="group flex h-9 items-center gap-1.5 px-1.5 hover:tone-well-40"
      >
        <button type="button" title={open ? 'Close' : 'Open its settings'} onClick={onToggle} className="flex h-6 w-5 shrink-0 cursor-pointer items-center justify-center text-dim hover:text-accent">
          <ChevronRight className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-90 text-accent')} />
        </button>
        <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-faint" />
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: typeColor(p.type) }} />
        <InlineEdit value={p.name} required title="Rename" className="min-w-0 flex-1 font-ui text-[12px] font-semibold text-ink" onSave={(name) => onPatch({ name })} />
        <span className="shrink-0 font-label text-[10px] text-faint">{typeLabel}</span>
        {p.exposed && (
          <span title="Exposed: shown and set by whatever runs this graph">
            <Plug className="h-3.5 w-3.5 shrink-0 text-accent" />
          </span>
        )}
        <IconActions items={actions} className="opacity-60 group-hover:opacity-100" />
      </div>
      {open && (
        <div className="flex flex-col border-l-2 border-accent/60 px-3 pb-2.5">
          <SettingRow label="Type">
            <PictureGridButton title="Type" choices={types} value={p.type} onChange={(type) => type !== p.type && onPatch({ type, value: undefined, span: undefined })} />
          </SettingRow>
          {hasPortEditor(spec) && (
            <SettingRow label="Default" hint="Its value until whatever runs the graph sets it" wide>
              <InlinePortEditor wide spec={spec} value={p.value} onChange={(value) => onPatch({ value })} />
            </SettingRow>
          )}
          {portEditorRanged(spec) && (
            <SettingRow label="Range" hint="What its control scrubs over, here and where the graph is run" wide>
              <div className="grid w-full grid-cols-3 gap-1.5">
                <ScrubNumber label="Min" value={span.min} min={-1e6} max={span.max} step={span.step} commitOnRelease className="h-7" onChange={(min) => onPatch({ span: { ...span, min } })} />
                <ScrubNumber label="Max" value={span.max} min={span.min} max={1e6} step={span.step} commitOnRelease className="h-7" onChange={(max) => onPatch({ span: { ...span, max } })} />
                <ScrubNumber label="Step" value={span.step} min={0.0001} max={1000} step={0.001} commitOnRelease className="h-7" onChange={(step) => onPatch({ span: { ...span, step } })} />
              </div>
            </SettingRow>
          )}
          <div className="py-1.5">
            <OptionTile
              icon={<Plug className="h-4 w-4" />}
              title="Exposed"
              hint="Shown and set by whatever runs this graph: a Subgraph node, a recipe runner"
              checked={p.exposed === true}
              onChange={(exposed) => onPatch({ exposed: exposed || undefined })}
            />
          </div>
          <SettingRow label="Section" hint="The heading it is listed under where the graph is run">
            <InlineEdit value={p.section ?? ''} placeholder="None" className="w-40 text-right font-ui text-[11.5px] text-dim" onSave={(section) => onPatch({ section: section.trim() || undefined })} />
          </SettingRow>
          <SettingRow label="Hint" hint="Shown on its control where the graph is run" wide>
            <InlineEdit value={p.hint ?? ''} placeholder="What it does" className="w-full font-ui text-[11.5px] text-dim" onSave={(hint) => onPatch({ hint: hint.trim() || undefined })} />
          </SettingRow>
        </div>
      )}
    </div>
  )
}
