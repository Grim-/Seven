import { useCallback, useMemo, useState } from 'react'
import { create } from 'zustand'
import { parseSpriteRef } from '@shared/spriteAtlas'
import type { AssetMeta, ImagePromptContext } from '@shared/types'
import { Aperture, Clock, Folder, Image, ImagePlus, Layers, Plus, Scissors, Trash2, X } from 'lucide-react'
import { openSpriteEditor } from '../../lib/openDataStudio'
import { Button, ListRow, Modal, PickerFrame, RowAction } from '../ui'
import { useData } from '../../store/data'
import { choosePictures, fitsFile } from '../../lib/importFiles'
import { mergeImageContexts, useActiveImageContext } from '../../lib/imagePromptContext'
import { generateImage } from '../pictures/GenerateImageModal'
import { PageExplorer } from './PageExplorer'
import { SpritePicker } from './SpritePicker'

export type PictureChoice = { id: string | null } | null

export interface PictureOptions {
  kinds?: AssetMeta['kind'][]
  mimes?: string[]
  what?: string
  context?: ImagePromptContext | null
}

interface PickRequest {
  multiple: boolean
  current: string | null
  kinds: AssetMeta['kind'][]
  mimes?: string[]
  what: string
  context?: ImagePromptContext | null
  done: (ids: string[] | null) => void
}

const usePicker = create<{ request: PickRequest | null }>(() => ({ request: null }))

function ask(request: Omit<PickRequest, 'done'>): Promise<string[] | null> {
  return new Promise((resolve) => usePicker.setState({ request: { ...request, done: resolve } }))
}

export async function pickPicture(current: string | null, options: PictureOptions = {}): Promise<PictureChoice> {
  const ids = await ask({ multiple: false, current, kinds: options.kinds ?? ['image'], mimes: options.mimes, what: options.what ?? 'a picture', context: options.context })
  return ids ? { id: ids[0] ?? null } : null
}

export async function pickPictures(options: PictureOptions = {}): Promise<string[]> {
  return (await ask({ multiple: true, current: null, kinds: options.kinds ?? ['image'], mimes: options.mimes, what: options.what ?? 'pictures', context: options.context })) ?? []
}

/** Where the picker is looking: folders, everything newest first, or sprites (every sheet's, or one's). */
interface Place {
  show: 'folders' | 'newest' | 'sprites'
  sheet?: string
}

