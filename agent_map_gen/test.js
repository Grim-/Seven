import {
  countOn,
  landRatio,
  describeAllDungeonKinds,
  describeAllShaperKinds,
  describeDungeonKind,
  describeShaperKind,
  ChunkGrid,
  planDungeon,
  planMap,
  wholeArea,
  listDungeonKinds,
  listShaperKinds,
  SHAPER_KINDS,
} from './index.js';

async function run() {
  const shaperKinds = listShaperKinds();
  console.log(`Listed ${shaperKinds.length} shaper kinds: ${shaperKinds.map((k) => k.id).join(', ')}`);

  for (const id of Object.keys(SHAPER_KINDS)) {
    const desc = describeShaperKind(id);
    if (!desc || typeof desc !== 'string') throw new Error(`Missing description for shaper ${id}`);
  }

  const shaperCatalog = describeAllShaperKinds();
  if (!shaperCatalog.includes('# Map Generator Shaper Kinds')) throw new Error('Shaper catalog generation failed');

  for (const id of Object.keys(SHAPER_KINDS)) {
    const size = id === 'archipelago' ? 128 : 64;
    const startTime = Date.now();
    const map = (await planMap({
      shaper: id,
      seed: 'test-seed-xyz',
      width: size,
      height: size,
      grid: new ChunkGrid(size, size, 64),
    })).over(wholeArea(size, size));
    const elapsed = Date.now() - startTime;

    console.log(`Shaper [${id}]: ${map.width}x${map.height}, ${countOn(map.channels.land)} land cells (${(landRatio(map) * 100).toFixed(1)}%), shaped in ${elapsed}ms`);

    if (map.channels.land.length !== size * size || map.categories.bands.length !== size * size || map.categories.coast.length !== size * size) {
      throw new Error(`Invalid land size for ${id}: ${map.channels.land.length}`);
    }
  }

  console.log('\n--- Testing Dungeon Kinds ---');
  const dungeonKinds = listDungeonKinds();
  console.log(`Listed ${dungeonKinds.length} dungeon kinds: ${dungeonKinds.map((k) => k.id).join(', ')}`);

  for (const k of dungeonKinds) {
    const desc = describeDungeonKind(k.id);
    if (!desc || typeof desc !== 'string') throw new Error(`Missing description for dungeon ${k.id}`);
  }

  const dungeonCatalog = describeAllDungeonKinds();
  if (!dungeonCatalog.includes('# Dungeon Generator Kinds')) throw new Error('Dungeon catalog generation failed');

  for (const k of dungeonKinds) {
    const startTime = Date.now();
    const result = (await planDungeon({
      kind: k.id,
      seed: 'dungeon-seed-42',
      width: 64,
      height: 64,
    })).over(wholeArea(64, 64));
    const elapsed = Date.now() - startTime;

    const rooms = result.collections.rooms?.items ?? [];
    const corridors = result.collections.corridors?.items ?? [];
    const critical = rooms.filter((r) => r.data?.isOnCriticalPath).length;
    const hidden = rooms.filter((r) => r.data?.hidden).length;
    const floorCells = countOn(result.channels.floor);
    console.log(`Dungeon [${k.id}]: ${rooms.length} rooms (${critical} critical, ${rooms.length - critical} side, ${hidden} hidden), ${corridors.length} corridor areas, ${result.collections.rooms?.links?.length ?? 0} connections, ${floorCells} floor tiles (${((floorCells / (result.width * result.height)) * 100).toFixed(1)}%), generated in ${elapsed}ms`);

    if (rooms.length === 0) throw new Error(`Dungeon ${k.id} generated 0 rooms`);
    if (floorCells === 0) throw new Error(`Dungeon ${k.id} generated 0 floor cells`);
    if (critical === 0) throw new Error(`Dungeon ${k.id} has 0 critical path rooms`);
  }

  console.log('\nAll shaper and dungeon tests passed successfully.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
