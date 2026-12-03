import type { ModelEntry, ModelInfo } from '@shared/types'
import { modelFamily } from '@shared/modelParams'
import { ANY, type FilterValues, type PropertyFilter } from '../../lib/propertyFilters'

const GB = 1024 ** 3

export function entryFamily(m: ModelEntry): string | null {
  if (m.remote) return modelFamily(null, m.remote.model)
  return m.info ? modelFamily(m.info.architecture, m.name) : null
}

/** Parse parameter counts like "31B", "26.2B", "800M", "4B" into billions (e.g. 31, 0.8). */
export function parseParamBillions(label: string | null | undefined): number | null {
  if (!label) return null
  const match = label.trim().match(/^(\d+(?:\.\d+)?)\s*([bmkt])/i)
  if (!match) return null
  const n = Number(match[1])
  if (!Number.isFinite(n)) return null
  const unit = match[2].toLowerCase()
  if (unit === 't') return n * 1000
  if (unit === 'b') return n
  if (unit === 'm') return n / 1000
  if (unit === 'k') return n / 1e6
  return null
}

export function shapeFilter<T>(info: (item: T) => ModelInfo | null | undefined): PropertyFilter<T> {
  return {
    kind: 'choice',
    id: 'shape',
    label: 'Type',
    options: [
      { value: ANY, label: 'All' },
      { value: 'dense', label: 'Dense' },
      { value: 'moe', label: 'MoE' }
    ],
    test: (item, value) => {
      const i = info(item)
      return i ? (value === 'moe') === Boolean(i.experts) : i === null ? false : null
    }
  }
}

export function mtpFilter<T>(info: (item: T) => ModelInfo | null | undefined): PropertyFilter<T> {
  return {
    kind: 'choice',
    id: 'mtp',
    label: 'MTP',
    options: [
      { value: ANY, label: 'Any' },
      { value: 'mtp', label: 'Has MTP' }
    ],
    test: (item) => {
      const i = info(item)
      return i ? Boolean(i.mtpLayers) : i === null ? false : null
    }
  }
}

export function modelFilters(
  models: ModelEntry[],
  bytes: (m: ModelEntry) => number,
  currentValues?: FilterValues
): PropertyFilter<ModelEntry>[] {
  const familyBuckets = new Map<string, { count: number; archs: Set<string>; sizes: number[]; group: string }>()
  for (const m of models) {
    const fam = entryFamily(m)
    if (!fam) continue
    const group = m.info?.kind === 'image' ? 'Image' : m.info?.kind === 'lora' || m.info?.kind === 'control_vector' ? 'LoRA' : m.remote ? 'Remote' : 'Chat'
    const cur = familyBuckets.get(fam) ?? { count: 0, archs: new Set<string>(), sizes: [], group }
    cur.count += 1
    if (m.info?.architecture) cur.archs.add(m.info.architecture)
    const b = parseParamBillions(m.info?.sizeLabel)
    if (b !== null) cur.sizes.push(b)
    familyBuckets.set(fam, cur)
  }

  const familyOptions = [...familyBuckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([fam, meta]) => {
      const minB = meta.sizes.length ? Math.min(...meta.sizes) : null
      const maxB = meta.sizes.length ? Math.max(...meta.sizes) : null
      const sizeSpan =
        minB !== null && maxB !== null
          ? minB === maxB
            ? `${maxB >= 1 ? `${Math.round(maxB * 10) / 10}B` : `${Math.round(maxB * 1000)}M`}`
            : `${Math.round(minB * 10) / 10}B–${Math.round(maxB * 10) / 10}B`
          : null
      return {
        value: fam,
        label: fam,
        group: meta.group,
        note: [`${meta.count} model${meta.count === 1 ? '' : 's'}`, sizeSpan].filter(Boolean).join(' · ')
      }
    })

  const selectedFamily = typeof currentValues?.family === 'string' && currentValues.family !== ANY ? currentValues.family : null
  const familyModels = selectedFamily ? models.filter((m) => entryFamily(m) === selectedFamily) : []
  const familyQuants = [...new Set(familyModels.flatMap((m) => (m.info?.quant ? [m.info.quant] : [])))].sort()

  const largest = Math.max(1, ...models.filter((m) => !m.remote).map((m) => Math.ceil(bytes(m) / GB)))

  const filters: PropertyFilter<ModelEntry>[] = [
    {
      kind: 'choice',
      id: 'family',
      label: 'Family',
      layout: 'select',
      options: [{ value: ANY, label: 'All families' }, ...familyOptions],
      test: (m, value) => {
        if (!m.remote && m.info === undefined) return null
        return entryFamily(m) === value
      }
    },
    {
      kind: 'choice',
      id: 'profile',
      label: 'Profile',
      layout: 'select',
      options: [
        { value: ANY, label: 'Any profile' },
        { value: 'moe', label: 'MoE (Mixture of Experts)', group: 'Architecture' },
        { value: 'dense', label: 'Dense', group: 'Architecture' },
        { value: 'large', label: 'Large (20B+)', group: 'Scale' },
        { value: 'medium', label: 'Medium (7B–19B)', group: 'Scale' },
        { value: 'small', label: 'Small (<7B)', group: 'Scale' },
        { value: 'mtp', label: 'Has MTP (multi-token)', group: 'Capability' }
      ],
      test: (m, value) => {
        if (m.remote) return false
        const i = m.info
        if (i === undefined) return null
        if (!i) return false
        if (value === 'moe') return Boolean(i.experts)
        if (value === 'dense') return !i.experts && i.kind === 'chat'
        if (value === 'mtp') return Boolean(i.mtpLayers)
        const b = parseParamBillions(i.sizeLabel)
        if (b === null) return false
        if (value === 'large') return b >= 20
        if (value === 'medium') return b >= 7 && b < 20
        if (value === 'small') return b < 7
        return true
      }
    }
  ]

  // Only surface Quant when narrowed to a specific model family where comparing quants actually makes sense
  if (selectedFamily && familyQuants.length > 1) {
    filters.push({
      kind: 'choice',
      id: 'quant',
      label: `${selectedFamily} quant`,
      layout: 'select',
      options: [{ value: ANY, label: 'All quants' }, ...familyQuants.map((q) => ({ value: q, label: q }))],
      test: (m, value) => (m.remote ? false : m.info ? m.info.quant === value : null)
    })
  }

  filters.push({
    kind: 'max',
    id: 'size',
    label: 'Max size',
    max: largest,
    step: 1,
    unit: 'GB',
    measure: (m) => (m.remote ? Infinity : bytes(m) / GB)
  })

  return filters
}
