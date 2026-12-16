import '../registerGenerators'
import { registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import { perArchetype } from '../perArchetype'
import { DungeonRecipe } from './kinds/DungeonRecipe'

// One recipe per dungeon archetype, built-in or added by a Module or extension.
perArchetype('dungeon', (archetype, index) => registerMapRecipe(new DungeonRecipe(archetype, index)))
