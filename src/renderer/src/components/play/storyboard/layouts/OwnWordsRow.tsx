import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { cn } from '../../../../lib/cn'

/**
 * The player's own option: a line they write themselves when none of the listed ones fit,
 * handed to the agent running the scene rather than to a fixed branch.
 */
export function OwnWordsRow({
  placeholder,
  label = 'Something else — write your own…',
  disabled,
  tone = 'slate',
  onSend
}: {
  placeholder?: string
  label?: string
  disabled?: boolean
  tone?: 'slate' | 'page'
  onSend: (text: string) => void
}) {
  const [writing, setWriting] = useState(false)
  const [text, setText] = useState('')
  const clean = text.trim()

  const send = () => {
    if (!clean || disabled) return
    setText('')
    setWriting(false)
    onSend(clean)
  }

  if (!writing) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setWriting(true)}
        className={cn(
          'flex items-center gap-2 text-left font-serif text-[13px] italic text-dim transition-colors hover:text-ink cursor-pointer',
          tone === 'page' ? 'px-2 py-2' : 'shell-slate border-l-2 border-l-dim px-4 py-2 hover:border-l-accent'
        )}
      >
        <Sparkles className="h-3.5 w-3.5 text-accent" />
        {label}
      </button>
    )
  }

  return (
    <div
      className={cn(
        'flex flex-col gap-2',
        tone === 'page' ? 'px-2 py-2' : 'shell-slate border-l-2 border-l-accent px-3 py-2.5'
      )}
    >
      <textarea
        autoFocus
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            send()
          }
          if (e.key === 'Escape') setWriting(false)
        }}
        placeholder={placeholder || 'Describe what you do instead…'}
        className="w-full resize-y select-text border border-line/60 tone-well-80 p-2 font-serif text-[13.5px] leading-snug text-ink placeholder:text-faint focus:border-accent focus:outline-none"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="font-ui text-[10px] text-faint">Enter to send · Shift+Enter for a new line</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWriting(false)}
            className="font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!clean || disabled}
            onClick={send}
            className="font-display text-[12px] font-bold text-accent hover:text-ink cursor-pointer disabled:opacity-40"
          >
            Do it →
          </button>
        </div>
      </div>
    </div>
  )
}
