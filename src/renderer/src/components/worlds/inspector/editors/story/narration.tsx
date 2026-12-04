import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { ZoneMoodPreset } from '@shared/game/components'
import { resolveNarrationBeats } from '@shared/game/storyboards'
import { BrowsePick } from '../../../../ui'
import { LinkTextarea } from '../../../../data/LinkTextarea'
import { registerNodeInspector } from '../../registry'
import { ArtField, Field, MOOD_OPTIONS, TXT } from '../../shared'

registerNodeInspector('narration', function NarrationEditor({ node, boardTitle, onPatchData }) {
  const d = node.data
  const beats = resolveNarrationBeats(d)
  const setBeats = (next: string[]) => {
    const cleaned = next.length ? next : ['']
    onPatchData({ beats: cleaned, text: cleaned[0] ?? '' })
  }
  const moveBeat = (idx: number, dir: -1 | 1) => {
    const target = idx + dir
    if (target < 0 || target >= beats.length) return
    const copy = [...beats]
    const [item] = copy.splice(idx, 1)
    copy.splice(target, 0, item)
    setBeats(copy)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_112px] items-center gap-2">
        <ArtField node={node} boardTitle={boardTitle} fieldKey="image" label="Backdrop" onPatchData={onPatchData} />
        <Field label="Mood">
          <BrowsePick
            value={d.moodPreset ?? 'none'}
            options={MOOD_OPTIONS}
            placeholder="Mood"
            clearable={false}
            onChange={(v) => v && onPatchData({ moodPreset: v as ZoneMoodPreset })}
          />
        </Field>
      </div>
      <div className="flex items-center justify-between pt-0.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Beats ({beats.length})</span>
        <button
          type="button"
          onClick={() => setBeats([...beats, ''])}
          className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
        >
          <Plus className="h-3 w-3" /> Beat
        </button>
      </div>
      {beats.map((beat, idx) => (
        <div key={idx} className="flex flex-col gap-1 border-l-2 border-l-accent/45 tone-well-50 p-1.5">
          <div className="flex items-center justify-between gap-1 text-[10px] text-dim">
            <span className="font-data font-bold text-accent-soft">Beat {idx + 1}</span>
            <div className="flex items-center gap-1">
              <button type="button" disabled={idx === 0} onClick={() => moveBeat(idx, -1)} className="text-dim hover:text-ink disabled:opacity-25 cursor-pointer">
                <ArrowUp className="h-3 w-3" />
              </button>
              <button type="button" disabled={idx === beats.length - 1} onClick={() => moveBeat(idx, 1)} className="text-dim hover:text-ink disabled:opacity-25 cursor-pointer">
                <ArrowDown className="h-3 w-3" />
              </button>
              {beats.length > 1 && (
                <button type="button" onClick={() => setBeats(beats.filter((_, bi) => bi !== idx))} className="text-dim hover:text-alert cursor-pointer">
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
          <LinkTextarea
            rows={2}
            value={beat}
            onValue={(text) => setBeats(beats.map((b, bi) => (bi === idx ? text : b)))}
            placeholder="Narration prose… (supports {{var}})"
            className={`${TXT} font-serif`}
          />
        </div>
      ))}
    </div>
  )
})
