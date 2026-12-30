import type { CellPreview } from './game/subdivision'
import type { DiscoveredEditorExtension } from './extensions/manifest'
import type { ContentPackCatalog } from './contentPacks'
import type { SaveFolder, SaveFolderAnswer, SaveFolderRow } from './saveFolders'
import type { StCardImport, StPresetImport, StPresetImported } from './sillytavern'
import type { ConversionBackupResult, ConversionChoices, ConversionRunResult, PendingConversion } from './conversions'
import type { CarryAbout, CarryMode, CarryOpened, CarrySource, CarrySummary } from './carry'
import type {
  CopyWorldItemsResult,
  PortabilityEstimate,
  PortabilityFormat,
  PortableExportItemSpec,
  PortableExportRequest,
  PortableExportResult,
  PortableImportRequest,
  PortableImportResult,
  PortablePeekResult,
  PortableSource,
  WorldTransferItem
} from './portability'
import type { DndStats } from './dnd'
import type { ExportChoice, ExportInfo } from './exporting'
import type { Slideshow, SlideshowData } from './slideshow'
import type { Story } from './story'
import type { RelationshipEntry } from './relationships'
import type { Routine, RoutineDraft } from './routines'
import type { TimelineRow } from './timeline'
import type { WorldChanges, WorldEntity, WorldLaunch, WorldMeta, WorldPost, WorldSchema } from './world'
import type { ResolvedWorldEvent, WorldEvent, WorldEventStatus } from './game/worldEvents'
import type { CreatureDisposition, JourneyEntry, JourneyKind, MapData, MapMeta, PlaceVisitor, TokenVisitor, WorldMapUse } from './maps'
import type { Action, ActionResult } from './actions'
import type { ChatElement } from './chatElements'
import type { EffectOutcome, EffectRun, EffectTargetRef, PlacedRef, ViewEvent, VoicedThing } from './effects'
import type { Decision } from './decisions'
import type { CardSwap, DeckOwner, DeckRef } from './cardDecks'
import type { Ambience, AmbienceCue, Theme } from './theme'
import type { Avatar, AvatarInput } from './avatars'
import type { StoredFaction } from './game/factions'
import type { WorldKnowledge } from './worldKnowledge'
import type { PerformOutcome, PerformTarget } from './game/lootView'
import type { ObjectPreview, ObjectPreviewRequest } from './game/objectPreview'
import type { Crossed, CrossingEnd, DestinationRecord, Held } from './game/crossing'
import type { WorldMutation } from './game/mutations'
import type { Storyboard } from './game/storyboards'
import type {
  RunBranchStatus,
  RunCaller,
  RunValue,
  StoryboardRunOutcome,
  StoryboardRunRef,
  StoryboardRunState
} from './game/storyboards/run'
import type { CouncilDecree, EnactedDecreeRecord } from './game/commandTable'
import type { WorldNpc } from './worldNpcs'
import type { Destination, Whereabouts, WorldActor } from './whereabouts'
import type { CharacterHold } from './characterHold'
import type { AvatarRef, BundledTileset, CharacterAvatarLook, CharacterExpressionMedia, CharacterPortraitCrop, ChatWorld, ImageModelInstalledEvent, ResolvedAttribution } from './types'
import type { StoredMapObject } from './game/mapObjects'
import type { StoredLootTable, ResolvedLootDrop } from './game/lootTables'
import type { Almanac, AlmanacEntry, SessionSceneBinding } from './almanac'
import type { WorldBeat, WorldBeatCategory, WorldBeatInput, WorldPulseConfig } from './game/worldPulse'
import type { BattleArenaConfig, BattleSide } from './game/state/battle'
import type { Problem, ProblemReport } from './problems'
import type { RemoteModelInfo } from './remoteModels'
import type {
  KindInfo,
  KindLinkActionInfo,
  PlayerCommand,
  PlayerState,
  CommandArg,
  CommandInfo,
  UserIdentity,
  PendingRequest,
  CommandResult,
  AgentReaction,
  PythonScript,
  VoiceRef,
  StoryAction,
  StorySummary,
  LibraryHit,
  PictureArea,
  LibraryImport,
  EntryPreview,
  LibrarySection,
  ModuleCustomizationPatch,
  ModuleInfo,
  ToolPermission,
  ToolsPrefs,
  WidgetContent,
  WidgetInfo,
  SystemStats,
  ContextPrefs,
  CacheOverview,
  CachePhase,
  BenchAxes,
  BenchBest,
  BenchRun,
  BenchState,
  MachineFacts,
  CacheSaveJob,
  SessionCacheStatus,
  HydrationView,
  AgentDraft,
  PanelItem,
  Backdrop,
  Toolset,
  SkillInfo,
  StatsSummary,
  ChatBackdrops,
  TurnPhase,
  PromptCost,
  AssetMeta,
  CollectionRecord,
  CollectionViewKind,
  Page,
  PageHit,
  PageMeta,
  WorkoutHistory, WorkoutOverview,
  BoardMessage,
  WorkoutPageType,
  Dashboard,
  ContextUsage,
  PromptView,
  ServerStatus,
  ServerBuild,
  InstallHelperState,
  InstallChoice,
  PackListing,
  DeviceLevelId,
  NetworkSettings,
  NetworkStatus,
  PairingInfo,
  ProjectorChoice,
  ModelFacts,
  WidgetLayout,
  WidgetSource,
  ViewOptions,
  FieldChange,
  FieldDef,
  FieldValue,
  AgentProfile,
  AppInfo,
  VaultList,
  ChatMessage,
  EngineStatus,
  ModelConfig,
  ModelConfigResult,
  CustomCommand,
  CharacterMind,
  CharacterSheet,
  RepoEntry,
  ChatTemplate,
  ModelEntry,
  ModelKind,
  HubModel,
  HubFile,
  HubFamily,
  ImageCompanions,
  ImageEditRequest,
  ImageGenerateRequest,
  ImageHistoryEntry,
  ImageHostState,
  ImageModelConfig,
  GeneratedImageResult,
  ModelInfo,
  DownloadItem,
  ThinkingLevel,
  ToolChoiceMode,
  RemoteApi,
  ModelHostState,
  ParamDef,
  SessionMeta,
  SessionPromptOverride,
  SessionSnapshot,
  PermissionMode,
  PermissionRules,
  RewindPreview,
  Settings,
  ShellInfo,
  ToolPart,
  VaultStatus,
  MindOverview,
  Memory,
  Thought,
  JournalEntry,
  MindHit,
  MindPrefs,
  MindIndexing,
  ReasoningStyle,
  TodoItem,
  TodoList,
  ChatSearchHit,
  MemorySearchHit,
  LinkedFolder,
  Reminder,
  ReminderFired,
  WebLogEntry
} from './types'
import type { CompendiumEntry, CompendiumKind, CompendiumRef } from './compendium'
import type { CatalogData, GameDef } from './game/defs/defs'
import type { EntityRecord } from './game/core/GameEntity'
import type { BlueprintRow, BlueprintSource } from './game/blueprints'
import type { ClockState } from './game/core/clock'
import type { GameSave, SaveCreateOptions, SaveMeta, VoyageStep, VoyageView, WorldSaves } from './game/save'
import type { BeingRecord, PresenceRecord } from './game/beings'

type Req<P, R> = { params: P; result: R }

