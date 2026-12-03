import path from 'node:path'
import type { BenchRun } from '@shared/types'
import { dataRoot } from '../util/paths'
import { appendLine, readLines, removePath, writeLines } from '../util/fs'

/**
 * Benchmark runs, kept apart from `stats.jsonl`. Chat replies and bench runs are different evidence — one
 * is whatever you happened to send, the other is a fixed test repeated — so they are never averaged
 * together and never share a file.
 */
const FILE = path.join(dataRoot, 'bench.jsonl')

export function listRuns(): BenchRun[] {
  return readLines<BenchRun>(FILE)
    .filter((r) => r && typeof r.id === 'string' && Array.isArray(r.results))
    .sort((a, b) => b.startedAt - a.startedAt)
}

export function addRun(run: BenchRun): void {
  appendLine(FILE, run)
}

export function removeRun(id: string): void {
  const left = listRuns().filter((r) => r.id !== id)
  writeLines(FILE, [...left].reverse())
}

export function clearRuns(): void {
  removePath(FILE)
}
