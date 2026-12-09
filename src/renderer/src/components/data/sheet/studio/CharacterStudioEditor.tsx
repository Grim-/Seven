import { useState, type ReactNode } from 'react'
import { Bot, Download, UserRound } from 'lucide-react'
import type { CharacterSheet } from '@shared/types'
import { showName } from '@shared/ids'
import { useStored } from '../../../../lib/stored'
import { Markdown } from '../../../chat/Markdown'
import { generateImage } from '../../../pictures/GenerateImageModal'
import { openPortableExport } from '../../../portability/portabilityStore'
import { Button, MainPane, ShellTabs, SidePane, Split } from '../../../ui'
import { pickPicture } from '../../PicturePicker'
import { AddSystemSelect } from '../AddSystemSelect'
import { CharacterStudioAgentSlate } from '../CharacterStudioAgentSlate'
import { SheetHeader } from '../SheetHeader'
import { useSheetDraft } from '../useSheetDraft'
import { useSheetTabs } from '../useSheetTabs'
import { AvatarStage } from './AvatarStage'
import { StageToggles, type StageUi } from './StageToggles'
import { StudioBar } from './StudioBar'
import { useStudioState } from './useStudioState'

const AVATAR = 'avatar'
const COPILOT_KEY = 'seven.charStudio.copilot'

export function CharacterStudioEditor({ start, lead, picker, onNew }: { start: CharacterSheet; lead?: ReactNode; picker?: ReactNode; onNew?: () => void }) {
  const ctl = useSheetDraft(start)
  const [onAvatar, setOnAvatar] = useState(false)
  const tabs = useSheetTabs(ctl, { compact: true, campaign: null, onPick: () => setOnAvatar(false) })
  const [selectedKey, setSelectedKey] = useState('neutral')
  const st = useStudioState(ctl, selectedKey)
  const [statesOpen, setStatesOpen] = useState(true)
  const [mediaOpen, setMediaOpen] = useState(true)
  const [showDialogue, setShowDialogue] = useState(true)
  const ui: StageUi = { statesOpen, setStatesOpen, mediaOpen, setMediaOpen, showDialogue, setShowDialogue }
  const [copilot, setCopilot] = useStored(COPILOT_KEY, { open: false, width: 380 })
  const toggleAgent = () => setCopilot({ ...copilot, open: !copilot.open })

  const { draft, change, image, setPicture } = ctl
  const title = showName(draft.title)
  const previewing = ctl.preview !== null
  const current = onAvatar ? AVATAR : tabs.tab
  const generatePortrait = () =>
    void generateImage({ title: `Portrait for ${title}`, sourceAssetId: image ?? undefined, context: ctl.context }).then((r) => r && setPicture(r.id))

  const content = previewing ? (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 text-[13px]">
      <Markdown text={ctl.preview ?? ''} />
    </div>
  ) : onAvatar ? (
    <AvatarStage st={st} onSelect={setSelectedKey} ui={ui} onToggleAgent={toggleAgent} />
  ) : (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">{tabs.tabs.find((t) => t.value === tabs.tab)?.body}</div>
  )

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg">
      <StudioBar lead={lead} picker={picker} onNew={onNew}>
        {onAvatar && !previewing && <StageToggles ui={ui} />}
        <Button
          size="sm"
          variant="secondary"
          icon={<Download />}
          title="Export the whole character (expressions, items, spells, classes, storyboards & VFX) as a PNG card or .sevenpack bundle"
          onClick={() => openPortableExport({ items: [{ kind: 'sheet', id: start.id, title }] })}
        >
          Export
        </Button>
        <Button size="sm" variant="ghost" active={copilot.open} icon={<Bot />} title="Agent Co-Pilot [4]" onClick={toggleAgent}>
          Agent
        </Button>
      </StudioBar>

      <SheetHeader
        id={start.id}
        sheet={ctl.live}
        title={title}
        image={image}
        portraitFlipX={draft.portraitFlipX}
        portraitFlipY={draft.portraitFlipY}
        fields={draft.fields.length}
        wornBy={ctl.wornBy}
        status={ctl.status}
        error={ctl.error}
        live={ctl.changedTabs.length > 0}
        previewing={previewing}
        onRename={(next) => change({ ...draft, title: next })}
        onPortrait={() => void pickPicture(image, { kinds: ['image', 'video'], what: 'a character portrait', context: ctl.context }).then((r) => r && setPicture(r.id))}
        onClearPortrait={() => setPicture(null)}
        onGeneratePortrait={generatePortrait}
        onToggleFlipX={() => change({ ...draft, portraitFlipX: !draft.portraitFlipX })}
        onToggleFlipY={() => change({ ...draft, portraitFlipY: !draft.portraitFlipY })}
        onAddField={tabs.startAddField}
        onPreview={ctl.togglePreview}
      />

      {!previewing && (
        <ShellTabs
          value={current}
          options={[
            { value: AVATAR, label: 'Avatar', icon: <UserRound /> },
            ...tabs.tabs.map(({ value, label }) => ({ value, label: ctl.changedTabs.includes(value) ? `${label} ●` : label }))
          ]}
          onChange={(v) => (v === AVATAR ? setOnAvatar(true) : tabs.setTab(v))}
          className="shrink-0 px-2 pt-1"
        >
          <AddSystemSelect tabs={tabs} draft={draft} />
        </ShellTabs>
      )}

      <div className="flex min-h-0 flex-1">
        <Split className="w-full">
          <MainPane id="character-studio-content">{content}</MainPane>
          {copilot.open && (
            <SidePane
              id="character-studio-copilot"
              width={copilot.width}
              min={300}
              max={640}
              reset={380}
              onWidth={(width) => setCopilot({ ...copilot, width })}
              className="border-l border-line/40"
            >
              <CharacterStudioAgentSlate
                sheetId={start.id}
                title={title}
                activeStateKey={st.activeState.key}
                configuredStates={Object.keys(st.expressions)}
                onApplyAssetToActiveState={(aid) => st.assignAsset(st.activeState.key, aid)}
                onClose={toggleAgent}
              />
            </SidePane>
          )}
        </Split>
      </div>
    </div>
  )
}