export interface EngineRequests {
  ping: Req<void, { pid: number; at: number }>
  crash: Req<void, boolean>
  'models.list': Req<void, ModelEntry[]>
  'models.scan': Req<{ folders: string[] }, ModelEntry[]>
  'hub.search': Req<{ query: string; family?: HubFamily }, HubModel[]>
  'hub.files': Req<{ repo: string; family?: HubFamily }, HubFile[]>
  'hub.fileInfo': Req<{ repo: string; file: string }, ModelInfo>
  'hub.repoFacts': Req<{ repo: string; updatedAt: number | null }, ModelInfo | null>
  'hub.token.has': Req<void, boolean>
  'hub.token.set': Req<{ token: string | null }, boolean>
  'downloads.list': Req<void, DownloadItem[]>
  'downloads.start': Req<
    {
      repo: string
      file: string
      name: string
      folder: string
      total: number
      files?: import('./types').DownloadBundleFile[]
      imageConfig?: Partial<ImageModelConfig>
      targetModelId?: string
      expectedKind?: ModelKind
    },
    DownloadItem[]
  >
  'downloads.pause': Req<{ id: string }, DownloadItem[]>
  'downloads.resume': Req<{ id: string }, DownloadItem[]>
  'downloads.cancel': Req<{ id: string }, DownloadItem[]>
  'downloads.clear': Req<void, DownloadItem[]>
  'models.add': Req<{ path: string }, ModelEntry>
  'models.remote.save': Req<{ id: string | null; name: string; api: RemoteApi; baseUrl: string | null; model: string; key: string | null; contextSize: number | null; category?: RemoteModelInfo['category'] | null }, ModelEntry>
  'models.remote.test': Req<{ id: string }, string>
  'models.remote.probe': Req<{ id?: string | null; api: RemoteApi; baseUrl: string | null; model: string; key: string | null; contextSize: number | null; category?: RemoteModelInfo['category'] | null }, { ok: boolean; reply?: string; error?: string; models: RemoteModelInfo[] }>
  'models.remote.models': Req<{ id?: string | null; api: RemoteApi; baseUrl: string | null; key: string | null }, RemoteModelInfo[]>
  'models.remove': Req<{ id: string }, boolean>
  'models.state': Req<void, ModelHostState>
  'models.load': Req<{ id: string }, ModelHostState>
  'models.fillInfo': Req<void, void>
  'models.unload': Req<void, ModelHostState>
  'models.favourite': Req<{ id: string; on: boolean }, ModelEntry[]>
  'models.kind': Req<{ id: string; kind: ModelKind | null }, ModelEntry[]>
  'machine.facts': Req<{ refresh?: boolean }, MachineFacts>
  'bench.state': Req<void, BenchState>
  'bench.start': Req<{ modelId: string; axes: BenchAxes }, BenchRun>
  'bench.stop': Req<void, boolean>
  'bench.list': Req<void, BenchRun[]>
  'bench.best': Req<void, BenchBest[]>
  'bench.remove': Req<{ id: string }, BenchRun[]>
  'bench.clear': Req<void, BenchRun[]>
  'system.stats': Req<void, SystemStats>
  'credits.list': Req<void, ResolvedAttribution[]>
  'models.params': Req<void, ParamDef[]>
  'models.config.get': Req<{ id: string }, ModelConfig>
  'models.config.set': Req<{ id: string; patch: ModelConfig }, ModelConfigResult>
  'models.config.reset': Req<{ id: string }, ModelConfigResult>
  'models.projector.get': Req<{ id: string }, ProjectorChoice>
  'models.projector.set': Req<{ id: string; projector: string | null }, ProjectorChoice>
  'models.imageConfig.get': Req<{ id: string }, ImageModelConfig>
  'models.imageConfig.set': Req<{ id: string; patch: Partial<ImageModelConfig> }, ImageModelConfig>
  'models.imageConfig.reset': Req<{ id: string }, ImageModelConfig>
  'models.imageConfig.autoMatch': Req<{ id: string }, ImageModelConfig>
  'models.imageCompanions': Req<void, ImageCompanions>
  'models.loraTriggers.set': Req<{ id: string; triggers: string[] }, string[]>
  'models.defaultImage.get': Req<void, string | null>
  'models.defaultImage.set': Req<{ id: string | null }, string | null>
  'image.status': Req<void, ImageHostState>
  'image.load': Req<{ id: string }, ImageHostState>
  'image.unload': Req<void, ImageHostState>
  'image.generate': Req<ImageGenerateRequest, GeneratedImageResult>
  'image.edit': Req<ImageEditRequest, GeneratedImageResult>
  'image.cancel': Req<void, boolean>
  'image.expandPrompt': Req<{ mode: 'prompt' | 'negative'; prompt: string; negativePrompt?: string; loras?: string[]; imageModel?: string }, string>
  'image.history.list': Req<void, ImageHistoryEntry[]>
  'image.history.remove': Req<{ id: string; deleteAsset?: boolean }, ImageHistoryEntry[]>
  'image.history.clear': Req<void, ImageHistoryEntry[]>
  'models.template.get': Req<{ id: string }, ChatTemplate>
  'models.template.set': Req<{ id: string; choice: ChatTemplate }, ChatTemplate>
  'agents.list': Req<void, AgentProfile[]>
  'agents.get': Req<{ id: string }, AgentProfile>
  'agents.save': Req<AgentDraft, AgentProfile>
  'agents.delete': Req<{ id: string; folder: 'keep' | 'delete' }, boolean>
  'agents.presets': Req<{ role?: string }, { id: string; moduleId: string; role: string; name: string; description: string; installed: boolean }[]>
  'agents.ensurePreset': Req<{ id: string }, AgentProfile>
  'sessions.list': Req<void, SessionMeta[]>
  'sessions.create': Req<{ agentId: string; incognito?: boolean }, SessionMeta>
  'sessions.setAgent': Req<{ id: string; agentId: string }, SessionMeta>
  'sessions.setIncognito': Req<{ id: string; incognito: boolean }, SessionMeta>
  'sessions.open': Req<{ id: string }, SessionSnapshot>
  'sessions.send': Req<{ id: string; text: string; attachments?: string[]; elements?: ChatElement[] }, { userMessageId: string; assistantMessageId: string }>
  'sessions.abort': Req<{ id: string }, boolean>
  'sessions.rename': Req<{ id: string; title: string }, SessionMeta>
  'sessions.delete': Req<{ id: string }, boolean>
  'ui.respond': Req<{ id: string; value: unknown }, boolean>
  'vault.setKey': Req<{ key: string | null }, VaultStatus>
  'vault.status': Req<void, VaultStatus>
  'vault.migrate': Req<void, { sealed: number; removed: number }>
  'data.check': Req<void, { checked: number; sealed: number; plain: number; failed: { file: string; error: string }[] }>
  'mind.overview': Req<{ agentId: string }, MindOverview>
  'mind.memories': Req<{ agentId: string }, Memory[]>
  'mind.remember': Req<{ agentId: string; id: string | null; text: string; pinned: boolean }, Memory>
  'mind.forget': Req<{ agentId: string; id: string }, boolean>
  'mind.thoughts': Req<{ agentId: string; month: string | null }, { months: string[]; month: string | null; thoughts: Thought[] }>
  'mind.forgetThought': Req<{ agentId: string; id: string }, boolean>
  'mind.forgetJournal': Req<{ agentId: string; id: string }, boolean>
  'mind.journal': Req<{ agentId: string; month: string | null }, { months: string[]; month: string | null; entries: JournalEntry[] }>
  'mind.search': Req<{ agentId: string; query: string; limit?: number }, MindHit[]>
  'mind.prefs.get': Req<void, MindPrefs & { loaded: boolean; error: string | null }>
  'mind.prefs.set': Req<Partial<MindPrefs>, MindPrefs & { loaded: boolean; error: string | null }>
  'styles.list': Req<void, ReasoningStyle[]>
  'commands.custom.list': Req<void, CustomCommand[]>
  'commands.custom.save': Req<{ id: string | null; name: string; summary: string; prompt: string; args?: CommandArg[] }, CustomCommand>
  'commands.custom.delete': Req<{ id: string }, boolean>
  'styles.save': Req<{ id: string | null; name: string; instruction: string; voices: { label: string; line: string }[]; constraints?: string }, ReasoningStyle>
  'styles.delete': Req<{ id: string }, boolean>
  'sessions.refreshInstructions': Req<{ id: string }, boolean>
  'sessions.saveCache': Req<{ id: string }, { ok: boolean; tokens: number | null; sizeBytes: number; filePath: string | null }>
  'sessions.startedWriting': Req<{ id: string }, void>
  'sessions.warmCache': Req<{ id: string; save?: boolean }, { ok: boolean; cachedTokens: number; evaluatedTokens: number; saved: boolean; sizeBytes: number | null }>
  'sessions.restoreCache': Req<{ id: string }, { ok: boolean; match: string; tokens: number | null }>
  'sessions.cacheStatus': Req<{ id: string }, SessionCacheStatus>
  'sessions.hydration': Req<{ id: string }, HydrationView>
  'cache.overview': Req<void, CacheOverview>
  'cache.delete': Req<{ sessionId: string }, boolean>
  'cache.clear': Req<void, { removed: number }>
  'cache.clearLive': Req<void, boolean>
  'cache.cancelSave': Req<{ sessionId: string }, boolean>
  'sessions.context': Req<{ id: string }, { usage: ContextUsage | null; instructionsChanged: boolean }>
  'agents.contextUsage': Req<{ agentId: string }, ContextUsage | null>
  'sessions.prompt': Req<{ id: string | null; agentId: string }, PromptView>
  'agents.promptCost': Req<{ draft: AgentDraft }, PromptCost>
  /** Estimated tokens of each agent's whole hydrated prompt, by agent id; every agent when no ids are given. */
  'agents.promptTokens': Req<{ agentIds?: string[] }, Record<string, number>>
  'weblog.list': Req<void, WebLogEntry[]>
  'modules.pageView': Req<{ pageId: string; part: string | null }, { html: string; values: unknown; module: string } | null>
  'modules.pageAction': Req<{ pageId: string; name: string; payload: unknown }, { message: string | null }>
  'skills.list': Req<void, SkillInfo[]>
  'skills.read': Req<{ name: string }, string>
  'skills.write': Req<{ name: string; text: string }, SkillInfo>
  'skills.delete': Req<{ name: string }, boolean>
  'skills.template': Req<void, string>
  'toolsets.list': Req<void, Toolset[]>
  'toolsets.save': Req<Partial<Toolset> & { name: string }, Toolset>
  'toolsets.delete': Req<{ id: string }, Toolset[]>
  'worlds.list': Req<void, WorldMeta[]>
  'worlds.create': Req<{ name: string; schema?: WorldSchema | null }, WorldMeta>
  'worlds.createPreset': Req<{ preset: 'crucible_spire'; name?: string }, WorldMeta>
  'worlds.rename': Req<{ id: string; name: string }, WorldMeta>
  'worlds.duplicate': Req<{ id: string; name: string }, WorldMeta>
  'worlds.delete': Req<{ id: string }, boolean>
  'worlds.schema': Req<{ id: string }, WorldSchema>
  'worlds.saveSchema': Req<{ id: string; schema: WorldSchema }, WorldMeta>
  'worlds.records': Req<{ id: string; type: string; layer?: 'template' | 'play' }, Record<string, WorldEntity>>
  'worlds.changes': Req<{ id: string; type: string; layer?: 'template' | 'play' }, Record<string, WorldChanges>>
  'worlds.setPulseConfig': Req<{ id: string; config: Partial<WorldPulseConfig> | null }, WorldMeta>
  'worlds.pulse.record': Req<{ saveId: string; beat: WorldBeatInput }, WorldBeat | null>
  'worlds.pulse.get': Req<{ saveId: string; seq: number }, WorldBeat | null>
  'worlds.pulse.query': Req<{ saveId: string; placeKey?: string; actorId?: string; originKind?: WorldBeat['origin']['kind']; category?: WorldBeatCategory; sinceSeq?: number; limit?: number }, WorldBeat[]>
  /** Where the Places are on every world's copies of a Map Studio map, or, with a world, on that one of its own maps. */
  'maps.spawns': Req<{ id: string; world?: string | null },{ place: string; spot: import('./maps').MapSpot; world: string }[]>
  'maps.list': Req<void, MapMeta[]>
  'worlds.usingMap': Req<{ id: string }, string[]>
  'worlds.setPlayer': Req<{ id: string; sheet: string | null }, WorldMeta>
  'worlds.addCharacter': Req<{ id: string; sheet: string; map: string | null }, void>
  'worlds.removeCharacter': Req<{ sheet: string }, void>
  'worlds.ofSheet': Req<{ sheet: string }, string | null>
  'worlds.whereabouts': Req<{ sheet: string }, Whereabouts | null>
  'worlds.destinations': Req<void, Destination[]>
  'worlds.actors': Req<{ world?: string | null }, WorldActor[]>
  'worlds.moveCharacter': Req<{ sheet: string; world: string; map: string; place: string }, Whereabouts | null>
  'worldEvents.list': Req<{ worldId?: string | null } | void, ResolvedWorldEvent[]>
  'worldEvents.get': Req<{ id: string; worldId?: string | null }, ResolvedWorldEvent>
  'worldEvents.save': Req<{ event: WorldEvent; previousId?: string | null }, WorldEvent>
  'worldEvents.delete': Req<{ id: string; worldId?: string | null }, boolean>
  'worldEvents.setStatus': Req<{ id: string; status: WorldEventStatus; worldId?: string | null }, ResolvedWorldEvent>
  'worldEvents.resolve': Req<{ id: string; worldId?: string | null; outcomeId?: string | null; transcriptSummary?: string | null }, ResolvedWorldEvent>
  'conversions.pending': Req<{ domain?: string | null } | void, PendingConversion[]>
  'conversions.backup': Req<{ ids: string[]; target: string }, { files: number; bytes: number }>
  'conversions.run': Req<{ ids: string[]; choices?: ConversionChoices }, ConversionRunResult>
  'worlds.setTags': Req<{ id: string; tags: string[] }, WorldMeta>
  'worlds.setLaunch': Req<{ id: string; launch: Partial<WorldLaunch> }, WorldMeta>
  'worlds.setMainMap': Req<{ id: string; map: string }, WorldMeta>
  'worlds.setKnowledgeCues': Req<{ id: string; on: boolean }, WorldMeta>
  'actions.roll': Req<{ action: Action; character: string | null; pick?: number | null; world?: string | null; deck?: DeckRef | null }, ActionResult>
  'decisions.roll': Req<{ decision: Decision }, Decision>
  'decks.find': Req<{ ref: DeckRef; make?: boolean }, { deck: string | null }>
  'decks.take': Req<{ ref: DeckRef; card: string }, { deck: string }>
  'decks.add': Req<{ ref: DeckRef; card: string; by: number }, { deck: string }>
  'decks.swap': Req<{ ref: DeckRef; swap: CardSwap }, { deck: string }>
  'decks.addSet': Req<{ ref: DeckRef; set: string }, { deck: string }>
  'decks.setOwner': Req<{ deck: string; owner: DeckOwner | null }, boolean>
  'worlds.journey': Req<{ id: string; sheet: string }, JourneyEntry[]>
  'worlds.addJourney': Req<{ id: string; sheet: string; kind: JourneyKind; text: string }, JourneyEntry>
  'places.visitors': Req<{ sheets: string[] }, PlaceVisitor[]>
  'places.tokens': Req<{ world: string; tokens: string[] }, TokenVisitor[]>
  'maps.withPlace': Req<{ world: string; place: string }, import('./mapLayers').WorldMapOutline | null>
  'places.here': Req<{ world: string }, Record<string, PlaceVisitor[]>>
  'maps.create': Req<{ name: string; init?: Partial<Omit<MapData, 'id' | 'name' | 'updatedAt'>> }, MapData>
  'maps.remove': Req<{ id: string }, boolean>
  'maps.previewCells': Req<{ map: MapData; file?: string }, CellPreview>
  'maps.cellLosses': Req<{ map: string; change: import('./game/cellEdits').CellChange }, import('./game/cellLosses').CellLoss[]>
  /** How many chunks a bake holds at once (the `bakeChunkBatch` setting), from main. */
  'maps.setBakeBatch': Req<{ batch: number }, void>
  'maps.outline': Req<{ id: string }, import('./mapLayers').MapOutline | null>
  'maps.made': Req<{ id: string; layer: string; area: import('./graphTypes').GridArea }, import('./mapGen/storedMap').StoredMadeWindow | null>
  'maps.chunks': Req<{ id: string; want: Record<string, string[]> }, Record<string, Record<string, unknown>>>
  /** Some chunks of a map as drawn at middle zoom, per tile layer by chunk key; one with no picture of it as it is now is left out. */
  'maps.chunkPictures': Req<{ id: string; want: Record<string, string[]> }, import('./mapLayers').SavedChunkPictures>
  /** Pictures of one overview level of one map layer of a map, by key (base64 RGBA, `OVERVIEW_PIXELS` a side; null for none). */
  'maps.overview': Req<{ id: string; layer: string; level: number; keys: string[] }, Record<string, string | null>>
  /** Applies a graph to a stored map a batch of chunks at a time, keeping what it replaces so it can be taken back. */
  'maps.applyGraph': Req<import('./mapGen/graphApply').GraphApply, import('./mapGen/graphApply').AppliedChange>
  /** Takes a change back (keeping a record of what it puts back, for redo). */
  'maps.undoChange': Req<{ target: import('./mapGen/mapRef').MapRef; id: string }, import('./mapGen/graphApply').AppliedChange>
  /** Lets go of a change's record. */
  'maps.dropChange': Req<{ id: string }, void>
  /** Saves an edit to a map; `versions` is what each chunk it wrote is now saved as (`HeldMap.saved`). */
  'maps.saveParts': Req<{ edit: import('./mapLayers').MapEdit }, { map: MapData; versions: import('./mapLayers').ChunkVersions }>
  'maps.duplicate': Req<{ id: string; name: string }, MapData>
  'work.list': Req<Record<string, never>, import('./work').WorkItem[]>
  'work.cancel': Req<{ id: string }, boolean>
  /** Takes ended work off the list. */
  'work.dismiss': Req<{ id: string }, boolean>
  'maps.terrainShares': Req<{ id: string; layer: string }, { group: import('./game/mapTerrain').TerrainDomain; percent: number }[] | null>
  'mapGraphs.applyToMap': Req<
    { graphId: string; target: import('./mapGen/mapRef').MapRef; width?: number; height?: number; seed?: string | number },
    string
  >
  'maps.import': Req<{ path: string; map: string | null; subdivision?: import('./game/geography').MapSubdivision }, MapData>
  'maps.ensureDefaultTileset': Req<{ overrideAssetId?: string | null } | void, BundledTileset | null>
  'maps.swapTileset': Req<{ oldImageId: string; replacement: Omit<import('./maps').Tileset, 'id' | 'first'> }, { updatedMaps: number }>
  'extensions.list': Req<void, DiscoveredEditorExtension[]>
  'extensions.install': Req<{ folder: string }, { id: string; name: string }>
  'worlds.mapOutline': Req<{ id: string; map: string }, import('./mapLayers').WorldMapOutline | null>
  'worlds.mapMade': Req<{ id: string; map: string; layer: string; area: import('./graphTypes').GridArea }, import('./mapGen/storedMap').StoredMadeWindow | null>
  'worlds.mapOutlines': Req<{ id: string }, { outlines: import('./mapLayers').WorldMapOutline[]; errors: string[] }>
  'worlds.mapChunks': Req<{ id: string; map: string; want: Record<string, string[]> }, Record<string, Record<string, unknown>>>
  /** Some chunks of a world's map as drawn at middle zoom, as `maps.chunkPictures`. */
  'worlds.mapChunkPictures': Req<{ id: string; map: string; want: Record<string, string[]> }, import('./mapLayers').SavedChunkPictures>
  /** Pictures of one overview level of a world's map, by key, as `maps.overview`. */
  'worlds.mapOverview': Req<{ id: string; map: string; layer: string; level: number; keys: string[] }, Record<string, string | null>>
  /** Gives the world its own copy of a Map Studio map, and of each map it leads to (`maps.brings`); the copy's id, or null when it was stopped. */
  'worlds.addMap': Req<{ id: string; template: string; name?: string | null }, string | null>
  /** The maps adding one to a world brings with it, itself first. */
  'maps.brings': Req<{ id: string }, { id: string; name: string }[]>
  'worlds.renameMap': Req<{ id: string; map: string; name: string }, WorldMapUse>
  /** What on the world's other maps leads to one of its maps. */
  'worlds.leadingTo': Req<{ id: string; map: string }, { map: string; mapName: string; name: string }[]>
  'worlds.dropMap': Req<{ id: string; map: string }, WorldMapUse[]>
  'worlds.refreshMap': Req<{ id: string; map: string; reset: boolean }, WorldMapUse>
  'worlds.outlineUses': Req<{ id: string }, WorldMapUse[]>
  'worlds.standingRegions': Req<{ id: string }, Record<string, string | null>>
  /** What `reader` knows of `world`'s maps in the game `save` (plus any `placed` chart object currently being read). */
  'worldMap.read': Req<{ world: string; reader: string; save?: string | null; placed?: { map: string; id: string } | null }, import('./worldMap/WorldMapRead').WorldMapRead>
  'worlds.placeRegions': Req<{ id: string; layer?: 'template' | 'play' }, Record<string, string | null>>
  'worlds.saveUseOnly': Req<{ id: string; use: WorldMapUse }, WorldMapUse>
  /** Saves an edit to a world's map; `versions` as `maps.saveParts` gives them. */
  'worlds.saveMapParts': Req<{ id: string; use: WorldMapUse; edit: import('./mapLayers').MapEdit; create?: import('./maps').AtlasCreationRecord }, { use: WorldMapUse; versions: import('./mapLayers').ChunkVersions }>
  'worlds.ejectFromMapLayer': Req<{ world: string; map: string; layer: string }, { ejected: number; targetMap: string; targetLayer: string; targetMapName: string }>
  'worlds.makeMapCells': Req<{ id: string; map: string }, WorldMapUse>
  'worlds.worldLayers': Req<{ id: string }, import('./worldLayers').WorldLayerDef[]>
  'worlds.saveWorldLayers': Req<{ id: string; layers: import('./worldLayers').WorldLayerDef[] }, import('./worldLayers').WorldLayerDef[]>
  'worlds.saveStand': Req<{ id: string; map: string; stand: Record<string, import('./maps').Standing> }, void>
  'maps.readers': Req<void, { label: string; extensions: string[] }[]>
  'worlds.put': Req<{ id: string; type: string; key: string; entity: WorldEntity }, boolean>
  'worlds.remove': Req<{ id: string; type: string; key: string }, boolean>
  'worlds.board': Req<{ id: string }, WorldPost[]>
  'worlds.post': Req<{ id: string; author: string; to: string; message: string }, WorldPost>
  'worlds.editPost': Req<{ id: string; index: number; message: string | null }, WorldPost[]>
  'worlds.flags': Req<{ id: string }, Record<string, string | number | boolean>>
  'worlds.setFlag': Req<{ id: string; key: string; value: string | number | boolean | null }, Record<string, string | number | boolean>>
  'worlds.listTransferables': Req<{ world: string }, WorldTransferItem[]>
  'worlds.copyItems': Req<{ entries: string[]; targetWorld: string; replace?: boolean }, CopyWorldItemsResult>
  'factions.list': Req<{ world?: string | null; layer?: 'template' | 'play' } | void, StoredFaction[]>
  'factions.get': Req<{ id: string; world?: string | null; layer?: 'template' | 'play' }, StoredFaction | null>
  'factions.save': Req<{ faction: StoredFaction; world?: string | null; previousId?: string | null }, StoredFaction>
  'factions.delete': Req<{ id: string; world?: string | null }, boolean>
  'factions.seedStarters': Req<{ world: string }, StoredFaction[]>
  'knowledge.list': Req<{ world: string }, WorldKnowledge[]>
  'knowledge.get': Req<{ ref: string }, WorldKnowledge | null>
  'knowledge.save': Req<{ world: string; entry: WorldKnowledge; previousId?: string | null }, WorldKnowledge>
  'knowledge.forSheet': Req<{ sheet: string }, { worlds: { id: string; name: string; entries: WorldKnowledge[] }[] }>
  'knowledge.grant': Req<{ sheet: string; campaign: string | null; ref: string }, boolean>
  'holds.ofSheet': Req<{ sheet: string; campaign: string | null }, { id: string; title: string; hold: CharacterHold }[]>
  'holds.save': Req<{ sheet: string; campaign: string; hold: CharacterHold }, boolean>
  'mapObjects.list': Req<void, StoredMapObject[]>
  'mapObjects.get': Req<{ id: string }, StoredMapObject | null>
  'mapObjects.save': Req<{ object: StoredMapObject; previousId?: string | null }, StoredMapObject>
  'mapObjects.delete': Req<{ id: string }, boolean>
  'lootTables.list': Req<void, StoredLootTable[]>
  'lootTables.get': Req<{ id: string }, StoredLootTable | null>
  'almanacs.list': Req<void, Almanac[]>
  'almanacs.get': Req<{ id: string }, Almanac | null>
  'almanacs.save': Req<{ almanac: Partial<Almanac> & { title?: string }; previousId?: string | null }, Almanac>
  'almanacs.delete': Req<{ id: string }, boolean>
  'almanacs.advanceClock': Req<{ id: string; deltaSeconds?: number; absoluteTime?: number }, Almanac>
  'almanacs.recordEntry': Req<{ id: string; entry: Partial<AlmanacEntry> }, { almanac: Almanac; entry: AlmanacEntry }>
  'almanacs.snapshot': Req<{ id: string }, Almanac | null>
  'almanacs.archiveChat': Req<
    {
      almanacId: string
      sessionId: string
      title?: string
      summary?: string
      outcome?: string
      secret?: string
      notes?: string
      where?: string
      who?: string[]
      threadIds?: string[]
      worldTime?: number | null
      deleteChat?: boolean
    },
    { almanac: Almanac; entry: AlmanacEntry }
  >
  'sessions.setScene': Req<{ id: string; scene: SessionSceneBinding | null }, SessionMeta>
  /** Sets or clears the chat's agent prompt override, then rebuilds its instructions (also for a chat already under way). */
  'sessions.setPromptOverride': Req<{ id: string; override: SessionPromptOverride | null }, SessionMeta>
  'sessions.setDmMode': Req<{ id: string; on: boolean }, SessionMeta>
  'sessions.bindGameplay': Req<
    {
      sessionId?: string
      agentId?: string
      worldId: string
      saveId?: string | null
      mapId?: string | null
      placeKey?: string | null
      playerSheet?: string | null
      title?: string
    },
    SessionMeta
  >
  'sessions.detachGameplay': Req<{ id: string }, SessionMeta>
  'sessions.rolloverGameplay': Req<{ id: string }, SessionMeta>
  'sessions.world': Req<{ id: string }, ChatWorld>
  'sessions.startMetaScene': Req<{ worldId: string; eventId: string; agentId?: string }, SessionMeta>
  'sessions.activeForWorld': Req<{ worldId: string; saveId?: string | null }, SessionMeta | null>
  'lootTables.save': Req<{ table: StoredLootTable; previousId?: string | null }, StoredLootTable>
  'lootTables.delete': Req<{ id: string }, boolean>
  'lootTables.roll': Req<{ id: string }, ResolvedLootDrop>
  'stats.summary': Req<void, StatsSummary>
  'stats.clear': Req<void, void>
  'server.status': Req<void, ServerStatus>
  'server.stop': Req<void, ModelHostState>
  'server.restart': Req<void, ModelHostState>
  'server.build': Req<void, ServerBuild | null>
  'install.helpers': Req<void, { id: string; title: string; about: string }[]>
  'install.state': Req<{ helper: string }, InstallHelperState>
  'install.check': Req<{ helper: string }, InstallHelperState>
  'install.choices': Req<{ helper: string; tag: string }, InstallChoice[]>
  'install.start': Req<{ helper: string; tag: string; build: string; root: string }, InstallHelperState>
  'install.cancel': Req<{ helper: string }, void>
  'install.activate': Req<{ helper: string; version: string; restart: boolean }, InstallHelperState>
  'install.verify': Req<{ helper: string; version: string }, InstallHelperState>
  'install.remove': Req<{ helper: string; version: string }, InstallHelperState>
  'install.addExisting': Req<{ helper: string; folder: string }, InstallHelperState>
  'install.settings': Req<{ helper: string; values: Record<string, unknown> }, InstallHelperState>
  'install.space': Req<{ folder: string }, { free: number | null }>
  'packs.list': Req<{ id: string }, PackListing>
  'packs.set': Req<{ id: string; on: string[] }, PackListing>
  'packs.import': Req<{ file: string }, { title: string }>
  'packs.remove': Req<{ file: string }, void>
  'backdrop.get': Req<{ sessionId: string }, ChatBackdrops>
  'themes.list': Req<void, Theme[]>
  'themes.save': Req<Omit<Partial<Theme>, 'id'> & { id: string | null }, Theme>
  'themes.delete': Req<{ id: string }, boolean>
  'avatars.list': Req<void, Avatar[]>
  'avatars.save': Req<AvatarInput, Avatar>
  'avatars.delete': Req<{ id: string }, boolean>
  'ambience.get': Req<{ sessionId: string }, Ambience>
  'ambience.set': Req<{ sessionId: string; ambience: Partial<Ambience> | null; minutes: number | null }, Ambience>
  'backdrop.set': Req<{ sessionId: string; scope: 'chat' | 'timed'; backdrop: Backdrop | null; minutes?: number }, ChatBackdrops>
  'panel.list': Req<{ sessionId: string }, PanelItem[]>
  'panel.showEntry': Req<{ sessionId: string; entry: string; part: string | null }, string>
  'panel.showWidget': Req<{ sessionId: string; dashboardId: string; widgetId: string }, string>
  'panel.remove': Req<{ sessionId: string; id: string }, boolean>
  'panel.clear': Req<{ sessionId: string; tab: string }, boolean>
  'reminders.list': Req<void, Reminder[]>
  'reminders.cancel': Req<{ id: string }, Reminder[]>
  'reminders.enable': Req<{ id: string; on: boolean }, Reminder[]>
  'reminders.snooze': Req<{ id: string; minutes: number }, Reminder[]>
  'folders.list': Req<void, LinkedFolder[]>
  'folders.save': Req<Partial<LinkedFolder> & { path: string }, LinkedFolder[]>
  'folders.delete': Req<{ id: string }, LinkedFolder[]>
  'search.chats': Req<{ query: string }, { chats: ChatSearchHit[]; locked: boolean }>
  'search.memory': Req<{ query: string }, { memory: MemorySearchHit[]; locked: boolean }>
  'todos.set': Req<{ sessionId: string; items: TodoItem[] }, TodoList>
  'sessions.compact': Req<{ id: string }, { turns: number }>
  'player.report': Req<PlayerState, boolean>
  'commands.list': Req<{ sessionId: string | null; agentId: string }, CommandInfo[]>
  'user.get': Req<void, UserIdentity>
  'ui.pending': Req<void, PendingRequest[]>
  'user.set': Req<Partial<UserIdentity>, UserIdentity>
  'places.get': Req<void, Record<string, unknown>>
  'places.set': Req<{ key: string; value: unknown }, void>
  'commands.run': Req<{ sessionId: string | null; agentId: string; line: string }, CommandResult>
  'tools.list': Req<void, ModuleInfo[]>
  'tools.enable': Req<{ id: string }, ModuleInfo[]>
  'tools.disable': Req<{ id: string }, ModuleInfo[]>
  'tools.reload': Req<{ id: string }, ModuleInfo[]>
  'tools.settings': Req<{ id: string; values: Record<string, unknown> }, ModuleInfo[]>
  'tools.setPermission': Req<{ id: string; tool: string; permission: ToolPermission | null }, ModuleInfo[]>
  'tools.setModulePermission': Req<{ id: string; permission: ToolPermission | null }, ModuleInfo[]>
  'tools.customize': Req<{ id: string; patch: ModuleCustomizationPatch }, ModuleInfo[]>
  'tools.guide': Req<{ id: string }, { markdown: string; live: boolean }>
  'tools.create': Req<{ id: string; name: string; kind: 'tools' | 'mcp' }, ModuleInfo[]>
  'tools.importMcp': Req<{ json: string }, { created: string[]; skipped: string[] }>
  'tools.installZip': Req<{ path: string; replace: boolean }, { installed: string | null; needsReplace: { id: string; name: string; from: string; to: string } | null }>
  'tools.action': Req<{ id: string; name: string }, { message: string | null }>
  'tools.prefs.get': Req<void, ToolsPrefs>
  'tools.prefs.set': Req<Partial<ToolsPrefs>, ToolsPrefs>
  'contextPrefs.get': Req<void, ContextPrefs>
  'contextPrefs.set': Req<Partial<ContextPrefs>, ContextPrefs>
  'sessions.setMode': Req<{ id: string; mode: PermissionMode | null }, SessionMeta>
  'sessions.rewindPreview': Req<{ id: string; messageId: string }, RewindPreview>
  'sessions.rewind': Req<{ id: string; messageId: string }, { text: string; restored: string[] }>
  'sessions.regenerate': Req<{ id: string; messageId: string }, { assistantMessageId: string }>
  'sessions.pickVersion': Req<{ id: string; messageId: string; version: number }, void>
  'sessions.fork': Req<{ id: string; messageId: string; cacheMode?: 'reuse' | 'copy' }, { session: SessionMeta; text: string; cacheHandled: 'copied' | 'reused' | 'none' }>
  'sessions.quickReplies': Req<{ id: string }, { messageId: string; replies: string[] }>
  'sessions.setStyle': Req<{ id: string; style: string | null }, SessionMeta>
  'sessions.setThinking': Req<{ id: string; thinking: ThinkingLevel | null }, SessionMeta>
  'sessions.setToolChoice': Req<{ id: string; toolChoice: ToolChoiceMode | null }, SessionMeta>
  'sessions.editResult': Req<{ id: string; messageId: string; partId: string; text: string }, ToolPart>
  'sessions.editReply': Req<{ id: string; messageId: string; edits: { index: number; text: string }[] }, ChatMessage>
  'permissions.get': Req<void, PermissionRules>
  'permissions.set': Req<PermissionRules, PermissionRules>
  'permissions.defaults': Req<void, PermissionRules>
  'shell.info': Req<void, ShellInfo | null>
  'models.facts': Req<void, ModelFacts | null>
  'board.list': Req<void, BoardMessage[]>
  'dnd.list': Req<{ kind: CompendiumKind }, CompendiumRef[]>
  'dnd.get': Req<{ kind: CompendiumKind; id: string }, { entry: CompendiumEntry; srd: boolean; own: boolean }>
  'dnd.save': Req<{ kind: CompendiumKind; entry: CompendiumEntry; previousId: string | null }, CompendiumEntry>
  'dnd.remove': Req<{ kind: CompendiumKind; id: string }, boolean>
  'game.list': Req<{ type: string }, GameDef[]>
  'game.get': Req<{ type: string; id: string }, GameDef>
  'game.save': Req<{ type: string; def: GameDef; previousId: string | null }, GameDef>
  'game.remove': Req<{ type: string; id: string }, boolean>
  'game.catalog': Req<void, CatalogData>
  'game.joinCharacter': Req<{ sheet: string; template: string }, EntityRecord>
  'game.saveCharacter': Req<{ sheet: string; record: EntityRecord }, EntityRecord>
  'game.leaveCharacter': Req<{ sheet: string }, boolean>
  'saves.advance': Req<{ id: string; seconds: number; source: string; sheets: string[] }, GameSave>
  'saves.shortRest': Req<{ id: string; sheets: string[]; hitDice: Record<string, number> }, GameSave>
  'saves.longRest': Req<{ id: string; sheets: string[] }, GameSave>
  'saves.rest': Req<{
    id: string
    kind: 'short' | 'long'
    sheets?: string[]
    hitDice?: Record<string, number>
    safe?: boolean
    setRespawn?: boolean
    label?: string
    map?: string
    placeKey?: string | null
    spot?: import('./maps').WorldSpot
    costGold?: number
    wellRestedBuff?: string
    ambushChance?: number
    ambushModifier?: number
  }, {
    save: GameSave
    interrupted?: boolean
    ambushed: boolean
    ambushEventId: string | null
    ambushEventTitle: string | null
    wellRestedApplied: boolean
    respawnSet: boolean
    message: string
  }>
  'saves.list': Req<{ world: string }, WorldSaves>
  'saves.all': Req<void, SaveMeta[]>
  /** Where the parties of a world's saves stand on one map layer. */
  'saves.partyMarks': Req<{ world: string; map: string; layer: string }, import('./mapLayers/trim').MapMark[]>
  'saves.get': Req<{ id: string }, GameSave>
  'saves.current': Req<{ world: string }, GameSave | null>
  'saves.create': Req<{ world: string; name: string; copy: boolean; options?: SaveCreateOptions }, GameSave>
  'saves.select': Req<{ world: string; id: string }, GameSave>
  'saves.rename': Req<{ id: string; name: string }, GameSave>
  'saves.remove': Req<{ id: string }, boolean>
  'saves.bring': Req<{ id: string; sheet: string }, GameSave>
  'saves.takeOut': Req<{ sheet: string }, GameSave | null>
  'saves.setParty': Req<{ id: string; members: string[] }, GameSave>
  'saves.addPartyMember': Req<{ id: string; sheet: string; place?: string | null; map?: string | null }, GameSave>
  'saves.removePartyMember': Req<{ id: string; sheet: string }, GameSave>
  'saves.adopt': Req<{ world: string }, GameSave>
  'saves.travel': Req<{ sheet: string; id: string; map: string; place: string }, GameSave>
  /** Stands someone (a map token) at a map's spawn point, else on the open ground nearest its middle. */
  'saves.standAtArrival': Req<{ id: string; map: string; token: string }, GameSave>
  'saves.spawnCreature': Req<{ world: string; map: string; creature: EntityRecord; faction: string; at: import('./maps').MapSpot }, GameSave>
  'saves.updateCreature': Req<{ world: string; creature: EntityRecord; faction?: string }, GameSave>
  'saves.spawnBlueprint': Req<{ world: string; map: string; source: string; id: string; name: string; faction: string; at: import('./maps').MapSpot }, GameSave>
  'worlds.wakeSpawners': Req<{ world: string; map: string; entering?: boolean }, GameSave | null>
  'worlds.navigatePlace': Req<
    { world: string; placeKey: string; doorId?: string; leave?: boolean; travelMinutes?: number; direct?: boolean },
    { mode: 'map' | 'scene' | 'held'; placeKey: string; placeName: string; mapId: string | null; travelMinutes: number; message: string | null; view: ViewEvent[] }
  >
  /** Moves people (left out: the party in play) to a destination without walking there. Fails, moving nobody, when they can't go. */
  'worlds.cross': Req<{ world: string; who?: string[]; to: DestinationRecord; by?: string; seconds?: number }, Crossed | Held>
  /** Puts everyone a crossing moved back where they were; the time it took stays spent. */
  'worlds.takeBackCrossing': Req<{ world: string; id: string }, Pick<Crossed, 'people' | 'map' | 'place'>>
  /** Lets go of every crossing something is holding up in a world: nobody has moved, so they stay where they are. */
  'worlds.dropCrossings': Req<{ world: string }, void>
  'objects.perform': Req<{ world: string; target: PerformTarget; actorSheet: string; verb: string; args?: Record<string, unknown> }, PerformOutcome>
  'objects.preview': Req<ObjectPreviewRequest, ObjectPreview>
  /** This chat speaks as a placed thing (at null: as nobody in particular). Returns its "What you are" and the sheet that voices it. */
  'objects.voice': Req<{ session: string; world: string; at: PlacedRef | null; speakerSheet: string | null }, VoicedThing>
  'storyboards.list': Req<{ world: string }, Storyboard[]>
  'storyboards.get': Req<{ world: string; id: string }, Storyboard | null>
  'storyboards.save': Req<{ world: string; storyboard: Storyboard; previousId?: string | null }, Storyboard>
  'storyboards.saveViewport': Req<
    { world: string; id: string; viewport: import('./game/storyboards').StoryboardViewport },
    boolean
  >
  'storyboards.createStarter': Req<
    {
      world: string
      title?: string
      boardKind?: import('./boards/boardIdentity').EditableBoardKind
      starter?: string
      targetWorldMode?: import('./game/storyboards').TargetWorldMode
      targetWorldId?: string
      presentation?: import('./game/storyboards').StoryboardPresentation
      description?: string
    },
    Storyboard
  >
  'storyboards.delete': Req<{ world: string; id: string }, boolean>
  'storyboards.markCompleted': Req<{ world: string; id: string }, boolean>
  'logicBoards.runLive': Req<
    {
      worldId: string
      boardId: string
      board?: Storyboard | null
      triggererId?: string
      sourceId?: string
      position?: [number, number]
      activeMapRef?: string
      signal?: string
      /** What set this off, one thing after another, so boards and signals cannot set each other off for ever. */
      linkPath?: string[]
      seed?: number
      propertyOverrides?: Record<string, unknown>
    },
    {
      steps: { nodeId: string; kind: string; title: string; status: 'pass' | 'fail' | 'info'; summary: string; outPort?: string }[]
      visitedNodes: string[]
      visitedEdges: string[]
      wires: import('./game/logicBoards/evaluate').LogicWireRead[]
      issues: { nodeId: string; message: string }[]
      stoppedReason: 'completed' | 'step-limit' | 'empty'
      appliedLog: string[]
    }
  >
  'artPresets.list': Req<Record<string, never>, import('./game/storyboards').ArtLayerPreset[]>
  'artPresets.save': Req<{ preset: import('./game/storyboards').ArtLayerPreset; previousId?: string | null }, import('./game/storyboards').ArtLayerPreset>
  'artPresets.delete': Req<{ id: string }, boolean>
  'dialoguePresets.list': Req<Record<string, never>, import('./game/storyboards').DialogueStylePreset[]>
  'dialoguePresets.save': Req<{ preset: import('./game/storyboards').DialogueStylePreset; previousId?: string | null }, import('./game/storyboards').DialogueStylePreset>
  'dialoguePresets.delete': Req<{ id: string }, boolean>
  'lightRigs.list': Req<Record<string, never>, import('./visualEffects').LightRig[]>
  'lightRigs.save': Req<{ rig: import('./visualEffects').LightRig; previousId?: string | null }, import('./visualEffects').LightRig>
  'lightRigs.delete': Req<{ id: string }, boolean>
  'vfx.list': Req<Record<string, never>, import('./vfxGraphs').VfxGraph[]>
  'vfx.get': Req<{ id: string }, import('./vfxGraphs').VfxGraph | null>
  'vfx.save': Req<{ graph: import('./vfxGraphs').VfxGraph; previousId?: string | null }, import('./vfxGraphs').VfxGraph>
  'vfx.delete': Req<{ id: string }, boolean>
  'mapGraphs.list': Req<Record<string, never>, import('./mapGraphs').MapGraph[]>
  'mapGraphs.save': Req<{ graph: import('./mapGraphs').MapGraph }, import('./mapGraphs').MapGraph>
  'mapGraphs.delete': Req<{ id: string }, boolean>
  'storyboards.rollCheck': Req<
    {
      world: string
      actorSheet: string
      checkId: string
      dc: number
      againstMode?: 'dc' | 'creature'
      creatureId?: string
      creatureCheckId?: string
    },
    {
      passed: boolean
      total: number
      roll: number
      bonus: number
      label: string
      dc: number
      opposed?: { name: string; label: string; roll: number; bonus: number; total: number }
    }
  >
  'storyboards.runs.start': Req<
    {
      world: string
      storyboardId?: string
      board?: Storyboard | null
      caller: RunCaller
      sessionId?: string | null
      initialVars?: Record<string, RunValue> | null
      adopt?: boolean
      /** Begin at this node instead of the entry node (editor test runs). */
      startNodeId?: string | null
      /** Cancel any waiting run of this board and start fresh from the current board (editor test runs). */
      restart?: boolean
    },
    StoryboardRunOutcome
  >
  'storyboards.runs.get': Req<{ run: StoryboardRunRef }, StoryboardRunState | null>
  'storyboards.runs.waiting': Req<{ world?: string; sessionId?: string | null }, StoryboardRunState[]>
  'storyboards.runs.all': Req<void, StoryboardRunState[]>
  'storyboards.runs.resume': Req<{ run: StoryboardRunRef; port: string; status?: RunBranchStatus }, StoryboardRunOutcome>
  'storyboards.runs.finishHere': Req<{ run: StoryboardRunRef }, StoryboardRunOutcome>
  'storyboards.runs.cancel': Req<{ run: StoryboardRunRef }, boolean>
  'storyboards.runs.beat': Req<{ run: StoryboardRunRef; line: string }, StoryboardRunState | null>
  'storyboards.runs.setVar': Req<{ run: StoryboardRunRef; key: string; value: RunValue | null }, StoryboardRunState | null>
  'storyboards.runs.addRef': Req<{ run: StoryboardRunRef; entity: string }, StoryboardRunState | null>
  'storyboards.runs.setSession': Req<{ run: StoryboardRunRef; sessionId: string | null }, StoryboardRunState | null>
  'storyboards.runs.patchImage': Req<{ run: StoryboardRunRef; nodeId: string; assetId: string }, StoryboardRunState | null>
  'storyboards.runs.ackCues': Req<{ run: StoryboardRunRef; cueIds: string[] }, StoryboardRunState | null>
  'worlds.applyMutations': Req<
    { world: string; mutations: WorldMutation[]; actorSheet?: string | null },
    { applied: number; log: string[] }
  >
  'decrees.list': Req<{ world: string; factionId?: string | null }, CouncilDecree[]>
  'decrees.save': Req<{ world: string; decree: CouncilDecree; previousId?: string | null }, CouncilDecree>
  'decrees.delete': Req<{ world: string; id: string }, boolean>
  'decrees.enact': Req<
    { world: string; decreeId: string; optionId: string; actorSheet: string; factionId: string },
    { enacted: EnactedDecreeRecord; log: string[]; outcomeNote: string }
  >
  'commandTable.conveneSummit': Req<
    { world: string; actorSheet: string; playerFactionId: string; targetFactionId: string; topic?: string },
    { eventId: string }
  >
  'blueprints.sources': Req<void, BlueprintSource[]>
  'blueprints.search': Req<{ source: string; query: string; limit: number }, BlueprintRow[]>
  'game.misfits': Req<{ sheet: string }, string[]>
  'game.giveItem': Req<{ sheet: string; item: string; count: number; gold: number }, { given: number; gold: number }>
  'game.takeItem': Req<{ sheet: string; item: string; count: number }, number>
  'game.changeHealth': Req<{ sheet: string; delta: number }, { from: number; to: number }>
  'game.changeCreatureHealth': Req<{ world: string; uid: string; delta: number }, { from: number; to: number }>
  'effects.run': Req<EffectRun, EffectOutcome>
  'game.useAbility': Req<{ sheet: string; ability: string; target: EffectTargetRef | null; targets?: EffectTargetRef[]; world: string | null; at: { x: number; y: number } | null; distance: number }, string>
  'game.useItem': Req<{ sheet: string; item: string; target: EffectTargetRef | null; world: string | null; at: { x: number; y: number } | null }, string>
  'battle.start': Req<{ world: string; map: string; initiatorId: string; targetIds: string[]; arena?: BattleArenaConfig | null }, GameSave>
  'battle.join': Req<{ world: string; entries: { id: string; kind: 'sheet' | 'creature'; side?: BattleSide }[] }, GameSave>
  'battle.endTurn': Req<{ world: string }, GameSave>
  'battle.parley': Req<{ world: string; targetId: string; mode: 'truce' | 'recruit'; checkId?: string }, GameSave>
  'battle.flee': Req<{ world: string }, GameSave>
  'battle.end': Req<{ world: string }, GameSave>
  'battle.claimVictory': Req<{ world: string }, GameSave>
  'battle.retry': Req<{ world: string }, GameSave>
  'battle.wakeAtRestPoint': Req<{ world: string }, GameSave>
  'battle.retreat': Req<{ world: string }, GameSave>
  'battle.acceptDefeat': Req<{ world: string }, { save: GameSave; defeatSummary: string }>
  'battle.stepAi': Req<{ world: string; allowParty?: boolean }, GameSave>
  'shops.open': Req<{ world: string; shopKey: string; tableId?: string; staticStock?: string[]; restockIntervalSeconds?: number }, {
    shopKey: string
    tableId: string
    stock: { itemId: string; qty: number }[]
    buyback: { uid: string; itemId: string; label: string; price: number; qty: number }[]
    restockedAt: number
    restockIntervalSeconds: number
    discountBonus: number
    haggledAt: number | null
  }>
  'shops.restock': Req<{ world: string; shopKey: string; tableId?: string; staticStock?: string[] }, {
    shopKey: string
    tableId: string
    stock: { itemId: string; qty: number }[]
    buyback: { uid: string; itemId: string; label: string; price: number; qty: number }[]
    restockedAt: number
    restockIntervalSeconds: number
    discountBonus: number
    haggledAt: number | null
  }>
  'shops.setDiscount': Req<{ world: string; shopKey: string; discountBonus: number; markHaggled?: boolean }, {
    shopKey: string
    tableId: string
    stock: { itemId: string; qty: number }[]
    buyback: { uid: string; itemId: string; label: string; price: number; qty: number }[]
    restockedAt: number
    restockIntervalSeconds: number
    discountBonus: number
    haggledAt: number | null
  }>
  'shops.buy': Req<{ world: string; shopKey: string; sheet: string; itemId: string; qty?: number; buyRate: number }, {
    shop: {
      shopKey: string
      tableId: string
      stock: { itemId: string; qty: number }[]
      buyback: { uid: string; itemId: string; label: string; price: number; qty: number }[]
      restockedAt: number
      restockIntervalSeconds: number
      discountBonus: number
      haggledAt: number | null
    }
    bought: number
    totalCost: number
  }>
  'shops.sell': Req<{ world: string; shopKey: string; sheet: string; itemUid: string; qty?: number; sellRate: number }, {
    shop: {
      shopKey: string
      tableId: string
      stock: { itemId: string; qty: number }[]
      buyback: { uid: string; itemId: string; label: string; price: number; qty: number }[]
      restockedAt: number
      restockIntervalSeconds: number
      discountBonus: number
      haggledAt: number | null
    }
    sold: number
    earned: number
  }>
  'shops.buyback': Req<{ world: string; shopKey: string; sheet: string; buybackUid: string }, {
    shop: {
      shopKey: string
      tableId: string
      stock: { itemId: string; qty: number }[]
      buyback: { uid: string; itemId: string; label: string; price: number; qty: number }[]
      restockedAt: number
      restockIntervalSeconds: number
      discountBonus: number
      haggledAt: number | null
    }
  }>
  'game.awardXp': Req<{ sheet: string; amount: number; reason?: string }, { gained: number; level: number; xp: number; unspent: number }>
  'game.onMove': Req<{ sheet?: string; world?: string; token?: string; distance?: number }, { triggered: string[] }>
  'game.storyTrigger': Req<{ sheet: string; tag?: string; summary: string; detail?: string; flags?: Record<string, unknown> }, { logged: number }>
  'saves.markUsed': Req<{ id: string; trigger: string; flag: string }, GameSave>
  'saves.setFlag': Req<{ id: string; flag: string }, GameSave>
  'saves.findRegion': Req<{ id: string; sheets: string[]; region: string }, GameSave>
  'saves.writeClock': Req<{ id: string; clockId: string; clock: ClockState }, GameSave>
  'beings.list': Req<{ save: string }, BeingRecord[]>
  'beings.get': Req<{ save: string; uid: string }, BeingRecord | null>
  'beings.put': Req<{ save: string; being: BeingRecord }, BeingRecord>
  'beings.move': Req<{ save: string; uid: string; presence: PresenceRecord }, BeingRecord>
  'beings.remove': Req<{ save: string; uid: string }, boolean>
  'forms.change': Req<{ world: string; body: string; form?: string | null }, GameSave>
  'voyage.current': Req<{ world: string }, VoyageView | null>
  'voyage.board': Req<{ world: string; vessel: string }, GameSave>
  'voyage.sail': Req<{ world: string; vessel: string; port: string }, GameSave>
  'voyage.consumeBeat': Req<{ save: string; beat: string }, boolean>
  'voyage.advance': Req<{ world: string; vessel: string }, VoyageStep>
  'voyage.disembark': Req<{ world: string; vessel: string }, GameSave>
  'containment.enter': Req<{ world: string; vessel: string }, GameSave>
  'containment.exit': Req<{ world: string }, GameSave>
  'containment.invoke': Req<{ world: string; vessel: string; being: string }, string>
  'containment.seal': Req<{ world: string; vessel: string; target: string }, GameSave>
  'containment.release': Req<{ world: string; vessel: string; being: string }, GameSave>
  'bonds.call': Req<{ world: string; host: string; bond: string; out: boolean }, GameSave>
  'party.seat': Req<{ world: string; seat: string; controls: string }, GameSave>
  'dnd.import': Req<{ kind: CompendiumKind; json: string; apply: boolean }, { added: string[]; replaced: string[] }>
  'board.add': Req<{ text: string }, BoardMessage>
  'board.update': Req<{ id: string; text: string }, BoardMessage>
  'board.remove': Req<{ id: string }, boolean>
  'workout.overview': Req<void, WorkoutOverview>
  'workout.history': Req<void, WorkoutHistory>
  'workout.log': Req<{ workout: string; date: string; sets: Record<string, number[]> }, string>
  'workout.deleteSession': Req<{ date: string; workout: string | null }, boolean>
  'workout.setLog': Req<{ date: string; exercise: string; workout: string | null; values: number[] }, boolean>
  'workout.deleteDay': Req<{ date: string }, boolean>
  'workout.patchExercise': Req<{ id: string; unit?: string; muscles?: string[] }, boolean>
  'workout.logExercise': Req<{ date: string; exercise: string; workout: string | null; values: number[] }, string>
  'workout.save': Req<{ type: WorkoutPageType; id: string | null; title: string | null; data: unknown }, PageMeta>
  'workout.saveWorkouts': Req<{ json: string }, string[]>
  'workout.workoutsFormat': Req<void, string>
  'workout.saveExercises': Req<{ json: string }, { added: string[]; existing: string[] }>
  'workout.exercisesFormat': Req<void, string>
  'python.scripts': Req<void, PythonScript[]>
  'stories.list': Req<void, StorySummary[]>
  'stories.act': Req<{ id: string; action: StoryAction; note: string | null }, StorySummary>
  'stories.delete': Req<{ id: string }, boolean>
  'python.save': Req<{ id: string | null; name: string; code: string; description: string }, PythonScript>
  'python.delete': Req<{ id: string }, boolean>
  'python.run': Req<{ id: string }, PythonScript>
  'library.read': Req<{ entry: string }, string>
  'library.find': Req<{ query: string; kind: string | null; limit?: number }, LibraryHit[]>
  'library.overview': Req<{ query: string; perKind: number; kind?: string | null; kinds?: string[]; skip?: string[] }, LibrarySection[]>
  'timeline.recent': Req<{ limit: number }, TimelineRow[]>
  'routines.list': Req<void, Routine[]>
  'routines.save': Req<RoutineDraft, Routine>
  'routines.enable': Req<{ id: string; on: boolean }, Routine[]>
  'routines.run': Req<{ id: string }, boolean>
  'library.kinds': Req<void, { kind: string; label: string; description: string; short: string; rollable: boolean; parts: { name: string; description: string }[]; linkActions: KindLinkActionInfo[] }[]>
  'library.kindInfo': Req<void, KindInfo[]>
  'library.reindex': Req<void, boolean>
  'library.guides': Req<void, { id: string; title: string; summary: string }[]>
  'library.rename': Req<{ entry: string; name: string }, string>
  'library.duplicate': Req<{ entry: string }, { kind: string; id: string }>
  'slideshows.save': Req<{ id: string | null; title: string; data: SlideshowData }, Slideshow>
  'carry.save': Req<{ entry: string | null; text: string | null; picture: string; lock: boolean; path: string; framed?: string | null }, void>
  'carry.describe': Req<{ entry: string }, CarryAbout>
  'carry.peek': Req<{ sources: CarrySource[] }, CarrySummary[]>
  'carry.open': Req<{ source: CarrySource; mode: CarryMode }, CarryOpened>
  'portability.describeKind': Req<
    { kind: string },
    {
      kind: string
      label: string
      plural: string
      exportable: boolean
      importable: boolean
      preferBundle: boolean
      bundleNote: string | null
      options: { id: string; label: string; description?: string; defaultValue: boolean }[]
      defaultFace: string | null
      entries: { id: string; title: string; summary: string; face: string | null }[]
    }
  >
  'portability.estimate': Req<
    { items: PortableExportItemSpec[]; text?: string | null; includeDependencies: boolean; format: PortabilityFormat },
    PortabilityEstimate
  >
  'portability.markdown': Req<
    { items: PortableExportItemSpec[]; text?: string | null; includeDependencies: boolean },
    { markdown: string; count: number; skipped: number }
  >
  'portability.export': Req<PortableExportRequest, PortableExportResult>
  'portability.peek': Req<{ sources: PortableSource[]; targetKind?: string | null; password?: string }, PortablePeekResult[]>
  'portability.import': Req<PortableImportRequest, PortableImportResult>
  'contentPacks.catalog': Req<void, ContentPackCatalog>
  'contentPacks.install': Req<{ packIds: string[] }, { installed: string[]; importedFiles: number; failed: { id: string; error: string }[] }>
  'sheets.list': Req<void, CharacterSheet[]>
  'sheets.get': Req<{ id: string }, CharacterSheet>
  'repos.list': Req<void, RepoEntry[]>
  'repos.get': Req<{ id: string }, RepoEntry>
  'repos.save': Req<{ id: string | null; title: string; tags: string[]; scope: 'use' | 'run'; values: string[] }, RepoEntry>
  'sheets.save': Req<{ id: string | null; title: string; fields: string[]; values: Record<string, string>; offPrompt?: string[]; dnd?: DndStats | null; game?: EntityRecord | null; gameRules?: string; faction?: string | null; story?: Story; mind?: CharacterMind | null; relationships?: RelationshipEntry[]; avatar?: Avatar | null; avatarRef?: AvatarRef | null; portraitFlipX?: boolean; portraitFlipY?: boolean; portraitCrop?: CharacterPortraitCrop | null; expressions?: Record<string, CharacterExpressionMedia>; avatarLook?: CharacterAvatarLook | null }, CharacterSheet>
  'sheets.setFaction': Req<{ id: string; faction: string | null }, CharacterSheet>
  'sheets.setImage': Req<{ id: string; image: string | null }, CharacterSheet>
  'st.importPreset': Req<StPresetImport, StPresetImported>
  'st.importCard': Req<StCardImport, CharacterSheet>
  /** Fetches a picture link from a card, only when the user asks, after checking the address and the bytes. */
  'st.fetchCardImage': Req<{ url: string }, { name: string; mime: string; base64: string; bytes: number; url: string }>
  'npcs.list': Req<{ world?: string | null; layer?: 'template' | 'play' } | void, WorldNpc[]>
  'npcs.get': Req<{ id: string; world?: string | null; layer?: 'template' | 'play' }, WorldNpc>
  'npcs.save': Req<{ world: string; npc: Record<string, unknown>; previousId?: string | null }, WorldNpc>
  'npcs.delete': Req<{ world: string; id: string; saveOnly?: boolean }, boolean>
  'npcs.hasOverrides': Req<{ world: string; id: string }, boolean>
  'npcs.stamp': Req<
    {
      world: string
      target: string
      source?: string | null
      count?: number
      name?: string | null
      faction?: string | null
      disposition?: CreatureDisposition
      lootTableId?: string | null
      map?: string | null
      at?: import('./maps').MapSpot | null
      place?: string | null
      actions?: string
      decisions?: string
    },
    { save: GameSave; actorIds: string[]; npcIds: string[] }
  >
  'npcs.writeToTemplate': Req<{ world: string; id: string; asArchetype?: boolean }, WorldNpc>
  'npcs.resetInSave': Req<{ world: string; id: string }, WorldNpc>
  'npcs.copyToSheet': Req<{ world: string; id: string; layer?: 'play' | 'template' }, CharacterSheet>
  'things.promoteToSheet': Req<{ world: string; target: PerformTarget }, CharacterSheet>
  'npcs.copyFromSheet': Req<
    {
      world: string
      sheet: string
      archetype?: boolean
      place?: string | null
      map?: string | null
      faction?: string | null
      customTitle?: string | null
    },
    WorldNpc
  >
  'relations.backs': Req<{ owner: string; refs: string[] }, Record<string, RelationshipEntry | null>>
  'relations.put': Req<{ holder: string; entry: RelationshipEntry }, RelationshipEntry[]>
  'library.rollText': Req<{ text: string }, { text: string; rolled: { token: string; value: string; error?: string }[] }>
  'library.remove': Req<{ entry: string }, boolean>
  'library.clearKind': Req<{ kind: string }, { removed: number; failed: number }>
  'tags.set': Req<{ entry: string; tags: string[] }, string[]>
  'tags.of': Req<{ entry: string }, string[]>
  'tags.list': Req<{ kind: string | null }, { tag: string; count: number }[]>
  'tags.map': Req<void, Record<string, string[]>>
  'library.has': Req<{ kind: string; id: string | null }, boolean>
  'library.resolve': Req<{ entry: string }, { kind: string; id: string }>
  'library.preview': Req<{ entry: string }, EntryPreview>
  'library.fields': Req<{ entry: string }, string[]>
  'library.inside': Req<{ entry: string }, { segment: string; kind: string; title: string; path?: string }[]>
  'library.field': Req<{ entry: string; field: string }, string | null>
  'library.drawable': Req<Record<string, never>, LibraryHit[]>
  'library.draw': Req<{ entry: string; count: number }, string[]>
  'export.describe': Req<{ source: string; args: Record<string, string>; options: Record<string, string> }, ExportInfo>
  'export.build': Req<ExportChoice, { title: string; text: string }>
  'library.exportFolder': Req<{ entries: string[]; kind: string | null; tag: string | null; target: 'obsidian' | 'markdown'; dir: string }, { folder: string; files: number; attachments: number; skipped: string[] }>
  'data.pages.list': Req<void, PageMeta[]>
  'saveFolders.list': Req<void, SaveFolderRow[]>
  'saveFolders.answer': Req<{ target?: string; type?: string | null }, SaveFolderAnswer>
  'saveFolders.set': Req<{ target: string; place: SaveFolder | null }, SaveFolder | null>
  'data.pages.get': Req<{ id: string }, Page>
  'data.pages.find': Req<{ id: string }, Page | null>
  'data.pages.create': Req<{ title: string; body: string; fields: FieldDef[]; type: string | null; parent?: string | null; folder?: string; tags?: string[] }, Page>
  'data.pages.write': Req<{ id: string; title: string | null; body: string | null }, Page>
  'data.pages.append': Req<{ ref: string; text: string }, Page>
  'data.pages.view': Req<{ id: string; view: CollectionViewKind | null }, Page>
  'data.pages.image': Req<{ id: string; image: string | null }, Page>
  'data.pages.voice': Req<{ id: string; voice: VoiceRef | null }, Page>
  'tts.piperVoices': Req<{ folder: string }, { name: string; file: string }[]>
  'tts.piper': Req<{ exe: string; folder: string; voice: string; text: string; rate: number }, string>
  'data.pages.fields': Req<{ id: string; changes: FieldChange[] }, Page>
  'data.pages.delete': Req<{ id: string }, boolean>
  'data.pages.move': Req<{ id: string; parent: string | null }, Page>
  'data.pages.search': Req<{ query: string }, PageHit[]>
  'data.pages.backlinks': Req<{ id: string }, { id: string; title: string }[]>
  'data.records.add': Req<{ pageId: string; values: Record<string, FieldValue>; at: number | null }, CollectionRecord>
  'data.records.update': Req<{ pageId: string; recordId: string; values: Record<string, FieldValue> }, CollectionRecord>
  'data.records.move': Req<{ pageId: string; recordId: string; to: number }, boolean>
  'data.records.delete': Req<{ pageId: string; recordIds: string[] }, string[]>
  'data.assets.list': Req<void, AssetMeta[]>
  'data.assets.get': Req<{ id: string }, AssetMeta>
  'data.assets.find': Req<{ id: string }, AssetMeta | null>
  'data.assets.import': Req<{ paths: string[]; parent?: string | null }, AssetMeta[]>
  'data.pages.makeFolders': Req<{ path: string }, string | null>
  'data.assets.delete': Req<{ id: string }, boolean>
  'data.assets.move': Req<{ id: string; parent: string | null }, AssetMeta>
  'data.assets.path': Req<{ id: string }, string>
  'dashboards.list': Req<void, Dashboard[]>
  'dashboards.home': Req<void, Dashboard>
  'dashboards.create': Req<{ name: string; icon: string | null; onToolbar: boolean }, Dashboard>
  'dashboards.update': Req<{ id: string; name?: string | null; icon?: string | null; color?: string | null; onToolbar?: boolean | null }, Dashboard>
  'dashboards.delete': Req<{ id: string }, boolean>
  'dashboards.reorder': Req<{ ids: string[] }, Dashboard[]>
  'widgets.add': Req<{ dashboardId: string; title: string | null; source: WidgetSource; view: string | null; options: ViewOptions | null }, Dashboard>
  'widgets.update': Req<{ dashboardId: string; widgetId: string; title?: string | null; view?: string | null; options?: ViewOptions | null; source?: WidgetSource | null }, Dashboard>
  'widgets.remove': Req<{ dashboardId: string; widgetId: string }, Dashboard>
  'widgets.place': Req<{ dashboardId: string; things: string[]; at: { x: number; y: number } | null }, Dashboard>
  'widgets.create': Req<{ dashboardId: string; kind: string }, Dashboard>
  'widgets.check': Req<{ title: string | null; source: WidgetSource; view: string | null; options: ViewOptions | null }, WidgetContent>
  'widgets.make': Req<{ kind: string }, WidgetContent>
  'widgets.info': Req<void, WidgetInfo>
  'data.assets.importBytes': Req<{ name: string; base64: string }, AssetMeta>
  'data.assets.setNetwork': Req<{ id: string; on: boolean }, AssetMeta>
  'data.import': Req<{ paths: string[]; parent: string | null }, LibraryImport>
  'data.assets.describe': Req<{ id: string; description: string; areas: PictureArea[] }, AssetMeta>
  'data.assets.setAtlas': Req<{ id: string; atlas: import('./spriteAtlas').SpriteAtlasMeta | null }, AssetMeta>
  'data.assets.replaceFile': Req<{ id: string; sourcePath: string }, AssetMeta>
  'widgets.layout': Req<{ dashboardId: string; layouts: (WidgetLayout & { id: string })[] }, Dashboard>
  'dev.simulateTools': Req<{ sessionId: string; prompt: string; calls: { name: string; args: Record<string, unknown> }[] }, boolean>
}

