import { registerRunNode } from '../../registry'

registerRunNode('vfx_cue', {
  effect(node, rt) {
    const d = node.data as Record<string, unknown>
    const prefabId = String(d.prefabId ?? '').trim()
    if (!prefabId) return
    rt.cue('vfx', {
      prefabId,
      intensity: Number(d.intensity ?? 1),
      target: String(d.target ?? 'center'),
      durationMs: Math.max(0, Number(d.durationMs ?? 0))
    })
  }
})
