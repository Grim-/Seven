import { count, type GgufView } from '../view'

export function resolveMtpLayers(v: GgufView): number | null {
  const candidates = [
    v.arch.nextn_predict_layers,
    v.arch.mtp_layers,
    v.arch.num_nextn_predict_layers,
    (v.arch.mtp && typeof v.arch.mtp === 'object' ? (v.arch.mtp as Record<string, unknown>).num_layers : undefined),
    v.general.nextn_predict_layers,
    v.general.mtp_layers
  ]
  for (const raw of candidates) {
    const layers = count(raw)
    if (layers && layers > 0) return layers
  }
  const mtpTensors = v.tensorNames.filter((name) => /(^|[._])mtp([._]|$)|nextn_predict/i.test(name))
  if (mtpTensors.length > 0) {
    const layerNums = new Set<string>()
    for (const t of mtpTensors) {
      const m = /(?:mtp|blk)\.(\d+)/i.exec(t)
      if (m) layerNums.add(m[1])
    }
    return Math.max(1, layerNums.size)
  }
  return null
}