export type EngineRequestName = keyof EngineRequests
export type EngineParams<K extends EngineRequestName> = EngineRequests[K]['params']
export type EngineResult<K extends EngineRequestName> = EngineRequests[K]['result']

export const ERROR_MARKER = '__sevenError'

export type CodedErrorWire = { [ERROR_MARKER]: { code: string; message: string; request?: string } }

export const LONG_REQUESTS: ReadonlySet<EngineRequestName> = new Set<EngineRequestName>([
  'models.load',
  'models.remote.test',
  'image.load',
  'image.generate',
  'image.edit',
  'install.check',
  'install.start',
  'install.activate',
  'install.verify',
  'install.addExisting',
  'contentPacks.install',
  'server.restart',
  'models.fillInfo',
  'vault.migrate',
  'mind.search',
  'data.check',
  'search.memory',
  'models.scan',
  'hub.search',
  'hub.files',
  'hub.fileInfo',
  'hub.repoFacts',
  'sessions.send',
  'sessions.saveCache',
  'sessions.warmCache',
  'sessions.restoreCache',
  'commands.run',
  'dev.simulateTools',
  'tools.enable',
  'tools.reload',
  'tools.settings',
  'tools.create',
  'tools.importMcp',
  'tools.installZip',
  'tools.prefs.set',
  'tools.action',
  'tools.customize',
  'maps.applyGraph',
  'maps.undoChange',
  'maps.import',
  'maps.previewCells',
  'mapGraphs.applyToMap',
  'worlds.makeMapCells'
])

