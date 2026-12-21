import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'
import { sessionAgentSheets, type AgentProfile, type AvatarSize, type SessionMeta } from '@shared/types'
import { Field, Popover, Segmented, StatusBadge } from '../ui'
import { ReasoningStylePicker } from './ReasoningStylePicker'
import { ThinkingPicker } from './ThinkingPicker'
import { ToolChoicePicker } from './ToolChoicePicker'
import { PermissionModePicker } from './PermissionModePicker'
import { ToolsetPicker } from './ToolsetPicker'
import { CharacterPicker } from './CharacterPicker'
import { DraftAgentSelect } from './DraftAgentSelect'
import { AgentAvatar } from '../agents/look'
import { useConversation } from '../../lib/conversation'
import { useApp } from '../../store/app'
import { useSessions } from '../../store/sessions'
import type { NearAlign, NearSide } from '../../lib/fitNear'

const PORTRAIT_SIZE_OPTIONS: { value: AvatarSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Med' },
  { value: 'large', label: 'Large' },
  { value: 'xl', label: 'XL' }
]

export function ChatSettings({
  agent,
  session,
  trigger,
  side = 'bottom',
  align = 'end'
}: {
  agent: AgentProfile | null
  session?: SessionMeta | null
  trigger?: ReactNode
  side?: NearSide
  align?: NearAlign
}) {
  const conv = useConversation()
  const avatarSize = useApp((s) => s.settings?.avatarSize ?? 'medium')
  const updateSettings = useApp((s) => s.updateSettings)
  const isEmptyChat = useSessions((st) => !conv.sessionId || (st.messages[conv.sessionId]?.length ?? 0) === 0)
  if (!agent) return null
  const scene = session?.scene ?? null
  const sheets = sessionAgentSheets(agent, scene)
  const count = sheets.length
  const overrideSuffix = scene?.agentSheetMode === 'set' || scene?.agentSheetMode === 'unset' ? ' (chat override)' : ''

  return (
    <Popover
      title="Agent & chat settings (switch agent, thinking, reasoning, permissions, toolset, character, portrait size)"
      className="w-80 gap-3 p-3 font-ui"
      side={side}
      align={align}
      trigger={
        trigger ?? (
          <StatusBadge tone="idle">
            <span className="flex items-center gap-1">
              <SlidersHorizontal className="h-3 w-3" />
              <ChevronDown className="h-3 w-3" />
            </span>
          </StatusBadge>
        )
      }
    >
      <div className="flex items-center gap-2.5 border-b border-line/60 pb-2.5">
        <AgentAvatar agent={agent} size={30} showCharacterOverlay={false} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12px] font-bold caps-5 text-ink">
            {agent.name}
          </div>
          <div className="truncate text-[10px] text-dim">
            {count > 1
              ? `Roster: ${count} characters${overrideSuffix}`
              : count === 1
                ? `In character: ${sheets[0]}${overrideSuffix}`
                : scene?.agentSheetMode === 'unset'
                  ? 'No character (chat override)'
                  : 'Agent profile'}
          </div>
        </div>
      </div>
      {isEmptyChat && (
        <Field label="Agent">
          <DraftAgentSelect conv={conv} agentId={agent.id} className="w-full" />
        </Field>
      )}
      <Field label="Portrait size">
        <Segmented value={avatarSize} options={PORTRAIT_SIZE_OPTIONS} onChange={(v) => void updateSettings({ avatarSize: v })} />
      </Field>
      <ThinkingPicker />
      <ReasoningStylePicker />
      <ToolChoicePicker />
      <PermissionModePicker labelled />
      <ToolsetPicker agent={agent} />
      <CharacterPicker agent={agent} />
    </Popover>
  )
}
