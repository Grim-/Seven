import type { PlacedRef } from '../effects'
export interface DialogueChoice {
  id: string
  label: string
  nextNodeId?: string
  check?: {
    stat: 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA' | 'persuasion' | 'intimidation' | 'deception' | 'insight'
    dc: number
    successNodeId: string
    failureNodeId: string
  }
  action?: {
    type: 'shop' | 'rest' | 'giveItem' | 'takeGold' | 'setFlag' | 'battle' | 'exit' | 'recruit' | 'truce'
    payload?: Record<string, unknown>
  }
  condition?: {
    flagRequired?: string
    flagForbidden?: string
    itemRequired?: string
  }
}

export interface DialogueNode {
  id: string
  prompt: string
  speakerName?: string
  speakerSheet?: string
  choices: DialogueChoice[]
}

export interface DialogueTree {
  id: string
  sheetId: string
  /** The placed thing being talked to, when it is a thing rather than (or as well as) a character. */
  thing?: PlacedRef
  title: string
  rootNodeId: string
  nodes: Record<string, DialogueNode>
}

export interface NpcScriptBeat {
  id: string
  title: string
  /** What this NPC must convey, ask for, or react to during this beat. */
  direction: string
  /** Optional world flag required for this beat to be active. */
  needsFlag?: string
  /** Optional world flag that marks this beat already resolved/completed. */
  doneFlag?: string
}

export interface NpcQuestScript {
  isQuestNpc: boolean
  /** High-level plot role, secrets, boundaries, and voice instructions for the DM. */
  brief: string
  /** Ordered plot beats injected into the DM prompt whenever active. */
  beats: NpcScriptBeat[]
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function cleanDialogueChoices(raw: unknown): DialogueChoice[] {
  if (!Array.isArray(raw)) return []
  const out: DialogueChoice[] = []
  for (let i = 0; i < raw.length; i++) {
    const v = obj(raw[i])
    const label = str(v.label)
    if (!label) continue
    const id = str(v.id) || `choice_${i + 1}`
    const choice: DialogueChoice = { id, label }
    if (str(v.nextNodeId)) choice.nextNodeId = str(v.nextNodeId)
    if (v.check && typeof v.check === 'object') {
      const c = obj(v.check)
      const stat = str(c.stat) as NonNullable<DialogueChoice['check']>['stat']
      const dc = typeof c.dc === 'number' && Number.isFinite(c.dc) ? c.dc : 10
      if (stat) {
        choice.check = {
          stat,
          dc,
          successNodeId: str(c.successNodeId),
          failureNodeId: str(c.failureNodeId)
        }
      }
    }
    if (v.action && typeof v.action === 'object') {
      const a = obj(v.action)
      const type = str(a.type) as NonNullable<DialogueChoice['action']>['type']
      if (type) {
        choice.action = {
          type,
          ...(a.payload && typeof a.payload === 'object' && !Array.isArray(a.payload)
            ? { payload: a.payload as Record<string, unknown> }
            : {})
        }
      }
    }
    if (v.condition && typeof v.condition === 'object') {
      const cond = obj(v.condition)
      const cleaned: NonNullable<DialogueChoice['condition']> = {}
      if (str(cond.flagRequired)) cleaned.flagRequired = str(cond.flagRequired)
      if (str(cond.flagForbidden)) cleaned.flagForbidden = str(cond.flagForbidden)
      if (str(cond.itemRequired)) cleaned.itemRequired = str(cond.itemRequired)
      if (Object.keys(cleaned).length) choice.condition = cleaned
    }
    out.push(choice)
  }
  return out
}

export function cleanNpcQuestScript(raw: unknown): NpcQuestScript | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = obj(raw)
  const isQuestNpc = v.isQuestNpc === true
  const brief = typeof v.brief === 'string' ? v.brief.trim() : ''
  const beats: NpcScriptBeat[] = Array.isArray(v.beats)
    ? v.beats
        .map((b, idx) => {
          const bv = obj(b)
          const title = str(bv.title)
          const direction = typeof bv.direction === 'string' ? bv.direction.trim() : ''
          if (!title && !direction) return null
          return {
            id: str(bv.id) || `beat_${idx + 1}`,
            title: title || `Beat ${idx + 1}`,
            direction,
            ...(str(bv.needsFlag) ? { needsFlag: str(bv.needsFlag) } : {}),
            ...(str(bv.doneFlag) ? { doneFlag: str(bv.doneFlag) } : {})
          }
        })
        .filter((x): x is NpcScriptBeat => x !== null)
    : []
  if (!isQuestNpc && !brief && !beats.length) return null
  return { isQuestNpc, brief, beats }
}

