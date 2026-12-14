export const CONTENT_PACKS_REPO = 'Grim-/Seven'
export const CONTENT_PACKS_TAG = 'content-pack'
export const CONTENT_PACKS_BASE_URL = `https://github.com/${CONTENT_PACKS_REPO}/releases/download/${CONTENT_PACKS_TAG}`
export const CONTENT_PACKS_MANIFEST_URL = `${CONTENT_PACKS_BASE_URL}/packs.json`

export type ContentPackKind = 'art-zip' | 'sevenpack'

export interface ContentPackEntry {
  id: string
  name: string
  description: string
  kind: ContentPackKind
  folder?: string
  fileCount?: number
  bytes?: number
  url: string
}

export interface ContentPackStatus extends ContentPackEntry {
  installedAt: number | null
}

export interface ContentPackCatalog {
  source: 'remote' | 'fallback'
  manifestUrl: string
  packs: ContentPackStatus[]
}

export interface ContentPackProgress {
  packId: string
  phase: 'downloading' | 'extracting' | 'importing' | 'done' | 'error'
  receivedBytes?: number
  totalBytes?: number
  current?: number
  total?: number
  error?: string
}

export const DEFAULT_CONTENT_PACKS: ContentPackEntry[] = [
  {
    id: 'character-art',
    name: 'Character Art & Portraits',
    description: 'Character portraits and standees for RPG characters, companions, and NPCs.',
    kind: 'art-zip',
    folder: 'images/Starter Art/Characters',
    fileCount: 43,
    bytes: 325_000_000,
    url: `${CONTENT_PACKS_BASE_URL}/seven-pack-character-art.zip`
  },
  {
    id: 'game-art',
    name: 'Game, Item & Tarot Art',
    description: 'Items, map objects, spell & element icons, card art, and class tarot artwork.',
    kind: 'art-zip',
    folder: 'images/Starter Art/Game',
    fileCount: 85,
    bytes: 604_000_000,
    url: `${CONTENT_PACKS_BASE_URL}/seven-pack-game-art.zip`
  },
  {
    id: 'backgrounds',
    name: 'Scene & Chat Backgrounds',
    description: 'Widescreen backdrops for chats, World Places, and storyboards.',
    kind: 'art-zip',
    folder: 'images/Starter Art/Backgrounds',
    fileCount: 8,
    bytes: 28_000_000,
    url: `${CONTENT_PACKS_BASE_URL}/seven-pack-backgrounds.zip`
  }
]
