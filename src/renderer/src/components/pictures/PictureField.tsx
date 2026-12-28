import { Aperture, FileText, Image as ImageIcon, ImagePlus, Images, X } from 'lucide-react'
import { Button, Popover, openMenu, type MenuItem } from '../ui'
import { AssetMedia } from './AssetMedia'
import type { PictureOptions } from '../data/PicturePicker'
import { usePicturePick } from './usePicturePick'
import { useData } from '../../store/data'
import { formatBytes } from '../../lib/format'
import { cn } from '../../lib/cn'

export function PictureField({
  value,
  onChange,
  options = {},
  large = false,
  compact = false,
  clearable = true,
  label,
  disabled = false,
  className
}: {
  value: string | null
  onChange: (id: string | null) => void
  options?: PictureOptions
  large?: boolean
  compact?: boolean
  clearable?: boolean
  label?: string
  disabled?: boolean
  className?: string
}) {
  const { fromSeven, fromDisk, fromGenerate } = usePicturePick(value, onChange, options)
  const asset = useData((s) => (value ? s.assets.find((a) => a.id === value) : undefined))
  const canGenerate = !options.kinds || options.kinds.includes('image')
  const isFileOnly = Boolean(options.kinds && !options.kinds.includes('image') && !options.kinds.includes('video'))

  if (compact) {
    const menuItems = (close?: () => void): MenuItem[] => {
      const run = (fn: () => void) => () => {
        close?.()
        fn()
      }
      const items: MenuItem[] = [
        { label: 'Pick from Library', icon: <Images className="h-3.5 w-3.5" />, onSelect: run(fromSeven) },
        { label: 'Upload from disk', icon: <ImagePlus className="h-3.5 w-3.5" />, onSelect: run(fromDisk) }
      ]
      if (canGenerate) {
        items.push({ label: 'Generate image', icon: <Aperture className="h-3.5 w-3.5" />, onSelect: run(fromGenerate) })
      }
      if (value && clearable) {
        items.push({ separator: true, label: 'Clear', icon: <X className="h-3.5 w-3.5" />, danger: true, onSelect: run(() => onChange(null)) })
      }
      return items
    }

    const tile = (
      <div
        onContextMenu={(e) => {
          if (disabled) return
          openMenu(e, label ?? 'Picture', menuItems())
        }}
        className={cn(
          'group inline-flex h-8 min-w-0 items-center gap-2 border px-1.5 pr-2 transition-colors',
          value ? 'border-line/70 tone-well-60 text-ink hover:border-accent' : 'border-dashed border-line/50 tone-panel-40 text-dim hover:border-line hover:text-ink',
          disabled && 'pointer-events-none opacity-50',
          className
        )}
      >
        <span className="relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden border border-line/50 tone-panel-50">
          {value && !isFileOnly ? (
            <AssetMedia id={value} className="h-full w-full object-cover" />
          ) : isFileOnly ? (
            <FileText className="h-3.5 w-3.5 text-dim" />
          ) : (
            <ImageIcon className="h-3.5 w-3.5 text-faint group-hover:text-dim" />
          )}
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-ui text-[11px]">{asset?.name ?? (value ? 'Selected' : label ?? 'Pick…')}</span>
          {asset?.size !== undefined && <span className="font-data text-[9.5px] text-faint">{formatBytes(asset.size)}</span>}
        </span>
      </div>
    )

    if (disabled) return tile

    return (
      <Popover title={label ?? 'Choose picture'} trigger={tile} align="start">
        {(close) => (
          <div className="flex w-52 flex-col gap-1.5 p-2">
            {value && !isFileOnly && (
              <div className="relative h-24 w-full overflow-hidden border border-line/50 tone-panel-50">
                <AssetMedia id={value} className="h-full w-full object-contain" />
              </div>
            )}
            <div className="flex flex-col gap-1">
              <Button
                size="sm"
                variant="secondary"
                icon={<Images />}
                className="justify-start"
                onClick={() => {
                  close()
                  fromSeven()
                }}
              >
                Library
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<ImagePlus />}
                className="justify-start"
                onClick={() => {
                  close()
                  fromDisk()
                }}
              >
                Upload
              </Button>
              {canGenerate && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Aperture />}
                  className="justify-start"
                  onClick={() => {
                    close()
                    fromGenerate()
                  }}
                >
                  Generate
                </Button>
              )}
              {value && clearable && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<X />}
                  className="justify-start text-alert hover:text-alert"
                  onClick={() => {
                    close()
                    onChange(null)
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>
        )}
      </Popover>
    )
  }

  return (
    <div className={cn('flex gap-2', large ? 'flex-col' : 'items-center', className)}>
      {(value || large) && (
        <div className={cn('shrink-0 overflow-hidden border border-line/60 tone-panel-50', large ? 'flex aspect-[4/3] w-full items-center justify-center' : 'h-10 w-10')}>
          {value ? <AssetMedia id={value} className="h-full w-full" /> : <span className="text-[12px] text-faint">No picture yet</span>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="secondary" icon={<Images />} onClick={fromSeven} disabled={disabled}>
          Library
        </Button>
        <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={fromDisk} disabled={disabled}>
          Upload
        </Button>
        {canGenerate && (
          <Button size="sm" variant="secondary" icon={<Aperture />} onClick={fromGenerate} disabled={disabled}>
            Generate
          </Button>
        )}
        {value && clearable && (
          <Button size="sm" variant="ghost" icon={<X />} onClick={() => onChange(null)} disabled={disabled}>
            Clear
          </Button>
        )}
      </div>
    </div>
  )
}
