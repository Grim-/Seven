import { BUILTIN_AUTOMATA } from 'agent_map_gen'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { AutomataNode } from '../kinds/AutomataNode'

// One node per cellular automata rule `agent_map_gen` defines.
Object.entries(BUILTIN_AUTOMATA).forEach(([id, rule], index) => registerMapNode(new AutomataNode(id, rule.label || id, index)))
