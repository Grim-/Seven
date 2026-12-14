import { useMemo, useState } from 'react'
import { Check, ImagePlus, Trash2, UserRound } from 'lucide-react'
import { avatarIdOfRef, avatarRendererInfo, fileOfRef, sheetIdOfRef, type Avatar } from '@shared/avatars'
import { showName } from '@shared/ids'
import type { AvatarRef, ImagePromptContext } from '@shared/types'
import { cn } from '../../lib/cn'
import { useAvatars } from '../../store/avatars'
import { useData } from '../../store/data'
import { CharacterAvatar } from '../chat/CharacterAvatar'
import { pickPicture } from '../data/PicturePicker'
import { MEDIA_OPTIONS } from '../pictures/mediaOptions'
import { Button, Modal, SearchBox, Segmented } from '../ui'
import { LiveAvatar } from './LiveAvatar'

type PickerTab = 'all' | 'characters' | 'library'

interface PickerOption {
  key: string
  kind: 'sheet' | 'avatar'
  id: string
  name: string
  meta: string
  avatar?: Avatar
}

export function AvatarPickerModal({
  open,
  onClose,
  value,
  onPick,
  allowFile = true,
  allowCharacters = true,
  title = 'Choose Avatar',
  context
}: {
  open: boolean
  onClose: () => void
  value: AvatarRef | null
  onPick: (ref: AvatarRef | null) => void
  allowFile?: boolean
  allowCharacters?: boolean
  title?: string
  context?: ImagePromptContext | null
}) {
  const libraryAvatars = useAvatars((s) => s.list)
  const pages = useData((s) => s.pages)
  const [tab, setTab] = useState<PickerTab>('all')
  const [query, setQuery] = useState('')

  const chosenAvatar = avatarIdOfRef(value)
  const chosenSheet = sheetIdOfRef(value)
  const chosenFile = fileOfRef(value)

  const characterItems = useMemo<PickerOption[]>(
    () =>
      allowCharacters
        ? pages
            .filter((p) => p.type === 'sheet')
            .sort((a, b) => a.title.localeCompare(b.title))
            .map((p) => ({
              key: `sheet:${p.id}`,
              kind: 'sheet',
              id: p.id,
              name: showName(p.title),
              meta: 'Character'
            }))
        : [],
    [pages, allowCharacters]
  )

  const libraryItems = useMemo<PickerOption[]>(
    () =>
      libraryAvatars.map((a) => ({
        key: `avatar:${a.id}`,
        kind: 'avatar',
        id: a.id,
        name: a.name,
        meta: avatarRendererInfo(a.renderer)?.label ?? a.renderer,
        avatar: a
      })),
    [libraryAvatars]
  )

  const visible = useMemo(() => {
    const base =
      tab === 'characters'
        ? characterItems
        : tab === 'library'
          ? libraryItems
          : [...characterItems, ...libraryItems]
    const q = query.trim().toLowerCase()
    if (!q) return base
    return base.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.meta.toLowerCase().includes(q) ||
        (item.avatar?.description ?? '').toLowerCase().includes(q)
    )
  }, [tab, characterItems, libraryItems, query])

  const pickFile = async () => {
    const picked = await pickPicture(chosenFile, { ...MEDIA_OPTIONS, what: 'an avatar', context })
    if (!picked) return
    onPick(picked.id ? { kind: 'file', assetId: picked.id } : null)
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title={title} wide>
      <div className="flex max-h-[70vh] flex-col gap-3 font-ui select-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {allowCharacters ? (
            <Segmented
              value={tab}
              onChange={(v) => setTab(v as PickerTab)}
              options={[
                { value: 'all', label: `All (${characterItems.length + libraryItems.length})` },
                { value: 'characters', label: `Characters (${characterItems.length})` },
                { value: 'library', label: `Library (${libraryItems.length})` }
              ]}
            />
          ) : (
            <span className="font-label text-[10px] caps-8 text-dim">Library Avatars ({libraryItems.length})</span>
          )}

          <div className="flex items-center gap-1.5">
            <div className="w-52">
              <SearchBox value={query} onChange={setQuery} placeholder="Search avatars…" />
            </div>
            {allowFile && (
              <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => void pickFile()}>
                Vault Media…
              </Button>
            )}
            {value && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 />}
                onClick={() => {
                  onPick(null)
                  onClose()
                }}
              >
                None
              </Button>
            )}
          </div>
        </div>

        <div className="grid min-h-[260px] flex-1 grid-cols-[repeat(auto-fill,116px)] content-start justify-center gap-2.5 overflow-y-auto border border-line/40 tone-well-40 p-3">
          {visible.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center gap-1.5 py-12 text-center text-dim">
              <UserRound className="h-7 w-7 text-faint" />
              <span className="text-[12px] font-semibold text-ink">No matching avatars</span>
              <span className="text-[11px] text-faint">Try a different search term or pick media from the Vault.</span>
            </div>
          ) : (
            visible.map((item) => {
              const selected =
                item.kind === 'sheet' ? chosenSheet === item.id : chosenAvatar === item.id
              return (
                <button
                  key={item.key}
                  type="button"
                  title={`${item.name} (${item.meta})`}
                  onClick={() => {
                    onPick(item.kind === 'sheet' ? { kind: 'sheet', sheetId: item.id } : { kind: 'avatar', id: item.id })
                    onClose()
                  }}
                  className={cn(
                    'group relative flex w-[116px] flex-col overflow-hidden border text-left transition-colors cursor-pointer tone-panel-70',
                    selected
                      ? 'border-accent ring-1 ring-accent/60'
                      : 'border-line/50 hover:border-accent/70'
                  )}
                >
                  <div className="relative h-[116px] w-[116px] overflow-hidden tone-well-80">
                    {item.kind === 'sheet' ? (
                      <CharacterAvatar sheetId={item.id} size={116} className="border-none" />
                    ) : item.avatar ? (
                      <LiveAvatar avatar={item.avatar} size={116} className="border-none" />
                    ) : null}
                    <span className="pointer-events-none absolute left-1 top-1 border border-line/50 tone-panel-90 px-1 py-0.5 font-label text-[8px] font-bold caps-8 text-dim">
                      {item.meta}
                    </span>
                    {selected && (
                      <span className="pointer-events-none absolute right-1 top-1 flex h-4 w-4 items-center justify-center border border-accent bg-accent text-on-accent">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      'truncate px-2 py-1.5 text-[11px] font-semibold',
                      selected ? 'text-accent' : 'text-ink'
                    )}
                  >
                    {item.name}
                  </span>
                </button>
              )
            })
          )}
        </div>
      </div>
    </Modal>
  )
}
