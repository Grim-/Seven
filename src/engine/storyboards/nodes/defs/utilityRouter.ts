import { interpolateStoryVars } from '@shared/game/storyboards'
import { registerRunNode } from '../../registry'

registerRunNode('utility_router', {
  step(node, rt) {
    const d = node.data as Record<string, unknown>
    const vars = rt.flags()
    const count = Math.max(2, Math.min(4, Math.round(Number(d.branchCount ?? 3))))
    const keys = ['a', 'b', 'c', 'd'].slice(0, count)
    const recencyPenalty = Math.max(0, Number(d.recencyPenalty ?? 25))
    const lastKey = `__utility_last:${node.id}`
    const lastPicked = String(vars[lastKey] ?? '')

    const scored = keys.map((k) => {
      let score = Number(d[`base_${k}`] ?? 0)
      const flagName = String(d[`flag_${k}`] ?? '').trim()
      if (flagName) {
        const rawVal = vars[flagName]
        const expectedRaw = String(d[`expected_${k}`] ?? '').trim()
        const expected = expectedRaw ? interpolateStoryVars(expectedRaw, vars) : ''
        const matched = expected
          ? String(rawVal ?? '').toLowerCase() === expected.toLowerCase()
          : Boolean(rawVal) && String(rawVal) !== 'false' && String(rawVal) !== '0'
        if (matched) score += Number(d[`bonus_${k}`] ?? 50)
      }
      const port = `branch_${k}`
      if (lastPicked === port) score -= recencyPenalty
      return {
        key: k,
        port,
        label: String(d[`label_${k}`] || `Branch ${k.toUpperCase()}`),
        score: Math.max(0, score)
      }
    })

    if (scored.every((s) => s.score <= 0)) {
      return { port: 'fallback', status: 'fail' }
    }

    let chosen = scored[0]
    if (d.pickMode === 'softmax') {
      const total = scored.reduce((acc, s) => acc + Math.max(0.01, s.score), 0)
      let roll = Math.random() * total
      chosen = scored[scored.length - 1]
      for (const s of scored) {
        roll -= Math.max(0.01, s.score)
        if (roll <= 0) {
          chosen = s
          break
        }
      }
    } else {
      for (const s of scored) {
        if (s.score > chosen.score) chosen = s
      }
    }

    rt.setFlag(lastKey, chosen.port)
    const scoreVar = String(d.scoreVar ?? '').trim()
    if (scoreVar) rt.setFlag(scoreVar, chosen.label)

    return { port: chosen.port, status: 'pass' }
  }
})
