import { isCharts } from '@shared/game/interfaces'
import { knowledgeSources } from '../knowledgeSources'

knowledgeSources.register(
  {
    id: 'charts',
    order: 30,
    describe: () => 'What the charts the reader is, holds, wears, or consults reveal: maps whole, or regions by their borders or ground.',
    gather: (reader, into) => {
      const pieces = [...(reader.body?.all(isCharts) ?? []), ...(reader.chartThing?.all(isCharts) ?? [])]
      for (const piece of pieces) {
        const reach = piece.charts(reader.world)
        const charted = new Set(reach.regions)
        for (const use of reader.uses) {
          const whole = reach.everyMap || reach.maps.includes(use.map)
          const regions = Object.values(use.cellRegions ?? {})
          if (whole) into.knowMap(use.map, true)
          else if (regions.some((region) => charted.has(region))) into.knowMap(use.map)
          for (const region of regions) if (whole || charted.has(region)) into.knowRegion(region, reach.ground)
        }
      }
    }
  },
  'builtin'
)
