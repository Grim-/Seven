import { agentSheets, chatPlayer } from '@shared/types'
import { bindNameTokens, hasNameTokens } from '@shared/imported'
import { agentAccess } from '../agents/access'
import { identity } from '../user/identity'
import { noteFailure } from '../util/report'
import { getSheet } from './sheets'
import type { KindContext } from './defs/types'

function sheetTitle(ref: string | null | undefined): string {
  if (!ref) return ''
  try {
    return getSheet(ref).title
  } catch (err) {
    noteFailure(err, 'library', 'Could not read a character for {{char}} or {{user}}')
    return ''
  }
}

/** Who `{{char}}` and `{{user}}` are for an agent: the character it plays, and the one the user plays or the user's own name. */
export function namesFor(ctx: KindContext): { char: string; user: string } {
  const agent = ctx.agentId ? agentAccess.get(ctx.agentId) : null
  const charRef = ctx.charSheet !== undefined ? ctx.charSheet : agentSheets(agent)[0]
  const userRef = ctx.userSheet !== undefined ? ctx.userSheet : chatPlayer(null, identity.get().playerSheet)
  const char = sheetTitle(charRef) || agent?.name || 'the character'
  const user = sheetTitle(userRef) || identity.get().name || 'the user'
  return { char, user }
}

/** Fills in `{{char}}` and `{{user}}` in text an agent is about to read, so neither reaches it raw. */
export function bindNamesFor(text: string, ctx: KindContext): string {
  return hasNameTokens(text) ? bindNameTokens(text, namesFor(ctx)) : text
}
