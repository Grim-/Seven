import { ArrowRight, Variable } from 'lucide-react'
import { VarKeyPicker } from './pickers'
import type { StoryboardLiveOptions } from './shared'
import { StoryLinkInput } from './StoryLinkInput'

/**
 * What one output (choice, clickable prop, selector option) sends when it fires: a value — text, an
 * `@kind:id` link to any entry, or `{{var}}` — and the variable it is written into.
 */
export function OutputSendRow({
  value,
  outVar,
  fallback,
  opts,
  onChange,
  showVar = true
}: {
  value: string | undefined
  outVar?: string | undefined
  /** Shown as the placeholder: what is sent when no value is set (the label). */
  fallback: string
  /** Live flag suggestions; the board's own variables are always offered. */
  opts?: Pick<StoryboardLiveOptions, 'flags'>
  onChange: (patch: { outValue?: string; outVar?: string }) => void
  showVar?: boolean
}) {
  return (
    <div className="flex items-center gap-1 pl-8">
      <span className="shrink-0 font-label text-[9px] font-bold caps-8 text-faint" title="What this output sends when picked">
        Sends
      </span>
      <div className="min-w-0 flex-1">
        <StoryLinkInput
          value={value ?? ''}
          onValue={(next) => onChange({ outValue: next.trim() || undefined })}
          placeholder={`"${fallback}" · or @link / {{var}}`}
        />
      </div>
      {showVar && (
        <>
          <ArrowRight className="h-3 w-3 shrink-0 text-faint" />
          <div className="w-32 shrink-0">
            <VarKeyPicker
              value={outVar || null}
              options={opts?.flags}
              placeholder="variable…"
              onChange={(v) => onChange({ outVar: v || undefined })}
            />
          </div>
        </>
      )}
    </div>
  )
}

/** The node-level variable that receives whatever output was picked. */
export function PickedVarField({
  value,
  opts,
  label = 'Picked choice →',
  onChange
}: {
  value: string | undefined
  opts?: Pick<StoryboardLiveOptions, 'flags'>
  label?: string
  onChange: (next: string | undefined) => void
}) {
  return (
    <div className="flex items-center gap-1.5" title="Stores what the picked output sends, usable later as {{var}}">
      <Variable className="h-3 w-3 shrink-0 text-ok" />
      <span className="shrink-0 font-label text-[9.5px] font-bold caps-8 text-dim">{label}</span>
      <div className="w-36">
        <VarKeyPicker value={value || null} options={opts?.flags} placeholder="variable…" onChange={(v) => onChange(v || undefined)} />
      </div>
    </div>
  )
}
