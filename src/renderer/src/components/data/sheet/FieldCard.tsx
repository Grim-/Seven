import { useEffect, useRef, useState } from 'react'
import { AtSign, Dices, Eye, EyeOff, GripVertical, Maximize2, Minimize2, PanelRightOpen, Sparkles, Trash2 } from 'lucide-react'
import type { LibraryHit } from '@shared/types'
import { linkFor } from '@shared/text'
import { EditorSlate, InlineTitle, type ReorderProps } from '../../ui'
import { engine } from '../../../lib/ipc'
import { toast } from '../../../store/toasts'
import { Markdown } from '../../chat/Markdown'
import { EntryPicker } from '../../library/EntryPicker'
import { MarkdownEditor, type MarkdownEditorHandle } from '../MarkdownEditor'
import { cn } from '../../../lib/cn'
import { failed } from '../../../lib/notify'

function ToolButton({ active, title, onClick, hoverOnly = false, children }: { active: boolean; title: string; onClick: () => void; hoverOnly?: boolean; children: React.ReactNode }) {
  return (
    <button
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'h-7 w-7 shrink-0 items-center justify-center',
        active ? 'text-accent' : 'text-dim hover:text-accent',
        hoverOnly && !active ? 'hidden group-hover/field:flex group-focus-within/field:flex' : 'flex'
      )}
    >
      {children}
    </button>
  )
}

