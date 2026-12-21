import { create } from 'zustand'
import type { AssetMeta } from '@shared/types'
import type { PortablePeekResult } from '@shared/portability'
import { engine } from './ipc'
import { failed } from './notify'
import { addPaths, importToLibrary } from './importFiles'
import { showInData } from './library'
import type { DroppedFile } from './useFileDrop'
import { toast } from '../store/toasts'
import { useApp } from '../store/app'
import { arrivePortable } from '../components/portability/portabilityStore'
import { openStImport, peekStCard, peekStFile, type StCardDrop } from '../store/stImport'

export const usePlacing = create<{ queue: { id: number; dropped: DroppedFile[] }[] }>(() => ({ queue: [] }))

let placings = 0

export function nextPlacing(): void {
  usePlacing.setState((s) => ({ queue: s.queue.slice(1) }))
}

function shown(added: AssetMeta[]): void {
  if (!added.length) return
  toast.success(`Added ${added.length} file${added.length === 1 ? '' : 's'}`, added.map((a) => a.name).join(', '), { label: 'Open', onSelect: () => showInData({ kind: 'file', id: added[0].id }) })
}

export async function importInto(dropped: DroppedFile[], folder: string): Promise<void> {
  try {
    const parent = folder.trim() ? await engine('data.pages.makeFolders', { path: folder }) : null
    shown(await addPaths(dropped.map((d) => d.path), parent))
  } catch (err) {
    failed(`Could not make the folder ${folder}`)(err)
  }
}

export function pictureFolder(): string | null {
  const prefs = useApp.getState().settings?.droppedPictures
  return prefs && !prefs.ask ? prefs.folder : null
}

export function placePictures(dropped: DroppedFile[], ask: boolean): void {
  if (!dropped.length) return
  const prefs = useApp.getState().settings?.droppedPictures
  if (ask || !prefs || prefs.ask) usePlacing.setState((s) => ({ queue: [...s.queue, { id: ++placings, dropped }] }))
  else void importInto(dropped, prefs.folder)
}

const hasExt = (d: DroppedFile, ext: string) => d.file.name.toLowerCase().endsWith(ext)
const isPicture = (d: DroppedFile) => d.file.type.startsWith('image/')
const isPng = (d: DroppedFile) => d.file.type === 'image/png' || hasExt(d, '.png')
const isBundle = (d: DroppedFile) => hasExt(d, '.sevenpack') || hasExt(d, '.zip')
const isJson = (d: DroppedFile) => d.file.type === 'application/json' || hasExt(d, '.json')
const isMapRecipe = (d: DroppedFile) => hasExt(d, '.maprecipe')

export async function dropFiles(dropped: DroppedFile[], ask: boolean, targetKind: string | null = null): Promise<void> {
  // SillyTavern character cards (PNG or JSON) and presets (JSON) are read before anything else looks
  // at them: portability would otherwise claim them as raw text or a plain picture and never reach
  // their own importer. A card is checked first, so it never reads as a preset.
  const cardDrops = dropped.filter((d) => isJson(d) || isPng(d))
  const cards = cardDrops.length ? await Promise.all(cardDrops.map(async (d) => ({ dropped: d, card: await peekStCard(d.file.name, d.file) }))) : []
  const cardPaths = new Set(cards.flatMap((c) => (c.card ? [c.dropped.path] : [])))
  const jsonDrops = dropped.filter((d) => isJson(d) && !cardPaths.has(d.path))
  const presets = jsonDrops.length
    ? await Promise.all(jsonDrops.map(async (d) => ({ dropped: d, st: await peekStFile(d.file.name, d.file) })))
    : []
  const stPaths = new Set([...cardPaths, ...presets.flatMap((p) => (p.st ? [p.dropped.path] : []))])
  if (stPaths.size) {
    openStImport(
      presets.flatMap((p) => (p.st ? [p.st] : [])),
      cards.flatMap((c): StCardDrop[] => (c.card ? [c.card] : []))
    )
  }

  const left = dropped.filter((d) => !stPaths.has(d.path))
  const candidates = left.filter((d) => isPng(d) || isBundle(d) || isJson(d) || isMapRecipe(d))
  const candidatePaths = new Set(candidates.map((d) => d.path))
  const nonPortablePictures = left.filter((d) => isPicture(d) && !candidatePaths.has(d.path))
  const rest = left.filter((d) => !isPicture(d) && !candidatePaths.has(d.path))

  if (rest.length) {
    const { files } = await importToLibrary(rest.map((d) => d.path))
    shown(files)
  }

  const found = candidates.length
    ? await engine('portability.peek', { sources: candidates.map((d) => ({ path: d.path })), targetKind }).catch((err) => {
        failed('Could not inspect the dropped file')(err)
        return [] as PortablePeekResult[]
      })
    : []

  const ordinaryPngs: DroppedFile[] = []
  const portablePeeks: PortablePeekResult[] = []

  for (const d of candidates) {
    const peek = found.find((p) => 'path' in p.source && p.source.path === d.path)
    if (isPng(d)) {
      if (peek && !peek.error && (peek.about || peek.locked || peek.text !== null || peek.items.length > 0)) {
        portablePeeks.push(peek)
      } else {
        ordinaryPngs.push(d)
      }
      continue
    }
    if (peek) portablePeeks.push(peek)
  }

  if (portablePeeks.length) {
    arrivePortable(portablePeeks, { dropped: candidates, targetKind, ask })
  }
  placePictures([...nonPortablePictures, ...ordinaryPngs], ask)
}
