import { useState } from 'react'
import { Layers, Plus, SlidersHorizontal } from 'lucide-react'
import { useCompactLayout } from '../../../lib/form'
import { useViewPlace } from '../../../lib/viewPlace'
import { useReportActiveEntry } from '../../../store/activeKindEntry'
import { ActionBar, Button, EmptyState, Input, ListPane, ListToggle, MainPane, MakeOrSaved, Panel, Split } from '../../ui'
import { AvatarList } from './AvatarList'
import { UnifiedAvatarStage } from './UnifiedAvatarStage'
import { avatarActions } from './avatarActions'
import { useAvatarDraft } from './useAvatarDraft'
import { BASE_STATE, useUnifiedAvatarStudio } from './useUnifiedAvatarStudio'

export { NEW_AVATAR } from './useAvatarDraft'

const LIST = { id: 'avatar-list', width: 220, min: 180, max: 420 }

function LibraryAvatarWorkspace({
  studio,
  statesOpen,
  setStatesOpen,
  inspectorOpen,
  setInspectorOpen
}: {
  studio: ReturnType<typeof useAvatarDraft>
  statesOpen: boolean
  setStatesOpen: (v: boolean) => void
  inspectorOpen: boolean
  setInspectorOpen: (v: boolean) => void
}) {
  const [selectedKey, setSelectedKey] = useState(BASE_STATE)
  const draft = studio.draft!
  const preview = studio.preview!

  const st = useUnifiedAvatarStudio({
    avatar: preview,
    onChange: (next) =>
      studio.set({
        renderer: next.renderer,
        settings: next.settings,
        poses: next.poses,
        treatments: next.treatments ?? []
      }),
    selectedKey,
    title: draft.name || 'New avatar',
    readOnly: studio.readOnly
  })

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/40 tone-panel-70 px-3 py-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Input
            value={draft.name}
            disabled={studio.readOnly}
            onChange={(e) => studio.set({ name: e.target.value })}
            placeholder="Avatar name…"
            className="h-7 w-48 font-display text-[12.5px] font-bold"
          />
          <Input
            value={draft.description}
            disabled={studio.readOnly}
            onChange={(e) => studio.set({ description: e.target.value })}
            placeholder="Short description…"
            className="h-7 min-w-0 flex-1 text-[11px]"
          />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            active={statesOpen}
            icon={<Layers />}
            title="Toggle States slate [1]"
            onClick={() => setStatesOpen(!statesOpen)}
          >
            States
          </Button>
          <Button
            size="sm"
            variant="ghost"
            active={inspectorOpen}
            icon={<SlidersHorizontal />}
            title="Toggle Look & FX slate [2]"
            onClick={() => setInspectorOpen(!inspectorOpen)}
          >
            Look
          </Button>
          <MakeOrSaved
            made={!studio.isNew}
            saver={studio.editor}
            what="avatar"
            onMake={studio.make}
            disabled={!draft.name.trim()}
          />
          {studio.avatar && <ActionBar row items={avatarActions(studio, studio.avatar)} />}
        </div>
      </div>

      <UnifiedAvatarStage
        st={st}
        onSelect={setSelectedKey}
        slates={{ statesOpen, setStatesOpen, inspectorOpen, setInspectorOpen }}
        storagePrefix="seven.avatarStudio"
      />
    </div>
  )
}

export function AvatarsPanel({ initial = null }: { initial?: string | null }) {
  const studio = useAvatarDraft(initial)
  useReportActiveEntry('avatar', studio.avatar && !studio.avatar.builtin ? studio.avatar.id : null, studio.avatar?.name ?? null)
  const compact = useCompactLayout()
  const [listOpen, setListOpen] = useViewPlace('avatarStudio.listOpen', true)
  const [listWidth, setListWidth] = useViewPlace('avatarStudio.listWidth', LIST.width)
  const [statesOpen, setStatesOpen] = useViewPlace('avatarStudio.statesOpen', true)
  const [inspectorOpen, setInspectorOpen] = useViewPlace('avatarStudio.inspectorOpen', true)

  const create = () => {
    studio.create()
  }

  return (
    <Panel
      className="min-w-0 flex-1"
      title="Avatars"
      meta={`${studio.list.length}`}
      actions={
        <Button size="sm" variant="badge" icon={<Plus />} onClick={create}>
          New avatar
        </Button>
      }
      bodyClassName="flex min-h-0 p-0"
    >
      <Split className="w-full">
        <ListPane
          id={LIST.id}
          open={listOpen}
          width={listWidth}
          min={LIST.min}
          max={LIST.max}
          reset={LIST.width}
          onWidth={setListWidth}
          onClose={() => setListOpen(false)}
        >
          <AvatarList studio={studio} onNew={create} onPicked={() => compact && setListOpen(false)} />
        </ListPane>
        <MainPane id="avatar-stage">
          <div className="flex min-h-0 flex-1">
            <ListToggle open={listOpen} onToggle={() => setListOpen(!listOpen)} what="the avatars" />
            {studio.draft && studio.preview ? (
              <LibraryAvatarWorkspace
                key={studio.selected ?? 'new'}
                studio={studio}
                statesOpen={statesOpen}
                setStatesOpen={setStatesOpen}
                inspectorOpen={inspectorOpen}
                setInspectorOpen={setInspectorOpen}
              />
            ) : (
              <EmptyState title="No avatar selected">Pick one from the list, or make a new one.</EmptyState>
            )}
          </div>
        </MainPane>
      </Split>
    </Panel>
  )
}
