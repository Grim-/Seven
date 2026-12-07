import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import type { StoryNode } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { toast } from '../../../store/toasts'
import { Modal } from '../../ui'
import { NODE_SECTION_LABELS, useStageClipboard, type NodeSectionKey } from './stageClipboard'

const SELECTABLE_SECTIONS: readonly { key: NodeSectionKey; hint: string }[] = [
  { key: 'art', hint: 'Backdrop, overlay, frame & layout' },
  { key: 'props', hint: 'Placed props, signs, choices & text layout' },
  { key: 'fx', hint: 'Weather, lighting, lens & impacts' },
  { key: 'camera', hint: 'Zoom, focal point, tilt & motion' },
  { key: 'transitions', hint: 'Enter/exit transitions, letterbox & pacing' },
  { key: 'audio', hint: 'Music, ambience & SFX' },
  { key: 'cast', hint: 'Visual Novel scene cast list' },
  { key: 'custom_response', hint: 'Allow custom response, {{var}} & placeholder' },
  { key: 'mutations', hint: 'World mutation actions' },
  { key: 'rules', hint: 'Condition flag rules' }
]

const ALL_KEYS: readonly NodeSectionKey[] = SELECTABLE_SECTIONS.map((s) => s.key)

/**
 * Modern multi-toggle selective property copier for Storyboard nodes.
 * Replaces sprawling 12-item copy menus with a clean button-toggle selector.
 */
export function CopyPropertiesModal({
  node,
  onClose
}: {
  node: StoryNode | null
  onClose: () => void
}) {
  const [picked, setPicked] = useState<NodeSectionKey[]>(['art', 'props', 'fx', 'camera', 'transitions', 'audio'])
  const copyBundle = useStageClipboard((s) => s.copyBundle)

  if (!node) return null

  const allSelected = picked.length === ALL_KEYS.length

  const toggle = (key: NodeSectionKey) => {
    setPicked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
  }

  const commit = (keys: readonly NodeSectionKey[]) => {
    if (!keys.length) return
    copyBundle(keys, node.data, node.title)
    const label =
      keys.length === ALL_KEYS.length
        ? 'All properties'
        : keys.map((k) => NODE_SECTION_LABELS[k]).join(', ')
    toast.info('Properties Copied', `${label} from "${node.title}"`)
    onClose()
  }

  return (
    <Modal open title={`Copy Properties — ${node.title}`} onClose={onClose}>
      <div className="flex flex-col gap-3 font-ui select-none">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-dim">Select any combination of property groups to copy:</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPicked(allSelected ? [] : [...ALL_KEYS])}
              className="border border-line/55 tone-well-70 px-2 py-0.5 text-[10.5px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
            >
              {allSelected ? 'Clear All' : 'Select All'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {SELECTABLE_SECTIONS.map((sec) => {
            const active = picked.includes(sec.key)
            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => toggle(sec.key)}
                className={cn(
                  'flex items-start gap-2 border p-2 text-left transition-colors cursor-pointer',
                  active
                    ? 'border-accent bg-accent/15 text-ink'
                    : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border',
                    active ? 'border-accent bg-accent text-on-accent' : 'border-line/60 bg-bg'
                  )}
                >
                  {active && <Check className="h-3 w-3" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] font-semibold">{NODE_SECTION_LABELS[sec.key]}</div>
                  <div className="line-clamp-1 text-[9.5px] text-dim">{sec.hint}</div>
                </div>
              </button>
            )
          })}
        </div>

        <div className="flex items-center justify-between border-t border-line/40 pt-2.5">
          <button
            type="button"
            onClick={() => commit(ALL_KEYS)}
            className="inline-flex h-8 items-center gap-1.5 border border-line/55 tone-well-70 px-3 text-[11px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy All
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!picked.length}
              onClick={() => commit(picked)}
              className="inline-flex h-8 items-center gap-1.5 border border-accent bg-accent px-3.5 text-[11px] font-bold text-on-accent hover:brightness-110 disabled:opacity-40 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Selected ({picked.length})
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