/** One look at everything that fits: by folder, newest first, or cut out of a sprite sheet. */
function PicturePicker({ request }: { request: PickRequest }) {
  const { multiple, current, kinds, mimes, what } = request
  const activeContext = useActiveImageContext()
  const context = useMemo(() => mergeImageContexts(request.context, activeContext), [request.context, activeContext])
  const using = useMemo(() => parseSpriteRef(current), [current])
  const assets = useData((s) => s.assets)
  const startFolder = useData((s) => (using.assetId ? (s.assetById.get(using.assetId)?.parent ?? null) : null))
  const folderKnown = useData((s) => (startFolder ? s.pageById.has(startFolder) : false))
  const canGenerate = kinds.includes('image')
  const [folder, setFolder] = useState<string | null>(folderKnown ? startFolder : null)
  const [place, setPlace] = useState<Place>(using.spriteId && canGenerate ? { show: 'sprites', sheet: using.assetId } : { show: 'folders' })
  const [hereOnly, setHereOnly] = useState(false)

  const only = useCallback((a: AssetMeta) => fitsFile(a, kinds, mimes), [kinds, mimes])
  const sheets = useMemo(() => (canGenerate ? assets.filter((a) => a.kind === 'image' && a.atlas?.sprites.length && only(a)) : []), [assets, canGenerate, only])
  const sheet = place.sheet ? sheets.find((a) => a.id === place.sheet) : undefined
  const shownSheets = useMemo(() => (sheet ? [sheet] : sheets), [sheet, sheets])
  const sprites = place.show === 'sprites'

  const finish = (ids: string[] | null) => {
    usePicker.setState({ request: null })
    request.done(ids)
  }
  const pick = (ids: string[]) => {
    if (ids.length) finish(multiple ? ids : ids.slice(0, 1))
  }
  const openFile = (id: string) => (sheets.some((s) => s.id === id) ? setPlace({ show: 'sprites', sheet: id }) : pick([id]))
  const fromDisk = async () => pick((await choosePictures(kinds, multiple, what, mimes)).map((a) => a.id))
  const fromGenerate = async () => {
    const asset = await generateImage({ title: `Generate ${what}`, context })
    if (asset && fitsFile(asset, kinds, mimes)) pick([asset.id])
  }

  const rail = (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-2">
      <ListRow active={place.show === 'folders'} onClick={() => setPlace({ show: 'folders' })} icon={<Folder />} title="Folders" />
      <ListRow active={place.show === 'newest'} onClick={() => setPlace({ show: 'newest' })} icon={<Clock />} title="Newest" />
      {sheets.length > 0 && (
        <>
          <ListRow
            active={sprites && !sheet}
            onClick={() => setPlace({ show: 'sprites' })}
            icon={<Layers />}
            title="Sprites"
            meta={sheets.reduce((n, a) => n + (a.atlas?.sprites.length ?? 0), 0)}
          />
          {sheets.map((a) => (
            <ListRow key={a.id} active={sprites && a.id === sheet?.id} onClick={() => setPlace({ show: 'sprites', sheet: a.id })} icon={<Image />} title={a.name} meta={a.atlas?.sprites.length} />
          ))}
        </>
      )}
    </div>
  )

  return (
    <Modal open glass wide title={`Choose ${what}`} onClose={() => finish(null)}>
      <PickerFrame
        key={place.show}
        label={sheet?.name ?? (sprites ? 'Sprites' : 'Files')}
        placeholder={sprites ? 'Search sprites, or #tag' : `Choose ${what}, or search`}
        hereOnly={hereOnly && place.show === 'folders'}
        scope={
          place.show === 'folders' && folder
            ? {
                label: hereOnly ? 'This folder' : 'All folders',
                active: hereOnly,
                title: hereOnly ? 'Searching this folder. Tab for all folders' : 'Searching all folders. Tab for this folder only',
                onToggle: () => setHereOnly(!hereOnly)
              }
            : undefined
        }
        onClose={() => finish(null)}
        rail={rail}
        footer={
          <>
            <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => void fromDisk()}>
              Upload
            </Button>
            {canGenerate && (
              <Button size="sm" variant="secondary" icon={<Aperture />} onClick={() => void fromGenerate()}>
                Generate
              </Button>
            )}
            {current && !multiple && (
              <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => finish([])}>
                Clear
              </Button>
            )}
            <span className="flex-1" />
            {multiple && !sprites && <span className="font-ui text-[10.5px] text-faint">Ctrl or Shift click to pick several</span>}
            {sprites && sheet && (
              <>
                <Button size="sm" variant="secondary" onClick={() => pick([sheet.id])}>
                  Use the whole sheet
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Scissors />}
                  onClick={() => {
                    finish(null)
                    openSpriteEditor(sheet.id)
                  }}
                >
                  Edit sprites
                </Button>
              </>
            )}
          </>
        }
      >
        {sprites ? (
          <SpritePicker sheets={shownSheets} current={current} onPick={(ref) => pick([ref])} />
        ) : (
          <PageExplorer
            key={place.show}
            flat={place.show === 'newest'}
            folder={place.show === 'folders' ? folder : null}
            only={only}
            current={using.assetId}
            onOpen={setFolder}
            onOpenFile={openFile}
            selectionBar={
              multiple
                ? (picked, { clear }) => (
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="primary" icon={<Plus />} onClick={() => pick(picked)}>
                        Add {picked.length}
                      </Button>
                      <RowAction title="Clear selection (Esc)" icon={<X />} onClick={clear} />
                    </div>
                  )
                : undefined
            }
          />
        )}
      </PickerFrame>
    </Modal>
  )
}

export function PicturePickerHost() {
  const request = usePicker((s) => s.request)
  return request ? <PicturePicker request={request} /> : null
}
