import { machineFacts } from '../machineFacts'

/**
 * What a benchmark was measured on, short enough to compare: the GPUs, the driver's CUDA version and the
 * machine's memory. Two runs with the same key were measured on the same hardware, so they can be compared;
 * a run with another key is stale rather than wrong.
 */
export async function machineKeyOf(): Promise<string | null> {
  const facts = await machineFacts()
  const gpus = (facts.gpus ?? []).map((g) => `${g.name}:${g.memoryBytes ?? '?'}`).join('|')
  const cuda = facts.cuda ? facts.cuda.join('.') : 'none'
  if (!gpus && cuda === 'none') return `cpu:${facts.cpu.model ?? 'unknown'}:${facts.ramTotal}`
  return `${gpus};cuda${cuda};ram${facts.ramTotal}`
}
