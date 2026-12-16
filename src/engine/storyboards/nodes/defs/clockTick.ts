import { registerRunNode } from '../../registry'

registerRunNode('clock_tick', {
  step(node, rt) {
    const d = node.data as Record<string, unknown>
    const rawName = String(d.clockName ?? 'alert').trim() || 'alert'
    const segments = Math.max(2, Math.min(12, Math.round(Number(d.segments ?? 6))))
    const delta = Math.round(Number(d.delta ?? 1))
    const resetOnFill = Boolean(d.resetOnFill)
    const recordChronicle = d.recordChronicle !== false

    const key = `clock:${rawName}`
    const current = Math.max(0, Number(rt.flags()[key] ?? 0) || 0)
    const nextVal = Math.max(0, Math.min(segments, current + delta))

    if (nextVal >= segments) {
      rt.setFlag(key, resetOnFill ? 0 : segments)
      if (recordChronicle) {
        rt.recordBeat(`**Clock Filled:** ${rawName} (${segments}/${segments})`)
      }
      return { port: 'filled', status: 'pass' }
    }

    if (nextVal <= 0 && delta < 0) {
      rt.setFlag(key, 0)
      if (recordChronicle) {
        rt.recordBeat(`**Clock Cleared:** ${rawName} (0/${segments})`)
      }
      return { port: 'emptied', status: 'pass' }
    }

    rt.setFlag(key, nextVal)
    if (recordChronicle) {
      const sign = delta >= 0 ? `+${delta}` : String(delta)
      rt.recordBeat(`**Clock ${rawName}:** ${nextVal}/${segments} (${sign})`)
    }
    return { port: 'ticked', status: 'pass' }
  }
})
