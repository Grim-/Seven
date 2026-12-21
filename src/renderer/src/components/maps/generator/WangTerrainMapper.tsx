import { useRef } from 'react'
import { AlertTriangle, FileUp, Grid, RotateCcw } from 'lucide-react'
import { parseWangTileset } from 'agent_map_gen'
import { mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import { parseSpriteRef } from '@shared/spriteAtlas'
import { cn } from '../../../lib/cn'
import { useExtensions } from '../../../lib/useExtensions'
import { useAsset } from '../../../store/data'
import { pickPicture } from '../../data/PicturePicker'
import { Button, Popover } from '../../ui'
import type { MapGenInspectorProps } from './inspectors/registry'
import { TerrainTile, useMaterialTiles } from './materials/MaterialTilesContext'

const prettyTerrain = (name: string) => name.replace(/_/g, ' ')

function TerrainSwatchPicker({ value, onPick }: { value: string | null; onPick: (next: string) => void }) {
  const { terrains } = useMaterialTiles()
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[340px] p-2.5"
      title="Pick Wang terrain"
      trigger={
        <span className="inline-flex h-7 w-full cursor-pointer items-center gap-1.5 border border-line/55 tone-well-70 px-1 hover:border-accent">
          <span className="h-5 w-5 shrink-0 overflow-hidden border border-line/50">
            <TerrainTile terrain={value} size={20} />
          </span>
          <span className={cn('min-w-0 flex-1 truncate font-ui text-[10.5px] font-semibold', value ? 'text-ink' : 'text-warn')}>
            {value ? prettyTerrain(value) : 'Unmatched'}
          </span>
        </span>
      }
    >
      {(close) => (
        <div className="grid max-h-64 grid-cols-[repeat(4,72px)] gap-1.5 overflow-y-auto pr-0.5 font-ui">
          {terrains.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                onPick(c)
                close()
              }}
              className={cn(
                'flex w-[72px] cursor-pointer flex-col items-center gap-1 border p-1 transition-colors',
                c === value ? 'border-accent bg-accent/18 text-ink' : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
              )}
            >
              <span className="h-[34px] w-[34px] overflow-hidden">
                <TerrainTile terrain={c} size={34} />
              </span>
              <span className="w-full truncate text-center text-[9px] font-semibold">{prettyTerrain(c)}</span>
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}

/**
 * Material → Wang terrain mapping. Every material starts on its name auto-match; unmatched ones are
 * flagged for assignment. Also loads a custom Tiled `.tsx` Wang set.
 */
export function WangTerrainMapper({ params, onPatch }: MapGenInspectorProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const materials = useExtensions(mapGenMaterialRegistry)
  const { customWang, setCustomWang, terrainOf } = useMaterialTiles()
  const chosen = (params.terrains as Record<string, string> | undefined) ?? {}
  const tilesetAssetId = (params.tilesetAssetId as string | undefined) || ''
  const targetTilesetAsset = useAsset(tilesetAssetId)
  const unmatched = materials.filter((m) => !terrainOf[m.code]).length

  const handleTsxFile = async (file: File | undefined) => {
    if (!file) return
    const parsed = parseWangTileset(await file.text())
    if (parsed) setCustomWang(parsed)
  }

  const handlePickTargetTileset = async () => {
    const picked = await pickPicture(tilesetAssetId || null, { what: 'target tileset for this map generator' })
    if (!picked) return
    const { assetId } = parseSpriteRef(picked.id)
    onPatch({ tilesetAssetId: assetId || '' })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border border-line/45 tone-well-50 px-2 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <Grid className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="truncate font-ui text-[11px] font-semibold text-ink">
            {targetTilesetAsset ? targetTilesetAsset.name : 'Default Tileset (Global)'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="secondary" onClick={() => void handlePickTargetTileset()}>
            {targetTilesetAsset ? 'Change' : 'Tileset…'}
          </Button>
          {tilesetAssetId && (
            <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3 w-3" />} title="Use global default tileset" onClick={() => onPatch({ tilesetAssetId: '' })} />
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn('inline-flex items-center gap-1 text-[11px]', unmatched ? 'text-warn' : 'text-dim')}>
          {unmatched > 0 && <AlertTriangle className="h-3 w-3" />}
          {unmatched > 0 ? `${unmatched} material${unmatched === 1 ? '' : 's'} without a terrain` : 'Every material has a terrain'}
        </span>
        <div className="flex items-center gap-1">
          <input
            ref={fileRef}
            type="file"
            accept=".tsx,.xml"
            className="hidden"
            onChange={(e) => {
              void handleTsxFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <Button size="sm" variant="ghost" icon={<FileUp className="h-3 w-3" />} onClick={() => fileRef.current?.click()} title="Load a custom Tiled .tsx Wangset XML">
            {customWang ? 'Custom .tsx' : 'Load .tsx'}
          </Button>
          {customWang && (
            <Button size="sm" variant="ghost" onClick={() => setCustomWang(null)}>
              Built-in
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3 w-3" />} onClick={() => onPatch({ terrains: {} })} title="Back to name auto-match">
            Auto
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-1.5">
        {materials.map((m) => (
          <div
            key={m.id}
            title={m.description}
            className={cn('flex flex-col gap-0.5 border p-1', terrainOf[m.code] ? 'border-line/40 tone-well-40' : 'border-warn/60 tone-well-40')}
          >
            <span className="flex items-center justify-between gap-1">
              <span className="truncate font-label text-[9px] font-bold caps-5 text-dim">{m.label}</span>
              {chosen[m.id] && (
                <button
                  type="button"
                  title="Back to auto-match"
                  onClick={() => {
                    const next = { ...chosen }
                    delete next[m.id]
                    onPatch({ terrains: next })
                  }}
                  className="cursor-pointer text-faint hover:text-accent"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              )}
            </span>
            <TerrainSwatchPicker value={terrainOf[m.code] ?? null} onPick={(next) => onPatch({ terrains: { ...chosen, [m.id]: next } })} />
          </div>
        ))}
      </div>
    </div>
  )
}
