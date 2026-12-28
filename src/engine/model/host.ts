import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { MODEL_WORK_AREA, type ChatServerStatus, type ModelConfig, type ModelEntry, type ModelFacts, type ModelHostState } from '@shared/types'
import type { WorkHandle } from '@shared/work'
import { engineWork } from '../util/work'
import { unsupportedFlags } from '@shared/modelParams'
import { EXTRA_ARGS_KEY, splitCliArgs } from '@shared/modelArgs'
import { removePath, writeUserFile } from '../util/fs'
import { secure } from '../util/secure'
import { noteFailure } from '../util/report'
import { serverArgs, templateFile, type ServerModel } from './params'
import { LlamaServer, type LiveSlotStatus } from './server/process'
import { llamaLimits, serverBuild, serverExe, serverLease, serverVersion } from './server/install'
import type { ApiTarget } from './apiChat'

const SMI_TIMEOUT_MS = 5000
let smiInFlight: Promise<{ used: number; total: number } | null> | null = null

function smiMemory(): Promise<{ used: number; total: number } | null> {
  if (smiInFlight) return smiInFlight
  smiInFlight = new Promise<{ used: number; total: number } | null>((resolve) => {
    execFile('nvidia-smi', ['--query-gpu=memory.used,memory.total', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: SMI_TIMEOUT_MS }, (err, stdout) => {
      const [used, total] = err ? [] : stdout.split(/\r?\n/)[0].split(',').map((v) => Number(v.trim()) * 1024 * 1024)
      resolve(Number.isFinite(used) && Number.isFinite(total) && total > 0 ? { used, total } : null)
    })
  }).finally(() => {
    smiInFlight = null
  })
  return smiInFlight
}

interface Served {
  entry: ModelEntry
  config: ModelConfig
  server: LlamaServer
}

export class ModelHost extends EventEmitter {
  private served: Served | null = null
  private starting: WorkHandle | null = null
  private loading: Promise<void> | null = null
  private loadingId: string | null = null
  private wanted = 0
  private state: ModelHostState = { status: 'unloaded', modelId: null, contextSize: null, error: null, restartNeeded: false }
  private beforeUnloadHooks: Array<(modelId: string, opts?: { suspend?: boolean }) => Promise<void>> = []
  private resumedHooks: Array<() => Promise<void>> = []
  private lendHooks: Array<() => Promise<void>> = []

  constructor(private serverModel: (entry: ModelEntry) => ServerModel) {
    super()
  }

  onBeforeUnload(fn: (modelId: string, opts?: { suspend?: boolean }) => Promise<void>): void {
    this.beforeUnloadHooks.push(fn)
  }

  /** Runs when a model that stepped aside for a picture is back, before anything is asked of it. */
  onResumed(fn: () => Promise<void>): void {
    this.resumedHooks.push(fn)
  }

  /** Runs before something other than a chat uses the model's slot. */
  onLend(fn: () => Promise<void>): void {
    this.lendHooks.push(fn)
  }

  /** Call before prompting the model for anything that is not a chat: the chat in its slot is put away first. */
  async lendSlot(): Promise<void> {
    await this.runHooks(this.lendHooks, "Could not put the chat's cache away before the model was used for something else")
  }

  /** When this run of the server started, which tells one load of a model from the next. */
  get startedAt(): number | null {
    return this.served?.server.startedAt ?? null
  }

  private async runHooks(hooks: Array<() => Promise<void>>, failure: string): Promise<void> {
    for (const hook of hooks) {
      try {
        await hook()
      } catch (err) {
        noteFailure(err, 'models', failure)
      }
    }
  }

  async restartOnActive(): Promise<void> {
    const served = this.served
    if (served && served.server.version !== serverVersion()) await this.load(served.entry, served.config)
  }

  serverTarget(): ApiTarget {
    const s = this.served
    if (!s) throw new Error('No model is loaded. Load one in Models first.')
    return {
      id: s.entry.id,
      spec: { api: 'openai', baseUrl: s.server.baseUrl, model: s.entry.name, hasKey: true },
      key: s.server.key,
      contextSize: s.server.contextSize,
      local: true,
      vision: s.server.args.includes('--mmproj'),
      keepThinking: s.server.args.includes('--reasoning-preserve'),
      noCachePrompt: s.server.args.includes('--no-cache-prompt'),
      onTimings: (timings) => {
        s.server.timings = timings
      }
    }
  }

  needsRestart(config: ModelConfig): boolean {
    const s = this.served
    return s !== null && (s.server.version !== serverVersion() || serverArgs(config, this.serverModel(s.entry)).join('\u0000') !== s.server.args.join('\u0000'))
  }

  checkRestart(config: ModelConfig): void {
    const needed = this.needsRestart(config)
    if (needed !== this.state.restartNeeded) this.setState({ restartNeeded: needed })
  }

  stateKey(): string | null {
    const s = this.served
    return s ? [s.entry.id, s.server.version, ...s.server.args].join('\u0000') : null
  }

