import { blankStory } from '@shared/story'
import { CORE_MODULES } from '@shared/toolnames'
import { linkFor } from '@shared/text'
import { SHEET_DEFAULT_FIELDS } from '@shared/worldNpcs'
import { importedData } from '@shared/imported'
import { ST_CARD_TEXTS, stCardBox, stCardEntryId, stCardText, type StCard, type StCardText } from '@shared/stCard'
import { ST_NEW_AGENT, type StCardImport, type StPresetImport, type StPresetImported } from '@shared/sillytavern'
import { knowledgeRef } from '@shared/worldKnowledge'
import type { AgentDraft, AgentProfile, CharacterSheet, ChatTemplate, ModelConfig } from '@shared/types'
import type { StoryMemory } from '@shared/story'
import { data } from '../data/hub'
import { saveSheet, setSheetImage } from '../library/sheets'
import { resolveEntry, USER } from '../library/kinds'
import { tags as tagStore } from '../library/tags'
import { knowledge } from '../worlds/knowledge'
import { noteFailure } from '../util/report'

/** What the import needs from the rest of the engine, so model and agent changes go through their own owners. */
export interface StImportDeps {
  setModelConfig(id: string, patch: ModelConfig): void
  setModelTemplate(id: string, choice: ChatTemplate): void
  getAgent(id: string): AgentProfile
  saveAgent(draft: AgentDraft): AgentProfile
}

const APP = 'SillyTavern'

/** Makes a page, giving it the next free name when the one it wants is taken, so a clash never blocks an import. */
function createImportedPage(title: string, body: string, parent: string | null, source: string): { id: string; title: string } {
  let last: unknown = null
  for (let n = 1; n <= 50; n++) {
    const name = n === 1 ? title : `${title} ${n}`
    try {
      const page = data.pages.create({ title: name, body, fields: [], type: null, parent, fixedParent: true, data: importedData({ app: APP, source }) })
      return { id: page.id, title: page.title }
    } catch (err) {
      last = err
    }
  }
  throw last instanceof Error ? last : new Error(`Could not make a page called ${title}.`)
}

/**
 * Imports one part of a SillyTavern preset. Pages are made first and taken back out if anything after
 * them fails, so an import lands whole or not at all. Imported text only ever reaches an agent as links
 * to its pages, which Seven reads to the agent inside a fence that marks them as imported.
 */
export function importStPreset(input: StPresetImport, deps: StImportDeps): StPresetImported {
  const { target } = input
  const done: string[] = []
  const made: { id: string; title: string; link: boolean }[] = []
  try {
    const wanted = input.prompts.filter((p) => p.use === 'page' && p.text.trim())
    const parents = new Map<string, string | null>()
    for (const prompt of wanted) {
      const folder = prompt.folder.trim()
      if (!parents.has(folder)) parents.set(folder, folder ? data.pages.makeFolders(folder) : null)
      const page = createImportedPage(prompt.name.trim() || 'Prompt', prompt.text.trim(), parents.get(folder) ?? null, input.name)
      made.push({ ...page, link: prompt.link })
    }
    if (made.length) done.push(`${made.length} page${made.length === 1 ? '' : 's'}`)

    if (target.modelId && Object.keys(input.config).length) {
      deps.setModelConfig(target.modelId, input.config)
      done.push(`${Object.keys(input.config).length} settings → ${target.modelId}`)
    }
    if (target.modelId && target.template && input.template?.trim()) {
      deps.setModelTemplate(target.modelId, { type: 'jinja', template: input.template })
      done.push(`chat template → ${target.modelId}`)
    }
    if (target.worldId && input.knowledge.length) {
      for (const entry of input.knowledge) knowledge.save(target.worldId, entry, null)
      done.push(`${input.knowledge.length} lorebook entries → ${target.worldId}`)
    }

    const links = made.filter((p) => p.link).map((p) => linkFor('page', data.pages.pathOf(p.id)))
    const block = links.length ? [`## Imported from ${APP}: ${input.name}`, ...links].join('\n') : ''
    let agentId: string | null = null
    if (target.agentId === ST_NEW_AGENT) {
      const agent = deps.saveAgent({
        name: target.newName.trim() || input.name,
        description: `Imported from the ${APP} preset "${input.name}".`,
        modelId: target.modelId ?? null,
        systemPrompt: block,
        sampling: { ...input.sampling },
        workspace: null,
        modules: [...CORE_MODULES, 'ui'],
        permissionMode: 'ask'
      })
      agentId = agent.id
      done.push(`new agent "${agent.name}"`)
    } else if (target.agentId) {
      const { createdAt: _c, updatedAt: _u, ...agent } = deps.getAgent(target.agentId)
      const systemPrompt =
        !block || target.prompt === 'keep' ? agent.systemPrompt : target.prompt === 'append' ? [agent.systemPrompt.trim(), block].filter(Boolean).join('\n\n') : block
      deps.saveAgent({ ...agent, systemPrompt, sampling: { ...agent.sampling, ...input.sampling } })
      agentId = agent.id
      done.push(`${input.name} → ${agent.name}`)
    }
    return { done, pages: made.map((p) => ({ id: p.id, title: p.title })), agentId }
  } catch (err) {
    for (const page of made.reverse()) {
      try {
        data.pages.delete(page.id)
      } catch (undo) {
        noteFailure(undo, 'sillytavern', 'Could not take back a page when the import failed')
      }
    }
    throw err
  }
}

