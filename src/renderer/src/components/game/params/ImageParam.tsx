import { useState } from 'react'
import { Aperture, Grid, ImagePlus, Images, X } from 'lucide-react'
import { Button } from '../../ui'
import { AssetMedia } from '../../pictures/AssetMedia'
import { generateImage } from '../../pictures/GenerateImageModal'
import { pickPicture } from '../../data/PicturePicker'
import { useActiveImageContext } from '../../../lib/imagePromptContext'
import { choosePictures } from '../../../lib/importFiles'
import { TilePicker, type TilePickResult } from '../TilePicker'
import { registerParamEditor, type ParamEditorProps } from './registry'

export function ImageArtField({
  value,
  onChange,
  compact = false
}: {
  value: unknown
  onChange: (next: string) => void
  compact?: boolean
}) {
  const image = typeof value === 'string' ? value : ''
  const [tilePickerOpen, setTilePickerOpen] = useState(false)
  const activeContext = useActiveImageContext()

  const handlePickSeven = async () => {
    const res = await pickPicture(image || null, { what: 'an icon or artwork image', context: activeContext })
    if (res?.id) onChange(res.id)
  }

  const handlePickDisk = async () => {
    const [added] = await choosePictures(['image'], false, 'an icon or artwork image')
    if (added?.id) onChange(added.id)
  }

  const handleGenerate = async () => {
    const generated = await generateImage({
      title: activeContext ? `Artwork for ${activeContext.title}` : 'Generate icon artwork',
      sourceAssetId: image && !image.startsWith('data:') ? image : undefined,
      context: activeContext
    })
    if (generated?.id) onChange(generated.id)
  }

  const handleTilePicked = (res: TilePickResult) => {
    onChange(res.croppedDataUrl)
  }

  const isDataUrl = image.startsWith('data:')

  if (compact) {
    return (
      <div className="flex w-[92px] shrink-0 flex-col gap-1 font-ui">
        <div
          onClick={() => void handlePickSeven()}
          title="Click to pick artwork from Library"
          className="group relative flex h-[92px] w-[92px] items-center justify-center overflow-hidden border border-line/70 tone-well-85 hover:border-accent cursor-pointer"
        >
          {image ? (
            isDataUrl ? (
              <img src={image} alt="Artwork preview" className="h-full w-full object-cover" />
            ) : (
              <AssetMedia id={image} className="h-full w-full object-cover" />
            )
          ) : (
            <div className="flex flex-col items-center gap-1 text-faint group-hover:text-dim">
              <Images className="h-4 w-4 opacity-60" />
              <span className="text-[9px] font-medium">Add art</span>
            </div>
          )}
          {image && (
            <button
              type="button"
              title="Clear artwork"
              onClick={(e) => {
                e.stopPropagation()
                onChange('')
              }}
              className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center border border-line/60 tone-panel-90 text-dim opacity-0 hover:border-alert hover:text-alert group-hover:opacity-100 cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-0.5">
          <button
            type="button"
            title="Pick from Library"
            onClick={() => void handlePickSeven()}
            className="flex h-6 items-center justify-center border border-line/50 tone-well-70 text-dim hover:border-accent hover:text-accent cursor-pointer"
          >
            <Images className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Import from Disk…"
            onClick={() => void handlePickDisk()}
            className="flex h-6 items-center justify-center border border-line/50 tone-well-70 text-dim hover:border-accent hover:text-accent cursor-pointer"
          >
            <ImagePlus className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Generate with AI…"
            onClick={() => void handleGenerate()}
            className="flex h-6 items-center justify-center border border-line/50 tone-well-70 text-dim hover:border-accent hover:text-accent cursor-pointer"
          >
            <Aperture className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Crop from Tilesheet…"
            onClick={() => setTilePickerOpen(true)}
            className="flex h-6 items-center justify-center border border-line/50 tone-well-70 text-dim hover:border-accent hover:text-accent cursor-pointer"
          >
            <Grid className="h-3 w-3" />
          </button>
        </div>

        <TilePicker open={tilePickerOpen} onClose={() => setTilePickerOpen(false)} onPick={handleTilePicked} />
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3 font-ui text-[11px]">
      <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden border border-line/70 tone-well-80">
        {image ? (
          isDataUrl ? (
            <img src={image} alt="Artwork preview" className="h-full w-full object-cover" />
          ) : (
            <AssetMedia id={image} className="h-full w-full object-cover" />
          )
        ) : (
          <span className="px-1 text-center text-[9.5px] leading-tight text-faint">No art</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="secondary" icon={<Images className="h-3.5 w-3.5" />} onClick={() => void handlePickSeven()}>
          Library
        </Button>
        <Button size="sm" variant="secondary" icon={<ImagePlus className="h-3.5 w-3.5" />} onClick={() => void handlePickDisk()}>
          Disk…
        </Button>
        <Button size="sm" variant="secondary" icon={<Aperture className="h-3.5 w-3.5" />} onClick={() => void handleGenerate()}>
          Generate…
        </Button>
        <Button size="sm" variant="secondary" icon={<Grid className="h-3.5 w-3.5" />} onClick={() => setTilePickerOpen(true)}>
          Tilesheet…
        </Button>
        {image && (
          <Button size="sm" variant="ghost" icon={<X className="h-3.5 w-3.5" />} onClick={() => onChange('')}>
            Clear
          </Button>
        )}
      </div>

      <TilePicker open={tilePickerOpen} onClose={() => setTilePickerOpen(false)} onPick={handleTilePicked} />
    </div>
  )
}

function ImageParam({ value, onChange }: ParamEditorProps) {
  return <ImageArtField value={value} onChange={(next) => onChange(next)} />
}

registerParamEditor('image', { Editor: ImageParam, wide: true })