  cacheSettings(): { promptCacheEnabled: boolean; cacheReuseTokens: number; cacheRamMb: number } {
    const cfg = this.served?.config
    if (!cfg) return { promptCacheEnabled: true, cacheReuseTokens: 0, cacheRamMb: 8192 }
    return {
      promptCacheEnabled: cfg.cachePrompt !== false,
      cacheReuseTokens: Number(cfg.cacheReuse) || 0,
      cacheRamMb: typeof cfg.cacheRam === 'number' ? cfg.cacheRam : 8192
    }
  }

  async slotStatus(): Promise<LiveSlotStatus | null> {
    return (await this.served?.server.slotStatus().catch(() => null)) ?? null
  }

  /**
   * Saves the slot to `file`. The server writes the whole slot in one task and cannot be stopped or write
   * part of it, so the only way to keep the slot free is to know when its part is over: `onStage` reports
   * 'server-writing' while the slot is busy and 'storing' once only the file copy is left, and the copy is
   * streamed a chunk at a time so a multi-gigabyte state never sits in memory and never blocks the engine.
   */
  async saveState(file: string, onStage?: (stage: 'server-writing' | 'storing') => void, onBytes?: (done: number, total: number) => void): Promise<{ tokens: number | null; sizeBytes: number } | null> {
    if (!this.served) return null
    const { server } = this.served
    const name = `state-${Date.now().toString(36)}.bin`
    const temp = path.join(server.slotDir, name)
    try {
      onStage?.('server-writing')
      const res = await server.slot('save', name)
      onStage?.('storing')
      await secure.copyInAsync(temp, file, onBytes)
      if (!secure.shouldSeal(file)) secure.forget(file)
      const sizeBytes = fs.existsSync(file) ? fs.statSync(file).size : (res.nWritten ?? 0)
      return { tokens: res.nSaved, sizeBytes }
    } finally {
      removePath(temp)
    }
  }

  async loadState(file: string, onBytes?: (done: number, total: number) => void): Promise<{ tokens: number | null } | null> {
    if (!this.served) return null
    const { server } = this.served
    const name = `state-${Date.now().toString(36)}.bin`
    const temp = path.join(server.slotDir, name)
    try {
      await secure.copyOutAsync(file, temp, onBytes)
      const res = await server.slot('restore', name)
      return { tokens: res.nRestored }
    } finally {
      removePath(temp)
    }
  }

  async clearContext(): Promise<void> {
    await this.served?.server.erase()
  }

  get contextSize(): number | null {
    return this.served?.server.contextSize || null
  }

  get gpuLayers(): number | null {
    const offload = this.served?.server.offload
    if (offload) return offload.gpu
    const n = Number(this.served?.config.gpuLayers)
    return Number.isFinite(n) && n >= 0 ? n : null
  }

  getState(): ModelHostState {
    return { ...this.state }
  }

  get loadedId(): string | null {
    return this.served?.entry.id ?? null
  }

  get loadedConfig(): ModelConfig | null {
    return this.served?.config ?? null
  }

  get isLoaded(): boolean {
    return this.served !== null
  }

  facts(): ModelFacts | null {
    if (!this.served) return null
    const { server } = this.served
    const swa = this.served.entry.info?.slidingWindow ?? null
    // --swa-full makes the server keep the whole window, so a sliding window stops limiting what can be cut.
    const swaFull = server.args.includes('--swa-full')
    const swaSize = !swaFull && typeof swa === 'number' && swa > 0 && swa < server.contextSize ? swa : null
    return {
      server: { tag: serverBuild()?.label ?? null, mtp: server.args.some((a) => a.split(',').includes('draft-mtp')), vision: server.args.includes('--mmproj'), device: server.device, offload: server.offload, last: server.timings },
      wrapper: 'llama-server',
      contextSize: server.contextSize,
      trainContextSize: server.trainContextSize ?? 0,
      swaSize,
      // A sliding window or a recurrent state means the cache cannot be cut back freely, so branching off an
      // earlier turn is only cheap where a context checkpoint was kept at that point.
      needsCheckpoints: swaSize !== null || this.served.entry.info?.recurrent === true,
      checkpointMemory: server.checkpointMiB ?? 0
    }
  }

  /** Stops a model that is starting, through its work. */
  private stopStarting(): void {
    if (this.starting) engineWork.cancel(this.starting.id)
  }

  private setState(patch: Partial<ModelHostState>): void {
    this.state = { ...this.state, ...patch }
    this.emit('state', this.getState())
  }

  async load(entry: ModelEntry, config: ModelConfig): Promise<ModelHostState> {
    const ticket = ++this.wanted
    if (this.loading && this.loadingId !== entry.id) this.stopStarting()
    // The load before routes its own failure; this only waits for it to settle.
    while (this.loading) await Promise.allSettled([this.loading])
    if (ticket !== this.wanted) throw new Error(`Loading ${entry.name} was replaced by a newer load.`)
    if (this.served?.entry.id === entry.id && this.state.status === 'ready' && !this.needsRestart(config)) return this.getState()
    this.loading = this.serve(entry, config)
    this.loadingId = entry.id
    try {
      await this.loading
    } finally {
      this.loading = null
      this.loadingId = null
    }
    return this.getState()
  }

