import '../registerGenerators'
import { registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import { perArchetype } from '../perArchetype'
import { OverworldRecipe } from './kinds/OverworldRecipe'

// One recipe per overworld land shaper archetype, built-in or added by a Module or extension.
perArchetype('overworld', (archetype, index) => registerMapRecipe(new OverworldRecipe(archetype, index)))
