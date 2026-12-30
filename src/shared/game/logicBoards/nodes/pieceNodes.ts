import { LogicNodeDef, dataIn, dataOut, execIn, execOut, logicNodeGroupRegistry, logicNodeRegistry, registerLogicNodeGroup, type LogicNodeIO } from '../../../extensions/logicBoards/nodes'
import { domainOf, type MapInputSpec } from '../../../graphTypes'
import { ActionPiece, type EffectBranch, type EffectSide } from '../../components/Action'
import { Effects } from '../../components/Effects'
import { componentTypes, onComponentTypes, pieceName, type ComponentClass, type ParamSchema } from '../../core'
import { WORLD, type EffectGroup } from '../../effectGroups'
import { keepNodesMade } from './madeNodes'
import { ParamInputs, ROLLS_IN, runPiecesOn, targetGroup, targetsIn } from './parts'
import { entityIdOf } from './read'

/** An effect piece's class, with what it says of itself. */
type PieceClass = ComponentClass & Pick<typeof ActionPiece, 'AIMS' | 'NEEDS' | 'ONE_AT_A_TIME' | 'HOLDER_ONLY' | 'ASKS' | 'GROUP' | 'ICON' | 'BRANCHES' | 'PARAMS_BASE'>

const GROUP_ID = 'effects'
const SIDES: readonly { id: EffectSide; label: string; hint: string }[] = [
  { id: 'target', label: 'Target', hint: 'Who or what it is done to: a character, or anything placed on a map' },
  { id: 'user', label: 'From', hint: 'Who or what does it; formulas read their stats as user.str' }
]

export const pieceNodeId = (type: string): string => `piece:${type}`

const isPiece = (Class: ComponentClass): Class is PieceClass => Class.prototype instanceof ActionPiece
const groupOf = (Class: PieceClass): EffectGroup => Class.GROUP ?? WORLD
const neededBy = (Class: PieceClass, side: EffectSide): boolean => (side === 'target' && Class.AIMS) || Class.NEEDS.includes(side)

/** The settings an author fills in: not the ones that chain pieces together, which wires do on a board. */
function settingsOf(Class: PieceClass): ParamSchema {
  const chaining = new Set([...Object.keys(ActionPiece.PARAMS_BASE), ...Class.BRANCHES.map((b) => b.param)])
  return Object.fromEntries(Object.entries(Class.PARAMS).filter(([key]) => !chaining.has(key)))
}

/** Does what one effect piece does, once, with each of its settings as an input and a path for each event it can send. */
class PieceNode extends LogicNodeDef {
  readonly id: string
  readonly label: string
  readonly groupId = GROUP_ID
  readonly subgroupId: string
  readonly icon: string
  readonly tone = 'accent' as const
  readonly order = 550
  readonly description: string
  readonly inputs: readonly MapInputSpec[]
  readonly outputs
  private readonly settings: ParamInputs
  private readonly branches: readonly EffectBranch[]
  /** Its Target may be a whole Group. */
  private readonly ofEach: boolean

  constructor(readonly Class: PieceClass) {
    super()
    this.id = pieceNodeId(Class.type)
    this.label = pieceName(Class.type)
    this.subgroupId = groupOf(Class).id
    this.icon = Class.ICON
    this.description = Class.DESCRIPTION
    this.settings = new ParamInputs(settingsOf(Class))
    this.branches = Class.BRANCHES
    // A side it neither aims at nor needs changes nothing for it, but its formulas may still read who it is from.
    const sides = SIDES.filter(({ id }) => id === 'user' || neededBy(Class, id))
    this.ofEach = neededBy(Class, 'target') && !Class.ONE_AT_A_TIME
    this.inputs = [
      execIn(),
      ...(this.ofEach ? [targetsIn('A character, anything placed on a map, or a Group: then it is done to each of them')] : []),
      ...sides.filter(({ id }) => !(this.ofEach && id === 'target')).map(({ id, label, hint }) => dataIn(id, label, 'entity', { wireOnly: true, hint, ...(neededBy(Class, id) ? {} : { optional: true }) }))
    ]
    this.outputs = [
      ...this.branches.map((b) => execOut(b.param, b.label, b.tone === 'pass' ? 'Runs when it worked out' : 'Runs when it did not')),
      execOut('next', 'Then', 'Runs afterwards, whatever came of it'),
      dataOut('said', 'What Happened', 'string', 'What came of it, in words')
    ]
  }

