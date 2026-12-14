import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const REPO = 'Grim-/Seven'
const TAG = 'content-pack'
const BASE_URL = `https://github.com/${REPO}/releases/download/${TAG}`

const ROOT = process.cwd()
const RESOURCES = path.join(ROOT, 'resources')
const OUT_DIR = path.join(ROOT, 'dist', 'content-packs')

const PACK_DEFS = [
  {
    id: 'character-art',
    name: 'Character Art & Portraits',
    description: 'Character portraits and standees for RPG characters, companions, and NPCs.',
    kind: 'art-zip',
    folder: 'images/Starter Art/Characters',
    file: 'seven-pack-character-art.zip',
    sources: ['character-art']
  },
  {
    id: 'game-art',
    name: 'Game, Item & Tarot Art',
    description: 'Items, map objects, spell & element icons, card art, and class tarot artwork.',
    kind: 'art-zip',
    folder: 'images/Starter Art/Game',
    file: 'seven-pack-game-art.zip',
    sources: ['items', 'play-art', 'element', 'tarot', 'card-art']
  },
  {
    id: 'backgrounds',
    name: 'Scene & Chat Backgrounds',
    description: 'Widescreen backdrops for chats, World Places, and storyboards.',
    kind: 'art-zip',
    folder: 'images/Starter Art/Backgrounds',
    file: 'seven-pack-backgrounds.zip',
    sources: ['backgrounds']
  }
]

function countFiles(dir) {
  let count = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) count += countFiles(full)
    else if (entry.isFile()) count += 1
  }
  return count
}

function zipFolders(sourcePaths, outZip) {
  if (fs.existsSync(outZip)) fs.rmSync(outZip, { force: true })
  if (process.platform === 'win32') {
    const quoted = sourcePaths.map((p) => `'${p.replace(/'/g, "''")}'`).join(', ')
    const cmd = `Compress-Archive -Path @(${quoted}) -DestinationPath '${outZip.replace(/'/g, "''")}' -CompressionLevel Optimal -Force`
    execFileSync('powershell.exe', ['-NoProfile', '-Command', cmd], { stdio: 'inherit' })
  } else {
    execFileSync('zip', ['-r', '-9', outZip, ...sourcePaths.map((p) => path.relative(RESOURCES, p))], {
      cwd: RESOURCES,
      stdio: 'inherit'
    })
  }
}

fs.mkdirSync(OUT_DIR, { recursive: true })

const manifest = []
for (const def of PACK_DEFS) {
  const existingSources = def.sources
    .map((s) => path.join(RESOURCES, s))
    .filter((p) => fs.existsSync(p))
  if (!existingSources.length) {
    console.warn(`Skipping ${def.id}: no source folders found in resources/`)
    continue
  }
  const fileCount = existingSources.reduce((sum, dir) => sum + countFiles(dir), 0)
  const outZip = path.join(OUT_DIR, def.file)
  console.log(`Packing ${def.id} (${fileCount} files, untouched originals) -> ${path.relative(ROOT, outZip)}`)
  zipFolders(existingSources, outZip)
  const bytes = fs.statSync(outZip).size
  manifest.push({
    id: def.id,
    name: def.name,
    description: def.description,
    kind: def.kind,
    folder: def.folder,
    fileCount,
    bytes,
    url: `${BASE_URL}/${def.file}`
  })
}

const manifestPath = path.join(OUT_DIR, 'packs.json')
fs.writeFileSync(manifestPath, `${JSON.stringify({ version: 1, tag: TAG, packs: manifest }, null, 2)}\n`, 'utf8')
console.log(`\nWrote ${path.relative(ROOT, manifestPath)}`)
console.log(`Upload everything in ${path.relative(ROOT, OUT_DIR)} to GitHub Release tag "${TAG}" (${BASE_URL}/).`)
