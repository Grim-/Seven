import { useState } from 'react'
import { Globe, Grid, ImagePlus, Plus, RefreshCw, RotateCcw, Scissors, Trash2 } from 'lucide-react'
import type { MapLayer, Tileset } from '@shared/maps'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { openSpriteEditor } from '../../lib/openDataStudio'
import { useApp } from '../../store/app'
import { assetUrl, useAsset } from '../../store/data'
import { toast } from '../../store/toasts'
import { Button, Field, Input, Modal, ScrubNumber, VectorField, confirmDelete } from '../ui'
import { pickMapPicture } from './addImageLayer'

const GID_MASK = 0x1fffffff

function countOutOfRangeTiles(layers: MapLayer[] | undefined, ts: Tileset, newCount: number): number {
  if (!layers?.length) return 0
  let count = 0
  const walk = (list: MapLayer[]) => {
    for (const l of list) {
      if (l.kind === 'tiles') {
        for (const raw of l.tiles) {
          if (!raw) continue
          const gid = raw & GID_MASK
          const local = gid - ts.first
          if (local >= 0 && local < ts.count && local >= newCount) count++
        }
      } else if (l.kind === 'group') {
        walk(l.layers)
      }
    }
  }
  walk(layers)
  return count
}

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
  layers,
  defaultTileSize,
  activeTilesetId,
  onSelectActive,
  onChange
}: {
  tilesets: Tileset[]
  layers?: MapLayer[]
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
  const defaultTilesetAssetId = useApp((s) => s.settings?.defaultTilesetAssetId ?? null)
  const updateSettings = useApp((s) => s.updateSettings)
  const defaultTilesetAsset = useAsset(defaultTilesetAssetId ?? '')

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
    const atlas = picked.asset.atlas
    const tw = Math.max(8, Math.round(atlas?.tileSize?.w || tileW || defaultTileSize.w || 32))
    const th = Math.max(8, Math.round(atlas?.tileSize?.h || tileH || defaultTileSize.h || 32))
    const m = Math.max(0, Math.round(atlas?.margin ?? margin ?? 0))
    const s = Math.max(0, Math.round(atlas?.spacing ?? spacing ?? 0))
    const cols = Math.max(1, Math.floor((picked.sheetSize.w - m * 2 + s) / (tw + s)))
    const rows = Math.max(1, Math.floor((picked.sheetSize.h - m * 2 + s) / (th + s)))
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
      spacing: s,
      ...(atlas?.bleedInset ? { bleedInset: atlas.bleedInset } : {}),
      ...(atlas?.wangAssetId ? { wangAssetId: atlas.wangAssetId, resolver: 'wang-4corner' } : {})
    }
    onChange([...tilesets, created])
    onSelectActive(id)
    setName('')
  }

  const buildReplacement = async (ts: Tileset): Promise<Tileset | null> => {
    const picked = await pickMapPicture(`replacement tilesheet for "${ts.name}"`)
    if (!picked) return null
    const atlas = picked.asset.atlas
    const tw = Math.max(8, Math.round(atlas?.tileSize?.w || ts.tile.w || 32))
    const th = Math.max(8, Math.round(atlas?.tileSize?.h || ts.tile.h || 32))
    const m = Math.max(0, Math.round(atlas?.margin ?? ts.margin ?? 0))
    const s = Math.max(0, Math.round(atlas?.spacing ?? ts.spacing ?? 0))
    const cols = Math.max(1, Math.floor((picked.sheetSize.w - m * 2 + s) / (tw + s)))
    const rows = Math.max(1, Math.floor((picked.sheetSize.h - m * 2 + s) / (th + s)))
    const count = Math.max(1, cols * rows)
    return {
      ...ts,
      name: picked.asset.name.replace(/\.[^.]+$/, '') || ts.name,
      image: picked.asset.id,
      tile: { w: tw, h: th },
      columns: cols,
      count,
      margin: m,
      spacing: s,
      bleedInset: atlas?.bleedInset ?? ts.bleedInset,
      wangAssetId: atlas?.wangAssetId ?? ts.wangAssetId,
      resolver: atlas?.wangAssetId ? 'wang-4corner' : ts.resolver
    }
  }

  const handleReplaceTileset = async (ts: Tileset, scope: 'map' | 'all' = 'map') => {
    const updated = await buildReplacement(ts)
    if (!updated) return
    const apply = async () => {
      onChange(tilesets.map((x) => (x.id === ts.id ? updated : x)))
      if (scope === 'all') {
        try {
          const { id: _id, first: _first, ...replacement } = updated
          const res = await engine('maps.swapTileset', { oldImageId: ts.image, replacement })
          toast.info('Swapped Across All Maps', `"${ts.name}" → "${updated.name}" (${res.updatedMaps} map${res.updatedMaps === 1 ? '' : 's'} updated)`)
        } catch (err) {
          failed('Could not swap tileset across all maps')(err)
        }
      } else {
        toast.info('Replaced Tileset', `"${ts.name}" → "${updated.name}" (GID ${ts.first} preserved)`)
      }
    }

    const outOfRange = countOutOfRangeTiles(layers, ts, updated.count)
    if (outOfRange > 0 || scope === 'all') {
      const msg = [
        outOfRange > 0 ? `${outOfRange} placed tile${outOfRange === 1 ? '' : 's'} exceed the new sheet's ${updated.count} tiles and will render blank.` : '',
        scope === 'all' ? `Every saved blueprint map referencing "${ts.name}" will be switched to "${updated.name}".` : ''
      ]
        .filter(Boolean)
        .join(' ')
      confirmDelete(
        scope === 'all' ? `Swap "${ts.name}" across all maps?` : `Replace "${ts.name}" with fewer tiles?`,
        msg,
        apply,
        undefined,
        scope === 'all' ? 'Swap All' : 'Replace'
      )
      return
    }
    await apply()
  }

  const handlePickGlobalDefault = async () => {
    const picked = await pickMapPicture('global default tileset for new/generated maps')
    if (!picked) return
    try {
      await updateSettings({ defaultTilesetAssetId: picked.asset.id })
      toast.info('Default Tileset Updated', `New & generated maps will use "${picked.asset.name}"`)
    } catch (err) {
      failed('Could not save default tileset')(err)
    }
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
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Open this tilesheet in Sprite Editor"
                        onClick={(e) => {
                          e.stopPropagation()
                          openSpriteEditor(ts.image)
                        }}
                      >
                        <Scissors className="h-3.5 w-3.5 text-accent" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Swap / replace this tileset on this map"
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleReplaceTileset(ts, 'map')
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Swap this tileset across ALL saved blueprint maps"
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleReplaceTileset(ts, 'all')
                        }}
                      >
                        <Globe className="h-3.5 w-3.5 text-tint-cyan" />
                      </Button>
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
          <Field label="Tile Size (px)">
            <VectorField labels={['W', 'H']} min={8} max={256} step={8} value={[tileW, tileH]} onChange={([w, h]) => { setTileW(w); setTileH(h) }} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <ScrubNumber label="Margin" value={margin} min={0} max={64} step={1} unit="px" onChange={setMargin} />
            <ScrubNumber label="Space" value={spacing} min={0} max={64} step={1} unit="px" onChange={setSpacing} />
          </div>
          <Button variant="primary" onClick={() => void handleAddFromLibrary()} className="mt-1 justify-center">
            <ImagePlus className="h-3.5 w-3.5" />
            Pick Tilesheet Image…
          </Button>
        </div>
      </div>

      {/* Global Default Tileset Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-line/50 tone-well-50 px-3 py-2">
        <div className="flex min-w-0 flex-col">
          <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Global Default Tileset</span>
          <span className="truncate text-[11.5px] font-semibold text-ink">
            {defaultTilesetAsset ? defaultTilesetAsset.name : 'Bundled LPC Terrain (Default)'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => void handlePickGlobalDefault()}>
            Change…
          </Button>
          {defaultTilesetAssetId && (
            <Button
              size="sm"
              variant="ghost"
              icon={<RotateCcw />}
              title="Reset to bundled LPC terrain tileset"
              onClick={() => {
                void updateSettings({ defaultTilesetAssetId: null })
                  .then(() => toast.info('Default Tileset Reset', 'Using bundled LPC terrain tileset'))
                  .catch(failed('Could not reset default tileset'))
              }}
            >
              Bundled
            </Button>
          )}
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