/** The profile cards a card fills, by Seven's sheet field names. Empty ones are left out. */
function cardValues(card: StCard): { fields: string[]; values: Record<string, string> } {
  const values: Record<string, string> = {}
  const put = (field: string, text: string) => {
    if (!field || !text.trim()) return
    values[field] = values[field]?.trim() ? `${values[field].trimEnd()}\n\n${text}` : text
  }
  // Each card text goes to the box the user picked in the importer, or is left out; scenario goes to the story.
  for (const key of Object.keys(ST_CARD_TEXTS) as StCardText[]) {
    if (key === 'scenario') continue
    const box = stCardBox(card, key)
    if (box) put(box, stCardText(card, key))
  }
  // Parts split from JSON-shaped card text go to the boxes the user named; parts sharing a name share a box.
  for (const part of card.parts ?? []) if (!part.off) put(part.field.trim(), part.text)
  const filled = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim()))
  const fields = [...Object.keys(filled), ...SHEET_DEFAULT_FIELDS.filter((f) => !(f in filled))]
  return { fields, values: filled }
}

/**
 * Imports a SillyTavern character card as a character sheet: its profile cards, its scenario as the
 * story's backstory, its lorebook as knowledge (in a world when one is picked, otherwise as the
 * character's own backstory memories), its tags, and its picture as the portrait.
 */
export function importStCard(input: StCardImport): CharacterSheet {
  const { card } = input
  const { fields, values } = cardValues(card)
  const world = input.worldId && input.worldId.trim() ? input.worldId : null
  const now = new Date().toISOString()
  const known: string[] = []
  const memories: StoryMemory[] = []
  for (const entry of card.book) {
    if (world) {
      const saved = knowledge.save(
        world,
        { id: stCardEntryId(card, entry), name: entry.name, text: entry.text, tags: entry.keys.map((k) => k.toLowerCase()), image: null, scope: 'local', updatedAt: Date.now(), ...(entry.constant ? { pinned: true } : {}) },
        null
      )
      known.push(knowledgeRef(world, saved.id))
    } else {
      memories.push({
        id: `st-${stCardEntryId(card, entry)}`,
        category: 'backstory',
        summary: entry.name,
        detail: entry.text,
        tags: entry.keys.map((k) => k.toLowerCase()),
        ...(entry.constant ? { pinned: true } : {}),
        createdAt: now
      })
    }
  }

  let sheet = saveSheet({
    id: null,
    title: card.name,
    fields,
    values,
    story: { ...blankStory(), ...(card.scenario && stCardBox(card, 'scenario') ? { backstorySummary: card.scenario } : {}) },
    ...(known.length || memories.length ? { mind: { ...(known.length ? { knowledge: known } : {}), ...(memories.length ? { memories } : {}) } } : {})
  })

  const tags = [...new Set(card.tags.map((t) => t.toLowerCase()))]
  if (tags.length) {
    try {
      const { kind, id } = resolveEntry(linkFor('sheet', sheet.id), null, USER)
      tagStore.set(kind.kind, id, tags)
    } catch (err) {
      noteFailure(err, 'sillytavern', "Could not tag an imported character's sheet")
    }
  }

  if (input.image) {
    const asset = data.assets.registerBytes(input.image.name.replace(/[^\w.\- ]/g, '_') || 'card.png', Buffer.from(input.image.base64, 'base64'), {
      tool: null,
      sessionId: null,
      original: null
    })
    sheet = setSheetImage(sheet.id, asset.id)
  }
  return sheet
}
