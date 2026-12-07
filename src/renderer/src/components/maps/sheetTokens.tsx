import { MessageSquarePlus, Swords, UserCheck } from 'lucide-react'
import { defaultDialogueTree } from '@shared/game/dialogue'
import { showName } from '@shared/ids'
import { smallestAt } from '@shared/shapes'
import { actorLink } from '@shared/worldNpcs'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { registerTokenSourceUi, type TokenContext } from '../../registries/tokenSources'
import { startChatItems } from '../../views/data/entryMenu'
import { useDialogue } from '../play/dialogue/dialogueStore'
import { useGameState } from '../play/state/gameStateStore'
import type { MenuItem } from '../ui'
import { characterItems, syncTokenLocation } from './placeActions'

function engageItem(ctx: TokenContext): MenuItem {
  const t = ctx.token
  return {
    label: 'Engage Combat',
    icon: <Swords className="h-4 w-4 text-accent" />,
    onSelect: () => {
      if (!ctx.player) return
      ctx.approach(() => void useGameState.getState().startBattle(ctx.player!, [t.visitor.token || t.visitor.sheet]))
    }
  }
}

function otherItems(ctx: TokenContext): MenuItem[] {
  const v = ctx.token.visitor
  return [
    {
      label: `Talk to ${showName(v.name)}`,
      icon: <MessageSquarePlus className="h-4 w-4 text-secondary-ink" />,
      onSelect: () =>
        ctx.approach(() => {
          useDialogue.getState().startDialogue(defaultDialogueTree(v.sheet, v.name), v.name)
        })
    },
    {
      label: 'Take Control (Set as Player)',
      icon: <UserCheck />,
      onSelect: () => void engine('worlds.setPlayer', { id: ctx.world, sheet: v.sheet }).catch(failed('Could not set player'))
    },
    engageItem(ctx)
  ]
}

registerTokenSourceUi('sheet', {
  items: (ctx) => {
    const v = ctx.token.visitor
    const isSelf = Boolean(ctx.player && v.sheet === ctx.player)
    return [
      ...(!isSelf ? otherItems(ctx) : []),
      ...(!isSelf ? [{ label: 'Continue here', icon: <MessageSquarePlus />, children: startChatItems(actorLink(v.sheet), v.agent ? [v.agent] : []) }] : []),
      ...characterItems(v, ctx.places, smallestAt(ctx.use.shapes, ctx.token.at))
    ]
  },
  pick: (ctx, e) => (ctx.onSelect ? ctx.onSelect(ctx.token.visitor.sheet) : ctx.openMenu(e)),
  moved: (ctx, at) => {
    void syncTokenLocation(ctx.token.visitor.sheet, ctx.world, ctx.use, at).catch(failed('Could not update character location'))
  }
})
