import type { Storyboard, StoryNode } from '../game/storyboards'
import { createMockLogicServices, evaluateLogicBoard, type LogicEvalIssue, type LogicWireRead } from '../game/logicBoards/evaluate'
import { isTypedLogicGraph, storyboardToLogicGraphDoc } from '../game/logicBoards/graphDoc'

export interface DryRunOptions {
  flags?: Record<string, boolean>
  vars?: Record<string, string>
  /** Mock entity ID that triggered the Logic Board (defaults to `'npc_bandit_01'` to prove Triggerer !== Player!). */
  triggererId?: string
  /** Mock Active Map reference. */
  activeMapRef?: string
  /** Mock trigger coordinates. */
  position?: [number, number]
  /** When true, simulated skill checks pass; when false, they fail. */
  passChecks?: boolean
  maxSteps?: number
  /** The boards this one can call. */
  boards?: readonly Storyboard[]
}

export interface DryRunStep {
  nodeId: string
  kind: string
  title: string
  status: 'pass' | 'fail' | 'info'
  summary: string
  outPort?: string
}

export interface DryRunResult {
  steps: DryRunStep[]
  visitedNodes: string[]
  visitedEdges: string[]
  finalFlags: Record<string, boolean>
  finalVars: Record<string, string>
  stoppedReason: 'completed' | 'cycle-guard' | 'empty'
  /** What each data wire carried. */
  wires?: LogicWireRead[]
  /** What nodes could not do that no step says. */
  issues?: LogicEvalIssue[]
}

export interface BoardBrokenRef {
  nodeId: string
  nodeTitle: string
  kind: 'missing-board'
  refId: string
  message: string
}

/**
 * Pure, side-effect-free Dry-Run evaluator for Logic Boards.
 * Lets creators test branches, flags, checks, and world mutations right inside the graph
 * without mutating any live save or launching a stage.
 */
