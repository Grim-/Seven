import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  Copy,
  Crosshair,
  Download,
  Grid,
  ImagePlus,
  Layers,
  Maximize2,
  FileUp,
  Mountain,
  RefreshCw,
  Save,
  Scissors,
  Sliders,
  Sparkles,
  Trash2
} from 'lucide-react'
import {
  DEFAULT_PIVOT,
  PIVOT_PRESETS,
  exportAtlasJson,
  formatSpriteRef,
  insetSliceRect,
  mergePreservingMetadata,
  sliceAutoDetect,
  sliceGrid,
  tileAt,
  tileGrid,
  tileTerrainOf,
  type SpriteAtlasMeta,
  type SpritePivot,
  type SpriteSlice,
  type SpriteSliceMode
} from '@shared/spriteAtlas'
import type { AssetMeta } from '@shared/types'
import { blendStatus, tsxBlend } from '@shared/tilesetBlend'
import { parseWangTileset } from 'agent_map_gen'
import { pickFiles } from '../../lib/uploads'
import { cn } from '../../lib/cn'
import {
  acquireAtlasImage,
  clearIdleAtlasTextures,
  getAtlasTextureBudgetMb,
  getAtlasTexturePoolBytes,
  getAtlasTexturePoolCounts,
  invalidateAtlasImage,
  subscribeAtlasTexturePool
} from '../../lib/atlasTexturePool'
import { readImage } from '../../lib/assetSource'
import { engine, main } from '../../lib/ipc'
import { copyText, failed } from '../../lib/notify'
import { useRoleColours } from '../../lib/skins/useRoleColours'
import { useUnsaved } from '../../lib/useUnsaved'
import { useViewPlace } from '../../lib/viewPlace'
import { useApp } from '../../store/app'
import { assetUrl } from '../../store/data'
import { toast } from '../../store/toasts'
import { ANY_STATE, deleteKeys, SAVE_KEY, useKeyActions } from '../../store/keybinds'
import { pickPicture } from '../data/PicturePicker'
import { SpriteSliceCanvas } from '../pictures/AssetMedia'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../nodeGraph'
import { Button, InlineEdit, Popover, ScrubNumber, Segmented, Toggle, VectorField, openMenu } from '../ui'
import { terrainTypeOf } from '@shared/game/terrainTypes'
import { regionTint } from '../maps/cells/cellPaths'
import { TilePaintLayer } from './TilePaintLayer'
import { TileTerrainBar } from './TileTerrainBar'
import { BlendCoastPicker } from './BlendCoastPicker'

type EditorTool = 'select' | 'draw' | 'pivot' | 'terrain'

interface DragAction {
  kind: 'pan' | 'move' | 'resize' | 'draw' | 'pivot' | 'paint'
  startClientX: number
  startClientY: number
  startCamX: number
  startCamY: number
  spriteId?: string
  origRect?: { x: number; y: number; w: number; h: number }
  startImgX?: number
  startImgY?: number
}

function emptyAtlas(): SpriteAtlasMeta {
  return {
    mode: 'grid',
    tileSize: { w: 32, h: 32 },
    margin: 0,
    spacing: 0,
    bleedInset: 0,
    sprites: []
  }
}

/** Compact animated rotation/scale test showing zero-jitter pivot alignment. */
function PivotPreview({
  img,
  slice,
  bleedInset
}: {
  img: HTMLImageElement | null
  slice: SpriteSlice
  bleedInset: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [spin, setSpin] = useState(false)
  const { colours } = useRoleColours()

  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const draw = (now: number) => {
      const canvas = ref.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const W = canvas.width
      const H = canvas.height
      ctx.clearRect(0, 0, W, H)
      const cx = W * 0.5
      const cy = H * 0.5
      const fit = Math.min((W * 0.65) / Math.max(1, slice.w), (H * 0.65) / Math.max(1, slice.h))
      const dw = slice.w * fit
      const dh = slice.h * fit
      const angle = spin ? Math.sin((now - start) * 0.003) * 0.45 : 0
      const pulse = spin ? 1 + Math.sin((now - start) * 0.004) * 0.14 : 1

      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(angle)
      ctx.scale(pulse, pulse)
      ctx.imageSmoothingEnabled = false
      if (img && img.naturalWidth > 0) {
        const { sx, sy, sw, sh } = insetSliceRect(slice, bleedInset)
        ctx.drawImage(img, sx, sy, sw, sh, -slice.pivot.x * dw, -slice.pivot.y * dh, dw, dh)
      }
      ctx.restore()

      ctx.strokeStyle = colours.accent
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx - 8, cy)
      ctx.lineTo(cx + 8, cy)
      ctx.moveTo(cx, cy - 8)
      ctx.lineTo(cx, cy + 8)
      ctx.stroke()

      if (spin) raf = requestAnimationFrame(draw)
    }
    draw(performance.now())
    return () => {
      if (raf) cancelAnimationFrame(raf)
    }
  }, [img, slice, bleedInset, spin, colours.accent])

  return (
    <div className="relative flex h-24 w-full items-center justify-center overflow-hidden border border-line/50 bg-bg">
      <canvas ref={ref} width={180} height={96} className="h-full w-full" />
      <button
        type="button"
        onClick={() => setSpin((v) => !v)}
        className={cn(
          'absolute bottom-1 right-1 border px-1.5 py-0.5 font-label text-[9px] caps-8 cursor-pointer',
          spin ? 'border-accent bg-accent/20 text-accent' : 'border-line/50 tone-panel-80 text-dim hover:text-ink'
        )}
      >
        {spin ? 'Stop' : 'Test Pivot'}
      </button>
    </div>
  )
}

