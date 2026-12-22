// Every file in groups/ registers one picker group; every file in defs/ registers one node.
import.meta.glob('./groups/*.ts', { eager: true })
import '../ports'
import './valueNodes'
import.meta.glob('./defs/**/*.ts', { eager: true })

export {
  LogicNodeDef,
  logicNodeGroupRegistry,
  logicNodePlacementIssue,
  logicNodeRegistry,
  registerLogicNode,
  registerLogicNodeGroup
} from '../../../extensions/logicBoards/nodes'
export { LogicRootNode } from './defs/logic/LogicRootNode'
