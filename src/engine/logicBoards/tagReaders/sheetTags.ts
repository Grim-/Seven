import { allEntityTags } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { findSheet, getSheet } from '../../library/sheets'
import { gameCatalog } from '../../../modules/game/characters'

/** Every tag a character sheet's game entity carries: its own, and those its traits, classes and buffs grant. */
export function sheetTags(id: string, worldId: string): string[] {
  const resolved = findSheet(id, worldId || undefined)
  const sheet = resolved ? getSheet(resolved) : null
  return sheet?.game ? allEntityTags(GameEntity.fromRecord(sheet.game, gameCatalog())) : []
}