export function FieldCard({
  name,
  value,
  drag,
  dragOver,
  highlighted = false,
  onValue,
  onRename,
  onRemove,
  onDone,
  inPrompt = true,
  onInPrompt
}: {
  name: string
  value: string
  drag: ReorderProps
  dragOver: boolean
  highlighted?: boolean
  onValue: (text: string) => void
  onRename: (to: string) => void
  onRemove: () => void
  onDone: () => void
  /** False when this box stays on the sheet but is left out of what agents are given. */
  inPrompt?: boolean
  onInPrompt?: (inPrompt: boolean) => void
}) {
  const [editing, setEditing] = useState(false)
  const [picker, setPicker] = useState<'roll' | 'link' | null>(null)
  /** `fit`: a fixed height that scrolls; `grow`: opened out in place to its whole text; `slate`: edited in a slate. */
  const [room, setRoom] = useState<'fit' | 'grow' | 'slate'>('fit')
  const editor = useRef<MarkdownEditorHandle>(null)
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    if (room !== 'grow') return
    const raf = requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
    return () => cancelAnimationFrame(raf)
  }, [room])
  const insert = (text: string) => {
    if (editing && editor.current) return editor.current.insert(text)
    onValue(value.trim() ? `${value.trimEnd()} ${text}` : text)
    setEditing(true)
  }

  const roll = (hit: LibraryHit) => {
    setPicker(null)
    void engine('library.rollText', { text: `@repo:${hit.id}#random` })
      .then((r) => (r.rolled[0]?.error ? toast.error('Could not roll', r.rolled[0].error) : insert(r.text)))
      .catch(failed('Could not roll'))
  }

  return (
    <section
      ref={card}
      {...(editing ? {} : drag)}
      className={cn(
        'group/field flex min-w-0 flex-col border transition-all focus-within:border-accent/70',
        room === 'grow' && 'col-span-full',
        highlighted
          ? 'border-accent bg-accent/[0.08] shadow-[0_0_18px_color-mix(in_srgb,var(--color-accent)_calc(25%*var(--glow)),transparent)]'
          : 'border-line/50 tone-well-45 hover:border-line',
        !inPrompt && 'border-dashed opacity-60 hover:opacity-100 focus-within:opacity-100',
        dragOver && 'border-l-4 border-l-accent'
      )}
    >
      <header className="relative flex items-center gap-1 border-b border-line/30 px-2 py-1.5">
        <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-faint opacity-0 group-hover/field:opacity-100" />
        <InlineTitle value={name} onSave={onRename} className="min-w-[4.5rem] flex-1 truncate font-label text-[11px] font-bold caps-16 text-accent-soft" />
        {highlighted && (
          <span className="flex shrink-0 items-center gap-1 border border-accent bg-accent/20 px-1.5 py-px font-label text-[8.5px] font-bold caps-14 text-accent animate-pulse">
            <Sparkles className="h-2.5 w-2.5" />
            UPDATED
          </span>
        )}
        <ToolButton title="Roll a random value from a repo" active={picker === 'roll'} onClick={() => setPicker(picker === 'roll' ? null : 'roll')}>
          <Dices className="h-3.5 w-3.5" />
        </ToolButton>
        <ToolButton title="Link anything in Seven" active={picker === 'link'} onClick={() => setPicker(picker === 'link' ? null : 'link')}>
          <AtSign className="h-3.5 w-3.5" />
        </ToolButton>
        {onInPrompt && (
          <ToolButton
            title={inPrompt ? 'In the prompt: agents playing this character are given it. Click to leave it out.' : 'Left out of the prompt: kept on the sheet, but agents are not given it. Click to put it back.'}
            active={!inPrompt}
            hoverOnly
            onClick={() => onInPrompt(!inPrompt)}
          >
            {inPrompt ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </ToolButton>
        )}
        <ToolButton title={room === 'grow' ? 'Back to its usual height' : 'Open out to show all of it'} active={room === 'grow'} hoverOnly onClick={() => {
            const next = room === 'grow' ? 'fit' : 'grow'
            setRoom(next)
            if (next === 'grow') setEditing(true)
          }}>
          {room === 'grow' ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </ToolButton>
        <ToolButton title="Edit in a slate with room to work" active={room === 'slate'} hoverOnly onClick={() => setRoom(room === 'slate' ? 'fit' : 'slate')}>
          <PanelRightOpen className="h-3.5 w-3.5" />
        </ToolButton>
        <button title="Take off the sheet (its text is kept)" onClick={onRemove} className="hidden h-7 w-7 shrink-0 items-center justify-center text-dim hover:text-alert group-hover/field:flex group-focus-within/field:flex">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
        {picker === 'roll' && <EntryPicker kind="repo" title="Roll from a repo" onPick={roll} onClose={() => setPicker(null)} />}
        {picker === 'link' && (
          <EntryPicker
            kind={null}
            title="Link to"
            onPick={(hit) => {
              setPicker(null)
              insert(linkFor(hit.kind, hit.id))
            }}
            onClose={() => setPicker(null)}
          />
        )}
      </header>
      <EditorSlate
        label={name}
        open={room === 'slate'}
        anchor={() => card.current?.getBoundingClientRect() ?? null}
        onClose={() => {
          setRoom('fit')
          onDone()
        }}
        footer={<span>Saves as you type</span>}
      >
        <MarkdownEditor rolls autoFocus value={value} onValue={onValue} placeholder="Write it, or type @ to link anything" className="min-h-0 flex-1" />
      </EditorSlate>
      {room === 'slate' ? (
        <button onClick={() => setRoom('fit')} className="px-3.5 py-4 text-left text-[12.5px] italic text-faint hover:text-dim">
          Open in a slate. Click to bring it back here.
        </button>
      ) : editing ? (
        <div className={cn('p-2', room === 'fit' && 'max-h-[22rem] overflow-y-auto', room === 'grow' && 'flex min-h-[24rem] flex-col [&>*]:flex-1')}>
          <MarkdownEditor
            ref={editor}
            compact
            roomy={false}
            rolls
            autoFocus
            value={value}
            onValue={onValue}
            onBlur={() => {
              if (picker) return
              setEditing(false)
              onDone()
            }}
            placeholder="Write it, or type @ to link anything"
          />
        </div>
      ) : value.trim() ? (
        <div role="button" tabIndex={0} onClick={() => setEditing(true)} onKeyDown={(e) => e.key === 'Enter' && setEditing(true)} className={cn('cursor-text px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ink/90 hover:bg-ink/[0.02]', room === 'fit' && 'max-h-[22rem] overflow-y-auto')}>
          <Markdown text={value} />
        </div>
      ) : (
        <button onClick={() => setEditing(true)} className="px-3.5 py-4 text-left text-[12.5px] italic text-faint hover:text-dim">
          Empty. Click to write, or roll / link with the icons above.
        </button>
      )}
    </section>
  )
}
