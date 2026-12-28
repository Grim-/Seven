import { MOODS, DONE } from '../../engine/present/define'
import { ToolError, optStr, str, type ToolDef } from '../../engine/tools/types'
import { data } from '../../engine/data/hub'
import { agentAccess } from '../../engine/agents/access'
import { canSee, linkPart, partView } from '../../engine/library/kinds'
import type { SceneActor } from '@shared/types'
import { parseSceneScript, type ViewResolveResult } from './parseScene'

function resolveSound(ref: string): string | null {
  const a = data.assets.exists(ref) ? data.assets.get(ref) : data.assets.findByName(ref, (x) => x.kind === 'audio')
  return a && a.kind === 'audio' ? a.id : null
}

export const sceneTool: ToolDef = {
  name: 'scene',
  group: 'story',
  needsWorkspace: false,
  maxRepeats: 1,
  terminal: 'after_text',
  permission: 'none',
  activity: () => 'setting the scene',
  description:
    'Play a dialogue or story scene on stage (or inline in chat) from a plain-text script, one beat per line. Characters matching agents or pages use their portrait and voice automatically.',
  params: {
    type: 'object',
    required: ['script'],
    properties: {
      script: {
        type: 'string',
        description:
          'Plain-text scene, one beat per line. Dialogue: `Name (mood): "Line"` or `Name: Line`. Action: `Name: *action*`. Narration: plain line. Optional cues: `[enter Name]`, `[exit Name]`, `[wait 2s]`, `[shake]`, `[flash #ffffff]`, `[sound name]`, `[show @kind:id]`.'
      },
      title: { type: ['string', 'null'], description: 'Optional scene title' },
      where: { enum: ['stage', 'inline', null], description: 'stage (default) or inline' }
    }
  },
  async execute(params, ctx) {
    const script = str(params, 'script').trim()
    if (!script) {
      throw new ToolError('Give script as plain text, one beat per line, e.g. `Valerius (happy): "Mind the rooftops."`.')
    }
    const kctx = { agentId: ctx.agentId }
    const cast = new Map<string, SceneActor>()
    const actor = (name: string): string => {
      const key = name.toLowerCase()
      if (cast.has(key)) return key
      const agent = agentAccess.list().find((a) => a.name.toLowerCase() === key)
      const page = !agent && canSee('page', kctx) ? data.pages.find(name) : null
      cast.set(key, {
        name: agent?.name ?? page?.title ?? name,
        agentId: agent?.id ?? null,
        image: page?.image ?? null,
        voice: agent?.voice ?? page?.voice ?? null
      })
      return key
    }
    const resolveView = (ref: string): ViewResolveResult => {
      try {
        return { view: partView(ref, linkPart(ref), null, kctx) }
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) }
      }
    }
    const { beats, notes } = parseSceneScript(script, {
      moods: MOODS,
      actor,
      resolveSound,
      resolveView
    })
    if (!beats.length) {
      throw new ToolError('The scene script had no playable beats. Add at least one line of dialogue or narration.')
    }
    const narrator = ctx.agentId ? agentAccess.get(ctx.agentId) : null
    const title = optStr(params, 'title')?.trim() || 'Scene'
    const where = params.where === 'inline' ? 'inline' : 'stage'
    const fields = { title, beats, cast: Object.fromEntries(cast), narrator: { agentId: narrator?.id ?? null, voice: narrator?.voice ?? null } }
    const noteText = notes.length ? ` (${notes.join(' ')})` : ''
    return {
      text: `Scene "${title}" (${beats.length} beats) ${where === 'stage' ? 'played on stage' : 'shown in the chat'}.${noteText} ${DONE}`,
      view: { kind: 'present', title, data: { type: 'scene', fields, where, key: null } }
    }
  }
}
