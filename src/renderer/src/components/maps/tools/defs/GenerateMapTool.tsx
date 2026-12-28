import { useEffect, useMemo, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { NO_TRANSFORM, transformMap, transformedSize, type MapTransform } from '@shared/graphTypes'
import { materialOfCode } from '@shared/extensions/mapGen/materials'
import type { MapGraph } from '@shared/mapGraphs'
import type { MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import { mapGraphResult } from '@shared/mapGen/nodes/result'
import { findMadeArea, noMadeArea } from '@shared/mapBake'
import { failed } from '../../../../lib/notify'
import { registerCanvasTool, type ToolKey, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { Button, ScrubNumber, Toggle } from '../../../ui'
import { PictureSection } from '../../../canvasEditor/PictureGrid'
import { useMapRecipes } from '../../mapNewSource'
import { useMapGenPerfSettings } from '../../generator/mapGenPerfSettings'
import { useMapGenRun } from '../../generator/useMapGenRun'
import { graphTileset } from '../../generator/graphTileset'
import { RecipeLibrary } from '../../generator/RecipeLibrary'
import { RecipeRunner } from '../../generator/RecipeRunner'
import { recipeUseOf } from '../../generator/recipeUse'
import { NO_SETTINGS, recipeGraphWith, type RecipeSettings } from '../../generator/recipeSettings'
import { GeneratePicture } from '../toolPictures'
import { MapTool, type MapToolContext } from '../MapTool'
import type { GeneratedMap } from '../MapStudioTool'
import { useToolSurface } from '../ToolSurface'
import { HeldStamp } from '../HeldStamp'

const SQUARE = { borderRadius: '0', clipPath: 'none' }
/** How many recipes the picker keeps as recently used. */
const RECENT = 6

interface GenerateOptions extends MapTransform {
  /** A finished map handed over by the generator. */
  made: GeneratedMap | null
  /** The recipe being run, by id. */
  recipe: string | null
  /** Each recipe's settings, by recipe id, kept while switching between them. */
  settings: Record<string, RecipeSettings>
  /** Recipes picked lately, newest first. */
  recent: string[]
  /** When stamping onto an existing map, skip liquid/water tiles and blend land seamlessly into the map underneath. */
  ignoreWater: boolean
}

type Props = ToolProps<MapToolContext, GenerateOptions>

/** The corner of a `width` × `height` area centred on a cell. */
const cornerAt = (col: number, row: number, width: number, height: number) => ({ column: col - Math.floor(width / 2), row: row - Math.floor(height / 2) })

/** The recipe picked, and the graph it runs as with its settings. */
function usePickedRecipe(opts: GenerateOptions): { recipe: MapRecipeDef; settings: RecipeSettings; graph: MapGraph } | null {
  const recipes = useMapRecipes()
  const recipe = recipes.find((r) => r.id === opts.recipe) ?? null
  const settings = (recipe && opts.settings[recipe.id]) ?? NO_SETTINGS
  const graph = useMemo(() => (recipe ? recipeGraphWith(recipe.graph, settings) : null), [recipe, settings])
  return recipe && graph ? { recipe, settings, graph } : null
}

/**
 * A recipe run live on the pointer. A recipe that makes a map shows its draft-size preview over its full-size
 * footprint (turned, mirrored and scaled); one that changes a map runs on the area under the pointer once it rests and
 * shows what it would become. A click runs it at full size there, into the stored map a batch of chunks at a time.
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
  const [cell, setCell] = useState<{ col: number; row: number } | null>(null)
  const into = ctx.generate.into()
  const pointed = useMemo(
    () => (changes && cell ? { map: ctx.map, into, ...cornerAt(cell.col, cell.row, graph.width, graph.height), width: graph.width, height: graph.height } : null),
    [changes, cell, ctx.map, into, graph.width, graph.height]
  )
  const area = useMemo(() => pointed && findMadeArea(pointed), [pointed])
  // A graph that changes a map has nothing to change off the land the map was generated with.
  const refused = useMemo(() => pointed && noMadeArea(pointed), [pointed])
  const preview = useMapGenRun(changes && !area ? null : graph, { ...(changes ? { given: area?.given } : { maxSide: perf.draftMaxSide }), subject: ctx.map.id })
  const result = useMemo(() => (preview.run ? mapGraphResult(graph, preview.run) : null), [graph, preview.run])
  // A graph with a node of its own Size makes a map that big, not the graph's size.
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
  const note = refused ? `${ctx.map.name} ${refused}` : busy || preview.running ? `${label}…` : issue ? `${label}: ${issue}` : `${label} ${footprint.width}×${footprint.height}`
  const corner = cell ? cornerAt(cell.col, cell.row, footprint.width, footprint.height) : null
  useEffect(() => {
    if (corner) surface.cursor.badge(note, corner.column * tileW, corner.row * tileH)
  }, [note, corner?.column, corner?.row, tileW, tileH])
  return surface.render(
    {
      move: (_e, { col, row }) => {
        const at = cornerAt(col, row, footprint.width, footprint.height)
        surface.cursor.box(at.column * tileW, at.row * tileH, footprint.width * tileW, footprint.height * tileH, SQUARE)
        if (cell?.col !== col || cell?.row !== row) setCell({ col, row })
      },
      leave: () => {
        surface.cursor.hide()
        surface.cursor.badge(undefined, 0, 0)
        setCell(null)
      },
      down: (_e, { col, row }) => {
        const at = cornerAt(col, row, footprint.width, footprint.height)
        if (changes && noMadeArea({ map: ctx.map, into, ...at, ...footprint })) return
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
    refused ? 'border-warn bg-warn/15' : 'border-accent bg-accent/15',
    undefined,
    shown && !refused && (
      <HeldStamp
        map={shown}
        tileW={tileW}
        tileH={tileH}
        {...(area && corner
          ? // Partly off the made land, only the part on it changes, drawn where it lies.
            {
              cells: { width: area.area.width, height: area.area.height },
              shift: {
                columns: area.column + area.area.width / 2 - corner.column - footprint.width / 2,
                rows: area.row + area.area.height / 2 - corner.row - footprint.height / 2
              }
            }
          : { cells: footprint })}
      />
    )
  )
}

/** Turn, mirror, scale, and water-blending for what is placed (not for recipes that change a map). */
function TransformControls({ title, opts, setOpts }: { title: string; opts: GenerateOptions; setOpts: (next: Partial<GenerateOptions>) => void }) {
  return (
    <PictureSection title={title}>
      <div className="grid grid-cols-2 gap-1">
        <ScrubNumber label="Scale" unit="×" value={opts.scale} min={0.25} max={4} step={0.25} defaultValue={1} onChange={(scale) => setOpts({ scale })} />
        <ScrubNumber label="Turn (Q / E)" unit="°" value={opts.turns * 90} min={0} max={270} step={90} defaultValue={0} onChange={(deg) => setOpts({ turns: Math.round(deg / 90) % 4 })} />
      </div>
      <div className="flex flex-wrap items-center gap-3 pt-0.5">
        <Toggle checked={opts.flip} onChange={(flip) => setOpts({ flip })} label="Mirror (F)" />
        <Toggle
          checked={opts.ignoreWater}
          onChange={(ignoreWater) => setOpts({ ignoreWater })}
          label="Ignore water (blend land)"
        />
      </div>
    </PictureSection>
  )
}

/** The tool's panel: the recipes as pictures, the picked one's runner, and turn / mirror / scale for what it places. */
function GeneratePanel({ ctx, opts, setOpts }: Props) {
  const recipes = useMapRecipes()
  const picked = usePickedRecipe(opts)
  const pick = (id: string) => setOpts({ recipe: id, made: null, recent: [id, ...opts.recent.filter((r) => r !== id)].slice(0, RECENT) })
  const made = opts.made
  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-line/35 pb-1.5">
        <span className="font-label text-[10px] caps-8 text-dim">Map Generator</span>
        <Button size="sm" variant="secondary" icon={<Sparkles className="h-3 w-3" />} onClick={() => ctx.generate.openGenerator(picked?.graph ?? made?.graph)}>
          Node Graph
        </Button>
      </div>
      <PictureSection title="Recipes">
        <RecipeLibrary recipes={recipes} value={opts.recipe} recent={opts.recent} onPick={pick} />
      </PictureSection>
      {picked && (
        <RecipeRunner
          recipe={picked.recipe}
          settings={picked.settings}
          onChange={(next) => setOpts({ settings: { ...opts.settings, [picked.recipe.id]: next } })}
          onEditGraph={() => ctx.generate.openGenerator(picked.graph)}
        />
      )}
      {picked && recipeUseOf(picked.graph) === 'make' && <TransformControls title="Placing" opts={opts} setOpts={setOpts} />}
      {made && recipeUseOf(made.graph) === 'make' && <TransformControls title={`${made.label} · ${made.graph.width}×${made.graph.height}`} opts={opts} setOpts={setOpts} />}
    </>
  )
}

/** What the tool draws on the canvas: the recipe being run, else the map the generator handed over. */
function GenerateCanvas({ ctx, opts }: Props) {
  const picked = usePickedRecipe(opts)
  if (picked) return <RecipeLayer ctx={ctx} label={picked.recipe.name} graph={picked.graph} transform={opts} ignoreWater={opts.ignoreWater} />
  const made = opts.made
  return made ? <RecipeLayer ctx={ctx} label={made.label} graph={made.graph} transform={opts} ignoreWater={opts.ignoreWater} tileset={made.tileset} /> : null
}

/**
 * Runs map recipes on the map: pick one from the pictures, set its settings, and click where it goes, as many times as
 * you like. A recipe that makes a map stamps it (Empty tiles keep what is under them); one that changes a map changes
 * the area under the pointer, only where it changes tiles. It also places what the generator hands over.
 */
export class GenerateMapTool extends MapTool<GenerateOptions> {
  readonly id = 'generate'
  readonly label = 'Generate'
  readonly icon = 'Sparkles'
  readonly group = 'place'
  readonly picture = <GeneratePicture />
  readonly mode = 'armed' as const
  readonly holds: keyof GenerateOptions = 'recipe'
  readonly shortcut = 'G'
  readonly description =
    'Run a map recipe: pick it from the pictures, set it up, and click where it goes; it shows there with what goes with the cells it replaces until you Apply (Enter) or Drop (Escape). Its preview follows the pointer. Q / E turn it, F mirrors it. A recipe that changes a map changes the area under the pointer, only where it changes tiles. Edit graph opens it in the generator. Right-click lets go.'
  readonly order = 55
  readonly keys: readonly ToolKey<GenerateOptions, MapToolContext>[] = [
    { id: 'applyPlaced', key: 'Enter', label: 'Apply what was placed', whileActive: true, run: ({ ctx }) => ctx.generate.applyProposed() },
    { id: 'turnLeft', key: 'Q', label: 'Turn left', whileActive: true, opts: (o) => ({ turns: (o.turns + 3) % 4 }) },
    { id: 'turnRight', key: 'E', label: 'Turn right', whileActive: true, opts: (o) => ({ turns: (o.turns + 1) % 4 }) },
    { id: 'mirror', key: 'F', label: 'Mirror', whileActive: true, opts: (o) => ({ flip: !o.flip }) }
  ]

  defaultOptions(): GenerateOptions {
    return { made: null, recipe: null, settings: {}, recent: [], ignoreWater: true, ...NO_TRANSFORM }
  }

  takeGenerated(made: GeneratedMap): Partial<GenerateOptions> {
    return { made, recipe: null }
  }

  letGo({ opts }: Props): Partial<GenerateOptions> | null {
    if (opts.recipe) return { recipe: null }
    return opts.made ? { made: null } : null
  }

  canvas(props: Props) {
    return <GenerateCanvas {...props} />
  }

  status({ opts }: Props): string {
    if (opts.recipe) return 'Click to run the recipe there · Q / E turn · F mirrors · right-click lets go'
    const made = opts.made
    if (!made) return 'Pick a recipe'
    return recipeUseOf(made.graph) === 'change' ? `Click to change the area under the pointer with ${made.label} · right-click lets go` : `Click to stamp ${made.label} · Q / E turn · F mirrors · right-click lets go`
  }

  options(props: Props) {
    return <GeneratePanel {...props} />
  }
}

registerCanvasTool(new GenerateMapTool())
