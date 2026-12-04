import fs from 'node:fs'
import path from 'node:path'
import { convertActionToStoryboard, convertDecisionToStoryboard } from '@shared/game/storyboardConverters'
import type { Storyboard } from '@shared/game/storyboards'
import { cleanStoredAction, type StoredAction } from '@shared/storedAction'
import { cleanStoredDecision, type StoredDecision } from '@shared/storedDecision'
import { decisions, storyActions } from '../../../modules/decisions/store'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, removePath } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { storyboards } from '../../worlds/storyboards'
import { registerConversion } from '../registry'

const LEGACY_DIR = path.join(dataRoot, 'moduledata', 'decisions')
const LEGACY_DECISIONS = path.join(LEGACY_DIR, 'decisions.json')
const LEGACY_ACTIONS = path.join(LEGACY_DIR, 'actions.json')

interface LegacyEntries {
  decisions: StoredDecision[]
  actions: StoredAction[]
}

function readLegacyArray(file: string): unknown[] {
  if (!fs.existsSync(file)) return []
  const raw = readJson<unknown>(file, [])
  return Array.isArray(raw) ? raw : []
}

function readLegacyEntries(): LegacyEntries | null {
  const legacyDecisions = readLegacyArray(LEGACY_DECISIONS)
    .map(cleanStoredDecision)
    .filter((d): d is StoredDecision => d !== null)
  const legacyActions = readLegacyArray(LEGACY_ACTIONS)
    .map(cleanStoredAction)
    .filter((a): a is StoredAction => a !== null)
  if (legacyDecisions.length === 0 && legacyActions.length === 0) return null
  return { decisions: legacyDecisions, actions: legacyActions }
}

function toStoryboards(legacy: LegacyEntries): Storyboard[] {
  return [
    ...legacy.decisions.map(convertDecisionToStoryboard),
    ...legacy.actions.map(convertActionToStoryboard)
  ]
}

registerConversion({
  id: 'decisions-actions-to-storyboards',
  domain: 'decisions-storyboards',
  title: 'Convert Story Decisions & Actions into Storyboards',
  description:
    'Story Decisions and Story Actions are now unified into Storyboards (data/storyboards/*.json) so they share one visual graph editor, card hand, and chat launcher.',
  inspect() {
    const legacy = readLegacyEntries()
    if (!legacy) return null
    const affects: string[] = []
    if (legacy.decisions.length > 0) {
      affects.push(
        `${legacy.decisions.length} Story ${legacy.decisions.length === 1 ? 'Decision' : 'Decisions'} → Storyboards (data/storyboards/sb_*.json)`
      )
    }
    if (legacy.actions.length > 0) {
      affects.push(
        `${legacy.actions.length} Story ${legacy.actions.length === 1 ? 'Action' : 'Actions'} → Storyboards (data/storyboards/sb_*.json)`
      )
    }
    affects.push('Preserves any existing Storyboards with matching IDs')
    affects.push('Retires legacy moduledata/decisions/*.json once verified')
    return { affects }
  },
  collectBackup() {
    const files: ArchiveFileInput[] = []
    if (fs.existsSync(LEGACY_DECISIONS)) {
      files.push({ name: 'moduledata/decisions/decisions.json', data: readBytes(LEGACY_DECISIONS) })
    }
    if (fs.existsSync(LEGACY_ACTIONS)) {
      files.push({ name: 'moduledata/decisions/actions.json', data: readBytes(LEGACY_ACTIONS) })
    }
    const legacy = readLegacyEntries()
    if (legacy) {
      for (const board of toStoryboards(legacy)) {
        const target = storyboards.fileFor('', board.id)
        if (fs.existsSync(target)) {
          files.push({ name: `storyboards/${board.id}.json`, data: readBytes(target) })
        }
      }
    }
    return files
  },
  apply() {
    const legacy = readLegacyEntries()
    if (!legacy) return

    const boards = toStoryboards(legacy)
    let createdCount = 0
    let keptCount = 0

    for (const board of boards) {
      if (storyboards.get('', board.id)) {
        keptCount += 1
      } else {
        storyboards.save('', board)
        createdCount += 1
      }
    }

    for (const board of boards) {
      if (!storyboards.get('', board.id)) {
        throw new Error(`Verification failed for storyboard "${board.id}".`)
      }
    }

    if (fs.existsSync(LEGACY_DECISIONS)) removePath(LEGACY_DECISIONS)
    if (fs.existsSync(LEGACY_ACTIONS)) removePath(LEGACY_ACTIONS)

    storyboards.emit('changed', '')
    decisions.emit('changed')
    storyActions.emit('changed')

    const total = createdCount + keptCount
    const keptNote = keptCount > 0 ? ` (${keptCount} existing kept)` : ''
    return {
      summary: `Converted ${createdCount} of ${total} legacy ${total === 1 ? 'entry' : 'entries'} into Storyboards${keptNote}.`
    }
  }
})
