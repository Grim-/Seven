import type { ReactNode } from 'react'
import {
  Activity,
  Award,
  BookOpen,
  Boxes,
  Clock,
  CloudRain,
  Compass,
  Crown,
  Dices,
  FileText,
  Film,
  Footprints,
  GitBranch,
  GitFork,
  GitMerge,
  HelpCircle,
  Layers,
  ListOrdered,
  Lock,
  MessageCircle,
  MessageSquare,
  Music,
  Percent,
  Repeat,
  ScrollText,
  Shield,
  Shuffle,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Type,
  UserCheck,
  UserPlus,
  Variable,
  Wand2
} from 'lucide-react'
import { conditionLeafMetas } from '@shared/game/rules/conditions'
import type { ConditionNodeKind, StoryNodeCategory, StoryNodeKind } from '@shared/game/storyboards'

export const CATEGORY_GROUP_LABEL: Record<StoryNodeCategory, string> = {
  composite: 'Composites',
  decorator: 'Decorators',
  condition: 'Conditions',
  leaf: 'Leafs'
}

const SHARED_CONDITION_ICON_KEYS: Record<string, ReactNode> = {
  level: <Award className="h-3.5 w-3.5" />,
  class: <Crown className="h-3.5 w-3.5" />,
  tag: <Type className="h-3.5 w-3.5" />,
  trait: <Sparkles className="h-3.5 w-3.5" />,
  healthPct: <Activity className="h-3.5 w-3.5" />,
  stat: <Activity className="h-3.5 w-3.5" />,
  hasBuff: <Wand2 className="h-3.5 w-3.5" />,
  hasItem: <Boxes className="h-3.5 w-3.5" />,
  storyFlag: <Variable className="h-3.5 w-3.5" />,
  is: <HelpCircle className="h-3.5 w-3.5" />,
  chance: <Percent className="h-3.5 w-3.5" />
}

const SHARED_CONDITION_ICONS = Object.fromEntries(
  conditionLeafMetas().map((meta) => [
    `cond_${meta.kind}`,
    SHARED_CONDITION_ICON_KEYS[meta.kind] ?? <Shield className="h-3.5 w-3.5" />
  ])
) as Record<ConditionNodeKind, ReactNode>

export const NODE_ICONS: Record<StoryNodeKind, ReactNode> = {
  ...SHARED_CONDITION_ICONS,
  // Composites
  sequence: <ListOrdered className="h-3.5 w-3.5" />,
  selector: <GitFork className="h-3.5 w-3.5" />,
  switch_var: <GitBranch className="h-3.5 w-3.5" />,
  random_branch: <Dices className="h-3.5 w-3.5" />,
  shuffle_bag: <Shuffle className="h-3.5 w-3.5" />,
  parallel: <GitMerge className="h-3.5 w-3.5" />,
  sub_storyboard: <Layers className="h-3.5 w-3.5" />,
  // Decorators
  gate: <Lock className="h-3.5 w-3.5" />,
  inverter: <Shield className="h-3.5 w-3.5" />,
  once: <Sparkles className="h-3.5 w-3.5" />,
  repeater: <Repeat className="h-3.5 w-3.5" />,
  chance: <Percent className="h-3.5 w-3.5" />,
  delay: <Timer className="h-3.5 w-3.5" />,
  force_result: <Shield className="h-3.5 w-3.5" />,
  mood_scope: <CloudRain className="h-3.5 w-3.5" />,
  cooldown: <Clock className="h-3.5 w-3.5" />,
  // Conditions
  branch: <GitBranch className="h-3.5 w-3.5" />,
  compound_check: <GitFork className="h-3.5 w-3.5" />,
  skill_check: <Dices className="h-3.5 w-3.5" />,
  has_component: <Boxes className="h-3.5 w-3.5" />,
  stat_check: <Activity className="h-3.5 w-3.5" />,
  location_check: <Compass className="h-3.5 w-3.5" />,
  time_weather_check: <Clock className="h-3.5 w-3.5" />,
  faction_check: <Crown className="h-3.5 w-3.5" />,
  actor_status_check: <UserCheck className="h-3.5 w-3.5" />,
  // Shared Leafs
  curtain: <Film className="h-3.5 w-3.5" />,
  title_card: <Type className="h-3.5 w-3.5" />,
  narration: <BookOpen className="h-3.5 w-3.5" />,
  scene_line: <MessageCircle className="h-3.5 w-3.5" />,
  story_scroll: <ScrollText className="h-3.5 w-3.5" />,
  player_input: <HelpCircle className="h-3.5 w-3.5" />,
  character_setup: <UserPlus className="h-3.5 w-3.5" />,
  card_draw: <Sparkles className="h-3.5 w-3.5" />,
  card_swap: <Shuffle className="h-3.5 w-3.5" />,
  set_var: <Variable className="h-3.5 w-3.5" />,
  audio_cue: <Music className="h-3.5 w-3.5" />,
  atmosphere: <CloudRain className="h-3.5 w-3.5" />,
  chronicle_note: <FileText className="h-3.5 w-3.5" />,
  chat_context: <MessageSquare className="h-3.5 w-3.5" />,
  chat_handoff: <MessageSquare className="h-3.5 w-3.5" />,
  // World, Meta-Event & Trigger Leafs
  move_actor: <Footprints className="h-3.5 w-3.5" />,
  dialogue: <MessageCircle className="h-3.5 w-3.5" />,
  meta_event: <Swords className="h-3.5 w-3.5" />,
  world_mutation: <Wand2 className="h-3.5 w-3.5" />,
  travel_map: <Compass className="h-3.5 w-3.5" />,
  advance_clock: <Clock className="h-3.5 w-3.5" />,
  grant_reward: <Award className="h-3.5 w-3.5" />,
  faction_shift: <Crown className="h-3.5 w-3.5" />,
  unlock_knowledge: <BookOpen className="h-3.5 w-3.5" />,
  spawn_entity: <Skull className="h-3.5 w-3.5" />,
  trigger_damage: <Swords className="h-3.5 w-3.5" />,
  trigger_heal: <Sparkles className="h-3.5 w-3.5" />,
  trigger_buff: <Shield className="h-3.5 w-3.5" />,
  trigger_loot: <Award className="h-3.5 w-3.5" />,
  trigger_combat: <Swords className="h-3.5 w-3.5" />
}