  inputsFor(): readonly MapInputSpec[] {
    const settings = this.settings.inputs()
    // Rolls is only asked where a setting can hold a roll: killing a Group rolls nothing.
    const rollable = settings.some(({ type }) => type.type !== 'bool' && ['number', 'dice'].includes(domainOf(type.type) ?? ''))
    return this.ofEach && rollable ? [...settings, ROLLS_IN] : settings
  }

  execute(io: LogicNodeIO): void {
    const side = (id: EffectSide) => entityIdOf(io.input(id))
    const targets = targetGroup(io, this.label) ?? [side('target')]
    const missing = SIDES.find(({ id }) => neededBy(this.Class, id) && !(id === 'target' ? targets.every(Boolean) : side(id)))
    if (missing) {
      io.issue(`${this.label} needs something wired to ${missing.label}`)
      io.note(`Skipped ${this.label}: nothing is wired to ${missing.label}`, 'fail')
      io.fire('next')
      return
    }
    const events = Object.fromEntries(this.branches.map((b) => [b.param, b.param]))
    // On a Group a path runs once, when it was so for any of them.
    const ran = runPiecesOn(io, targets, () => ({
      defs: [{ type: this.Class.type, ...this.settings.read(io), ...events }],
      user: side('user'),
      hears: Object.values(events),
      fails: this.branches.filter((b) => b.tone === 'fail').map((b) => b.param)
    }))
    const said = { said: { kind: 'string' as const, value: ran.summary } }
    for (const { param } of this.branches) if (ran.heard.includes(param)) io.fire(param, said)
    io.fire('next', said)
  }
}

/** Why a piece has no node of its own on Logic Boards; null when it has one. */
export function pieceNodeRefusal(Class: ComponentClass): string | null {
  if (!isPiece(Class)) return 'it is not an effect'
  if (Class.NOT_BUILT) return Class.NOT_BUILT
  if (Class.AUTHORING) return 'it is set up in an editor of its own'
  if (Class.HOLDER_ONLY) return 'it acts on what holds it'
  if (Class.ASKS) return `the ${Class.ASKS} check asks it`
  const made = logicNodeRegistry.list().find((def) => def.pieces?.includes(Class.type))
  if (made) return `${made.label} does it`
  if (Object.values(Class.PARAMS).some((spec) => spec.editedWith)) return 'its settings are edited together'
  const fits = new Class({}).canApply(new Effects({}))
  return fits === true ? null : fits
}

const noded = (): PieceClass[] => componentTypes().filter(isPiece).filter((Class) => !pieceNodeRefusal(Class))

/** The picker's Effects section, split as the pieces themselves are grouped. */
function listGroups(): void {
  const groups = new Map(noded().map((Class) => [groupOf(Class).id, groupOf(Class)]))
  const subgroups = [...groups.values()].sort((a, b) => a.order - b.order).map(({ id, label }) => ({ id, label }))
  if (JSON.stringify(subgroups) === JSON.stringify(logicNodeGroupRegistry.get(GROUP_ID)?.subgroups)) return
  registerLogicNodeGroup({ id: GROUP_ID, label: 'Effects', order: 5.5, subgroups }, 'builtin')
}

/** One node per effect piece that has none by hand. */
keepNodesMade(
  () => noded().map((Class) => ({ key: Class.type, from: Class, make: () => new PieceNode(Class) })),
  [onComponentTypes, (changed) => logicNodeRegistry.subscribe(changed)],
  listGroups
)
