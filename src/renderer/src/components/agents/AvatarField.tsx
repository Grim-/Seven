import { useState } from 'react'
import { Images, Pencil, SlidersHorizontal, Trash2, UserRound } from 'lucide-react'
import {
  PICTURE_RENDERER,
  avatarIdOfRef,
  avatarOfRef,
  avatarRendererInfo,
  fileOfRef,
  sheetIdOfRef
} from '@shared/avatars'
import { showName } from '@shared/ids'
import type { AvatarRef, ImagePromptContext } from '@shared/types'
import { engine } from '../../lib/ipc'
import { openEntry } from '../../lib/library'
import { failed } from '../../lib/notify'
import { useAvatars } from '../../store/avatars'
import { useData } from '../../store/data'
import { AvatarPickerModal } from '../avatars/AvatarPicker'
import { LiveAvatar } from '../avatars/LiveAvatar'
import { CharacterAvatar } from '../chat/CharacterAvatar'
import { Button } from '../ui'

const PREVIEW_SIZE = 60

export function AvatarField({
  value,
  onChange,
  context
}: {
  value: AvatarRef | null
  onChange: (v: AvatarRef | null) => void
  context?: ImagePromptContext | null
}) {
  const [open, setOpen] = useState(false)
  const list = useAvatars((s) => s.list)
  const pages = useData((s) => s.pages)
  const assets = useData((s) => s.assets)

  const chosenAvatarId = avatarIdOfRef(value)
  const chosenSheetId = sheetIdOfRef(value)
  const fileId = fileOfRef(value)

  const resolvedAvatar = !chosenSheetId ? avatarOfRef(value, list) : null
  const sheetMeta = chosenSheetId ? pages.find((p) => p.id === chosenSheetId) : null
  const fileMeta = fileId ? assets.find((a) => a.id === fileId) : null

  const label = chosenSheetId
    ? showName(sheetMeta?.title ?? chosenSheetId)
    : chosenAvatarId
      ? (resolvedAvatar?.name ?? chosenAvatarId)
      : fileId
        ? (fileMeta?.name ?? 'Media file')
        : 'No avatar'

  const sublabel = chosenSheetId
    ? 'Character avatar'
    : chosenAvatarId && resolvedAvatar
      ? `Library · ${avatarRendererInfo(resolvedAvatar.renderer)?.label ?? resolvedAvatar.renderer}`
      : fileId
        ? 'Vault media file'
        : 'Uses assigned character if set'

  const makeEditable = () =>
    fileId &&
    void engine('avatars.save', {
      id: null,
      name: fileMeta?.name?.replace(/\.[^.]+$/, '') || 'Picture avatar',
      renderer: PICTURE_RENDERER,
      settings: { picture: fileId }
    })
      .then((saved) => onChange({ kind: 'avatar', id: saved.id }))
      .catch(failed('Could not make the avatar'))

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3 border border-line/50 tone-well-40 p-2">
        <button
          type="button"
          title="Choose avatar"
          onClick={() => setOpen(true)}
          className="relative shrink-0 cursor-pointer"
        >
          {chosenSheetId ? (
            <CharacterAvatar sheetId={chosenSheetId} size={PREVIEW_SIZE} />
          ) : resolvedAvatar ? (
            <LiveAvatar avatar={resolvedAvatar} size={PREVIEW_SIZE} />
          ) : (
            <span
              style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
              className="flex items-center justify-center border border-dashed border-line/60 tone-panel-50 text-faint hover:border-accent hover:text-accent"
            >
              <UserRound className="h-5 w-5" />
            </span>
          )}
        </button>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[12px] font-semibold text-ink">{label}</span>
            <span className="truncate text-[10px] text-dim">{sublabel}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button size="sm" variant="primary" icon={<Images />} onClick={() => setOpen(true)}>
              Choose avatar…
            </Button>
            {chosenAvatarId && (
              <Button size="sm" variant="ghost" icon={<Pencil />} onClick={() => openEntry('avatar', chosenAvatarId)}>
                Studio
              </Button>
            )}
            {chosenSheetId && (
              <Button size="sm" variant="ghost" icon={<Pencil />} onClick={() => openEntry('sheet', chosenSheetId)}>
                Studio
              </Button>
            )}
            {fileId && (
              <Button size="sm" variant="ghost" icon={<SlidersHorizontal />} onClick={makeEditable}>
                Make editable
              </Button>
            )}
            {value && (
              <Button size="sm" variant="ghost" icon={<Trash2 />} title="Clear avatar" onClick={() => onChange(null)} />
            )}
          </div>
        </div>
      </div>

      <AvatarPickerModal
        open={open}
        onClose={() => setOpen(false)}
        value={value}
        onPick={onChange}
        context={context}
      />
    </div>
  )
}
