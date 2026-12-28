import { Map as MapIcon, Wand2 } from 'lucide-react'
import type { MapGraph } from '@shared/mapGraphs'
import { cn } from '../../../lib/cn'
import { MAP_GRAPH_KINDS, recipeUseOf, type RecipeUse } from './recipeUse'

/** Inline or corner badge distinguishing a Map Generator (builds a new map) from a Map Mutator (modifies an existing map). */
export function MapGraphKindBadge({
  use,
  short = false,
  className
}: {
  use: RecipeUse
  short?: boolean
  className?: string
}) {
  const meta = MAP_GRAPH_KINDS[use]
  const Icon = use === 'change' ? Wand2 : MapIcon
  return (
    <span
      title={meta.purpose}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-label text-[9px] font-bold caps-8',
        meta.badge,
        className
      )}
    >
      <Icon className="h-2.5 w-2.5 shrink-0" />
      <span>{short ? meta.short : meta.label}</span>
    </span>
  )
}

/** The corner mark on a map graph card saying whether it is a Map Generator or a Map Mutator. */
export function RecipeUseMark({ graph }: { graph: MapGraph }) {
  return <MapGraphKindBadge use={recipeUseOf(graph)} short className="absolute bottom-1 right-1 tone-panel-90" />
}
