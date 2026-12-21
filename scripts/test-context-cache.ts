import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import {
  CHECK_IN_TOOL_SCHEMA,
  cleanupAbortedReply,
  createServerRamTracker,
  prefixCacheKey,
  shouldAttachCheckIn
} from '../src/engine/chat/cacheHelpers'
import { ContextCacheStore } from '../src/engine/chat/cacheStore'
import type { ChatHistoryItem, ModelItem } from '../src/engine/chat/items'

describe('Context cache helpers', () => {
  it('attaches CHECK_IN identically for local chats with tools and remindEvery > 0', () => {
    assert.equal(shouldAttachCheckIn(true, true, undefined, 4), true)
    assert.equal(shouldAttachCheckIn(true, true, 6, 4), true)
    assert.equal(shouldAttachCheckIn(true, true, 0, 4), false)
    assert.equal(shouldAttachCheckIn(false, true, 4, 4), false)
    assert.equal(shouldAttachCheckIn(true, false, 4, 4), false)
    assert.equal(CHECK_IN_TOOL_SCHEMA.params.type, 'object')
  })

  it('produces deterministic prefixCacheKey and invalidates on any component change', () => {
    const tools = { read_file: { description: 'Read a file', params: { type: 'object' } } }
    const k1 = prefixCacheKey('state-a', 'You are Seven.', tools)
    const k2 = prefixCacheKey('state-a', 'You are Seven.', tools)
    assert.equal(k1, k2)
    assert.equal(k1.length, 24)
    assert.notEqual(k1, prefixCacheKey('state-b', 'You are Seven.', tools))
    assert.notEqual(k1, prefixCacheKey('state-a', 'You are Seven!', tools))
    assert.notEqual(k1, prefixCacheKey('state-a', 'You are Seven.', { ...tools, check_in: CHECK_IN_TOOL_SCHEMA }))
  })

  it('pops empty or thought-only aborted model replies while preserving visible text or tool calls', () => {
    const emptyReply: ModelItem = { type: 'model', response: [] }
    const items1: ChatHistoryItem[] = [{ type: 'user', text: 'hi' }, emptyReply]
    assert.equal(cleanupAbortedReply(items1, emptyReply), true)
    assert.equal(items1.length, 1)

    const thoughtOnly: ModelItem = { type: 'model', response: [{ type: 'segment', segmentType: 'thought', text: 'pondering...', ended: false }] }
    const items2: ChatHistoryItem[] = [{ type: 'user', text: 'hi' }, thoughtOnly]
    assert.equal(cleanupAbortedReply(items2, thoughtOnly), true)
    assert.equal(items2.length, 1)

    const partialText: ModelItem = { type: 'model', response: [{ type: 'segment', segmentType: 'thought', text: 'ok', ended: true }, 'Hello'] }
    const items3: ChatHistoryItem[] = [{ type: 'user', text: 'hi' }, partialText]
    assert.equal(cleanupAbortedReply(items3, partialText), false)
    assert.equal(items3.length, 2)

    const withTool: ModelItem = {
      type: 'model',
      response: [{ type: 'functionCall', name: 'read_file', params: { path: 'a.ts' }, result: 'ok' }]
    }
    const items4: ChatHistoryItem[] = [{ type: 'user', text: 'hi' }, withTool]
    assert.equal(cleanupAbortedReply(items4, withTool), false)
    assert.equal(items4.length, 2)
  })

  it('tracks llama-server RAM residency per boot, evictions, and aborted slots', () => {
    const tracker = createServerRamTracker()
    tracker.syncBoot('boot-1')

    // Fresh boot: llama-server RAM is empty, so do NOT skip disk restore.
    assert.equal(tracker.shouldTryRam('s1', 8192), false)

    // After s1 has been processed/restored in this boot, RAM is worth trying.
    tracker.markSeen('s1')
    assert.equal(tracker.shouldTryRam('s1', 8192), true)
    assert.equal(tracker.shouldTryRam('s1', 0), false)

    // Simulate RAM eviction on a later return: low reuse marks s1 as ramMissed.
    tracker.noteRamSkipped('s1')
    tracker.recordTurnReuse('s1', 4000, 100)
    assert.equal(tracker.shouldTryRam('s1', 8192), false)

    // Aborted slot tracking clears on markSeen or forget.
    tracker.markAborted('s1')
    assert.equal(tracker.isAbortedSlot('s1'), true)
    tracker.markSeen('s1')
    assert.equal(tracker.isAbortedSlot('s1'), false)

    // Model reload / server restart resets everything cleanly.
    tracker.markSeen('s2')
    assert.equal(tracker.shouldTryRam('s2', 8192), true)
    tracker.syncBoot('boot-2')
    assert.equal(tracker.shouldTryRam('s2', 8192), false)
  })
})

describe('ContextCacheStore prefix sharing and fork copy', () => {
  it('prefers pure 0-turn prefix caches and supports independent copyCache for forks', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-cache-test-'))
    class TestCacheStore extends ContextCacheStore {
      override storageDir(): string {
        return dir
      }
    }
    try {
      const store = new TestCacheStore((id) => id)
      const p1 = store.binPathFor('s-long')
      const p2 = store.binPathFor('s-pure')
      fs.writeFileSync(p1, Buffer.from('long-chat-kv'))
      fs.writeFileSync(p2, Buffer.from('pure-prefix-kv'))

      store.writeMeta(p1, {
        version: 1,
        sessionId: 's-long',
        sessionTitle: 'Long chat',
        modelId: 'm1',
        modelName: 'Test Model',
        key: 'sk-1',
        history: 'hist-1',
        prefixHashes: ['h1', 'h2'],
        boundaries: [3200, 5000],
        prefixKey: 'pfx-dm-1',
        isPurePrefix: false,
        tokens: 5000,
        encrypted: false,
        savedAt: 1000
      })
      store.writeMeta(p2, {
        version: 1,
        sessionId: 's-pure',
        sessionTitle: 'DM Warmup',
        modelId: 'm1',
        modelName: 'Test Model',
        key: 'sk-1',
        history: 'hist-0',
        prefixHashes: ['h1'],
        boundaries: [3200],
        prefixKey: 'pfx-dm-1',
        isPurePrefix: true,
        tokens: 3200,
        encrypted: false,
        savedAt: 900
      })

      // Even though s-long has more tokens & newer savedAt, findByPrefix prefers pure 0-turn cache.
      const best = store.findByPrefix('pfx-dm-1', 'sk-1', { pureOnly: false, minTokens: 1000, excludeSessionId: 's-new' })
      assert.equal(best?.sessionId, 's-pure')

      // pureOnly ignores non-pure caches when pure cache is excluded.
      const nonePure = store.findByPrefix('pfx-dm-1', 'sk-1', { pureOnly: true, minTokens: 1000, excludeSessionId: 's-pure' })
      assert.equal(nonePure, null)

      // copyCache duplicates the .bin and records independent metadata for the forked session.
      const copied = store.copyCache('s-long', 's-fork', 'Forked chat')
      assert.equal(copied, true)
      assert.equal(store.find('s-fork')?.meta?.sessionTitle, 'Forked chat')
      assert.equal(fs.readFileSync(store.binPathFor('s-fork'), 'utf8'), 'long-chat-kv')

      // Deleting original cache leaves copied fork cache intact.
      store.remove('s-long')
      assert.equal(store.find('s-long'), null)
      assert.equal(store.find('s-fork')?.sessionId, 's-fork')
      assert.equal(fs.existsSync(store.binPathFor('s-fork')), true)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
