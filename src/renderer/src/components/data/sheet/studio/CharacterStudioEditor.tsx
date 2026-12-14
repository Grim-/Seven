import { useMemo, useState, type ReactNode } from 'react'
import { Bot, Download, Library, Save, UserRound } from 'lucide-react'
import { avatarBaseMedia, type Avatar } from '@shared/avatars'
import type { CharacterSheet } from '@shared/types'
import { showName } from '@shared/ids'
import { engine } from '../../../../lib/ipc'
import { failed } from '../../../../lib/notify'
import { useStored } from '../../../../lib/stored'
import { useAvatars } from '../../../../store/avatars'
import { toast } from '../../../../store/toasts'
import { AvatarPickerModal } from '../../../avatars/AvatarPicker'
import { UnifiedAvatarStage } from '../../../avatars/studio/UnifiedAvatarStage'
import { BASE_STATE, useUnifiedAvatarStudio } from '../../../avatars/studio/useUnifiedAvatarStudio'
import { Markdown } from '../../../chat/Markdown'
import { generateImage } from '../../../pictures/GenerateImageModal'
import { openPortableExport } from '../../../portability/portabilityStore'
import { Button, MainPane, ShellTabs, SidePane, Split } from '../../../ui'
import { pickPicture } from '../../PicturePicker'
import { AddSystemSelect } from '../AddSystemSelect'
import { CharacterStudioAgentSlate } from '../CharacterStudioAgentSlate'
import { SheetHeader } from '../SheetHeader'
import { sheetToAvatar } from '../sheetAvatar'
import { useSheetDraft } from '../useSheetDraft'
import { useSheetTabs } from '../useSheetTabs'
import { StageToggles, type StageUi } from './StageToggles'
import { StudioBar } from './StudioBar'

const AVATAR = 'avatar'
const COPILOT_KEY = 'seven.charStudio.copilot'

export function CharacterStudioEditor({
  start,
  lead,
  picker,
  onNew
}: {
  start: CharacterSheet
  lead?: ReactNode
  picker?: ReactNode
  onNew?: () => void
}) {
  const ctl = useSheetDraft(start)
  const libraryAvatars = useAvatars((s) => s.list)
  const [onAvatar, setOnAvatar] = useState(false)
  const tabs = useSheetTabs(ctl, { compact: true, campaign: null, onPick: () => setOnAvatar(false) })
  const [selectedKey, setSelectedKey] = useState(BASE_STATE)
  const [statesOpen, setStatesOpen] = useState(true)
  const [mediaOpen, setMediaOpen] = useState(true)
  const [showDialogue, setShowDialogue] = useState(true)
  const [importPickerOpen, setImportPickerOpen] = useState(false)
  const ui: StageUi = { statesOpen, setStatesOpen, mediaOpen, setMediaOpen, showDialogue, setShowDialogue }
  const [copilot, setCopilot] = useStored(COPILOT_KEY, { open: false, width: 380 })
  const toggleAgent = () => setCopilot({ ...copilot, open: !copilot.open })

  const { draft, change, image, setPicture } = ctl
  const title = showName(draft.title)
  const previewing = ctl.preview !== null
  const current = onAvatar ? AVATAR : tabs.tab

  const currentAvatar = useMemo(() => sheetToAvatar(ctl.full, null, libraryAvatars), [ctl.full, libraryAvatars])

  const commitAvatar = (next: Avatar) => {
    const basePic = avatarBaseMedia(next)
    if ((image ?? null) !== basePic) setPicture(basePic)
    change({
      ...draft,
      avatar: next,
      avatarRef: null
    })
  }

  const st = useUnifiedAvatarStudio({
    avatar: currentAvatar,
    onChange: commitAvatar,
    selectedKey,
    title,
    context: ctl.context
  })

  const generatePortrait = () =>
    void generateImage({ title: `Portrait for ${title}`, sourceAssetId: image ?? undefined, context: ctl.context }).then(
      (r) => r && setPicture(r.id)
    )

  const importLibraryAvatar = (src: Avatar) => {
    commitAvatar({
      ...src,
      id: `sheet:${start.id}`,
      name: title,
      builtin: false,
      updatedAt: Date.now()
    })
    toast.success('Avatar imported', `Loaded "${src.name}" into ${title}.`)
  }

  const saveCopyToLibrary = () => {
    void engine('avatars.save', {
      id: null,
      name: `${title} Avatar`,
      description: currentAvatar.description || `Character avatar for ${title}`,
      renderer: currentAvatar.renderer,
      settings: currentAvatar.settings,
      poses: currentAvatar.poses,
      treatments: currentAvatar.treatments
    })
      .then((saved) => toast.success('Saved to Avatars Library', `Created "${saved.name}".`))
      .catch(failed('Could not save avatar to library'))
  }

  const libraryActions = (
    <div className="flex flex-wrap gap-1">
      <Button size="sm" variant="ghost" icon={<Library />} onClick={() => setImportPickerOpen(true)}>
        Copy from Library…
      </Button>
      <Button size="sm" variant="ghost" icon={<Save />} title="Export a standalone copy into Data → Avatars" onClick={saveCopyToLibrary}>
        Export copy as Avatar
      </Button>
      <AvatarPickerModal
        open={importPickerOpen}
        onClose={() => setImportPickerOpen(false)}
        value={null}
        allowCharacters={false}
        allowFile={false}
        title="Import Avatar from Library"
        onPick={(ref) => {
          if (ref?.kind !== 'avatar') return
          const found = libraryAvatars.find((a) => a.id === ref.id)
          if (found) importLibraryAvatar(found)
        }}
      />
    </div>
  )

  const content = previewing ? (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 text-[13px]">
      <Markdown text={ctl.preview ?? ''} />
    </div>
  ) : onAvatar ? (
    <UnifiedAvatarStage
      st={st}
      onSelect={setSelectedKey}
      slates={{
        statesOpen,
        setStatesOpen,
        inspectorOpen: mediaOpen,
        setInspectorOpen: setMediaOpen,
        showDialogue,
        setShowDialogue
      }}
      storagePrefix="seven.charStudio"
      onToggleAgent={toggleAgent}
      extraMediaActions={libraryActions}
    />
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
        portraitFlipX={st.baseFraming.flipX}
        portraitFlipY={st.baseFraming.flipY}
        fields={draft.fields.length}
        wornBy={ctl.wornBy}
        status={ctl.status}
        error={ctl.error}
        live={ctl.changedTabs.length > 0}
        previewing={previewing}
        onRename={(next) => change({ ...draft, title: next })}
        onPortrait={() =>
          void pickPicture(image, { kinds: ['image', 'video'], what: 'a character portrait', context: ctl.context }).then(
            (r) => r && setPicture(r.id)
          )
        }
        onClearPortrait={() => setPicture(null)}
        onGeneratePortrait={generatePortrait}
        onToggleFlipX={st.toggleFlipX}
        onToggleFlipY={st.toggleFlipY}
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
                configuredStates={Object.keys(currentAvatar.poses)}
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
