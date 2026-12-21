import { useState, type ReactNode } from 'react'
import { MoreHorizontal, Plus } from 'lucide-react'
import { Button, MainPane, Panel, Popover } from '../../components/ui'
import { Thread } from '../../components/chat/Thread'
import { ChatHome } from './ChatHome'
import { AgentSide } from '../../components/chat/AgentSide'
import { ContextMeter, InstructionsBanner } from '../../components/chat/ContextMeter'
import { LinksInPromptButton, LinksInPromptSlate } from '../../components/chat/LinksInPrompt'
import { PromptPeek } from '../../components/chat/PromptPeek'
import { ThinkingChip } from '../../components/chat/ThinkingPicker'
import { SceneStrip } from '../../components/chat/SceneStrip'
import { ChatStagePlaceButton } from '../../components/chat/ChatStagePlaceButton'
import { WorldBeatsButton, WorldBeatsSlate } from '../../components/chat/WorldBeatsPeek'
import { IncognitoToggleButton } from '../../components/chat/IncognitoPicker'
import { MetaSceneStage } from '../../components/worldEvents/RoundTable'
import { ChatSettings } from '../../components/chat/ChatSettings'
import { ChatTabletop } from '../../components/chat/ChatTabletop'
import { useBoardSurfaces, useChatDashboard, useTabletopMode } from '../../components/chat/tabletopStore'
import { GraphSlateStackProvider } from '../../components/nodeGraph'
import { AgentAvatar, LookBackground, lookVars } from '../../components/agents/look'
import { VaultVeil } from '../../components/vault/Vault'
import { SidePanel, SidePanelToggle } from '../../components/side/SidePanel'
import { BackdropPicker, ChatAtmosphereOverlay, ChatBackdrop, ChatsBackdrop, SurfaceBackdrop } from '../../components/backdrop/Backdrop'
import { useApp } from '../../store/app'
import { useSessions } from '../../store/sessions'
import { threadProps, useOpenChat } from '../../components/chat/useOpenChat'
import { sessionAgentSheets, type AvatarSize } from '@shared/types'

const NEXT_SIZE: Record<AvatarSize, AvatarSize> = { small: 'medium', medium: 'large', large: 'xl', xl: 'small' }
const HEADER_AVATAR: Record<AvatarSize, number> = { small: 30, medium: 40, large: 52, xl: 64 }

