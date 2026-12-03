/** llama-bench's --progress lines carry "benchmark <i>/<n>" as each test starts. */
const STEP = /benchmark (\d+)\/(\d+)/

/** Tests finished out of the total, from the latest progress line; null until llama-bench has said. */
export function benchProgress(log: string[]): { done: number; total: number } | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const m = STEP.exec(log[i])
    if (m) return { done: Number(m[1]) - 1, total: Number(m[2]) }
  }
  return null
}