  /** Serves `entry`, reported as a model load that can be stopped; a failure is thrown on to the caller, which routes it. */
  private serve(entry: ModelEntry, config: ModelConfig): Promise<void> {
    return engineWork.run({ label: `Loading ${entry.name}`, area: MODEL_WORK_AREA, subject: entry.id, cancellable: true }, (work) => this.serveWith(entry, config, work), true)
  }

  private async serveWith(entry: ModelEntry, config: ModelConfig, work: WorkHandle): Promise<void> {
    await this.unload()
    this.setState({ status: 'loading', modelId: entry.id, contextSize: null, error: null, restartNeeded: false })
    this.starting = work
    try {
      const exe = serverExe()
      const version = serverVersion()
      if (!exe || !version) throw new Error('llama-server is not set up yet. Install or pick a version in Models > llama-server, then load the model again.')
      const model = this.serverModel(entry)
      const args = serverArgs(config, model)
      const userExtraFlags = new Set(splitCliArgs(String(config[EXTRA_ARGS_KEY] ?? '')).filter((a) => /^--?[a-zA-Z]/.test(a)))
      const missing = model.build?.flags
        ? unsupportedFlags(args, model.build.flags).filter((f) => !userExtraFlags.has(f))
        : []
      if (missing.length) throw new Error(`llama-server ${model.build!.label} has no ${missing.join(', ')}. Make another version active in Models > llama-server, or change the model's settings.`)
      if (model.template) writeUserFile(templateFile(model.template), model.template)
      let server: LlamaServer | null = null
      server = await LlamaServer.start({
        exe,
        version,
        modelPath: entry.path,
        args,
        limits: llamaLimits(),
        hold: () => serverLease(version, `Chat model ${entry.name}`),
        signal: work.signal,
        onExit: (message) => {
          if (!server || this.served?.server !== server) return
          this.emit('unloading', entry.id)
          this.served = null
          this.setState({ status: 'error', modelId: null, contextSize: null, error: message, restartNeeded: false })
        }
      })
      this.served = { entry, config, server }
      this.setState({ status: 'ready', contextSize: server.contextSize || null, error: null })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.served = null
      if (work.signal.aborted) {
        this.setState({ status: 'unloaded', modelId: null, contextSize: null, error: null })
        throw new Error(`Loading ${entry.name} was cancelled`)
      }
      this.setState({ status: 'error', error: message })
      throw new Error(`Failed to load ${entry.name}: ${message}`)
    } finally {
      if (this.starting === work) this.starting = null
    }
  }

  async unload(opts?: { suspend?: boolean }): Promise<ModelHostState> {
    this.stopStarting()
    const served = this.served
    if (!served) {
      if (this.state.status !== 'error' && this.state.status !== 'loading') this.setState({ status: 'unloaded', modelId: null, contextSize: null, restartNeeded: false })
      return this.getState()
    }
    for (const hook of this.beforeUnloadHooks) {
      try {
        await hook(served.entry.id, opts)
      } catch (err) {
        noteFailure(err, 'models', 'A pre-unload cache hook failed')
      }
    }
    this.emit('unloading', served.entry.id, opts)
    this.served = null
    try {
      await served.server.stop()
    } finally {
      this.setState({ status: 'unloaded', modelId: null, contextSize: null, error: null, restartNeeded: false })
    }
    return this.getState()
  }

  /**
   * Temporarily unload the active local llama-server to free GPU VRAM without closing mid-turn chat state,
   * returning a callback that reloads the same model and config once the GPU task finishes.
   */
  async suspendForVram(): Promise<(() => Promise<void>) | null> {
    // A load under way routes its own failure; this only waits for it to settle.
    while (this.loading) await Promise.allSettled([this.loading])
    const served = this.served
    if (!served) return null
    const { entry, config } = served
    await this.unload({ suspend: true })
    return async () => {
      await this.load(entry, config)
      await this.runHooks(this.resumedHooks, "Could not give the chat its cache back after the model was reloaded")
    }
  }

  async processing(): Promise<boolean> {
    return (await this.served?.server.processing().catch(() => false)) ?? false
  }

  async chatServer(): Promise<ChatServerStatus | null> {
    const s = this.served
    if (!s) return null
    return {
      modelId: s.entry.id,
      modelName: s.entry.name,
      pid: s.server.pid,
      startedAt: s.server.startedAt,
      version: s.server.version,
      args: s.server.args,
      contextSize: s.server.contextSize,
      device: s.server.device,
      offload: s.server.offload,
      mtp: s.server.args.some((a) => a.split(',').includes('draft-mtp')),
      vision: s.server.args.includes('--mmproj'),
      last: s.server.timings,
      writing: await this.processing(),
      log: s.server.log()
    }
  }

  vram(): Promise<{ used: number; total: number } | null> {
    return smiMemory()
  }

  async dispose(): Promise<void> {
    await this.unload()
  }
}
