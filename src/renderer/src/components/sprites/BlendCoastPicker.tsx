import { useState } from 'react'
import { Waves } from 'lucide-react'
import type { AssetMeta } from '@shared/types'
import type { BlendCoast, TileBlend, TileGrid } from '@shared/spriteAtlas'
import { tileRect } from '@shared/spriteAtlas'
import { terrainPicture } from '@shared/tilesetBlend'
import { PictureLibrary, type LibraryChoice } from '../canvasEditor/PictureGrid'
import { SpriteSliceCanvas } from '../pictures/AssetMedia'
import { Button, Popover, Segmented } from '../ui'

type Side = 'coast' | 'against'

/**
 * A tileset's coast, set on its picture: the terrain that rings land painted where it meets the `against` terrains
 * (sand on water), each terrain drawn as its picture tile. One button names it and opens both picks.
 */
export function BlendCoastPicker({ asset, blend, grid, onChange }: { asset: AssetMeta; blend: TileBlend; grid: TileGrid | null; onChange: (coast: BlendCoast | null) => void }) {
  const [side, setSide] = useState<Side>('coast')
  const coast = blend.coast ?? null
  const nameOf = (i: number) => blend.terrains[i]?.name ?? String(i)
  const choices: LibraryChoice[] = blend.terrains.map((t, i) => {
    const tile = terrainPicture(blend, i)
    return {
      value: String(i),
      label: t.name,
      group: 'Terrains',
      picture:
        grid && tile !== null ? (
          <SpriteSliceCanvas asset={asset} slice={{ id: `terrain-${i}`, name: t.name, ...tileRect(grid, tile), pivot: { x: 0.5, y: 0.5 } }} className="h-10 w-10" />
        ) : null
    }
  })
  const label = coast ? `${nameOf(coast.terrain)} coast · ${coast.against.length} against` : 'No coast'
  return (
    <Popover
      title="Coast"
      trigger={
        <span
          title="Sand coast: the terrain that rings painted land where it meets water, and which terrains are water"
          className="inline-flex h-6 cursor-pointer items-center gap-1 border border-line/50 tone-well-60 px-2 font-data text-[10px] text-dim hover:border-accent hover:text-ink"
        >
          <Waves className="h-3 w-3" />
          {label}
        </span>
      }
      className="w-[440px] p-0"
    >
      <div className="flex items-center justify-between gap-2 p-1.5">
        <Segmented
          value={side}
          options={[
            { value: 'coast', label: 'Coast terrain', hint: 'What rings the land' },
            { value: 'against', label: 'Rings against', hint: 'Where land meets these, the coast goes in between' }
          ]}
          onChange={setSide}
        />
        {coast && (
          <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
            No coast
          </Button>
        )}
      </div>
      {side === 'coast' ? (
        <PictureLibrary
          choices={choices}
          value={coast ? String(coast.terrain) : null}
          onPick={(v) => {
            const terrain = Number(v)
            onChange({ terrain, against: (coast?.against ?? []).filter((t) => t !== terrain) })
          }}
        />
      ) : coast ? (
        <PictureLibrary
          choices={choices.filter((c) => c.value !== String(coast.terrain))}
          value={null}
          values={coast.against.map(String)}
          onPick={(v) => {
            const t = Number(v)
            onChange({ ...coast, against: coast.against.includes(t) ? coast.against.filter((a) => a !== t) : [...coast.against, t] })
          }}
        />
      ) : (
        <div className="px-2.5 py-3 font-ui text-[11px] text-faint">Pick the coast terrain first.</div>
      )}
    </Popover>
  )
}
