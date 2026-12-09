import { create } from 'zustand'
import { readStFile, ST_NEW_AGENT, type StFile, type StSection } from '@shared/sillytavern'
import { isStCard, readStCardFile, type StCardFile } from '@shared/stCard'
import { setStHtmlToMarkdown } from '@shared/stText'
import { htmlToMarkdown } from '../lib/htmlToMarkdown'
import { useApp } from './app'

// Cards and presets often carry HTML and CSS (creator's notes most of all): read it as Markdown.
setStHtmlToMarkdown(htmlToMarkdown)

/** Picked as the agent target to make a new agent from the section instead of changing one. */
export const NEW_AGENT = ST_NEW_AGENT

/** A character card waiting to be imported, with its picture when it came as a PNG. */
export interface StCardDrop extends StCardFile {
  image: { name: string; base64: string; url: string } | null
  /** The web address the picture was fetched from, when the user fetched it rather than it coming in the file. */
  imageFrom?: string | null
  include: boolean
  /** A world for the card's lorebook. Without one it becomes the character's own backstory memories. */
  worldId: string | null
}

export const cardKey = (index: number): string => `card:${index}`

export interface StTarget {
  include: boolean
  modelId: string | null
  agentId: string | null
  /** What a new agent is called, when the agent target is a new one. */
  newName: string
  worldId: string | null
  /** Write the instruct template as this model's chat template. */
  template: boolean
  /** What to do with the agent's own system prompt: add the preset's page links to it, replace it, or leave it. */
  prompt: 'replace' | 'append' | 'keep'
}

export const BLANK_TARGET: StTarget = {
  include: true,
  modelId: null,
  agentId: null,
  newName: '',
  worldId: null,
  template: false,
  prompt: 'append'
}

export const sectionKey = (file: number, section: number): string => `${file}:${section}`

interface StImportState {
  files: StFile[]
  cards: StCardDrop[]
  targets: Record<string, StTarget>
  at: string | null
  add: (files: StFile[]) => void
  addCards: (cards: StCardDrop[]) => void
  dropCard: (index: number) => void
  patchCard: (index: number, patch: Partial<StCardDrop>) => void
  drop: (file: number) => void
  clear: () => void
  look: (at: string | null) => void
  patch: (file: number, section: number, patch: Partial<StSection>) => void
  aim: (key: string, patch: Partial<StTarget>) => void
}

export const useStImport = create<StImportState>((set) => ({
  files: [],
  cards: [],
  targets: {},
  at: null,
  add: (files) =>
    set((s) => ({
      files: [...s.files, ...files],
      at: s.at ?? (files.some((f) => f.sections.length) ? sectionKey(s.files.length, 0) : null)
    })),
  addCards: (cards) =>
    set((s) => ({
      cards: [...s.cards, ...cards],
      at: s.at ?? (cards.some((c) => c.card) ? cardKey(s.cards.length) : null)
    })),
  dropCard: (index) => set((s) => ({ cards: s.cards.filter((_, i) => i !== index), at: null })),
  patchCard: (index, patch) => set((s) => ({ cards: s.cards.map((c, i) => (i === index ? { ...c, ...patch } : c)) })),
  drop: (file) => set((s) => ({ files: s.files.filter((_, i) => i !== file), targets: {}, at: null })),
  clear: () => set({ files: [], cards: [], targets: {}, at: null }),
  look: (at) => set({ at }),
  patch: (file, section, patch) =>
    set((s) => ({
      files: s.files.map((f, i) =>
        i === file ? { ...f, sections: f.sections.map((sec, j) => (j === section ? { ...sec, ...patch } : sec)) } : f
      )
    })),
  aim: (key, patch) => set((s) => ({ targets: { ...s.targets, [key]: { ...(s.targets[key] ?? BLANK_TARGET), ...patch } } }))
}))

export const targetOf = (targets: Record<string, StTarget>, key: string): StTarget => targets[key] ?? BLANK_TARGET

/** Reads a dropped file as a SillyTavern preset, or `null` when it holds nothing ST would recognise. */
export async function peekStFile(name: string, file: File): Promise<StFile | null> {
  try {
    const read = readStFile(name, await file.text())
    return read.sections.length ? read : null
  } catch {
    return null
  }
}

const isPngName = (name: string, file: File) => file.type === 'image/png' || name.toLowerCase().endsWith('.png')

function base64Of(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

/**
 * Reads a dropped file as a SillyTavern character card — a PNG carrying one, or card JSON — or
 * `null` when it is not one, so an ordinary picture or preset goes on to its own importer.
 */
export async function peekStCard(name: string, file: File): Promise<StCardDrop | null> {
  try {
    if (isPngName(name, file)) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const read = readStCardFile(name, { bytes })
      if (!read.card) return null
      const base64 = base64Of(bytes)
      return { ...read, image: { name, base64, url: `data:image/png;base64,${base64}` }, include: true, worldId: null }
    }
    const text = await file.text()
    const parsed: unknown = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !isStCard(parsed as Record<string, unknown>)) return null
    const read = readStCardFile(name, { text })
    return read.card ? { ...read, image: null, include: true, worldId: null } : null
  } catch {
    return null
  }
}

/** Takes preset files and character cards to the importer and shows it, so a drop anywhere lands on the right screen. */
export function openStImport(files: StFile[], cards: StCardDrop[] = []): void {
  if (!files.length && !cards.length) return
  if (files.length) useStImport.getState().add(files)
  if (cards.length) useStImport.getState().addCards(cards)
  useApp.getState().setView('st_import')
}
