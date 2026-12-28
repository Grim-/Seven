/** The rules a world levels characters by. Formulas read `level`, the character level. */
export interface RulesetDef {
  id: string
  label: string
  description?: string
  /** XP needed from `level` to `level + 1`. */
  xpToNext: string
  /** Proficiency bonus at `level`. */
  proficiencyBonus: string
  /** XP stops raising the level here; grants can still go past it. */
  maxLevel: number
  /** XP a character earns for defeating something, before the party shares it. Reads the defeated thing: `level` (0 with no level), `maxHealth` and `target.<stat>`. */
  defeatXp: string
}
