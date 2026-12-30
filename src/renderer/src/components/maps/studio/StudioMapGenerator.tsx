import { useEffect, useState } from 'react'
import type { MapGraph } from '@shared/mapGraphs'
import type { Tileset } from '@shared/maps'
import { failed } from '../../../lib/notify'
import { StudioWork } from '../../work/StudioWork'
import '../generator/materials'
import { MapGeneratorOverlay } from '../generator/MapGeneratorOverlay'
import { generatedFor } from '../generator/graphTileset'
import type { GeneratedGraph } from '../MapGeneratorSlateBody'
import { handToTool, type AnyMapTool } from '../tools/MapTool'
import { useHeldGiven } from '../useHeldGiven'
import type { AnyStudioMap } from './useStudioMap'

/**
 * A map studio's generator, over the whole studio while it is open: Apply and Apply and clear run the graph into the map
 * layer worked on, Stamp hands it to the tool that places maps.
 */
export function StudioMapGenerator({ studio, tools, tileset, onCleared }: {
  studio: Pick<AnyStudioMap, 'map' | 'generator' | 'closeGenerator' | 'leaveGenerator' | 'generatorWork' | 'applyStored' | 'mapLayer' | 'givenSource' | 'makeSize' | 'setMakeSize'>
  tools: { tools: readonly AnyMapTool[]; selectTool(id: string, opts?: object): void }
  tileset?: Tileset | null
  /** Everything else on the map layer went. */
  onCleared?: () => void
}) {
  const { map, generator, mapLayer, givenSource, makeSize, setMakeSize, closeGenerator } = studio
  const given = useHeldGiven(givenSource)
  const [lastSavedGraph, setLastSavedGraph] = useState<MapGraph | null>(null)
  useEffect(() => {
    setLastSavedGraph(null)
  }, [map.id])
  if (!generator) return null
  const graph = generator.graph ?? lastSavedGraph ?? map.generator

  const apply = (clear: boolean) => async (config: GeneratedGraph) => {
    try {
      const made = await generatedFor(map, config)
      const label = `${clear ? 'Apply and clear' : 'Apply'} ${made.label}`
      await studio.applyStored({ graph: made.graph, ...(mapLayer ? { into: mapLayer.id } : {}), clear, label, ...(made.tileset ? { tileset: made.tileset } : {}) })
      setLastSavedGraph(null)
      if (clear) onCleared?.()
      closeGenerator()
    } catch (err) {
      failed('Could not apply the generated map')(err)
    }
  }
  const stamp = async (config: GeneratedGraph) => {
    try {
      const made = await generatedFor(map, config)
      if (!handToTool(tools, (tool) => tool.takeGenerated(made))) throw new Error('No tool places generated maps.')
      // The size stays as it is while stamps grow the map.
      if (makeSize) setMakeSize(makeSize)
      closeGenerator()
    } catch (err) {
      failed('Could not stamp the generated map')(err)
    }
  }

  return (
    <MapGeneratorOverlay
      work={<StudioWork subjects={[map.id]} />}
      subject={map.id}
      activeTileset={tileset}
      initialGraph={graph}
      initialRecipeId={graph?.id}
      applyLabel="Apply"
      onGenerate={apply(false)}
      onGenerateClear={apply(true)}
      onStamp={stamp}
      onRecipeSaved={setLastSavedGraph}
      given={given}
      {...(makeSize ? { mapSize: makeSize, onMapSize: setMakeSize } : {})}
      onArmStamp={(armed) => {
        handToTool(tools, (tool) => tool.armStamp(armed))
        studio.leaveGenerator()
      }}
      workKey={studio.generatorWork}
      onClose={closeGenerator}
    />
  )
}
