import fs from 'node:fs'
import path from 'node:path'
import { hasLegacySheetVisuals, PICTURE_RENDERER, sheetLegacyToAvatar, SVG_RENDERER } from '@shared/avatars'
import { data } from '../../data/hub'
import { getSheet, saveSheet, sheetIds } from '../../library/sheets'
import { readBytes } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { npcs } from '../../worlds/npcs'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

function preferredRenderer(image: string | null): string {
  if (!image) return PICTURE_RENDERER
  const asset = data.assets.list().find((a) => a.id === image)
  if (asset && (asset.mime === 'image/svg+xml' || asset.name.toLowerCase().endsWith('.svg'))) {
    return SVG_RENDERER
  }
  return PICTURE_RENDERER
}

function legacySheets() {
  const out: { id: string; title: string; file: string }[] = []
  for (const meta of sheetIds()) {
    const sheet = getSheet(meta.id)
    if (!hasLegacySheetVisuals(sheet)) continue
    out.push({ id: sheet.id, title: sheet.title, file: data.pages.fileFor(sheet.id) })
  }
  return out
}

function legacyWorldNpcs() {
  const out: { worldId: string; npcId: string; title: string; file: string }[] = []
  for (const w of worlds.list()) {
    const file = path.join(dataRoot, 'worlds', w.id, 'npcs.json')
    for (const npc of npcs.list(w.id, 'template')) {
      if (!hasLegacySheetVisuals(npc)) continue
      out.push({ worldId: w.id, npcId: npc.id, title: npc.title, file })
    }
  }
  return out
}

registerConversion({
  id: 'unify-character-avatars-v1',
  domain: 'character-avatars',
  title: 'Unify Character & Agent Avatars',
  description: 'Migrate character portraits, crops, flips, expression states, and avatar look settings into the unified Avatar format.',
  blocking: false,
  inspect() {
    const sheets = legacySheets()
    const worldNpcs = legacyWorldNpcs()
    if (!sheets.length && !worldNpcs.length) return null
    const affects: string[] = []
    if (sheets.length) affects.push(`${sheets.length} character sheet${sheets.length === 1 ? '' : 's'} (pages/)`)
    if (worldNpcs.length) {
      const worldCount = new Set(worldNpcs.map((n) => n.worldId)).size
      affects.push(`${worldNpcs.length} world NPC${worldNpcs.length === 1 ? '' : 's'} across ${worldCount} world${worldCount === 1 ? '' : 's'}`)
    }
    return { affects }
  },
  collectBackup() {
    const files: { name: string; data: Buffer }[] = []
    const seen = new Set<string>()
    for (const s of legacySheets()) {
      if (seen.has(s.file) || !fs.existsSync(s.file)) continue
      seen.add(s.file)
      files.push({ name: path.relative(dataRoot, s.file).replace(/\\/g, '/'), data: readBytes(s.file) })
    }
    for (const n of legacyWorldNpcs()) {
      if (seen.has(n.file) || !fs.existsSync(n.file)) continue
      seen.add(n.file)
      files.push({ name: path.relative(dataRoot, n.file).replace(/\\/g, '/'), data: readBytes(n.file) })
    }
    return files
  },
  apply() {
    const sheets = legacySheets()
    const worldNpcs = legacyWorldNpcs()
    let migratedSheets = 0
    let migratedNpcs = 0

    for (const entry of sheets) {
      const sheet = getSheet(entry.id)
      const avatar = sheetLegacyToAvatar(sheet, preferredRenderer(sheet.image))
      if (!avatar) continue
      saveSheet({
        id: sheet.id,
        title: sheet.title,
        fields: sheet.fields,
        values: sheet.values,
        avatar
      })
      const verified = getSheet(entry.id)
      if (!verified.avatar) throw new Error(`Failed to verify migrated avatar on character "${sheet.title}" (${sheet.id}).`)
      migratedSheets++
    }

    const touchedWorlds = new Set<string>()
    for (const entry of worldNpcs) {
      const npc = npcs.find(entry.npcId, entry.worldId, 'template')
      if (!npc) continue
      const avatar = sheetLegacyToAvatar(npc, preferredRenderer(npc.image))
      if (!avatar) continue
      npcs.saveTemplate(entry.worldId, {
        ...npc,
        avatar,
        portraitFlipX: undefined,
        portraitFlipY: undefined,
        portraitCrop: undefined,
        expressions: undefined,
        avatarLook: undefined
      })
      const verified = npcs.find(entry.npcId, entry.worldId, 'template')
      if (!verified?.avatar) throw new Error(`Failed to verify migrated avatar on NPC "${npc.title}" (${entry.worldId}/${entry.npcId}).`)
      touchedWorlds.add(entry.worldId)
      migratedNpcs++
    }

    for (const worldId of touchedWorlds) {
      npcs.emit('changed', worldId)
    }

    return {
      summary: `Unified ${migratedSheets} character sheet${migratedSheets === 1 ? '' : 's'} and ${migratedNpcs} world NPC${migratedNpcs === 1 ? '' : 's'} into the canonical Avatar format.`
    }
  }
})