export interface MainRequests {
  'window.minimize': Req<void, void>
  'window.toggleMaximize': Req<void, boolean>
  'window.close': Req<void, void>
  'window.isMaximized': Req<void, boolean>
  'dialog.openFolder': Req<void, string | null>
  'dialog.openModelFile': Req<void, string | null>
  'dialog.openFiles': Req<void, string[]>
  'dialog.openFile': Req<{ filters: { name: string; extensions: string[] }[] }, string | null>
  'assets.readImage': Req<{ id: string }, { bytes: Uint8Array<ArrayBuffer>; mime: string } | null>
  'asset.open': Req<{ id: string; reveal: boolean }, void>
  'clipboard.write': Req<{ text: string }, void>
  'asset.saveAs': Req<{ id: string; name: string }, string | null>
  'dialog.saveText': Req<{ name: string; text: string }, string | null>
  'dialog.savePath': Req<{ name: string }, string | null>
  'conversions.saveBackup': Req<{ ids: string[]; name: string }, ConversionBackupResult | null>
  'data.backup': Req<void, { path: string; files: number; bytes: number } | null>
  'data.pickBackup': Req<void, { path: string; createdAt: number; encrypted: boolean } | null>
  'vaults.list': Req<void, VaultList>
  'vaults.create': Req<{ name: string; path: string }, VaultList>
  'vaults.add': Req<{ name: string; path: string }, VaultList>
  'vaults.rename': Req<{ path: string; name: string }, VaultList>
  'vaults.remove': Req<{ path: string }, VaultList>
  'vaults.switch': Req<{ path: string }, void>
  'vaults.restore': Req<{ source: string; name: string; path: string }, VaultList>
  'data.clearAll': Req<{ keepSettings: boolean }, void>
  'folder.open': Req<{ path: string }, void>
  'present.page': Req<{ html: string; network?: boolean }, string>
  'settings.get': Req<void, Settings>
  'vault.status': Req<void, VaultStatus>
  'vault.setup': Req<{ passphrase: string }, VaultStatus>
  'vault.unlock': Req<{ passphrase: string }, VaultStatus>
  'vault.lock': Req<void, VaultStatus>
  'settings.set': Req<Partial<Settings>, Settings>
  'app.info': Req<void, AppInfo>
  'app.show': Req<{ sessionId: string | null }, void>
  /** Quits, once the window has asked about anything not saved. */
  'app.quit': Req<void, void>
  /** Whether the window has anything not saved. */
  'app.unsaved': Req<{ any: boolean }, void>
  'engine.status': Req<void, EngineStatus>
  'network.status': Req<void, NetworkStatus>
  'network.set': Req<{ on?: boolean; settings?: Partial<NetworkSettings> }, NetworkStatus>
  'network.password.suggest': Req<void, string>
  'network.password.set': Req<{ password: string }, NetworkStatus>
  'network.certificate.get': Req<void, string | null>
  'network.certificate.renew': Req<void, NetworkStatus>
  'network.unlock': Req<{ address: string }, NetworkStatus>
  'network.pair.start': Req<void, PairingInfo>
  'network.pair.cancel': Req<void, NetworkStatus>
  'network.pair.allow': Req<{ requestId: string }, NetworkStatus>
  'network.pair.deny': Req<{ requestId: string }, NetworkStatus>
  'network.revoke': Req<{ deviceId: string }, NetworkStatus>
  'network.unpairAll': Req<void, NetworkStatus>
  'network.deviceLevel': Req<{ deviceId: string; level: DeviceLevelId }, NetworkStatus>
  'problems.list': Req<void, Problem[]>
  'problems.report': Req<ProblemReport, void>
  'problems.dismiss': Req<{ id: string }, void>
  'problems.clear': Req<void, void>
}