/**
 * Formats an NPC's active quest script beats for injection into the DM prompt.
 * Only includes beats whose `needsFlag` is satisfied and whose `doneFlag` is not yet set.
 */
export function formatQuestScriptForPrompt(
  script: NpcQuestScript | null | undefined,
  flags: Record<string, string | number | boolean> = {}
): string | null {
  if (!script || (!script.isQuestNpc && !script.brief && !script.beats.length)) return null
  const activeBeats = script.beats.filter((beat) => {
    if (beat.needsFlag && !flags[beat.needsFlag]) return false
    if (beat.doneFlag && Boolean(flags[beat.doneFlag])) return false
    return true
  })
  const lines: string[] = ['[QUEST NPC SCRIPT — STICK TO THESE PLOT BEATS]']
  if (script.brief) lines.push(`Role & Boundaries: ${script.brief}`)
  if (activeBeats.length) {
    lines.push('Active Plot Beats:')
    for (const beat of activeBeats) {
      const doneNote = beat.doneFlag ? ` (When completed in RP, call world_flag to set "${beat.doneFlag}" = true.)` : ''
      lines.push(`- ${beat.title}: ${beat.direction}${doneNote}`)
    }
  } else if (script.beats.length > 0) {
    lines.push('All scripted plot beats for this NPC are currently completed or waiting on prerequisite world flags.')
  }
  return lines.join('\n')
}

/**
 * Default NPC conversation state: ZERO built-in dialogue options by default (`[]`).
 * Options appear only if authored on that NPC (`customChoices`) or pushed dynamically by the DM agent.
 */
export function defaultDialogueTree(
  sheetId: string,
  sheetName: string,
  customChoices: DialogueChoice[] = [],
  prompt = ''
): DialogueTree {
  return {
    id: `tree_${sheetId}`,
    sheetId,
    title: sheetName,
    rootNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        prompt,
        speakerName: sheetName,
        speakerSheet: sheetId,
        choices: customChoices
      }
    }
  }
}

export function combatParleyDialogueTree(sheetId: string, sheetName: string): DialogueTree {
  return {
    id: `parley_${sheetId}`,
    sheetId,
    title: `Parley with ${sheetName}`,
    rootNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        prompt: `*${sheetName} lowers their stance cautiously.* "Speak fast. Why should we stop fighting?"`,
        speakerName: sheetName,
        speakerSheet: sheetId,
        choices: [
          {
            id: 'c_persuade_parley',
            label: '[PERSUASION DC 12] "We gain nothing by dying here. Stand down, or join our party."',
            check: {
              stat: 'persuasion',
              dc: 12,
              successNodeId: 'node_parley_recruit',
              failureNodeId: 'node_parley_fail'
            }
          },
          {
            id: 'c_intimidate_parley',
            label: '[INTIMIDATION DC 13] "Look at your defenses. If you continue, you will not survive."',
            check: {
              stat: 'intimidation',
              dc: 13,
              successNodeId: 'node_parley_flee',
              failureNodeId: 'node_parley_fail'
            }
          },
          {
            id: 'c_resume_fight',
            label: '"Words are wasted. To arms!" [Resume combat]',
            action: { type: 'exit' }
          }
        ]
      },
      node_parley_recruit: {
        id: 'node_parley_recruit',
        prompt: `"You speak sense. I hold no true quarrel with your cause. I will stand with your party."`,
        speakerName: sheetName,
        speakerSheet: sheetId,
        choices: [
          {
            id: 'c_welcome',
            label: 'Welcome aboard. [Recruit to party]',
            action: { type: 'recruit' }
          }
        ]
      },
      node_parley_flee: {
        id: 'node_parley_flee',
        prompt: `*Eyes widening in caution, they lower their weapon.* "Fine! Take what you will, just let me leave with my life!"`,
        speakerName: sheetName,
        speakerSheet: sheetId,
        choices: [
          {
            id: 'c_let_go',
            label: 'Run, and do not look back. [Truce]',
            action: { type: 'truce' }
          }
        ]
      },
      node_parley_fail: {
        id: 'node_parley_fail',
        prompt: `"You talk too much! Die where you stand!"`,
        speakerName: sheetName,
        speakerSheet: sheetId,
        choices: [
          {
            id: 'c_defend',
            label: 'Steel yourself! [Resume combat]',
            action: { type: 'exit' }
          }
        ]
      }
    }
  }
}
