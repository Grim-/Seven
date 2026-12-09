import type { ComponentDef } from '@shared/game/core'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { registerRunNode } from '../registry'

const sheetOf = (raw: string): string => raw.replace(/^@sheet:/, '').trim()

registerRunNode('trigger_damage', {
  effect(node, rt) {
    const vars = rt.flags()
    const amount = interpolateStoryVars(node.data.damageAmount || '10', vars)
    const damageType = interpolateStoryVars(node.data.damageType || 'piercing', vars)
    if (rt.isStandalone) {
      rt.recordBeat(`**${node.title}:** Deals ${amount} ${damageType} damage.`)
      return
    }
    rt.runEffectDefs(node.title, [{ type: 'action.damage', amount, damageType }], node.data.actorRef)
  }
})

registerRunNode('trigger_heal', {
  effect(node, rt) {
    const amount = interpolateStoryVars(node.data.healAmount || '25', rt.flags())
    if (rt.isStandalone) {
      rt.recordBeat(`**${node.title}:** Restores ${amount} HP.`)
      return
    }
    rt.runEffectDefs(node.title, [{ type: 'action.heal', amount }], node.data.actorRef)
  }
})

type BuffDef = (buff: string, stacks: number, rounds: number) => ComponentDef

const BUFF_DEFS: ReadonlyMap<string, BuffDef> = new Map<string, BuffDef>([
  ['apply', (buff: string) => ({ type: 'action.applyBuff', buff })],
  ['remove', (buff: string) => ({ type: 'action.removeBuff', buff })],
  ['remove_stacks', (buff: string, stacks: number) => ({ type: 'action.removeStacks', buff, stacks: String(stacks) })],
  ['extend', (buff: string, _stacks: number, rounds: number) => ({ type: 'action.buffTime', buff, delta: String(rounds) })]
])

registerRunNode('trigger_buff', {
  effect(node, rt) {
    const buff = node.data.buffId?.trim()
    if (!buff) return
    const action = node.data.buffAction ?? 'apply'
    if (rt.isStandalone) {
      rt.recordBeat(`**${node.title}:** ${action} buff "${buff}".`)
      return
    }
    const make = BUFF_DEFS.get(action) ?? BUFF_DEFS.get('apply')!
    rt.runEffectDefs(node.title, [make(buff, node.data.buffStacks ?? 1, node.data.buffRounds ?? 2)], node.data.actorRef)
  }
})

registerRunNode('char_stat', {
  effect(node, rt) {
    const stat = node.data.statKey?.trim()
    if (!stat) return
    const mode = node.data.statAction ?? 'modify'
    const delta = interpolateStoryVars(node.data.statDelta || '+1', rt.flags())
    if (rt.isStandalone) {
      rt.recordBeat(`**${node.title}:** ${mode === 'refill' ? `Refilled ${stat}` : `${stat} ${delta}`}.`)
      return
    }
    const def: ComponentDef = mode === 'refill' ? { type: 'action.refill', resource: stat } : { type: 'action.modifyStat', stat, delta }
    rt.runEffectDefs(node.title, [def], node.data.actorRef)
  }
})

registerRunNode('char_inventory', {
  effect(node, rt) {
    const item = node.data.itemId?.trim() || ''
    const count = String(Math.max(1, node.data.quantity ?? 1))
    const gold = String(Math.max(0, node.data.gold ?? 0))
    const take = (node.data.inventoryAction ?? 'give') === 'take'
    if (item) rt.addRef(`@item:${item}`)
    if (rt.isStandalone) {
      const note = node.data.reason ? ` (${interpolateStoryVars(node.data.reason, rt.flags())})` : ''
      const bits = [item ? `${count}× @item:${item}` : '', Number(gold) ? `${gold}g` : ''].filter(Boolean).join(', ')
      rt.recordBeat(`**${take ? 'Removed' : 'Granted'}:** ${bits || 'items'}${note}`)
      return
    }
    rt.runEffectDefs(node.title, [{ type: take ? 'action.takeItem' : 'action.giveItem', item, count, gold }], node.data.actorRef)
  }
})

registerRunNode('char_xp', {
  effect(node, rt) {
    const xp = Math.max(1, node.data.xp ?? 100)
    const reason = node.data.reason ? interpolateStoryVars(node.data.reason, rt.flags()) : ''
    if (rt.isStandalone) {
      rt.recordBeat(`**XP Awarded:** +${xp} XP${reason ? ` (${reason})` : ''}`)
      return
    }
    rt.runEffectDefs(node.title, [{ type: 'action.awardXp', amount: String(xp), reason }], node.data.actorRef)
  }
})

registerRunNode('char_mortality', {
  effect(node, rt) {
    const action = node.data.mortalityAction ?? 'revive'
    if (action === 'mark_dead' || action === 'mark_alive') {
      for (const raw of rt.targets(node.data.actorRef, node.id)) {
        const npcId = sheetOf(raw)
        if (!npcId) continue
        rt.addRef(`@sheet:${npcId}`)
        rt.recordBeat(`**${action === 'mark_dead' ? 'Fallen' : 'Restored'}:** @sheet:${npcId}`)
        rt.applyMutations([{ kind: 'set_npc_dead', npcId, dead: action === 'mark_dead' }])
      }
      return
    }
    if (rt.isStandalone) {
      rt.recordBeat(`**${node.title}:** ${action === 'kill' ? 'Slain' : 'Revived'}.`)
      return
    }
    rt.runEffectDefs(node.title, [{ type: action === 'kill' ? 'action.kill' : 'action.revive' }], node.data.actorRef)
  }
})

registerRunNode('char_party', {
  effect(node, rt) {
    const action = node.data.partyAction ?? 'recruit'
    for (const raw of rt.targets(node.data.actorRef, node.id)) {
      const sheet = sheetOf(raw)
      if (!sheet) continue
      rt.addRef(`@sheet:${sheet}`)
      rt.recordBeat(`**Party:** ${action === 'recruit' ? 'Recruited' : 'Dismissed'} @sheet:${sheet}`)
      if (!rt.isStandalone) rt.runEffectDefs(node.title, [{ type: 'world.recruit', sheet, mode: action }], sheet)
    }
  }
})
