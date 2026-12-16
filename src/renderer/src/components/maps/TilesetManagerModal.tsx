import { useState } from 'react'
import { Grid, ImagePlus, Plus, Trash2 } from 'lucide-react'
import type { Tileset } from '@shared/maps'
import { assetUrl, useAsset } from '../../store/data'
import { Button, Field, Input, Modal, NumberField, confirmDelete } from '../ui'
import { pickMapPicture } from './addImageLayer'

function TilesetPreviewThumb({ image }: { image: string }) {
  const asset = useAsset(image)
  const url = asset ? assetUrl(asset) : image
  if (!url) {
    return (
      <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-line/60 tone-well-80 text-faint">
        <Grid className="h-5 w-5" />
      </div>
    )
  }
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden border border-line/60 tone-well-80 p-0.5">
      <img src={url} alt="" className="max-h-full max-w-full object-contain [image-rendering:pixelated]" />
    </div>
  )
}

/**
 * Per-Map Tileset Manager Panel (renders directly inside a `GraphCanvasSlate` or `Modal`).
 * Lets any Blueprint Map attach multiple tilesets (e.g., Overworld Terrain + Interior/Dungeon + custom PNG tilesheets)
 * with configurable tile size, margin, and spacing, computing non-overlapping GID ranges automatically.
 */
export function TilesetManagerPanel({
  tilesets,
  defaultTileSize,
  activeTilesetId,
  onSelectActive,
  onChange
}: {
  tilesets: Tileset[]
  defaultTileSize: { w: number; h: number }
  activeTilesetId: string | null
  onSelectActive: (id: string) => void
  onChange: (next: Tileset[]) => void
}) {
  const [name, setName] = useState('')
  const [tileW, setTileW] = useState(defaultTileSize.w || 32)
  const [tileH, setTileH] = useState(defaultTileSize.h || 32)
  const [margin, setMargin] = useState(0)
  const [spacing, setSpacing] = useState(0)

  const nextFirstGid = () => {
    let maxEnd = 1
    for (const ts of tilesets) {
      maxEnd = Math.max(maxEnd, ts.first + Math.max(1, ts.count))
    }
    return maxEnd
  }

  const handleAddFromLibrary = async () => {
    const picked = await pickMapPicture('tilesheet image (PNG / WebP)')
    if (!picked) return
    const tw = Math.max(8, Math.round(tileW || defaultTileSize.w || 32))
    const th = Math.max(8, Math.round(tileH || defaultTileSize.h || 32))
    const m = Math.max(0, Math.round(margin || 0))
    const s = Math.max(0, Math.round(spacing || 0))
    const cols = Math.max(1, Math.floor((picked.size.w - m * 2 + s) / (tw + s)))
    const rows = Math.max(1, Math.floor((picked.size.h - m * 2 + s) / (th + s)))
    const count = Math.max(1, cols * rows)
    const id = crypto.randomUUID()
    const created: Tileset = {
      id,
      name: name.trim() || picked.asset.name.replace(/\.[^.]+$/, '') || 'Custom Tileset',
      image: picked.asset.id,
      first: nextFirstGid(),
      tile: { w: tw, h: th },
      columns: cols,
      count,
      margin: m,
      spacing: s
    }
    onChange([...tilesets, created])
    onSelectActive(id)
    setName('')
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto p-3 font-ui">
      <div className="grid grid-cols-1 gap-3 @[560px]:grid-cols-[minmax(0,1fr)_270px]">
        {/* Attached Tilesets List */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-[10.5px] font-bold caps-10 text-dim">
              Attached to this Map ({tilesets.length})
            </span>
          </div>

          {tilesets.length === 0 ? (
            <div className="border border-dashed border-line/60 tone-well-40 p-5 text-center text-[12px] text-dim">
              No tilesets attached yet. Add a tilesheet below or use an Image Layer in the Canvas slate.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {tilesets.map((ts) => {
                const isActive = (activeTilesetId ?? tilesets[0]?.id) === ts.id
                return (
                  <div
                    key={ts.id}
                    onClick={() => onSelectActive(ts.id)}
                    className={
                      isActive
                        ? 'flex cursor-pointer items-center gap-3 border border-accent bg-accent/10 p-2.5'
                        : 'flex cursor-pointer items-center gap-3 border border-line/60 tone-panel-60 p-2.5 hover:border-line-hover'
                    }
                  >
                    <TilesetPreviewThumb image={ts.image} />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-bold text-ink">{ts.name}</span>
                        {isActive && (
                          <span className="border border-accent/60 bg-accent/15 px-1.5 py-0.5 font-label text-[9px] font-bold caps text-accent">
                            Active
                          </span>
                        )}
                      </div>
                      <span className="font-data text-[11px] text-dim">
                        {ts.tile.w}×{ts.tile.h}px · {ts.columns} cols · {ts.count} tiles · GID {ts.first}–{ts.first + ts.count - 1}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Remove tileset from map"
                      onClick={(e) => {
                        e.stopPropagation()
                        confirmDelete(
                          `Remove tileset "${ts.name}"?`,
                          'Existing tile GIDs from this sheet will render blank until reassigned.',
                          async () => {
                            const next = tilesets.filter((x) => x.id !== ts.id)
                            onChange(next)
                            if (activeTilesetId === ts.id && next[0]) onSelectActive(next[0].id)
                          },
                          undefined,
                          'Remove'
                        )
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-alert" />
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Add New Tileset Form */}
        <div className="flex flex-col gap-2.5 border border-line/60 tone-well-60 p-3">
          <span className="flex items-center gap-1.5 font-label text-[10.5px] font-bold caps-10 text-accent">
            <Plus className="h-3.5 w-3.5" /> Add Tilesheet to Map
          </span>
          <Field label="Tileset Name (optional)">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Tavern Interior, Cave Tiles"
              className="h-8 text-[12px]"
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tile Width (px)">
              <NumberField value={tileW} min={8} max={256} step={8} onChange={(v) => v && setTileW(v)} className="h-8 text-[12px]" />
            </Field>
            <Field label="Tile Height (px)">
              <NumberField value={tileH} min={8} max={256} step={8} onChange={(v) => v && setTileH(v)} className="h-8 text-[12px]" />
            </Field>
            <Field label="Margin (px)">
              <NumberField value={margin} min={0} max={64} step={1} onChange={(v) => setMargin(v ?? 0)} className="h-8 text-[12px]" />
            </Field>
            <Field label="Spacing (px)">
              <NumberField value={spacing} min={0} max={64} step={1} onChange={(v) => setSpacing(v ?? 0)} className="h-8 text-[12px]" />
            </Field>
          </div>
          <Button variant="primary" onClick={() => void handleAddFromLibrary()} className="mt-1 justify-center">
            <ImagePlus className="h-3.5 w-3.5" />
            Pick Tilesheet Image…
          </Button>
        </div>
      </div>
    </div>
  )
}

export function TilesetManagerModal({
  open,
  tilesets,
  defaultTileSize,
  activeTilesetId,
  onSelectActive,
  onChange,
  onClose
}: {
  open: boolean
  tilesets: Tileset[]
  defaultTileSize: { w: number; h: number }
  activeTilesetId: string | null
  onSelectActive: (id: string) => void
  onChange: (next: Tileset[]) => void
  onClose: () => void
}) {
  return (
    <Modal open={open} wide title="Map Tilesets" onClose={onClose} bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden">
      <TilesetManagerPanel
        tilesets={tilesets}
        defaultTileSize={defaultTileSize}
        activeTilesetId={activeTilesetId}
        onSelectActive={onSelectActive}
        onChange={onChange}
      />
    </Modal>
  )
}
