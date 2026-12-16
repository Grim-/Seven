import '../../registerGenerators'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { perArchetype } from '../../perArchetype'
import { DungeonNode } from '../kinds/DungeonNode'

// One node per dungeon archetype, built-in or added by a Module or extension.
perArchetype('dungeon', (archetype, index) => registerMapNode(new DungeonNode(archetype, index)))
