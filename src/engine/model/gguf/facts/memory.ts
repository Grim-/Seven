import { count, type GgufView } from '../view'

/**
 * Whether the model carries a recurrent state (Mamba, RWKV and the hybrids built on them). Read from the
 * architecture's own `ssm` block rather than its name, so a new architecture needs no change here.
 */
export function resolveRecurrent(v: GgufView): boolean | null {
  if (!v.architecture) return null
  const ssm = v.arch.ssm
  if (!ssm || typeof ssm !== 'object') return false
  return Object.values(ssm as Record<string, unknown>).some((x) => count(x) !== null)
}