export type MainRequestName = keyof MainRequests
export type MainParams<K extends MainRequestName> = MainRequests[K]['params']
export type MainResult<K extends MainRequestName> = MainRequests[K]['result']

export interface Events {
  'engine.status': EngineStatus
  'vault.changed': VaultStatus
  'mind.changed': { agentId: string }
  'folders.changed': LinkedFolder[]
  'reminders.changed': Reminder[]
  'timeline.changed': null
  'routines.changed': Routine[]
  'reminder.fired': ReminderFired
  'todos.changed': { sessionId: string; list: TodoList }
  'module.view': { id: string }
  'toolsets.changed': { list: Toolset[] }
  'worlds.changed': { id: string }
  'user.changed': UserIdentity
  'maps.changed': { id: string }
  'work.changed': import('./work').WorkItem[]
  'backdrop.changed': { sessionId: string; state: ChatBackdrops }
  'backdrop.app': { backdrop: Backdrop | null }
  'panel.changed': { sessionId: string; items: PanelItem[] }
  'mind.indexing': MindIndexing
  'styles.changed': ReasoningStyle[]
  'commands.changed': CustomCommand[]
  'player.command': PlayerCommand
  'tags.changed': Record<string, never>
  'browser.open': { url: string | null }
  'browser.status': { text: string }
  'model.state': ModelHostState
  'install.changed': { helper: string }
  'packs.changed': Record<string, never>
  'network.changed': NetworkStatus
  'engine.children': { pids: number[] }
  'engine.modelRoutes': { port: number; secret: string }
  'engine.restart': null
  'models.changed': ModelEntry[]
  'downloads.changed': DownloadItem[]
  'agents.changed': AgentProfile[]
  'sessions.changed': SessionMeta[]
  'session.rewritten': { sessionId: string }
  'turn.start': { sessionId: string; userMessage: ChatMessage; assistantMessage: ChatMessage }
  'text.delta': { sessionId: string; messageId: string; text: string }
  'thought.delta': { sessionId: string; messageId: string; text: string }
  'turn.finish': { sessionId: string; message: ChatMessage }
  'message.part': { sessionId: string; messageId: string; part: ToolPart }
  'message.element': { sessionId: string; messageId: string; element: ChatElement }
  'view.events': { sessionId: string; world: string | null; title: string; events: ViewEvent[] }
  'turn.phase': { sessionId: string; messageId: string; phase: TurnPhase }
  /** A chat's cache changed: `phase` is what it is doing now, or null when only the saved caches changed. */
  'cache.state': { sessionId: string | null; phase: CachePhase | null; save: CacheSaveJob | null; restored?: number; restoreTotal?: number }
  'bench.state': BenchState
  'bench.log': { lines: string[] }
  'tool.draft': { sessionId: string; messageId: string; callIndex: number; name: string; chunk: string; done: boolean }
  'tool.output': { sessionId: string; messageId: string; partId: string; chunk: string }
  'ui.notify': { sessionId: string; title: string; message: string }
  'ui.pending': PendingRequest[]
  'engine.problem': ProblemReport
  'problems.changed': Problem[]
  'problem.new': { problem: Problem; shown: boolean }
  'window.maximized': boolean
  'settings.changed': Settings
  'app.focusSession': { sessionId: string }
  'app.quitAsked': Record<string, never>
  'page.changed': { id: string; meta: PageMeta | null }
  'workout.changed': Record<string, never>
  'board.changed': Record<string, never>
  'dnd.changed': Record<string, never>
  'game.changed': Record<string, never>
  'saves.changed': { world: string }
  'factions.changed': Record<string, never>
  'storyboards.changed': Record<string, never>
  'storyboards.runChanged': { run: StoryboardRunState }
  'storyboards.runEnded': StoryboardRunOutcome
  /** An effect to play once on one map: `map` its id, `position` in its pixels. A view of another map leaves it. */
  'play.vfx': { worldId: string; map: string; position: [number, number]; prefabId: string; intensity: number }
  /** What only a Play View open on the world can carry out or show (`playViewEvents`). */
  'play.view': { worldId: string; title: string; view: ViewEvent[] }
  /** Opens a Storyboard; with `run`, shows the run the engine already started. */
  'play.storyboard': { worldId: string; storyboardId: string; run?: StoryboardRunState }
  'play.shop': { worldId: string; title: string; shopKey: string; tableId: string; buyRate: number; sellRate: number }
  'play.rest': { worldId: string; title: string; mode: 'short' | 'long' }
  /** People were sent somewhere by a board or an agent, or something that had them wait let them on or turned them back. */
  'play.crossingEnded': { world: string; by: string; end: CrossingEnd }
  'artPresets.changed': Record<string, never>
  'dialoguePresets.changed': Record<string, never>
  'lightRigs.changed': Record<string, never>
  'vfx.changed': Record<string, never>
  'mapGraphs.changed': Record<string, never>
  'decrees.changed': Record<string, never>
  'npcs.changed': { world: string }
  'knowledge.changed': { world: string }
  'worldEvents.changed': Record<string, never>
  'mapObjects.changed': Record<string, never>
  'lootTables.changed': Record<string, never>
  'almanacs.changed': Record<string, never>
  'themes.changed': Theme[]
  'themes.deleted': { id: string }
  'entry.removed': { kind: string; id: string }
  'kind.removed': { kind: string }
  'avatars.changed': Avatar[]
  'ambience.changed': { sessionId: string; ambience: Ambience }
  'ambience.cue': AmbienceCue
  'python.changed': Record<string, never>
  'stories.changed': Record<string, never>
  'asset.changed': { id: string; meta: AssetMeta | null }
  'dashboard.changed': { id: string; dashboard: Dashboard | null }
  'context.usage': { sessionId: string; usage: ContextUsage }
  'context.compacting': { sessionId: string; active: boolean }
  'tools.changed': ModuleInfo[]
  'agent.reaction': AgentReaction
  'context.compacted': { sessionId: string; trimmed: number; summarised: number }
  'image.changed': ImageHostState
  'image.history.changed': ImageHistoryEntry[]
  'image.modelInstalled': ImageModelInstalledEvent
  'credits.changed': Record<string, never>
}

