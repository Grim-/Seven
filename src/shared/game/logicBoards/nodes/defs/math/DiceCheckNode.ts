import { dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { rollDiceFormula } from '../../../../../graphTypes/dice'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { numOf, strOf } from '../../read'

class DiceCheckNode extends CheckNodeDef {
  protected readonly answer = 'passed'
  protected readonly paths = ['pass', 'fail'] as const
  readonly id = 'logic_dice_check'
  readonly label = 'Dice Check'
  readonly groupId = 'math'
  readonly subgroupId = 'random'
  readonly icon = 'Dices'
  readonly tone = 'cyan' as const
  readonly description = 'Rolls dice against a number to reach, and runs Pass or Fail. Total and Passed can be wired on.'
  readonly order = 222.5
  readonly rolls = true
  readonly inputs = [
    execIn(),
    dataIn('formula', 'Dice', 'dice', { default: { kind: 'dice', formula: '1d20' }, hint: '1d20+3' }),
    dataIn('target', 'To Reach', 'int', { default: numberValue('int', [12]), span: { min: 1, max: 40, step: 1 }, hint: 'Passes when Total is this or more' }),
    dataIn('bonus', 'Bonus', 'int', { default: numberValue('int', [0]), span: { min: -20, max: 20, step: 1 }, hint: 'Added to the roll' })
  ]
  readonly outputs = [
    execOut('pass', 'Pass', 'Runs when Total reaches the number'),
    execOut('fail', 'Fail', 'Runs when Total falls short'),
    dataOut('total', 'Total', 'int', 'What was rolled, with Bonus'),
    dataOut('passed', 'Passed', 'bool')
  ]

  protected says(out: GraphNodeResult, passed: boolean): string {
    return `${this.label}: rolled ${numOf(out.total ?? null)} → ${passed ? 'Pass' : 'Fail'}`
  }

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const needed = Math.round(numOf(io.input('target'), 12))
    const rolled = rollDiceFormula(strOf(io.input('formula'), '1d20'), io.env.random).total + Math.round(numOf(io.input('bonus')))
    const wanted = io.env.services.simulatedCheck?.()
    const total = wanted === undefined || wanted === rolled >= needed ? rolled : wanted ? needed : needed - 1
    return { total: numberValue('int', [total]), passed: numberValue('bool', [total >= needed ? 1 : 0]) }
  }
}

registerLogicNode(new DiceCheckNode(), 'builtin')
