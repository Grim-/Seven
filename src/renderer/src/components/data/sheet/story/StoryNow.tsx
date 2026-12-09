import type { ReactNode } from 'react'
import { Compass, Flame, MapPin, Target, X } from 'lucide-react'
import type { Story, StoryThread } from '@shared/story'
import { Eyebrow } from '../../../ui'
import { cn } from '../../../../lib/cn'
import { LinkInlineEdit } from '../../LinkInlineEdit'

/** One cell of the present situation: icon and label on one line, the editable value full width under it. */
function NowField({ icon, label, value, placeholder, onSave, className }: { icon: ReactNode; label: string; value: string; placeholder: string; onSave: (v: string) => void; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 tone-panel-45 px-3 py-2.5">
      <span className="flex items-center gap-1.5 [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0">
        {icon}
        <Eyebrow className="text-[9.5px] text-dim">{label}</Eyebrow>
      </span>
      <div className="flex min-w-0">
        <LinkInlineEdit value={value} placeholder={placeholder} title={label} onSave={onSave} className={className ?? 'text-[13.5px] text-ink/90'} />
      </div>
    </div>
  )
}

export function StoryNow({
  story,
  onChange,
  large = false,
  hideDone = false
}: {
  story: Story
  onChange: (story: Story) => void
  large?: boolean
  hideDone?: boolean
}) {
  const setThreads = (threads: StoryThread[]) => onChange({ ...story, threads })
  const saveField = (key: 'where' | 'doing' | 'goal' | 'mood', val: string) => {
    const trimmed = val.trim()
    if (key === 'where') onChange({ ...story, where: trimmed })
    else onChange({ ...story, [key]: trimmed || undefined })
  }

  if (large) {
    return (
      <div className="grid grid-cols-1 gap-px border border-line/40 bg-line/30 md:grid-cols-2">
        <NowField icon={<MapPin className="text-accent" />} label="Where right now" value={story.where} placeholder="@place:… or current location" onSave={(v) => saveField('where', v)} className="text-[15px] font-semibold text-ink" />
        <NowField icon={<Compass className="text-secondary-ink" />} label="Doing right now" value={story.doing ?? ''} placeholder="What is the active scene or immediate action?" onSave={(v) => saveField('doing', v)} />
        <NowField icon={<Target className="text-ok" />} label="Immediate goal / focus" value={story.goal ?? ''} placeholder="What are they actively trying to achieve next?" onSave={(v) => saveField('goal', v)} />
        <NowField icon={<Flame className="text-warn" />} label="Posture / stakes" value={story.mood ?? ''} placeholder="Condition, mood, or immediate pressure (optional)" onSave={(v) => saveField('mood', v)} />
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <LinkInlineEdit
        value={story.where}
        placeholder="Where are they now?"
        title="Where they are now"
        onSave={(v) => saveField('where', v)}
        className="text-[13.5px] text-ink"
      />
      {story.doing && <div className="text-[12px] text-secondary-ink/90">{story.doing}</div>}
      <Eyebrow className="mt-2 text-[10px]">Open threads</Eyebrow>
      {story.threads.map((t, i) =>
        hideDone && t.done ? null : (
          <div key={t.id ?? i} className="group flex items-baseline gap-2 text-[13px]">
            <button
              type="button"
              title={t.done ? 'Reopen' : 'Mark resolved'}
              onClick={() =>
                setThreads(
                  story.threads.map((x, j) =>
                    j === i ? { ...x, done: !x.done, status: !x.done ? 'resolved' : 'active' } : x
                  )
                )
              }
              className={cn(
                'h-3 w-3 shrink-0 translate-y-0.5 border',
                t.done ? 'border-faint bg-faint' : 'border-accent hover:bg-accent/30'
              )}
            />
            <LinkInlineEdit
              value={t.text}
              required
              onSave={(text) => setThreads(story.threads.map((x, j) => (j === i ? { ...x, text } : x)))}
              className={cn('min-w-0 flex-1', t.done ? 'text-faint line-through' : 'text-ink')}
            />
            <button
              type="button"
              title="Remove this thread"
              onClick={() => setThreads(story.threads.filter((_, j) => j !== i))}
              className="text-faint opacity-0 hover:text-alert group-hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )
      )}
      <LinkInlineEdit
        value=""
        placeholder="+ add a thread"
        onSave={(text) => text && setThreads([...story.threads, { text, done: false }])}
        className="self-start text-[12px] text-faint hover:text-accent"
      />
    </div>
  )
}
