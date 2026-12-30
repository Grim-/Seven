import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { tell } from '../../parts'
import { numOf, strOf } from '../../read'

class OpenShopNode extends LogicNodeDef {
  readonly id = 'logic_open_shop'
  readonly label = 'Open Shop'
  readonly groupId = 'actions'
  readonly subgroupId = 'encounters'
  readonly icon = 'Store'
  readonly tone = 'ok' as const
  readonly description = 'Opens an interactive Merchant Shop overlay in Play View to buy and sell items.'
  readonly order = 630
  readonly pieces = ['world.openShop']
  readonly inputs = [
    execIn(),
    dataIn('title', 'Shop Title', 'string', { common: true, section: 'Common', default: { kind: 'string', value: 'Merchant Shop' } }),
    dataIn('tableId', 'Loot Table', 'lootTable', { optional: true, common: true, section: 'Common' }),
    dataIn('buyRate', 'Buy Multiplier', 'float', { optional: true, section: 'Pricing', default: numberValue('float', [1]), span: { min: 0.1, max: 5, step: 0.1 } }),
    dataIn('sellRate', 'Sell Multiplier', 'float', { optional: true, section: 'Pricing', default: numberValue('float', [0.6]), span: { min: 0.1, max: 2, step: 0.1 } }),
    dataIn('shopKey', 'Save Key', 'string', { optional: true, section: 'Pricing', default: { kind: 'string', value: 'shop_default' }, hint: 'Unique key remembering this shop’s stock' })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const title = strOf(io.input('title'), 'Merchant Shop')
    const shopKey = strOf(io.input('shopKey'), title.toLowerCase().replace(/[^a-z0-9]+/g, '_'))
    const tableId = strOf(io.input('tableId'))
    const buyRate = Math.max(0.1, numOf(io.input('buyRate'), 1))
    const sellRate = Math.max(0.1, numOf(io.input('sellRate'), 0.6))
    tell(io, io.env.services.openShop({ title, shopKey, tableId, buyRate, sellRate }))
    io.fire('next')
  }
}

registerLogicNode(new OpenShopNode(), 'builtin')