export type EventName = keyof Events
export type EventMessage = { [K in EventName]: { event: K; payload: Events[K] } }[EventName]

export const Channel = {
  engine: 'seven:engine',
  main: 'seven:main',
  event: 'seven:event'
} as const

export type EngineWireRequest = { id: number; name: EngineRequestName; params: unknown }
export type EngineWireResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string; code?: string }
export type EngineWireMessage = EngineWireResponse | EventMessage

export type BridgeRequest =
  | { id: number; kind: 'engine'; name: EngineRequestName; params: unknown }
  | { id: number; kind: 'main'; name: MainRequestName; params: unknown }

export type BridgeSubscription = { id?: undefined; subscribe: EventName[]; unsubscribe?: EventName[] } | { id?: undefined; subscribe?: EventName[]; unsubscribe: EventName[] }

export type BridgeClientMessage = BridgeRequest | BridgeSubscription

export type BridgeReply = { id: number; result?: unknown; error?: string }

export type BridgeHello = { hello: { level: DeviceLevelId } }

export type BridgeServerMessage = BridgeReply | EventMessage | BridgeHello

export interface SevenApi {
  engine<K extends EngineRequestName>(name: K, params: EngineParams<K>): Promise<EngineResult<K>>
  main<K extends MainRequestName>(name: K, params: MainParams<K>): Promise<MainResult<K>>
  on<K extends EventName>(event: K, callback: (payload: Events[K]) => void): () => void
  pathForFile(file: File): string
}
