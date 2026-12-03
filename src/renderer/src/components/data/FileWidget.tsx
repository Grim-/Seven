import { useMemo, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import type { AssetMeta, PictureArea, WidgetSource } from '@shared/types'
import { AssetCard, Gallery } from './AssetView'
import { PageFrame, isPage } from './PageFrame'
import { Field } from '../ui'
import { useData } from '../../store/data'
import { MissingWidget, type WidgetBodyProps, type WidgetEditorProps, type WidgetUi } from '../../registries/widgets'
import { noteFailure } from '../../store/problems'
import { ZoomableImageViewport } from '../pictures/ZoomableImageViewport'
import { AreaChips, AreaLayer } from '../pictures/AreaLayer'
import { AreaAction, namedAreas, useAreaAction } from '../pictures/areaAction'
import { focusedConversation } from '../../lib/conversation'
import { queueComposer } from '../../lib/composer'
import { toast } from '../../store/toasts'
import { cn } from '../../lib/cn'

const idsOf = (source: WidgetSource): string[] => (Array.isArray(source.assetIds) ? source.assetIds.map(String) : [])

function urlOf(a: AssetMeta): string {
  return `seven-asset://${a.id}/${encodeURIComponent(a.file)}`
}

function InteractiveImageSlate({ asset }: { asset: AssetMeta }) {
  const inheritedAction = useAreaAction()
  const areas = useMemo(() => namedAreas(asset.areas), [asset.areas])
  const [showAreas, setShowAreas] = useState(true)

  const areaHandler = useMemo(
    () =>
      inheritedAction ??
      ((area: PictureArea) => {
        const conv = focusedConversation()
        if (conv) {
          queueComposer(conv.key, `I look at the ${area.name}`)
          toast.info(area.name, area.note || 'Added region to chat composer')
        }
      }),
    [inheritedAction]
  )

  return (
    <AreaAction.Provider value={areaHandler}>
      <div className="group/imgslate relative min-h-[160px] flex-1 h-full w-full overflow-hidden">
        <ZoomableImageViewport
          imageKey={asset.id}
          src={urlOf(asset)}
          alt={asset.name}
          wrapImage={(img, natural) => (
            <div
              className="relative"
              style={natural ? { width: natural.w, height: natural.h } : undefined}
            >
              {img}
              {showAreas && areas.length > 0 && <AreaLayer asset={asset} />}
            </div>
          )}
          hudExtra={
            areas.length > 0 ? (
              <button
                type="button"
                title={showAreas ? 'Hide picture regions' : 'Show picture regions'}
                onClick={() => setShowAreas((v) => !v)}
                className={cn(
                  'flex h-7 items-center gap-1 border px-2 font-label text-[9.5px] font-bold caps-5 shadow-panel backdrop-blur-[var(--panel-blur)] transition-colors cursor-pointer',
                  showAreas
                    ? 'border-accent/60 bg-accent/18 text-accent'
                    : 'border-line/60 tone-well-85 text-dim hover:text-ink'
                )}
              >
                <MapPin className="h-3 w-3" />
                <span>{areas.length}</span>
              </button>
            ) : undefined
          }
          className="[&_[data-viewer-hud]]:opacity-0 [&_[data-viewer-hud]]:transition-opacity group-hover/imgslate:[&_[data-viewer-hud]]:opacity-100"
        />
        {showAreas && areas.length > 0 && (
          <div
            data-viewer-hud
            className="pointer-events-auto absolute bottom-3 left-3 z-20 max-w-[65%] opacity-0 transition-opacity group-hover/imgslate:opacity-100"
          >
            <AreaChips asset={asset} />
          </div>
        )}
      </div>
    </AreaAction.Provider>
  )
}

function Player({ assets }: { assets: AssetMeta[] }) {
  const [index, setIndex] = useState(0)
  const audio = useRef<HTMLAudioElement>(null)
  const current = assets[Math.min(index, assets.length - 1)]
  const play = (i: number) => {
    setIndex(i)
    setTimeout(() => void audio.current?.play().catch(noteFailure('files', 'Could not play the audio')), 0)
  }
  return (
    <div className="flex h-full flex-col gap-2">
      <audio ref={audio} src={urlOf(current)} controls className="w-full shrink-0" onEnded={() => index + 1 < assets.length && play(index + 1)} />
      {assets.length > 1 && (
        <ol className="min-h-0 flex-1 overflow-y-auto font-ui text-[12px]">
          {assets.map((a, i) => (
            <li key={a.id}>
              <button
                onClick={() => play(i)}
                className={`w-full truncate px-2 py-1 text-left ${i === index ? 'bg-accent/10 text-accent' : 'text-ink/80 hover:bg-ink/[0.04]'}`}
              >
                {i + 1}. {a.name}
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function FileWidgetBody({ widget }: WidgetBodyProps) {
  const known = useData((s) => s.assets)
  const assets = idsOf(widget.source).map((id) => known.find((a) => a.id === id)).filter((a) => a !== undefined)
  if (!assets.length) return <MissingWidget what="files" />
  const images = assets.filter((a) => a.kind === 'image')
  if (widget.view === 'gallery' && images.length) return <Gallery assets={images} />
  if (widget.view === 'auto') {
    const only = (k: string) => assets.every((a) => a.kind === k)
    if (only('image') && assets.length > 1) return <Gallery assets={images} />
    if (only('audio')) return <Player assets={assets} />
    if (assets.length === 1 && assets[0].kind === 'video')
      return <video src={urlOf(assets[0])} controls className="min-h-0 flex-1 h-full w-full bg-panel object-contain" />
    if (assets.length === 1 && isPage(assets[0])) return <PageFrame asset={assets[0]} className="min-h-0 flex-1 h-full w-full" />
    if (assets.length === 1 && assets[0].kind === 'pdf')
      return <iframe src={urlOf(assets[0])} title={assets[0].name} className="min-h-0 flex-1 h-full w-full border-0 bg-page" />
  }
  if (assets.length === 1 && assets[0].kind === 'image')
    return <InteractiveImageSlate asset={assets[0]} />
  return (
    <div className="flex flex-col gap-3">
      {assets.map((a) => (
        <AssetCard key={a.id} asset={a} />
      ))}
    </div>
  )
}

function FileWidgetEditor({ source, onChange }: WidgetEditorProps) {
  const assets = useData((s) => s.assets)
  const ids = idsOf(source)
  const toggle = (id: string, on: boolean) => onChange({ ...source, assetIds: on ? [...ids, id] : ids.filter((x) => x !== id) })
  return (
    <Field label="Files">
      <div className="flex max-h-48 flex-col gap-1 overflow-y-auto border border-line/40 tone-panel-40 p-1.5">
        {assets.length === 0 && <span className="text-[12.5px] text-dim">No files yet. Add some in Data.</span>}
        {assets.map((a) => (
          <label key={a.id} className="flex cursor-pointer items-center gap-2 px-1 py-0.5 text-[12.5px] hover:bg-ink/5">
            <input type="checkbox" checked={ids.includes(a.id)} onChange={(e) => toggle(a.id, e.target.checked)} className="accent-[var(--color-accent)]" />
            <span className="truncate text-ink/90">{a.name}</span>
            <span className="ml-auto font-ui text-[10.5px] text-faint">{a.kind}</span>
          </label>
        ))}
      </div>
    </Field>
  )
}

export const FILE_WIDGET_UI: WidgetUi = {
  Body: FileWidgetBody,
  Editor: FileWidgetEditor,
  blank: () => ({ kind: 'file', assetIds: [] }),
  entry: (source) => {
    const ids = idsOf(source)
    return ids.length === 1 ? `file/${ids[0]}` : null
  }
}