export function dryRunLogicBoard(board: Storyboard, opts: DryRunOptions = {}): DryRunResult {
  if (isTypedLogicGraph(board)) {
    const mock = createMockLogicServices({
      flags: { ...(opts.flags ?? {}), ...(opts.vars ?? {}) },
      passChecks: opts.passChecks
    })
    const doc = storyboardToLogicGraphDoc(board)
    const res = evaluateLogicBoard(doc, {
      worldId: board.worldId || 'world_preview',
      boardId: board.id,
      activeMapRef: opts.activeMapRef ?? '@active',
      triggererId: opts.triggererId ?? 'entity_triggerer',
      sourceId: 'trigger_zone_preview',
      position: opts.position ?? [12, 8],
      signal: board.trigger?.signals?.[0] ?? '',
      ...(opts.maxSteps ? { maxSteps: opts.maxSteps } : {}),
      boards: (id) => opts.boards?.find((b) => b.id === id) ?? null,
      services: mock.services,
      log: mock.log
    })
    const finalFlags: Record<string, boolean> = {}
    const finalVars: Record<string, string> = {}
    for (const [k, v] of Object.entries(mock.flags)) {
      if (typeof v === 'boolean') finalFlags[k] = v
      else finalVars[k] = String(v)
    }
    return {
      steps: res.steps,
      visitedNodes: res.visitedNodes,
      visitedEdges: res.visitedEdges,
      wires: res.wires,
      finalFlags,
      finalVars,
      stoppedReason: res.stoppedReason === 'step-limit' ? 'cycle-guard' : res.stoppedReason,
      issues: res.issues.filter((i) => !res.steps.some((s) => s.summary.includes(i.message)))
    }
  }

  const flags: Record<string, boolean> = { ...(opts.flags ?? {}) }
  const vars: Record<string, string> = { ...(opts.vars ?? {}) }
  const passChecks = opts.passChecks !== false
  const maxSteps = Math.max(1, opts.maxSteps ?? 64)

  const nodeById = new Map<string, StoryNode>(board.nodes.map((n) => [n.id, n]))
  const steps: DryRunStep[] = []
  const visitedNodes: string[] = []
  const visitedEdges: string[] = []

  let currentId: string | null = board.entryNodeId || board.nodes[0]?.id || null
  if (!currentId || !nodeById.has(currentId)) {
    return { steps, visitedNodes, visitedEdges, finalFlags: flags, finalVars: vars, stoppedReason: 'empty' }
  }

  const visitCounts = new Map<string, number>()

  while (currentId && steps.length < maxSteps) {
    const node = nodeById.get(currentId)
    if (!node) break

    const count = (visitCounts.get(node.id) ?? 0) + 1
    visitCounts.set(node.id, count)
    if (count > 8) {
      steps.push({
        nodeId: node.id,
        kind: node.kind,
        title: node.title || node.kind,
        status: 'fail',
        summary: 'Stopped: loop detected (node visited more than 8 times).'
      })
      return { steps, visitedNodes, visitedEdges, finalFlags: flags, finalVars: vars, stoppedReason: 'cycle-guard' }
    }

    visitedNodes.push(node.id)
    const data = (node.data ?? {}) as Record<string, unknown>
    let outPort = 'next'
    let status: DryRunStep['status'] = 'info'
    let summary = node.title || node.kind

    if (node.kind === 'branch') {
      const flagKey = typeof data.flag === 'string' ? data.flag.trim() : ''
      const op = typeof data.op === 'string' ? data.op : 'is_set'
      const expected = typeof data.expected === 'string' ? data.expected : ''
      const rawVal = flagKey ? (vars[flagKey] ?? (flags[flagKey] ? 'true' : '')) : ''
      const passed = !flagKey
        ? true
        : op === 'is_unset'
          ? !flags[flagKey] && !vars[flagKey]
          : op === 'eq'
            ? rawVal === expected
            : op === 'neq'
              ? rawVal !== expected
              : Boolean(flags[flagKey] || vars[flagKey])
      const hasTrueEdge = board.edges.some((e) => e.fromNodeId === node.id && (e.fromPort === 'true' || e.fromPort === 'false'))
      outPort = hasTrueEdge ? (passed ? 'true' : 'false') : (passed ? 'then' : 'else')
      status = passed ? 'pass' : 'fail'
      summary = flagKey
        ? `Checked "${flagKey}" (${op}) → ${passed ? 'True' : 'False'}`
        : 'Evaluated branch → True'
    } else if (node.kind === 'once') {
      const key = typeof data.onceKey === 'string' && data.onceKey.trim() ? data.onceKey.trim() : `once:${node.id}`
      const already = Boolean(flags[key])
      if (!already) flags[key] = true
      outPort = already ? 'already' : 'first'
      status = already ? 'info' : 'pass'
      summary = already ? `Once "${key}" already ran → already` : `First run for "${key}" → first`
    } else if (node.kind === 'cooldown') {
      const key = typeof data.cooldownKey === 'string' && data.cooldownKey.trim() ? data.cooldownKey.trim() : `cd:${node.id}`
      const cooling = Boolean(flags[key])
      outPort = cooling ? 'cooling' : 'ready'
      status = cooling ? 'fail' : 'pass'
      summary = cooling ? `Cooldown "${key}" active → cooling` : `Cooldown "${key}" ready → ready`
    } else if (node.kind === 'skill_check' || node.kind === 'stat_check' || node.kind === 'char_save_roll') {
      const checkId = typeof data.checkId === 'string' && data.checkId.trim() ? data.checkId.trim() : node.kind
      const dc = typeof data.dc === 'number' ? data.dc : 12
      outPort = passChecks ? 'pass' : 'fail'
      status = passChecks ? 'pass' : 'fail'
      summary = `Simulated ${checkId} DC ${dc} → ${passChecks ? 'Passed' : 'Failed'}`
    } else if (
      node.kind === 'has_component' ||
      node.kind === 'faction_check' ||
      node.kind === 'time_weather_check' ||
      node.kind === 'location_check' ||
      node.kind === 'actor_status_check'
    ) {
      outPort = passChecks ? 'true' : 'false'
      status = passChecks ? 'pass' : 'fail'
      summary = `Simulated ${node.title || node.kind} → ${passChecks ? 'True' : 'False'}`
    } else if (node.kind === 'set_var') {
      const varName = typeof data.varName === 'string' ? data.varName.trim() : ''
      const varOp = typeof data.varOp === 'string' ? data.varOp : 'set'
      const varVal = data.varValue !== undefined ? String(data.varValue) : 'true'
      if (varName) {
        if (varOp === 'add') {
          const cur = Number(vars[varName] ?? 0) || 0
          const delta = Number(varVal) || 1
          vars[varName] = String(cur + delta)
        } else if (varOp === 'clear') {
          delete vars[varName]
          delete flags[varName]
        } else {
          vars[varName] = varVal
          if (varVal === 'true') flags[varName] = true
          else if (varVal === 'false') flags[varName] = false
        }
      }
      status = 'pass'
      summary = varName ? `Set ${varName} = ${vars[varName] ?? '(cleared)'}` : 'Updated variables'
    } else if (node.kind === 'switch_var') {
      const flagKey = typeof data.flag === 'string' ? data.flag.trim() : ''
      const current = flagKey ? (vars[flagKey] ?? (flags[flagKey] ? 'true' : '')) : ''
      const cases = Array.isArray(data.cases)
        ? (data.cases as { id: string; label?: string; value?: string }[])
        : []
      const matched = cases.find((c) => current && c.value === current) ?? (passChecks ? cases[0] : undefined)
      outPort = matched ? `case:${matched.id}` : 'default'
      status = matched ? 'pass' : 'info'
      summary = matched
        ? `Switch "${flagKey || 'value'}" → ${matched.label || matched.id}`
        : `Switch "${flagKey || 'value'}" → default`
    } else if (node.kind === 'random_branch') {
      const options = Array.isArray(data.options)
        ? (data.options as { id: string; label?: string; weight?: number }[])
        : []
      const chosen = options[0]
      outPort = chosen ? `opt:${chosen.id}` : 'next'
      status = 'pass'
      summary = chosen
        ? `Weighted random → ${chosen.label || chosen.id} (${chosen.weight ?? 1}w)`
        : 'Weighted random → next'
    } else if (node.kind === 'world_mutation') {
      const setFlags =
        data.setFlags && typeof data.setFlags === 'object' && !Array.isArray(data.setFlags)
          ? (data.setFlags as Record<string, boolean>)
          : null
      const changed: string[] = []
      if (setFlags) {
        for (const [k, v] of Object.entries(setFlags)) {
          flags[k] = Boolean(v)
          changed.push(`${k}=${Boolean(v)}`)
        }
      }
      status = 'pass'
      summary = changed.length ? `World mutation: set ${changed.join(', ')}` : 'Applied world mutation'
    } else if (node.kind === 'sub_storyboard') {
      const targetId = typeof data.storyboardId === 'string' ? data.storyboardId.trim() : ''
      status = targetId ? 'pass' : 'fail'
      summary = targetId ? `Invokes board "${targetId}"` : 'Missing target board ID'
    } else {
      status = 'pass'
      summary = `Executed ${node.title || node.kind}`
    }

    steps.push({ nodeId: node.id, kind: node.kind, title: node.title || node.kind, status, summary, outPort })

    const edge =
      board.edges.find((e) => e.fromNodeId === node.id && e.fromPort === outPort) ??
      board.edges.find((e) => e.fromNodeId === node.id)
    if (!edge) break
    visitedEdges.push(edge.id)
    currentId = edge.toNodeId
  }

  return {
    steps,
    visitedNodes,
    visitedEdges,
    finalFlags: flags,
    finalVars: vars,
    stoppedReason: steps.length >= maxSteps ? 'cycle-guard' : 'completed'
  }
}

