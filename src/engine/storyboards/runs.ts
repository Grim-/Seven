import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { cleanStoryboardRun, type StoryboardRunRef, type StoryboardRunState } from '@shared/game/storyboards/run'
import { readJson, removePath, writeJson } from '../util/fs'
import { paths } from '../util/paths'
import { saves } from '../worlds/saves'

export type RunRef = StoryboardRunRef

const DIR = path.join(paths.data, 'storyboardRuns')
const SAFE_ID = /^[a-zA-Z0-9_-]+$/

function fileFor(id: string): string {
  if (!SAFE_ID.test(id)) throw new Error(`Bad storyboard run id "${id}"`)
  return path.join(DIR, `${id}.json`)
}

class StoryboardRunStore extends EventEmitter {
  find(ref: RunRef): StoryboardRunState | null {
    if (ref.saveId) return saves.read(ref.saveId)?.storyboardRuns?.[ref.id] ?? null
    const file = fileFor(ref.id)
    return fs.existsSync(file) ? cleanStoryboardRun(readJson<unknown>(file, null)) : null
  }

  put(run: StoryboardRunState): StoryboardRunState {
    const next = { ...run, updatedAt: Date.now() }
    if (next.saveId) {
      saves.change(next.saveId, (s) => ({ ...s, storyboardRuns: { ...(s.storyboardRuns ?? {}), [next.id]: next } }))
    } else {
      fs.mkdirSync(DIR, { recursive: true })
      writeJson(fileFor(next.id), next)
    }
    this.emit('changed', next)
    return next
  }

  remove(run: StoryboardRunState): void {
    if (run.saveId) {
      saves.change(run.saveId, (s) => {
        const { [run.id]: _gone, ...rest } = s.storyboardRuns ?? {}
        return { ...s, storyboardRuns: rest }
      })
    } else {
      const file = fileFor(run.id)
      if (fs.existsSync(file)) removePath(file)
    }
    this.emit('removed', run)
  }

  /** Paused or running runs of a save. */
  forSave(saveId: string): StoryboardRunState[] {
    return Object.values(saves.read(saveId)?.storyboardRuns ?? {})
  }

  /** Every saved run, in every save and every chat, most recently touched first. */
  all(): StoryboardRunState[] {
    return [...saves.list().flatMap((s) => this.forSave(s.id)), ...this.unbound()].sort((a, b) => b.updatedAt - a.updatedAt)
  }

  /** Live runs of a save and/or a chat session, oldest first, for a screen picking up where it left off. */
  waitingFor(filter: { saveId?: string | null; world?: string; sessionId?: string | null }): StoryboardRunState[] {
    return [...(filter.saveId ? this.forSave(filter.saveId) : []), ...this.unbound()]
      .filter((r) => r.status === 'waiting' || r.status === 'running')
      .filter((r) => filter.world === undefined || r.world === filter.world)
      .filter((r) => filter.sessionId === undefined || r.sessionId === (filter.sessionId ?? null))
      .sort((a, b) => a.startedAt - b.startedAt)
  }

  /** Paused or running runs that don't belong to a save (chat runs), optionally for one chat session. */
  unbound(sessionId?: string | null): StoryboardRunState[] {
    if (!fs.existsSync(DIR)) return []
    return fs
      .readdirSync(DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => cleanStoryboardRun(readJson<unknown>(path.join(DIR, f), null)))
      .filter((r): r is StoryboardRunState => r !== null && (sessionId === undefined || r.sessionId === (sessionId ?? null)))
  }
}

export const storyboardRuns = new StoryboardRunStore()
