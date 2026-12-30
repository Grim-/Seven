import { useEffect, useMemo, useRef, useState } from 'react'
import { NO_TRANSFORM, transformMap, transformedSize, type MapTransform } from '@shared/graphTypes'
import { materialOfCode } from '@shared/extensions/mapGen/materials'
import { chunkBoundsPx, stampChunkPlan, type StampChunkPlan } from '@shared/mapLayers/chunkGridEdit'
import type { MapGraph } from '@shared/mapGraphs'
import { mapGraphResult } from '@shared/mapGen/nodes/result'
import { findLandUnder, noLandUnder } from '@shared/mapBake'
import { failed } from '../../../../lib/notify'
import { registerCanvasTool, type ToolKey, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { useMapGenPerfSettings } from '../../generator/mapGenPerfSettings'
import { useMapGenRun } from '../../generator/useMapGenRun'
import { graphTileset } from '../../generator/graphTileset'
import { recipeUseOf } from '../../generator/recipeUse'
import { GeneratePicture } from '../toolPictures'
import { MapTool, type MapToolContext } from '../MapTool'
import type { GeneratedMap } from '../MapStudioTool'
import { useToolSurface } from '../ToolSurface'
import { HeldStamp } from '../HeldStamp'

const SQUARE = { borderRadius: '0', clipPath: 'none' }

export interface GenerateOptions extends MapTransform {
  /** A finished or live-configured map handed over by the Generate slate or Node Graph. */
  made: GeneratedMap | null
  /** When stamping onto an existing map, skip liquid/water tiles and blend land into the map underneath. */
  ignoreWater: boolean
}

type Props = ToolProps<MapToolContext, GenerateOptions>

/** The corner of a `width` × `height` area centred on a cell. */
const cornerAt = (col: number, row: number, width: number, height: number) => ({
  column: col - Math.floor(width / 2),
  row: row - Math.floor(height / 2)
})

const planKey = (plan: StampChunkPlan | null): string =>
  plan ? `${plan.contiguous ? '1' : '0'}|${plan.addedChunks.join(',')}` : ''

/**
 * A recipe run live on the pointer with zero per-pixel React re-renders: cursor box & badge update
 * directly on the DOM; React state only updates when the set of newly added map sections changes.
 */
function RecipeLayer({
  ctx,
  label,
  graph,
  transform,
  ignoreWater,
  tileset
}: {
  ctx: MapToolContext
  label: string
  graph: MapGraph
  transform: MapTransform
  ignoreWater: boolean
  tileset?: GeneratedMap['tileset']
}) {
  const surface = useToolSurface(ctx)
  const perf = useMapGenPerfSettings()
  const changes = recipeUseOf(graph) === 'change'
  const [changeCell, setChangeCell] = useState<{ col: number; row: number } | null>(null)
  const [sectionPlan, setSectionPlan] = useState<StampChunkPlan | null>(null)
  const lastPlanKeyRef = useRef('')
  const into = ctx.generate.into()

  const pointed = useMemo(
    () => (changes && changeCell ? { map: ctx.map, into, ...cornerAt(changeCell.col, changeCell.row, graph.width, graph.height), width: graph.width, height: graph.height } : null),
    [changes, changeCell, ctx.map, into, graph.width, graph.height]
  )
  const area = useMemo(() => pointed && findLandUnder(pointed, { atlas: ctx.atlasOf, holdsTile: ctx.holdsTile }), [pointed])
  const refused = useMemo(() => pointed && noLandUnder(pointed), [pointed])
  const preview = useMapGenRun(changes && !area ? null : graph, { ...(changes ? { given: area?.given } : { maxSide: perf.draftMaxSide }), subject: ctx.map.id })
  const result = useMemo(() => (preview.run ? mapGraphResult(graph, preview.run) : null), [graph, preview.run])
  const made = result?.own?.full ?? result?.own ?? graph
  const footprint = changes ? { width: graph.width, height: graph.height } : transformedSize(made.width, made.height, transform)
  const issue = useMemo(() => (preview.run ? [...preview.run.nodes.values()].flatMap((r) => r.issues)[0] : undefined), [preview.run])
  const shown = useMemo(() => {
    if (!result) return null
    const base = changes ? result.map : transformMap(result.map, transform)
    if (changes || !ignoreWater) return base
    const tiles = base.tiles.slice()
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] > 0 && materialOfCode(tiles[i])?.tags.includes('liquid')) tiles[i] = 0
    }
    return { ...base, tiles }
  }, [result, changes, transform, ignoreWater])
  const [busy, setBusy] = useState(false)
  const tileW = ctx.map.tile.w
  const tileH = ctx.map.tile.h
  const inv = 1 / ctx.zoom
  const borderPx = Math.max(2, Math.round(2 * inv))
  const disconnected = Boolean(sectionPlan && !sectionPlan.contiguous)
  const addedCount = sectionPlan?.addedChunks.length ?? 0

  const badgeText = (plan: StampChunkPlan | null): string => {
    if (refused) return `${ctx.map.name} ${refused}`
    if (plan && !plan.contiguous) return 'Must touch an existing section'
    if (busy || preview.running) return `${label}…`
    if (issue) return `${label}: ${issue}`
    const added = plan?.addedChunks.length ?? 0
    const extra = added > 0 && plan ? ` · +${added} new section${added === 1 ? '' : 's'}` : ''
    return `${label} ${footprint.width}×${footprint.height}${extra}`
  }

  return surface.render(
    {
      move: (_e, { col, row }) => {
        const at = cornerAt(col, row, footprint.width, footprint.height)
        surface.cursor.box(at.column * tileW, at.row * tileH, footprint.width * tileW, footprint.height * tileH, {
          ...SQUARE,
          borderWidth: `${borderPx}px`
        })
        if (changes) {
          if (changeCell?.col !== col || changeCell?.row !== row) setChangeCell({ col, row })
          surface.cursor.badge(badgeText(null), at.column * tileW, at.row * tileH)
          return
        }
        const nextPlan = stampChunkPlan(ctx.generate.activeChunks(), {
          column: at.column,
          row: at.row,
          columns: footprint.width,
          rows: footprint.height
        })
        const nextKey = planKey(nextPlan)
        if (nextKey !== lastPlanKeyRef.current) {
          lastPlanKeyRef.current = nextKey
          setSectionPlan(nextPlan)
        }
        surface.cursor.badge(badgeText(nextPlan), at.column * tileW, at.row * tileH)
      },
      leave: () => {
        surface.cursor.hide()
        surface.cursor.badge(undefined, 0, 0)
        if (changes) setChangeCell(null)
        if (lastPlanKeyRef.current) {
          lastPlanKeyRef.current = ''
          setSectionPlan(null)
        }
      },
      down: (_e, { col, row }) => {
        const at = cornerAt(col, row, footprint.width, footprint.height)
        if (changes && noLandUnder({ map: ctx.map, into, ...at, ...footprint })) return
        if (!changes) {
          const check = stampChunkPlan(ctx.generate.activeChunks(), {
            column: at.column,
            row: at.row,
            columns: footprint.width,
            rows: footprint.height
          })
          if (!check.contiguous) return
        }
        setBusy(true)
        const work = (tileset ? Promise.resolve(tileset) : graphTileset(ctx.generate.current(), graph)).then((drawWith) =>
          ctx.generate.apply({
            graph,
            at,
            ...(changes ? {} : { transform, ...(ignoreWater ? { ignoreWater: true } : {}) }),
            label: changes ? `Change with ${label}` : `Place ${label}`,
            ...(drawWith ? { tileset: drawWith } : {})
          })
        )
        work.catch(failed(changes ? `Could not change the map with ${label}` : `Could not place ${label}`)).finally(() => setBusy(false))
      }
    },
    refused || disconnected ? 'border-alert bg-alert/18' : addedCount > 0 ? 'border-tint-cyan bg-tint-cyan/14' : 'border-accent bg-accent/18',
    sectionPlan && sectionPlan.addedChunks.length > 0 ? (
      <>
        {sectionPlan.addedChunks.map((key) => {
          const b = chunkBoundsPx(key, { w: tileW, h: tileH })
          if (!b) return null
          return (
            <div
              key={key}
              style={{ left: b.x, top: b.y, width: b.w, height: b.h, borderWidth: `${borderPx}px` }}
              className={`pointer-events-none absolute flex items-center justify-center border-dashed ${
                disconnected ? 'border-alert bg-alert/14 text-alert' : 'border-tint-cyan bg-tint-cyan/14 text-tint-cyan'
              }`}
            >
              <span
                style={{ transform: `scale(${inv})`, transformOrigin: 'center center' }}
                className="border border-current tone-panel-90 px-2 py-0.5 font-label text-[9.5px] font-semibold caps-12"
              >
                {disconnected ? `Disconnected (${key})` : `+ New section (${key})`}
              </span>
            </div>
          )
        })}
      </>
    ) : undefined,
    shown && !refused && (
      <HeldStamp
        map={shown}
        tileW={tileW}
        tileH={tileH}
        {...(area && changeCell
          ? {
              cells: { width: area.area.width, height: area.area.height },
              shift: {
                columns: area.column + area.area.width / 2 - cornerAt(changeCell.col, changeCell.row, footprint.width, footprint.height).column - footprint.width / 2,
                rows: area.row + area.area.height / 2 - cornerAt(changeCell.col, changeCell.row, footprint.width, footprint.height).row - footprint.height / 2
              }
            }
          : { cells: footprint })}
      />
    )
  )
}

