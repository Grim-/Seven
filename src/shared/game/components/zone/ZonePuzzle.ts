import { Component, registerComponent, type TooltipRow } from '../../core'
import { PART_ZONES } from '../../partGroups'

/**
 * Pure data-defined ECS component attached to a Region or Place marking an
 * area puzzle, riddle, or environmental trial whose completion sets a story flag.
 */
export class ZonePuzzle extends Component {
  static readonly type: string = 'zone.puzzle'
  static readonly LABEL: string = 'Zone Puzzle'
  static readonly ICON: string = 'Puzzle'
  static readonly GROUP = PART_ZONES
  static readonly DESCRIPTION: string =
    'Attaches an interactive area puzzle or environmental trial to a Region or Place that unlocks progress when solved.'
  static readonly PARAMS = {
    puzzleId: {
      kind: 'text' as const,
      default: '',
      description: 'Unique identifier for this puzzle or linked Story Scroll.'
    },
    title: {
      kind: 'text' as const,
      default: '',
      description: 'Player-facing title shown when inspecting this puzzle.'
    },
    solvedFlag: {
      kind: 'storyFlag' as const,
      default: '',
      description: 'Story flag set to true once this puzzle is solved.'
    },
    prompt: {
      kind: 'text' as const,
      long: true,
      default: '',
      description: 'Scene prompt / riddle description presented to the player and DM.'
    },
    hint: {
      kind: 'text' as const,
      default: '',
      description: 'Optional clue surfaced on investigation or check.'
    }
  }

  get puzzleId(): string {
    return String(this.params.puzzleId || '').trim()
  }

  get title(): string {
    return String(this.params.title || '').trim()
  }

  get solvedFlag(): string {
    return String(this.params.solvedFlag || '').trim()
  }

  get prompt(): string {
    return String(this.params.prompt || '').trim()
  }

  get hint(): string {
    return String(this.params.hint || '').trim()
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = []
    if (this.title) rows.push({ label: 'Trial', value: this.title })
    if (this.solvedFlag) rows.push({ label: 'Solved Flag', value: this.solvedFlag })
    return rows
  }
}

registerComponent(ZonePuzzle)
