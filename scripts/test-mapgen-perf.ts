/**
 * Tests for BoundedGraphCache, draftDimensions, and MapRootNode draft scaling:
 * `npx tsx --tsconfig tsconfig.node.json scripts/test-mapgen-perf.ts`.
 */
import { blankMap, gridOf, numberValue, type GraphNodeRun } from '@shared/graphTypes'
import { BoundedGraphCache, draftDimensions, estimateGraphBytes, estimateRunBytes } from '@shared/mapGen/boundedCache'

let failed = 0
const out = (line: string) => process.stdout.write(`${line}\n`)
const check = (name: string, ok: boolean, got?: unknown) => {
  if (!ok) failed++
  out(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  (got ${JSON.stringify(got)})`}`)
}

// 1. Draft dimensions
{
  const small = draftDimensions(64, 64, 128)
  check('64×64 under 128 is unchanged', !small.scaled && small.width === 64 && small.height === 64, small)
  const sq = draftDimensions(500, 500, 128)
  check('500×500 scales to 128×128', sq.scaled && sq.width === 128 && sq.height === 128, sq)
  const wide = draftDimensions(500, 250, 128)
  check('500×250 preserves aspect ratio → 128×64', wide.scaled && wide.width === 128 && wide.height === 64, wide)
}

// 2. Byte estimation & LRU eviction
{
  const makeRun = (side: number): GraphNodeRun => {
    const arr = new Float32Array(side * side) // side*side*4 bytes
    return { hash: String(side), outputs: { out: numberValue('float', [gridOf(side, side, arr)]) }, issues: [], ms: 1 }
  }
  const r1 = makeRun(1024) // 4 MB
  check('1024×1024 Float32Array estimates as 4 MB', estimateRunBytes(r1) === 4 * 1024 * 1024, estimateRunBytes(r1))

  const mapRun: GraphNodeRun = { hash: 'm', outputs: { out: { kind: 'map', map: blankMap(256, 256, 1) } }, issues: [], ms: 1 }
  check('256×256 MapValue estimates > 0 bytes', estimateRunBytes(mapRun) >= 256 * 256 * 4 * 3, estimateRunBytes(mapRun))

  const cache = new BoundedGraphCache(8) // 8 MB budget
  cache.set('n1', makeRun(1024)) // 4 MB
  cache.set('n2', makeRun(1024)) // 8 MB
  cache.set('n3', makeRun(1024)) // 12 MB
  // Touch n1 so n2 becomes oldest
  cache.get('n1')
  const evicted = cache.enforceBudget(new Set(['n3']))
  check('LRU evicts oldest non-protected node (n2) to meet 8 MB budget', evicted === 1 && !cache.has('n2') && cache.has('n1') && cache.has('n3') && cache.totalMb <= 8, {
    evicted,
    keys: [...cache.keys()],
    totalMb: cache.totalMb
  })

  // Prune deleted nodes
  cache.pruneTo(new Set(['n3']))
  check('pruneTo removes deleted node IDs and updates totalBytes', cache.size === 1 && cache.has('n3') && cache.totalBytes === 4 * 1024 * 1024, {
    size: cache.size,
    totalBytes: cache.totalBytes
  })

  // Clear releases 100%
  cache.clear()
  check('clear() resets totalBytes to 0', cache.size === 0 && cache.totalBytes === 0, cache.totalBytes)
}

// 3. Pre-run estimate
{
  const est = estimateGraphBytes(500, 500, 12)
  check('500×500 × 12 nodes estimates > 30 MB', est > 30 * 1024 * 1024, est)
}

out(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
