import { readMapRef } from '@shared/mapGen/mapRef'
import { applyMapGraph, runMapGraph } from '../../../mapGraphs/run'
import { noteFailure } from '../../../util/report'
import { registerRunNode } from '../../registry'
import { resumeRun, updateRun } from '../../runner'

/** Runs the map graph off the run (it is async), then carries the run on out of Done or Failed. */
registerRunNode('run_map_graph', {
  step(node, rt) {
    const d = node.data as Record<string, unknown>
    const graphId = String(d.graph ?? '').trim()
    const target = readMapRef(String(d.target ?? ''))
    if (!graphId) return { port: 'failed' }
    const ref = { id: rt.run.id, saveId: rt.run.saveId }
    const standalone = rt.isStandalone
    void (async () => {
      let port = 'failed'
      let line = ''
      try {
        const run = await runMapGraph(graphId)
        if (!run.out) line = `**Map Graph:** ${run.graph.name} gave no Map${run.issues[0] ? ` (${run.issues[0]})` : ''}`
        else if (!target || standalone) {
          port = 'next'
          line = `**Map Graph:** ran ${run.graph.name}`
        } else {
          line = `**Map Changed:** ${applyMapGraph(target, run)} (${run.graph.name})`
          port = 'next'
        }
      } catch (err) {
        noteFailure(err, 'storyboard', 'Could not run a map graph')
        line = `**Map Graph failed:** ${err instanceof Error ? err.message : String(err)}`
      }
      try {
        updateRun(ref, (r) => r.recordBeat(line))
        resumeRun(ref, { port })
      } catch (err) {
        noteFailure(err, 'storyboard', 'Could not carry on after a map graph')
      }
    })()
    return { wait: true }
  }
})
