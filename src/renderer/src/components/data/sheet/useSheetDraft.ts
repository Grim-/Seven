import { useEffect, useMemo, useRef, useState } from 'react'
import type { CharacterSheet, ImagePromptContext } from '@shared/types'
import { showName } from '@shared/ids'
import { actorEntry } from '@shared/worldNpcs'
import { useAutosavedState, type SaveStatus } from '../../ui'
import { engine, on } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useAgents } from '../../../store/agents'
import { sheetImageContext, useRegisterImageContext } from '../../../lib/imagePromptContext'
import type { SheetDraft } from './facets'

export const CORE_TAB = 'sheet'

function draftOf(s: CharacterSheet): SheetDraft {
  return {
    title: s.title,
    fields: s.fields,
    values: s.values,
    offPrompt: s.offPrompt ?? [],
    dnd: s.dnd,
    story: s.story,
    mind: s.mind ?? null,
    relationships: s.relationships ?? [],
    avatar: s.avatar ?? null,
    avatarRef: s.avatarRef ?? null,
    portraitFlipX: s.portraitFlipX,
    portraitFlipY: s.portraitFlipY,
    portraitCrop: s.portraitCrop,
    expressions: s.expressions ?? {},
    avatarLook: s.avatarLook
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export interface SheetDraftCtl {
  id: string
  draft: SheetDraft
  live: CharacterSheet
  full: CharacterSheet
  change: (next: SheetDraft) => void
  status: SaveStatus
  error: string | null
  flush: () => Promise<unknown>
  image: string | null
  setPicture: (id: string | null) => void
  changedFields: string[]
  changedTabs: string[]
  wornBy: string[]
  context: ImagePromptContext
  preview: string | null
  togglePreview: () => void
}

export function useSheetDraft(start: CharacterSheet): SheetDraftCtl {
  const [live, setLive] = useState<CharacterSheet>(start)
  const saver = useAutosavedState<SheetDraft>(draftOf(start), (d) =>
    engine('sheets.save', {
      id: start.id,
      title: d.title,
      fields: d.fields.filter((x) => x.trim()),
      values: d.values,
      offPrompt: (d.offPrompt ?? []).filter((x) => d.fields.includes(x)),
      dnd: d.dnd,
      story: d.story,
      mind: d.mind ?? null,
      relationships: d.relationships ?? [],
      ...(d.avatar !== undefined && d.avatar !== null ? { avatar: d.avatar } : {}),
      ...(d.avatarRef !== undefined ? { avatarRef: d.avatarRef } : {}),
      portraitFlipX: Boolean(d.portraitFlipX),
      portraitFlipY: Boolean(d.portraitFlipY),
      portraitCrop: d.portraitCrop ?? null,
      expressions: d.expressions ?? {},
      avatarLook: d.avatarLook ?? null
    })
  )
  const draft = saver.value
  const draftRef = useRef(draft)
  draftRef.current = draft
  const liveRef = useRef(live)
  liveRef.current = live
  const statusRef = useRef(saver.status)
  statusRef.current = saver.status

  const [image, setImage] = useState(start.image)
  const [preview, setPreview] = useState<string | null>(null)
  const [changedFields, setChangedFields] = useState<string[]>([])
  const [changedTabs, setChangedTabs] = useState<string[]>([])
  const agents = useAgents((s) => s.list)
  const wornBy = useMemo(() => agents.filter((a) => a.sheet === start.id).map((a) => a.name), [agents, start.id])
  const context = useMemo(() => sheetImageContext({ ...live, ...draft, title: showName(draft.title) }), [live, draft])
  useRegisterImageContext(context)

  useEffect(() => {
    let highlightTimer: ReturnType<typeof setTimeout> | null = null
    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    let alive = true

    const syncFromBackend = () => {
      if (statusRef.current === 'saving') return
      void engine('sheets.get', { id: start.id })
        .then((fresh) => {
          if (!alive || !fresh || statusRef.current === 'saving') return
          const prev = draftRef.current
          const prevLive = liveRef.current
          const diffFields: string[] = []
          const allKeys = new Set([...prev.fields, ...fresh.fields, ...Object.keys(prev.values), ...Object.keys(fresh.values)])
          for (const k of allKeys) {
            if ((prev.values[k] ?? '') !== (fresh.values[k] ?? '') || prev.fields.includes(k) !== fresh.fields.includes(k)) diffFields.push(k)
          }
          const diffTabs: string[] = []
          if (diffFields.length > 0 || prev.title !== fresh.title || !same(prev.story, fresh.story)) diffTabs.push(CORE_TAB)
          if (!same(prev.dnd, fresh.dnd)) diffTabs.push('dnd')
          if (!same(prevLive.game, fresh.game)) diffTabs.push('game')
          if (!same(prev.mind, fresh.mind)) diffTabs.push('mind')
          if (!same(prev.relationships ?? [], fresh.relationships ?? [])) diffTabs.push('relations')
          const visualChanged =
            prevLive.image !== fresh.image ||
            !same(prev.avatar, fresh.avatar) ||
            !same(prev.avatarRef, fresh.avatarRef) ||
            Boolean(prev.portraitFlipX) !== Boolean(fresh.portraitFlipX) ||
            Boolean(prev.portraitFlipY) !== Boolean(fresh.portraitFlipY) ||
            !same(prev.portraitCrop, fresh.portraitCrop) ||
            !same(prev.expressions ?? {}, fresh.expressions ?? {}) ||
            !same(prev.avatarLook, fresh.avatarLook) ||
            prevLive.save !== fresh.save
          if (diffTabs.length === 0 && !visualChanged) return
          setLive(fresh)
          setImage(fresh.image)
          saver.reset(draftOf(fresh))
          if (diffFields.length > 0 || diffTabs.length > 0) {
            setChangedFields(diffFields)
            setChangedTabs(diffTabs)
            if (highlightTimer) clearTimeout(highlightTimer)
            highlightTimer = setTimeout(() => {
              if (!alive) return
              setChangedFields([])
              setChangedTabs([])
            }, 2800)
          }
        })
        .catch(() => undefined)
    }

    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(syncFromBackend, 90)
    }

    const offs = [
      on('page.changed', ({ id: changedId }) => {
        if (changedId === start.id || changedId === `sheet/${start.id}` || changedId === `sheets/${start.id}` || changedId.endsWith(`/${start.id}`)) scheduleSync()
      }),
      on('npcs.changed', scheduleSync),
      on('saves.changed', scheduleSync),
      on('dnd.changed', scheduleSync),
      on('game.changed', scheduleSync),
      on('stories.changed', scheduleSync)
    ]

    return () => {
      alive = false
      if (highlightTimer) clearTimeout(highlightTimer)
      if (debounceTimer) clearTimeout(debounceTimer)
      offs.forEach((off) => off())
    }
  }, [start.id])

  const setPicture = (id: string | null) => {
    setImage(id)
    if (draftRef.current.avatar) {
      saver.set({
        ...draftRef.current,
        avatar: {
          ...draftRef.current.avatar,
          settings: { ...draftRef.current.avatar.settings, picture: id ?? '' },
          updatedAt: Date.now()
        }
      })
    }
    void engine('sheets.setImage', { id: start.id, image: id }).catch(failed('Could not set the portrait'))
  }

  const togglePreview = () => {
    if (preview !== null) return setPreview(null)
    const entry = actorEntry(start.id)
    void saver.flush().then(() =>
      engine('library.read', { entry: `${entry.kind}/${entry.id}` })
        .then(setPreview)
        .catch(failed('Could not build it'))
    )
  }

  const full = useMemo<CharacterSheet>(() => ({ ...live, ...draft, image }), [live, draft, image])

  return {
    id: start.id,
    draft,
    live,
    full,
    change: saver.set,
    status: saver.status,
    error: saver.error,
    flush: saver.flush,
    image,
    setPicture,
    changedFields,
    changedTabs,
    wornBy,
    context,
    preview,
    togglePreview
  }
}