export function SpriteAtlasEditor({
  asset,
  onSelectAsset,
  onSaved
}: {
  asset: AssetMeta | null
  onSelectAsset: (assetId: string) => void
  onSaved?: (updated: AssetMeta) => void
}) {
  const [reloadNonce, setReloadNonce] = useState(0)
  const baseUrl = asset ? assetUrl(asset) : ''
  const url = baseUrl ? (reloadNonce > 0 ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}r=${reloadNonce}` : baseUrl) : ''
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [atlas, setAtlas] = useState<SpriteAtlasMeta>(() => (asset?.atlas ? structuredClone(asset.atlas) : emptyAtlas()))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tool, setTool] = useState<EditorTool>('select')
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [poolTick, setPoolTick] = useState(0)
  const budgetMb = useApp((s) => s.settings?.atlasTextureBudgetMb ?? getAtlasTextureBudgetMb())
  const updateSettings = useApp((s) => s.updateSettings)

  useEffect(() => subscribeAtlasTexturePool(() => setPoolTick((n) => n + 1)), [])

  // Slicer tuning
  const [skipEmpty, setSkipEmpty] = useViewPlace('spriteSlicer.skipEmpty', true)
  const [alphaThreshold, setAlphaThreshold] = useViewPlace('spriteSlicer.alpha', 12)
  const [minSize, setMinSize] = useViewPlace('spriteSlicer.minSize', 4)
  const [mergeGap, setMergeGap] = useViewPlace('spriteSlicer.mergeGap', 1)
  const defaultPivot: SpritePivot = DEFAULT_PIVOT

  // Pan / zoom viewport
  const stageRef = useRef<HTMLDivElement>(null)
  const [cam, setCam] = useState({ x: 40, y: 40, zoom: 2 })
  const dragRef = useRef<DragAction | null>(null)
  const [draftRect, setDraftRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)

  useEffect(() => {
    const next = asset?.atlas ? structuredClone(asset.atlas) : emptyAtlas()
    setAtlas(next)
    setSelectedId(next.sprites[0]?.id ?? null)
    setDirty(false)
  }, [asset?.id])

  useEffect(() => {
    setImg(null)
    if (!url) return
    let alive = true
    const release = acquireAtlasImage(url, (loaded) => {
      if (!alive) return
      setImg(loaded)
      const rect = stageRef.current?.getBoundingClientRect()
      if (rect && loaded.naturalWidth > 0 && loaded.naturalHeight > 0) {
        const z = Math.max(0.25, Math.min(6, Math.min((rect.width - 96) / loaded.naturalWidth, (rect.height - 96) / loaded.naturalHeight)))
        setCam({
          zoom: Number(z.toFixed(2)),
          x: Math.round((rect.width - loaded.naturalWidth * z) * 0.5),
          y: Math.round((rect.height - loaded.naturalHeight * z) * 0.5)
        })
      }
    })
    return () => {
      alive = false
      release()
    }
  }, [url])

  const fitView = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect || !img || img.naturalWidth <= 0) return
    const z = Math.max(0.25, Math.min(8, Math.min((rect.width - 96) / img.naturalWidth, (rect.height - 96) / img.naturalHeight)))
    setCam({
      zoom: Number(z.toFixed(2)),
      x: Math.round((rect.width - img.naturalWidth * z) * 0.5),
      y: Math.round((rect.height - img.naturalHeight * z) * 0.5)
    })
  }, [img])

  const patchAtlas = useCallback((fn: (prev: SpriteAtlasMeta) => SpriteAtlasMeta) => {
    setAtlas((prev) => fn(prev))
    setDirty(true)
  }, [])

  const selectedSprite = useMemo(
    () => atlas.sprites.find((s) => s.id === selectedId) ?? null,
    [atlas.sprites, selectedId]
  )

  // Tile terrain: painted tile by tile on the sheet's grid, for its use as a map tileset.
  const [terrainBrush, setTerrainBrush] = useState('')
  const grid = useMemo(
    () => (img ? tileGrid(img.naturalWidth, img.naturalHeight, { tileW: atlas.tileSize?.w ?? 32, tileH: atlas.tileSize?.h ?? 32, margin: atlas.margin, spacing: atlas.spacing }) : null),
    [img, atlas.tileSize?.w, atlas.tileSize?.h, atlas.margin, atlas.spacing]
  )
  const terrainOf = useCallback((index: number) => tileTerrainOf(atlas, index), [atlas])
  const terrainTint = useCallback((type: string) => regionTint(terrainTypeOf(type)?.group ?? type), [])
  const paintTerrain = useCallback(
    (x: number, y: number) => {
      const index = grid && tileAt(grid, x, y)
      if (index === null || index === undefined || (atlas.tileTerrain?.[index] ?? '') === terrainBrush) return
      patchAtlas((prev) => {
        const tiles = { ...prev.tileTerrain }
        if (terrainBrush) tiles[index] = terrainBrush
        else delete tiles[index]
        return { ...prev, tileTerrain: tiles }
      })
    },
    [grid, atlas.tileTerrain, terrainBrush, patchAtlas]
  )

  const readPixels = useCallback(async (): Promise<{ data: Uint8ClampedArray; w: number; h: number } | null> => {
    if (!asset) return null
    const bmp = await readImage(asset.id)
    if (!bmp) return null
    try {
      const off = document.createElement('canvas')
      off.width = bmp.width
      off.height = bmp.height
      const ctx = off.getContext('2d', { willReadFrequently: true })
      if (!ctx) return null
      ctx.drawImage(bmp, 0, 0)
      const data = ctx.getImageData(0, 0, off.width, off.height).data
      const w = off.width
      const h = off.height
      off.width = 0
      off.height = 0
      return { data, w, h }
    } finally {
      bmp.close()
    }
  }, [asset])

  const runGridSlice = useCallback(async () => {
    if (!img) return
    const tw = atlas.tileSize?.w ?? 32
    const th = atlas.tileSize?.h ?? 32
    const px = skipEmpty ? await readPixels() : null
    const fresh = sliceGrid(px?.w ?? img.naturalWidth, px?.h ?? img.naturalHeight, {
      tileW: tw,
      tileH: th,
      margin: atlas.margin,
      spacing: atlas.spacing,
      skipEmpty: Boolean(px),
      alphaThreshold,
      rgba: px?.data ?? null,
      defaultPivot,
      namePrefix: asset?.name.replace(/\.[^.]+$/, '') || 'tile'
    })
    const merged = mergePreservingMetadata(atlas.sprites, fresh)
    patchAtlas((prev) => ({ ...prev, mode: 'grid', sprites: merged }))
    setSelectedId(merged[0]?.id ?? null)
    toast.info('Sliced Grid', `${merged.length} sprite${merged.length === 1 ? '' : 's'}`)
  }, [img, atlas, skipEmpty, alphaThreshold, defaultPivot, asset?.name, readPixels, patchAtlas])

  const runAutoSlice = useCallback(async () => {
    const px = await readPixels()
    if (!px) return
    const fresh = sliceAutoDetect(px.data, px.w, px.h, {
      alphaThreshold,
      minSize,
      mergeGap,
      defaultPivot,
      namePrefix: asset?.name.replace(/\.[^.]+$/, '') || 'sprite'
    })
    const merged = mergePreservingMetadata(atlas.sprites, fresh)
    patchAtlas((prev) => ({ ...prev, mode: 'auto', sprites: merged }))
    setSelectedId(merged[0]?.id ?? null)
    toast.info('Auto-Detected', `${merged.length} sprite${merged.length === 1 ? '' : 's'}`)
  }, [readPixels, alphaThreshold, minSize, mergeGap, defaultPivot, asset?.name, atlas.sprites, patchAtlas])

  const loadTsx = useCallback(async () => {
    const [file] = await pickFiles(false, '.tsx,.xml')
    if (!file) return
    const blend = tsxBlend(parseWangTileset(await file.text()))
    if (!blend) throw new Error(`${file.name} has no corner wangset`)
    patchAtlas((prev) => ({ ...prev, blend }))
  }, [patchAtlas])
  /** Saves the slices onto the picture; false when it could not. */
  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!asset) return false
    setSaving(true)
    try {
      const updated = await engine('data.assets.setAtlas', {
        id: asset.id,
        atlas: atlas.sprites.length > 0 || Object.keys(atlas.tileTerrain ?? {}).length > 0 || atlas.terrainDefault || atlas.materialTerrains || atlas.blend ? atlas : null
      })
      setDirty(false)
      onSaved?.(updated)
      toast.info('Saved Atlas', `${atlas.sprites.length} slice${atlas.sprites.length === 1 ? '' : 's'} on ${asset.name}`)
      return true
    } catch (err) {
      failed('Could not save sprite atlas')(err)
      return false
    } finally {
      setSaving(false)
    }
  }, [asset, atlas, onSaved])
  useUnsaved({ name: asset?.name ?? '', unsaved: Boolean(asset) && dirty, save: handleSave, discard: () => setDirty(false) })

  const handleExportJson = useCallback(() => {
    if (!asset || !img) return
    const json = exportAtlasJson(asset.name, { w: img.naturalWidth, h: img.naturalHeight }, atlas)
    const blob = new Blob([json], { type: 'application/json' })
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = `${asset.name.replace(/\.[^.]+$/, '')}.atlas.json`
    a.click()
    URL.revokeObjectURL(href)
    toast.info('Exported', `${a.download} (${atlas.sprites.length} frames)`)
  }, [asset, img, atlas])

  const handlePickSheet = useCallback(async () => {
    const picked = await pickPicture(asset?.id ?? null, { what: 'a sprite sheet or tileset' })
    if (picked?.id) onSelectAsset(picked.id.split('#')[0])
  }, [asset?.id, onSelectAsset])

  const handleUpdateSourceArt = useCallback(async () => {
    if (!asset) return
    try {
      const paths = await main('dialog.openFiles')
      if (!paths.length) return
      const updated = await engine('data.assets.replaceFile', { id: asset.id, sourcePath: paths[0] })
      if (baseUrl) invalidateAtlasImage(baseUrl)
      setReloadNonce((n) => n + 1)
      onSaved?.(updated)
      toast.info('Updated Source Art', `Replaced "${asset.name}" in place — all ${atlas.sprites.length} slices & pivots preserved`)
    } catch (err) {
      failed('Could not update source artwork')(err)
    }
  }, [asset, baseUrl, atlas.sprites.length, onSaved])

  const updateSlice = useCallback(
    (id: string, patch: Partial<SpriteSlice>) => {
      patchAtlas((prev) => ({
        ...prev,
        sprites: prev.sprites.map((s) => (s.id === id ? { ...s, ...patch } : s))
      }))
    },
    [patchAtlas]
  )

  const deleteSlice = useCallback(
    (id: string) => {
      patchAtlas((prev) => ({ ...prev, sprites: prev.sprites.filter((s) => s.id !== id) }))
      if (selectedId === id) setSelectedId(null)
    },
    [patchAtlas, selectedId]
  )

  useKeyActions([...deleteKeys(selectedId ? () => deleteSlice(selectedId) : null), { id: SAVE_KEY, state: ANY_STATE, run: () => void handleSave() }])

  const clientToImg = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } => {
      const rect = stageRef.current?.getBoundingClientRect()
      if (!rect) return { x: 0, y: 0 }
      return {
        x: (clientX - rect.left - cam.x) / cam.zoom,
        y: (clientY - rect.top - cam.y) / cam.zoom
      }
    },
    [cam]
  )

  const onStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-canvas-ui]')) return
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      e.currentTarget.setPointerCapture(e.pointerId)
      dragRef.current = { kind: 'pan', startClientX: e.clientX, startClientY: e.clientY, startCamX: cam.x, startCamY: cam.y }
      return
    }
    if (e.button !== 0 || !img) return
    const pt = clientToImg(e.clientX, e.clientY)
    if (tool === 'terrain') {
      e.currentTarget.setPointerCapture(e.pointerId)
      dragRef.current = { kind: 'paint', startClientX: e.clientX, startClientY: e.clientY, startCamX: cam.x, startCamY: cam.y }
      paintTerrain(pt.x, pt.y)
      return
    }
    if (tool === 'draw') {
      e.currentTarget.setPointerCapture(e.pointerId)
      const ix = Math.max(0, Math.min(img.naturalWidth - 1, Math.floor(pt.x)))
      const iy = Math.max(0, Math.min(img.naturalHeight - 1, Math.floor(pt.y)))
      dragRef.current = { kind: 'draw', startClientX: e.clientX, startClientY: e.clientY, startCamX: cam.x, startCamY: cam.y, startImgX: ix, startImgY: iy }
      setDraftRect({ x: ix, y: iy, w: 1, h: 1 })
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { kind: 'pan', startClientX: e.clientX, startClientY: e.clientY, startCamX: cam.x, startCamY: cam.y }
  }

  const onStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d) return
    if (d.kind === 'pan') {
      setCam((c) => ({ ...c, x: d.startCamX + (e.clientX - d.startClientX), y: d.startCamY + (e.clientY - d.startClientY) }))
      return
    }
    if (!img) return
    const pt = clientToImg(e.clientX, e.clientY)
    if (d.kind === 'paint') {
      paintTerrain(pt.x, pt.y)
      return
    }
    if (d.kind === 'draw' && d.startImgX !== undefined && d.startImgY !== undefined) {
      const cx = Math.max(0, Math.min(img.naturalWidth, Math.round(pt.x)))
      const cy = Math.max(0, Math.min(img.naturalHeight, Math.round(pt.y)))
      const x = Math.min(d.startImgX, cx)
      const y = Math.min(d.startImgY, cy)
      setDraftRect({ x, y, w: Math.max(1, Math.abs(cx - d.startImgX)), h: Math.max(1, Math.abs(cy - d.startImgY)) })
      return
    }
    if (d.kind === 'move' && d.spriteId && d.origRect) {
      const dx = Math.round((e.clientX - d.startClientX) / cam.zoom)
      const dy = Math.round((e.clientY - d.startClientY) / cam.zoom)
      const nx = Math.max(0, Math.min(img.naturalWidth - d.origRect.w, d.origRect.x + dx))
      const ny = Math.max(0, Math.min(img.naturalHeight - d.origRect.h, d.origRect.y + dy))
      updateSlice(d.spriteId, { x: nx, y: ny })
      return
    }
    if (d.kind === 'resize' && d.spriteId && d.origRect) {
      const dx = Math.round((e.clientX - d.startClientX) / cam.zoom)
      const dy = Math.round((e.clientY - d.startClientY) / cam.zoom)
      const nw = Math.max(1, Math.min(img.naturalWidth - d.origRect.x, d.origRect.w + dx))
      const nh = Math.max(1, Math.min(img.naturalHeight - d.origRect.y, d.origRect.h + dy))
      updateSlice(d.spriteId, { w: nw, h: nh })
      return
    }
    if (d.kind === 'pivot' && d.spriteId && d.origRect) {
      const px = Math.max(0, Math.min(1, (pt.x - d.origRect.x) / Math.max(1, d.origRect.w)))
      const py = Math.max(0, Math.min(1, (pt.y - d.origRect.y) / Math.max(1, d.origRect.h)))
      updateSlice(d.spriteId, { pivot: { x: Number(px.toFixed(3)), y: Number(py.toFixed(3)) } })
    }
  }

  const onStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    dragRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (d?.kind === 'draw' && draftRect && (draftRect.w >= 2 || draftRect.h >= 2)) {
      const id = `s_${crypto.randomUUID().slice(0, 6)}`
      const created: SpriteSlice = {
        id,
        name: `sprite_${atlas.sprites.length + 1}`,
        ...draftRect,
        pivot: { ...defaultPivot }
      }
      patchAtlas((prev) => ({ ...prev, mode: 'manual', sprites: [...prev.sprites, created] }))
      setSelectedId(id)
    }
    setDraftRect(null)
  }

  const onStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-canvas-ui]')) return
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect) return
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18
    setCam((c) => {
      const nextZoom = Math.max(0.25, Math.min(16, Number((c.zoom * factor).toFixed(3))))
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      const wx = (mx - c.x) / c.zoom
      const wy = (my - c.y) / c.zoom
      return { zoom: nextZoom, x: mx - wx * nextZoom, y: my - wy * nextZoom }
    })
  }

  if (!asset) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-bg p-6 text-center">
        <Scissors className="h-8 w-8 text-accent" />
        <div className="font-display text-[15px] font-bold text-ink">Sprite &amp; Tileset Atlas Editor</div>
        <p className="max-w-md font-ui text-[12px] text-dim">
          Pick any PNG or WebP sheet to slice directly on the canvas (Grid, Auto-Detect, or Manual), drag per-sprite pivots, tune edge-bleed insets, and save non-destructive metadata on one shared texture.
        </p>
        <Button size="sm" variant="primary" icon={<ImagePlus />} onClick={() => void handlePickSheet()}>
          Choose Sprite Sheet
        </Button>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
      {/* Slim Canvas-First Action Strip (inline horizontal controls, zero panel walls) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/50 tone-panel-85 px-3 py-1.5 font-ui">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => void handlePickSheet()} title="Switch sprite sheet">
            {asset.name}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<RefreshCw />}
            onClick={() => void handleUpdateSourceArt()}
            title="Update source image from disk without re-compressing or wiping slices, names, and pivots"
          />

          <Segmented
            value={atlas.mode}
            options={[
              { value: 'grid', label: 'Grid' },
              { value: 'auto', label: 'Auto' },
              { value: 'manual', label: 'Manual' }
            ]}
            onChange={(v) => {
              const mode = v as SpriteSliceMode
              patchAtlas((prev) => ({ ...prev, mode }))
              if (mode === 'manual') setTool('draw')
              else if (tool === 'draw' || tool === 'terrain') setTool('select')
            }}
          />

          {/* Inline horizontal controls for the active slicing mode */}
          {atlas.mode === 'grid' && (
            <div className="flex items-center gap-1.5">
              <VectorField
                dense
                labels={['W', 'H']}
                min={4}
                max={512}
                step={1}
                value={[atlas.tileSize?.w ?? 32, atlas.tileSize?.h ?? 32]}
                onChange={([w, h]) => patchAtlas((prev) => ({ ...prev, tileSize: { w, h } }))}
                className="w-44"
              />
              <Popover
                align="start"
                side="bottom"
                title="Grid Padding & Options"
                className="w-64 p-2.5"
                trigger={
                  <span className="inline-flex h-6 cursor-pointer items-center gap-1 border border-line/50 tone-well-60 px-2 font-data text-[10px] text-dim hover:border-accent hover:text-ink">
                    M:{atlas.margin} S:{atlas.spacing}
                  </span>
                }
              >
                <div className="flex flex-col gap-2 font-ui text-[11px]">
                  <div className="grid grid-cols-2 gap-1.5">
                    <ScrubNumber label="Margin" value={atlas.margin} min={0} max={64} step={1} unit="px" onChange={(margin) => patchAtlas((prev) => ({ ...prev, margin }))} />
                    <ScrubNumber label="Space" value={atlas.spacing} min={0} max={64} step={1} unit="px" onChange={(spacing) => patchAtlas((prev) => ({ ...prev, spacing }))} />
                  </div>
                  <Toggle checked={skipEmpty} onChange={setSkipEmpty} label="Skip empty transparent cells" />
                </div>
              </Popover>
              <Button size="sm" variant="primary" icon={<Grid />} onClick={() => void runGridSlice()}>
                Slice
              </Button>
              <Button
                size="sm"
                variant={tool === 'terrain' ? 'secondary' : 'ghost'}
                icon={<Mountain />}
                onClick={() => setTool(tool === 'terrain' ? 'select' : 'terrain')}
                title="Paint each tile's terrain type, for cells on maps that use this tileset"
              >
                Terrain
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={<FileUp />}
                onClick={() => void loadTsx().catch(failed('Could not load the .tsx blend data'))}
                title="Load a Tiled .tsx wangset: how this sheet's tiles blend when it is a map tileset"
              >
                Load .tsx
              </Button>
              <span className={cn('font-ui text-[10.5px]', atlas.blend ? 'text-dim' : 'text-warn')}>{blendStatus(atlas)}</span>
              {atlas.blend && asset && (
                <BlendCoastPicker
                  asset={asset}
                  blend={atlas.blend}
                  grid={grid}
                  onChange={(coast) =>
                    patchAtlas((prev) => {
                      if (!prev.blend) return prev
                      const { coast: _old, ...blend } = prev.blend
                      return { ...prev, blend: coast ? { ...blend, coast } : blend }
                    })
                  }
                />
              )}
              {tool === 'terrain' && (
                <TileTerrainBar
                  brush={terrainBrush}
                  onBrush={setTerrainBrush}
                  fallback={atlas.terrainDefault ?? ''}
                  onFallback={(type) => patchAtlas(({ terrainDefault: _, ...prev }) => (type ? { ...prev, terrainDefault: type } : prev))}
                />
              )}
            </div>
          )}

          {atlas.mode === 'auto' && (
            <div className="flex items-center gap-1.5">
              <ScrubNumber label="Alpha" value={alphaThreshold} min={1} max={254} step={1} onChange={setAlphaThreshold} className="h-6 w-24" />
              <ScrubNumber label="Min" value={minSize} min={1} max={64} step={1} unit="px" onChange={setMinSize} className="h-6 w-24" />
              <ScrubNumber label="Gap" value={mergeGap} min={0} max={16} step={1} unit="px" onChange={setMergeGap} className="h-6 w-24" />
              <Button size="sm" variant="primary" icon={<Sparkles />} onClick={() => void runAutoSlice()}>
                Detect
              </Button>
            </div>
          )}

          {atlas.mode === 'manual' && (
            <Segmented
              value={tool}
              options={[
                { value: 'select', label: 'Move' },
                { value: 'draw', label: 'Draw' },
                { value: 'pivot', label: 'Pivot' }
              ]}
              onChange={(v) => setTool(v as EditorTool)}
            />
          )}

          <ScrubNumber
            label="Bleed"
            value={atlas.bleedInset}
            min={0}
            max={2}
            step={0.05}
            unit="px"
            title="Edge-bleed UV inset to prevent texture seams"
            onChange={(bleedInset) => patchAtlas((prev) => ({ ...prev, bleedInset }))}
            className="h-6 w-24"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {/* Compact visual thumbnail gallery Popover (zero vertical list panel!) */}
          <Popover
            align="end"
            side="bottom"
            title={`Slices (${atlas.sprites.length})`}
            className="w-[340px] p-2"
            trigger={
              <span className="inline-flex h-7 cursor-pointer items-center gap-1.5 border border-line/55 tone-well-60 px-2 font-ui text-[11px] font-semibold text-ink hover:border-accent">
                <Layers className="h-3.5 w-3.5 text-accent" />
                <span>{atlas.sprites.length} Slices</span>
              </span>
            }
          >
            {(close) =>
              atlas.sprites.length === 0 ? (
                <div className="py-5 text-center font-ui text-[11px] text-dim">No slices yet — run Slice, Detect, or Draw.</div>
              ) : (
                <div className="grid max-h-72 grid-cols-[repeat(4,72px)] gap-1.5 overflow-y-auto pr-0.5 font-ui">
                  {atlas.sprites.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      title={`${s.name} (${s.w}×${s.h})`}
                      onClick={() => {
                        setSelectedId(s.id)
                        close()
                      }}
                      className={cn(
                        'flex w-[72px] flex-col items-center gap-1 border p-1 transition-colors cursor-pointer',
                        s.id === selectedId
                          ? 'border-accent bg-accent/18 text-ink'
                          : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
                      )}
                    >
                      <div className="flex h-11 w-11 items-center justify-center overflow-hidden bg-bg">
                        <SpriteSliceCanvas asset={asset} slice={s} bleedInset={atlas.bleedInset} className="max-h-full max-w-full" />
                      </div>
                      <span className="w-full truncate text-center text-[9px] font-semibold">{s.name}</span>
                    </button>
                  ))}
                </div>
              )
            }
          </Popover>

          <Button size="sm" variant={inspectorOpen ? 'secondary' : 'ghost'} icon={<Sliders />} onClick={() => setInspectorOpen((v) => !v)} title="Toggle detailed sprite inspector slate">
            Inspector
          </Button>
          <Button size="sm" variant="ghost" icon={<Maximize2 />} onClick={fitView} title="Fit sheet to viewport" />
          <Button size="sm" variant="ghost" icon={<Download />} onClick={handleExportJson} disabled={atlas.sprites.length === 0} title="Export non-destructive .atlas.json" />
          <Button
            size="sm"
            variant="primary"
            icon={<Save />}
            onClick={() => void handleSave()}
            disabled={saving || !dirty}
            title="Save non-destructive atlas metadata (Ctrl+S)"
          >
            {saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}
          </Button>
        </div>
      </div>

      {/* Full-Viewport Direct-Manipulation Canvas */}
      <GraphSlateStackProvider>
        <div
          ref={stageRef}
          onPointerDown={onStagePointerDown}
          onPointerMove={onStagePointerMove}
          onPointerUp={onStagePointerUp}
          onWheel={onStageWheel}
          className={cn(
            'relative min-h-0 flex-1 overflow-hidden select-none',
            tool === 'draw' || tool === 'terrain' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
          )}
          style={{
            backgroundImage: 'radial-gradient(circle, var(--color-line) 1px, transparent 1px)',
            backgroundSize: '20px 20px'
          }}
        >
          {img && (
            <div
              className="pointer-events-none absolute left-0 top-0 origin-top-left"
              style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.zoom})` }}
            >
              <div
                className="relative border border-line/70 shadow-2xl"
                style={{
                  width: img.naturalWidth,
                  height: img.naturalHeight,
                  backgroundImage: 'repeating-conic-gradient(var(--color-well) 0% 25%, var(--color-panel) 0% 50%)',
                  backgroundSize: '16px 16px'
                }}
              >
                <img src={url} alt={asset.name} draggable={false} className="block h-full w-full [image-rendering:pixelated]" />
                {tool === 'terrain' && grid && (
                  <TilePaintLayer grid={grid} valueOf={terrainOf} tintOf={terrainTint} width={img.naturalWidth} height={img.naturalHeight} />
                )}

                {(tool === 'terrain' ? [] : atlas.sprites).map((s) => {
                  const active = s.id === selectedId
                  const px = s.x + s.pivot.x * s.w
                  const py = s.y + s.pivot.y * s.h
                  const inv = 1 / Math.max(0.5, cam.zoom)
                  return (
                    <div
                      key={s.id}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        setSelectedId(s.id)
                        openMenu(e, s.name, [
                          {
                            label: 'Pivot: Center',
                            icon: <Crosshair className="h-3.5 w-3.5" />,
                            onSelect: () => updateSlice(s.id, { pivot: { x: 0.5, y: 0.5 } })
                          },
                          {
                            label: 'Pivot: Bottom-Center (Feet)',
                            icon: <Crosshair className="h-3.5 w-3.5 text-ok" />,
                            onSelect: () => updateSlice(s.id, { pivot: { x: 0.5, y: 1 } })
                          },
                          {
                            label: 'Pivot: Top-Left',
                            icon: <Crosshair className="h-3.5 w-3.5" />,
                            onSelect: () => updateSlice(s.id, { pivot: { x: 0, y: 0 } })
                          },
                          { label: '', separator: true },
                          {
                            label: 'Copy Sprite Ref',
                            icon: <Copy className="h-3.5 w-3.5" />,
                            onSelect: () => void copyText(formatSpriteRef(asset.id, s.id), 'Copied sprite ref')
                          },
                          {
                            label: 'Inspect Details',
                            icon: <Sliders className="h-3.5 w-3.5 text-accent" />,
                            onSelect: () => setInspectorOpen(true)
                          },
                          {
                            label: 'Delete Slice',
                            icon: <Trash2 className="h-3.5 w-3.5 text-alert" />,
                            danger: true,
                            onSelect: () => deleteSlice(s.id)
                          }
                        ])
                      }}
                      onPointerDown={(e) => {
                        if (e.button !== 0 || tool === 'draw') return
                        e.stopPropagation()
                        setSelectedId(s.id)
                        stageRef.current?.setPointerCapture(e.pointerId)
                        if (tool === 'pivot') {
                          const pt = clientToImg(e.clientX, e.clientY)
                          const nx = Math.max(0, Math.min(1, (pt.x - s.x) / Math.max(1, s.w)))
                          const ny = Math.max(0, Math.min(1, (pt.y - s.y) / Math.max(1, s.h)))
                          updateSlice(s.id, { pivot: { x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)) } })
                          dragRef.current = {
                            kind: 'pivot',
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            startCamX: cam.x,
                            startCamY: cam.y,
                            spriteId: s.id,
                            origRect: { x: s.x, y: s.y, w: s.w, h: s.h }
                          }
                          return
                        }
                        dragRef.current = {
                          kind: 'move',
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          startCamX: cam.x,
                          startCamY: cam.y,
                          spriteId: s.id,
                          origRect: { x: s.x, y: s.y, w: s.w, h: s.h }
                        }
                      }}
                      style={{ left: s.x, top: s.y, width: s.w, height: s.h, borderWidth: inv }}
                      className={cn(
                        'pointer-events-auto absolute transition-colors',
                        active ? 'border-accent bg-accent/15' : 'border-tint-cyan/65 bg-tint-cyan/5 hover:border-accent/80'
                      )}
                    >
                      {active && atlas.bleedInset > 0 && (
                        <div
                          className="pointer-events-none absolute border border-dashed border-warn/90"
                          style={{ left: atlas.bleedInset, top: atlas.bleedInset, right: atlas.bleedInset, bottom: atlas.bleedInset, borderWidth: inv }}
                        />
                      )}

                      {active && (
                        <button
                          type="button"
                          title={`Pivot (${s.pivot.x}, ${s.pivot.y}) — drag to move`}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return
                            e.stopPropagation()
                            stageRef.current?.setPointerCapture(e.pointerId)
                            dragRef.current = {
                              kind: 'pivot',
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              startCamX: cam.x,
                              startCamY: cam.y,
                              spriteId: s.id,
                              origRect: { x: s.x, y: s.y, w: s.w, h: s.h }
                            }
                          }}
                          style={{ left: px - s.x - 5 * inv, top: py - s.y - 5 * inv, width: 10 * inv, height: 10 * inv }}
                          className="pointer-events-auto absolute flex items-center justify-center border border-ok bg-bg/80 text-ok cursor-move"
                        >
                          <Crosshair style={{ width: 7 * inv, height: 7 * inv }} />
                        </button>
                      )}

                      {active && (
                        <div
                          title="Drag to resize"
                          onPointerDown={(e) => {
                            if (e.button !== 0) return
                            e.stopPropagation()
                            stageRef.current?.setPointerCapture(e.pointerId)
                            dragRef.current = {
                              kind: 'resize',
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              startCamX: cam.x,
                              startCamY: cam.y,
                              spriteId: s.id,
                              origRect: { x: s.x, y: s.y, w: s.w, h: s.h }
                            }
                          }}
                          style={{ right: -4 * inv, bottom: -4 * inv, width: 8 * inv, height: 8 * inv }}
                          className="pointer-events-auto absolute border border-bg bg-accent cursor-nwse-resize"
                        />
                      )}
                    </div>
                  )
                })}

                {draftRect && (
                  <div
                    style={{ left: draftRect.x, top: draftRect.y, width: draftRect.w, height: draftRect.h, borderWidth: 1 / Math.max(0.5, cam.zoom) }}
                    className="pointer-events-none absolute border border-ok bg-ok/20"
                  />
                )}
              </div>
            </div>
          )}

          {/* Compact Selected-Slice Direct HUD Bar (bottom-left, replaces permanent side panels) */}
          {selectedSprite && !inspectorOpen && (
            <div
              data-canvas-ui
              className="absolute bottom-3 left-3 flex items-center gap-2 border border-line/60 tone-panel-90 px-2.5 py-1.5 font-ui text-[11px] shadow-xl"
            >
              <InlineEdit
                value={selectedSprite.name}
                onSave={(name) => updateSlice(selectedSprite.id, { name: name.trim() || selectedSprite.name })}
                className="font-display text-[12px] font-bold text-ink"
              />
              <span className="font-data text-[10px] text-dim">
                {selectedSprite.x},{selectedSprite.y} · {selectedSprite.w}×{selectedSprite.h}
              </span>
              <div className="flex items-center gap-0.5 border-l border-line/40 pl-2">
                {PIVOT_PRESETS.filter((p) => p.id === 'tl' || p.id === 'c' || p.id === 'feet').map((p) => {
                  const active = Math.abs(selectedSprite.pivot.x - p.pivot.x) < 0.01 && Math.abs(selectedSprite.pivot.y - p.pivot.y) < 0.01
                  return (
                    <button
                      key={p.id}
                      type="button"
                      title={`Pivot: ${p.label}`}
                      onClick={() => updateSlice(selectedSprite.id, { pivot: { ...p.pivot } })}
                      className={cn(
                        'border px-1.5 py-0.5 text-[9.5px] cursor-pointer',
                        active ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 text-dim hover:text-ink'
                      )}
                    >
                      {p.id === 'tl' ? 'TL' : p.id === 'c' ? 'Center' : 'Feet'}
                    </button>
                  )
                })}
              </div>
              <Button size="sm" variant="ghost" icon={<Copy className="h-3 w-3" />} title="Copy sprite ref" onClick={() => void copyText(formatSpriteRef(asset.id, selectedSprite.id), 'Copied sprite ref')} />
              <Button size="sm" variant="ghost" icon={<Sliders className="h-3 w-3 text-accent" />} title="Open Inspector slate" onClick={() => setInspectorOpen(true)} />
              <Button size="sm" variant="ghost" icon={<Trash2 className="h-3 w-3 text-alert" />} title="Delete slice" onClick={() => deleteSlice(selectedSprite.id)} />
            </div>
          )}

          {/* Optional Inspector Slate (closed by default; only when user asks for detailed rect/pivot/tags) */}
          <GraphCanvasSlate
            open={inspectorOpen}
            storageKey="spriteEditor.inspector.v2"
            title="Sprite Inspector"
            defaultCorner="bottom-right"
            defaultWidth={290}
            defaultHeight={380}
            onClose={() => setInspectorOpen(false)}
          >
            <div data-canvas-ui className="flex flex-col gap-2.5 p-3 font-ui text-[11px]">
              {!selectedSprite ? (
                <span className="py-6 text-center text-dim">Click any slice on the canvas to inspect it.</span>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <InlineEdit
                      value={selectedSprite.name}
                      onSave={(name) => updateSlice(selectedSprite.id, { name: name.trim() || selectedSprite.name })}
                      className="font-display text-[12.5px] font-bold text-ink"
                    />
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" icon={<Copy className="h-3 w-3" />} title="Copy sprite ref" onClick={() => void copyText(formatSpriteRef(asset.id, selectedSprite.id), 'Copied sprite ref')} />
                      <Button size="sm" variant="ghost" icon={<Trash2 className="h-3 w-3 text-alert" />} title="Delete slice" onClick={() => deleteSlice(selectedSprite.id)} />
                    </div>
                  </div>

                  <PivotPreview img={img} slice={selectedSprite} bleedInset={atlas.bleedInset} />

                  <VectorField
                    labels={['X', 'Y', 'W', 'H']}
                    linkable={false}
                    min={0}
                    max={4096}
                    step={1}
                    value={[selectedSprite.x, selectedSprite.y, selectedSprite.w, selectedSprite.h]}
                    onChange={([x, y, w, h]) => updateSlice(selectedSprite.id, { x, y, w: Math.max(1, w), h: Math.max(1, h) })}
                  />

                  <div className="flex items-center justify-between gap-2">
                    <VectorField
                      dense
                      labels={['PX', 'PY']}
                      linkable={false}
                      min={0}
                      max={1}
                      step={0.05}
                      value={[selectedSprite.pivot.x, selectedSprite.pivot.y]}
                      onChange={([x, y]) => updateSlice(selectedSprite.id, { pivot: { x, y } })}
                      className="flex-1"
                    />
                    <div className="grid shrink-0 grid-cols-3 gap-0.5">
                      {PIVOT_PRESETS.map((p) => {
                        const active = Math.abs(selectedSprite.pivot.x - p.pivot.x) < 0.01 && Math.abs(selectedSprite.pivot.y - p.pivot.y) < 0.01
                        return (
                          <button
                            key={p.id}
                            type="button"
                            title={p.label}
                            onClick={() => updateSlice(selectedSprite.id, { pivot: { ...p.pivot } })}
                            className={cn('h-3 w-3 border cursor-pointer', active ? 'border-accent bg-accent' : 'border-line/60 tone-well-60 hover:border-accent')}
                          />
                        )
                      })}
                    </div>
                  </div>

                  <InlineEdit
                    value={(selectedSprite.tags ?? []).join(', ')}
                    placeholder="Tags (comma-separated, e.g. ship, barrel)"
                    onSave={(raw) =>
                      updateSlice(selectedSprite.id, {
                        tags: raw
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean)
                      })
                    }
                    className="text-[11px] text-dim"
                  />
                </>
              )}
            </div>
          </GraphCanvasSlate>

          {/* Bottom-right Zoom & Decoded Texture Pool Readout */}
          {(() => {
            void poolTick
            const w = img?.naturalWidth ?? 0
            const h = img?.naturalHeight ?? 0
            const mb = (w * h * 4) / (1024 * 1024)
            const oversized = w > 2048 || h > 2048
            const poolMb = getAtlasTexturePoolBytes() / (1024 * 1024)
            const counts = getAtlasTexturePoolCounts()
            return (
              <div data-canvas-ui className="pointer-events-auto absolute bottom-3 right-3">
                <Popover
                  align="end"
                  side="top"
                  title="Texture Memory Pool"
                  className="w-64 p-2.5"
                  trigger={
                    <span
                      title={
                        oversized
                          ? 'Large sheet (>2048px): split unrelated characters, biomes, or interiors into separate atlases to keep VRAM low'
                          : 'Click to inspect or free cached sprite/tileset texture RAM'
                      }
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1 border tone-panel-85 px-2 py-0.5 font-data text-[10px] hover:border-accent',
                        oversized ? 'border-warn/60 text-warn' : 'border-line/50 text-dim'
                      )}
                    >
                      {img ? `${w}×${h} · ${mb < 1 ? `${Math.round(mb * 1024)}KB` : `${mb.toFixed(1)}MB`} · ` : ''}
                      {Math.round(cam.zoom * 100)}%
                    </span>
                  }
                >
                  <div className="flex flex-col gap-2 font-ui text-[11px]">
                    <div className="flex items-center justify-between text-dim">
                      <span>Pool RAM</span>
                      <span className="font-data text-ink">
                        {poolMb.toFixed(1)} / {budgetMb} MB
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-faint">
                      <span>Cached sheets</span>
                      <span className="font-data">
                        {counts.active} active · {counts.idle} idle
                      </span>
                    </div>
                    <ScrubNumber
                      label="Budget"
                      value={budgetMb}
                      min={32}
                      max={2048}
                      step={32}
                      unit="MB"
                      onChange={(atlasTextureBudgetMb) => {
                        void updateSettings({ atlasTextureBudgetMb }).catch(failed('Could not save texture pool budget'))
                      }}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={counts.idle === 0}
                      onClick={() => {
                        clearIdleAtlasTextures()
                        toast.info('Cleared Idle Textures', 'Freed unreferenced sprite/tileset sheets from RAM')
                      }}
                      className="justify-center"
                    >
                      Free Idle ({counts.idle})
                    </Button>
                  </div>
                </Popover>
              </div>
            )
          })()}
        </div>
      </GraphSlateStackProvider>
    </div>
  )
}
