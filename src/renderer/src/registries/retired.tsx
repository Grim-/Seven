import { Archive } from 'lucide-react'
import { Fold } from '../components/ui/Fold'
import { registerChatElement } from './chatElements'
import { registerPresentation } from './presentations'
import { extractArchivedText } from './retiredText'

export interface RetiredSpec {
  /** Short human label for the retired element (e.g. "Suggestions", "VN beat"). */
  label: string
  /** One-line explanation of why it no longer exists. */
  reason: string
  /** Optional custom plain-text extractor for the archive foldout. Falls back to `extractArchivedText`. */
  extractText?: (data: Record<string, unknown>) => string
}

/** Shared archive card rendered whenever a historical chat contains a retired or removed element. */
export function RetiredChatCard({ label, reason, data, extractText }: RetiredSpec & { data: Record<string, unknown> }) {
  const archived = (extractText ? extractText(data) : extractArchivedText(data)).trim()
  return (
    <div className="my-2 flex flex-col gap-1.5 border border-line/50 tone-panel-40 px-3 py-2">
      <div className="flex items-center gap-2">
        <Archive className="h-3.5 w-3.5 shrink-0 text-faint" />
        <span className="font-label text-[10.5px] caps-14 text-dim">{label}</span>
        <span className="font-label text-[9.5px] caps-14 text-faint">· Retired</span>
      </div>
      <div className="font-ui text-[12px] leading-snug text-dim">{reason}</div>
      {archived && (
        <Fold label="Archived content">
          <div className="mt-1 whitespace-pre-wrap border-t border-line/40 pt-2 font-ui text-[12.5px] leading-relaxed text-ink/80">{archived}</div>
        </Fold>
      )}
    </div>
  )
}

/** Register a retired chat element (`message.elements[]`) so old chats stay readable without keeping the old component. */
export function registerRetiredChatElement(type: string, spec: RetiredSpec): void {
  registerChatElement(type, {
    View: ({ data }) => <RetiredChatCard {...spec} data={data} />
  })
}

/** Register a retired presentation (`present_*` / tool view) so old chats stay readable without keeping the old component. */
export function registerRetiredPresentation(type: string, spec: RetiredSpec): void {
  registerPresentation(type, ({ fields }) => <RetiredChatCard {...spec} data={fields} />)
}

// ---------------------------------------------------------------------------
// Retired chat elements & presentations registry
// Add new deprecations here (one entry each) and delete the old component.
// ---------------------------------------------------------------------------

registerRetiredPresentation('suggest', {
  label: 'Suggestions',
  reason: 'The suggest tool was removed and replaced by optional post-turn quick replies in Settings → Appearance → Chat.'
})

registerRetiredChatElement('vn_beat', {
  label: 'VN beat',
  reason: 'The vn_beat tool was removed and replaced by the plain-text scene tool.'
})