/** Filters to Logic Boards explicitly opted-in for Play DM invocation. */
export function dmCallableLogicBoards(boards: readonly Storyboard[]): Storyboard[] {
  return boards.filter((b) => b.boardKind === 'logic' && b.dmCallable === true)
}

/** Validates and coerces DM-supplied inputs against a Logic Board's declared `inputs` schema. */
export function validateBoardInputs(
  board: Storyboard,
  provided: Record<string, unknown>
): { ok: true; inputs: Record<string, string> } | { ok: false; error: string } {
  if (board.boardKind !== 'logic' || board.dmCallable !== true) {
    return { ok: false, error: `Board "${board.id}" is not enabled for DM invocation.` }
  }
  const allowed = new Map((board.inputs ?? []).map((p) => [p.key, p]))
  const out: Record<string, string> = {}
  for (const [key, def] of allowed.entries()) {
    const raw = provided[key]
    if (raw === undefined || raw === null || raw === '') {
      if (def.defaultValue !== undefined) out[key] = def.defaultValue
      continue
    }
    if (def.kind === 'number' && !Number.isFinite(Number(raw))) {
      return { ok: false, error: `Input "${key}" must be a valid number.` }
    }
    if (def.kind === 'boolean' && typeof raw !== 'boolean' && raw !== 'true' && raw !== 'false') {
      return { ok: false, error: `Input "${key}" must be true or false.` }
    }
    out[key] = String(raw)
  }
  return { ok: true, inputs: out }
}

/** Detects broken board references inside a Logic Board or Storyboard (e.g. deleted sub-boards). */
export function findBoardBrokenRefs(board: Storyboard, existingBoardIds: ReadonlySet<string>): BoardBrokenRef[] {
  const out: BoardBrokenRef[] = []
  for (const node of board.nodes) {
    if (node.kind === 'sub_storyboard') {
      const refId = typeof (node.data as Record<string, unknown> | undefined)?.storyboardId === 'string'
        ? String((node.data as Record<string, unknown>).storyboardId).trim()
        : ''
      if (refId && !existingBoardIds.has(refId)) {
        out.push({
          nodeId: node.id,
          nodeTitle: node.title || 'Sub-Board',
          kind: 'missing-board',
          refId,
          message: `Node "${node.title || node.id}" points to missing board "${refId}".`
        })
      }
    }
  }
  return out
}