export function Conversation({ lead }: { lead?: ReactNode }) {
  const chat = useOpenChat()
  const { conv, active, agent, agentId } = chat
  const activeId = conv.sessionId
  const [tabletopMode] = useTabletopMode()
  const [dashboard] = useChatDashboard(activeId)
  const { activeSlot } = useBoardSurfaces(dashboard?.id ?? null)
  const surfaceTarget = dashboard ? { dashboardId: dashboard.id, surfaceId: activeSlot.id, label: activeSlot.label } : null
  const updateSettings = useApp((st) => st.updateSettings)
  const avatarSize = useApp((st) => st.settings?.avatarSize ?? 'small')
  const [beatsOpen, setBeatsOpen] = useState(false)
  const [linksOpen, setLinksOpen] = useState(false)
  const [backdropOpen, setBackdropOpen] = useState(false)

  const sheets = sessionAgentSheets(agent, active?.scene)
  const count = sheets.length

  const extras = (
    <>
      <ChatStagePlaceButton
        session={active ?? null}
        onOpenBeats={() => setBeatsOpen(true)}
        onOpenBackdrop={() => setBackdropOpen(true)}
      />
      <PromptPeek />
      <LinksInPromptButton open={linksOpen} onToggle={() => setLinksOpen((v) => !v)} />
      <WorldBeatsButton session={active ?? null} open={beatsOpen} onToggle={() => setBeatsOpen((v) => !v)} />
      <ThinkingChip />
      <IncognitoToggleButton />
      <ContextMeter />
    </>
  )

  if (!activeId) {
    return (
      <>
        <MainPane id="chat">
          <Panel
            surface="chat-log"
            className="h-full min-w-0 flex-1"
            lead={lead}
            tail={<SidePanelToggle />}
            title={<span className="font-semibold text-ink">Chats</span>}
            actions={
              <Button size="sm" variant="primary" icon={<Plus />} onClick={() => void useSessions.getState().startNew(conv)}>
                New Chat
              </Button>
            }
            bodyClassName="relative flex flex-col p-0"
          >
            <ChatsBackdrop skipAtmosphere />
            <div className="relative z-10 flex min-h-0 flex-1 flex-col">
              <ChatHome conv={conv} />
            </div>
          </Panel>
        </MainPane>
        <SidePanel />
      </>
    )
  }

  return (
    <>
      <MainPane id="chat">
        <Panel
          surface="chat-log"
          className="h-full min-w-0 flex-1"
          style={lookVars(agent?.look)}
          lead={lead}
          tail={<SidePanelToggle />}
          title={
            <span className="flex items-center gap-2.5 tablet:min-w-0">
              <span className="font-semibold text-ink tablet:truncate">
                {active ? active.title : 'New chat'}
              </span>
              <span className="contents tablet:hidden">{extras}</span>
              <span className="hidden tablet:flex">
                <Popover title="More" side="bottom" align="start" className="flex flex-col items-start gap-2 p-2" triggerClassName="h-7 w-7 justify-center border border-line/60 text-dim hover:border-accent hover:text-ink" trigger={<MoreHorizontal className="h-4 w-4" />}>
                  {extras}
                </Popover>
              </span>
            </span>
          }
          actions={
            <>
              <AgentSide agent={agent ?? null} scene={active?.scene ?? null} height={HEADER_AVATAR[avatarSize]} />
              {agent ? (
                <ChatSettings
                  agent={agent}
                  session={active ?? null}
                  side="bottom"
                  align="end"
                  trigger={
                    <span
                      title={`${agent.name}${count > 1 ? ` (Playing ${count} characters)` : count === 1 ? ` (Playing @sheet:${sheets[0]})` : ''} · Click or right-click for settings · Shift+click to resize picture`}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          e.stopPropagation()
                          void updateSettings({ avatarSize: NEXT_SIZE[avatarSize] })
                        }
                      }}
                      className="shrink-0 cursor-pointer transition-opacity hover:opacity-90"
                    >
                      <AgentAvatar agent={agent} size={HEADER_AVATAR[avatarSize]} sessionId={activeId} />
                    </span>
                  }
                />
              ) : (
                <AgentAvatar agent={null} size={HEADER_AVATAR[avatarSize]} sessionId={activeId} />
              )}
            </>
          }
          loading={chat.running || chat.loading}
          bodyClassName="relative flex flex-col p-0"
        >
          {tabletopMode.windowed && dashboard ? (
            <>
              <SurfaceBackdrop dashboardId={dashboard.id} surfaceId={activeSlot.id} />
              <ChatBackdrop sessionId={activeId} skipAtmosphere />
              <ChatAtmosphereOverlay sessionId={activeId} />
            </>
          ) : (
            <>
              <ChatsBackdrop skipAtmosphere />
              <LookBackground look={agent?.look} />
              <ChatBackdrop sessionId={activeId} skipAtmosphere />
              <ChatAtmosphereOverlay sessionId={activeId} />
            </>
          )}
          <VaultVeil agentId={agentId ?? null} />
          <div className="relative z-10 flex min-h-0 flex-1 flex-col">
            <GraphSlateStackProvider>
              <ChatTabletop sessionId={activeId} agent={agent ?? null}>
                {active?.scene?.mode === 'meta' && active.scene.eventId ? (
                  <MetaSceneStage session={active} />
                ) : (
                  <SceneStrip session={active ?? null} />
                )}
                <InstructionsBanner />
                <Thread
                  key={conv.key}
                  look={tabletopMode.windowed ? 'tabletop' : 'panel'}
                  {...threadProps(chat, 'No model is loaded. Load one in Models, or give this agent a model, then start typing.')}
                />
              </ChatTabletop>
              <LinksInPromptSlate open={linksOpen} onClose={() => setLinksOpen(false)} />
              <WorldBeatsSlate open={beatsOpen} session={active ?? null} onClose={() => setBeatsOpen(false)} />
            </GraphSlateStackProvider>
          </div>
          {backdropOpen && (
            <BackdropPicker
              sessionId={activeId}
              surfaceTarget={tabletopMode.windowed ? surfaceTarget : null}
              initialScope={tabletopMode.windowed && surfaceTarget ? 'surface' : undefined}
              onClose={() => setBackdropOpen(false)}
            />
          )}
        </Panel>
      </MainPane>
      <SidePanel />
    </>
  )
}
