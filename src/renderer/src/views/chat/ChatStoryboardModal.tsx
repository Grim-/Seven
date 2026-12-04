import { useState } from 'react'
import { Film, MessageSquarePlus, Pencil, Play, Plus, X } from 'lucide-react'
import type { Storyboard, StoryboardStarterKind } from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useConversation } from '../../lib/conversation'
import { useChatStoryboards } from '../../store/chatStoryboards'
import { toast } from '../../store/toasts'
import { StoryboardGraphEditor } from '../../components/worlds/StoryboardGraphEditor'
import { Button, EmptyState, Modal } from '../../components/ui'

/**
 * Storyboard Picker & Inline Graph Studio launched from Chat View (`/storyboard`, Composer, or sidebar).
 * Supports running any board right inside the active chat OR starting a fresh chat,
 * plus 1-click starter templates (Chat Prelude, Quick Decision, Action Check, Blank Graph).
 */
export function ChatStoryboardModal() {
  const conv = useConversation()
  const open = useChatStoryboards((s) => s.pickerOpen)
  const setOpen = useChatStoryboards((s) => s.setPickerOpen)
  const launch = useChatStoryboards((s) => s.launch)
  const [editing, setEditing] = useState(false)
  const [editingBoardId, setEditingBoardId] = useState<string | null>(null)

  const boards =
    useLive<Storyboard[]>(
      () => (open ? engine('storyboards.list', { world: '' }).catch(() => []) : Promise.resolve([])),
      'storyboards.changed',
      [open]
    ) ?? []

  if (!open) return null

  const hasActiveChat = Boolean(conv.sessionId)

  const createNew = async (starter: StoryboardStarterKind = 'prelude') => {
    try {
      const created = await engine('storyboards.createStarter', { world: '', starter })
      toast.success('Storyboard Created', `"${created.title}" is ready to edit or run.`)
      setEditingBoardId(created.id)
      setEditing(true)
    } catch (err) {
      failed('Could not create storyboard')(err)
    }
  }

  if (editing) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-bg">
        <div className="flex shrink-0 items-center justify-between border-b border-line tone-panel-90 px-4 py-2">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-accent" />
            <span className="font-display text-[14px] font-bold text-ink">Storyboard Studio</span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Back to Picker
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<X className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditing(false)
                setOpen(false)
              }}
            >
              Close
            </Button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1">
          <StoryboardGraphEditor worldId="" initialBoardId={editingBoardId} />
        </div>
      </div>
    )
  }

  return (
    <Modal open={open} title="Storyboards" onClose={() => setOpen(false)} wide>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/40 pb-2.5">
          <p className="text-[12px] text-dim">
            Run any storyboard right inside your current chat or jump-start a fresh session. Tip: type{' '}
            <code className="font-data text-accent">/storyboard</code> in the composer anytime.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEditing(true)}>
              Graph Editor
            </Button>
            <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNew('decision')}>
              Decision
            </Button>
            <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNew('action')}>
              Action Check
            </Button>
            <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNew('prelude')}>
              Chat Prelude
            </Button>
          </div>
        </div>

        {boards.length === 0 ? (
          <EmptyState title="No storyboards yet">
            Build interactive branching preludes, quick inline decisions, visual novel scenes, or skill checks with the visual Node Graph Editor.
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNew('prelude')}>
                Create Chat Prelude
              </Button>
              <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNew('decision')}>
                Create Quick Decision
              </Button>
              <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => void createNew('blank')}>
                Blank Graph
              </Button>
            </div>
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {boards.map((board) => (
              <div
                key={board.id}
                className="shell-slate flex flex-col justify-between gap-3 border-l-2 border-l-accent/70 p-3.5 transition-all hover:border-l-accent"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[14px] font-bold text-ink">{board.title}</span>
                    <span className="shrink-0 font-data text-[10px] text-dim">
                      {board.nodes.length} nodes · {board.presentation === 'inline' ? 'Inline' : 'Stage'}
                    </span>
                  </div>
                  {board.description && (
                    <p className="line-clamp-2 text-[11.5px] leading-relaxed text-dim">{board.description}</p>
                  )}
                  {board.tags && board.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {board.tags.map((tg) => (
                        <span key={tg} className="font-ui text-[10px] text-accent-soft">
                          #{tg}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-end gap-1.5 pt-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setEditingBoardId(board.id)
                      setEditing(true)
                    }}
                  >
                    Edit
                  </Button>
                  {hasActiveChat && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<MessageSquarePlus className="h-3.5 w-3.5" />}
                      onClick={() => launch(board.id, 'new_chat')}
                    >
                      New Chat
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Play className="h-3.5 w-3.5" />}
                    onClick={() => launch(board.id, hasActiveChat ? 'in_chat' : 'new_chat')}
                  >
                    {hasActiveChat ? 'Run in Chat' : 'Start Chat'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
