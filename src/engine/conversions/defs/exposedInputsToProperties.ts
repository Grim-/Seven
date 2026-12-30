import '@shared/mapGen'
import { moveExposedInputs, tickedInputs } from '@shared/mapGen/exposedInputs'
import { holderBackup, mapGraphHolders } from '../mapGraphHolders'
import { registerConversion } from '../registry'

/** Every stored map graph that still ticks inputs. */
const holders = () => mapGraphHolders().filter((h) => moveExposedInputs(h.graph).moved.length > 0)

registerConversion({
  id: 'map-graph-exposed-inputs-to-properties',
  domain: 'map-graph-exposed-inputs',
  title: 'Exposed map graph inputs become properties',
  description:
    'A map graph used to show an input where it runs by a tick on the input. Each ticked input becomes an exposed property of the graph, named after the input and starting at its value, given by a Value node wired into it, so a Subgraph node and the recipe runner show it as before. Ticked outputs stay as they are.',
  inspect() {
    const found = holders()
    if (!found.length) return null
    return {
      affects: found.flatMap((h) => {
        const { moved, left } = moveExposedInputs(h.graph)
        return [...moved.map((m) => `${h.name}: ${m}`), ...left.map((m) => `${h.name}: ${m}: stays ticked`)]
      })
    }
  },
  collectBackup: () => holderBackup(holders()),
  apply() {
    const found = holders()
    let count = 0
    for (const h of found) {
      const { graph, moved, left } = moveExposedInputs(h.graph)
      const written = h.write(graph)
      if (!written || tickedInputs(written).length !== left.length) throw new Error(`Could not verify the moved inputs of ${h.name}.`)
      count += moved.length
    }
    return { summary: `Made ${count} ticked ${count === 1 ? 'input' : 'inputs'} into properties in ${found.length} ${found.length === 1 ? 'graph' : 'graphs'}.` }
  }
})
