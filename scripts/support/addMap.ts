/** Gives a world its own copy of a map, as World Studio does; loads the engine only when called, so a test can choose its home first. */
export async function addMap(world: string, template: string, name?: string): Promise<string> {
  const { addWorldMap } = await import('../../src/engine/worlds/worldMaps')
  return (await addWorldMap(world, template, name))!
}
