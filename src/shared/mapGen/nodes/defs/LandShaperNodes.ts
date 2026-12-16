import '../../registerGenerators'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { perArchetype } from '../../perArchetype'
import { LandShaperNode } from '../kinds/LandShaperNode'

// One node per overworld land shaper archetype, built-in or added by a Module or extension.
perArchetype('overworld', (archetype, index) => registerMapNode(new LandShaperNode(archetype, index)))