function GenerateCanvas({ ctx, opts }: Props) {
  const made = opts.made
  const openedRef = useRef(false)
  useEffect(() => {
    if (!made && !openedRef.current) {
      openedRef.current = true
      ctx.generate.openGenerateSlate()
    }
    if (made) openedRef.current = false
  }, [made])
  return made ? <RecipeLayer ctx={ctx} label={made.label} graph={made.graph} transform={opts} ignoreWater={opts.ignoreWater} tileset={made.tileset} /> : null
}

export class GenerateMapTool extends MapTool<GenerateOptions> {
  readonly id = 'generate'
  readonly label = 'Generate'
  readonly icon = 'Sparkles'
  readonly group = 'place'
  readonly picture = <GeneratePicture />
  readonly mode = 'armed' as const
  readonly holds: keyof GenerateOptions = 'made'
  readonly showsChunkGrid = true
  readonly shortcut = 'G'
  readonly description =
    'Open the Generate slate to make a map from a recipe or stamp one onto the canvas. While stamping: click to place, Q / E turn, F mirrors, right-click lets go.'
  readonly order = 55
  readonly keys: readonly ToolKey<GenerateOptions, MapToolContext>[] = [
    { id: 'turnLeft', key: 'Q', label: 'Turn left', whileActive: true, opts: (o) => ({ turns: (o.turns + 3) % 4 }) },
    { id: 'turnRight', key: 'E', label: 'Turn right', whileActive: true, opts: (o) => ({ turns: (o.turns + 1) % 4 }) },
    { id: 'mirror', key: 'F', label: 'Mirror', whileActive: true, opts: (o) => ({ flip: !o.flip }) }
  ]

  defaultOptions(): GenerateOptions {
    return { made: null, ignoreWater: false, ...NO_TRANSFORM }
  }

  takeGenerated(made: GeneratedMap): Partial<GenerateOptions> {
    return { made }
  }

  stampPlacement(opts: GenerateOptions) {
    return opts.made ? { made: opts.made, scale: opts.scale, turns: opts.turns, flip: opts.flip, ignoreWater: opts.ignoreWater } : null
  }

  letGo({ opts }: Props): Partial<GenerateOptions> | null {
    return opts.made ? { made: null } : null
  }

  canvas(props: Props) {
    return <GenerateCanvas {...props} />
  }

  status({ opts }: Props): string {
    const made = opts.made
    if (!made) return 'Pick a recipe in the Generate slate'
    return recipeUseOf(made.graph) === 'change'
      ? `Click to change the area under the pointer with ${made.label} · right-click lets go`
      : `Click to stamp ${made.label} · Q / E turn · F mirrors · right-click lets go`
  }
}

registerCanvasTool(new GenerateMapTool())
