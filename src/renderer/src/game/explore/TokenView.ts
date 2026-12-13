import type { TokenGlyph } from '@shared/game/core/Component'
import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js'
import type { Point } from '@shared/shapes'
import { showName } from '@shared/ids'
import type { MapToken } from '../../components/maps/TokenLayer'
import type { GameEngine } from '../engine/GameEngine'
import { EASE } from '../engine/Tweens'
import { drawBar } from '../draw/bar'
import { Label } from '../draw/label'
import { squareCrop } from '../draw/portrait'

export interface TokenBar {
  value: number
  colour: string
}

export interface TokenLook {
  base: number
  smallest: number
  label: boolean
  border: string
}

const BAR = 5
const STEP_HEIGHT = 3

export class TokenView {
  readonly root = new Container()
  private body = new Container()
  private crestBack = new Graphics()
  private portrait = new Sprite()
  private clip = new Graphics()
  private deck = new Graphics()
  private glyphLayer = new Container()
  private glyphs: TokenGlyph[] = []
  private hull?: TokenGlyph['hull']
  private generation = 0
  private frame = new Graphics()
  private crestBadge = new Graphics()
  private crestText: Text
  private bar = new Graphics()
  private label: Label | null
  private image: string | null = null
  private crop: Texture | null = null
  private side = 0
  private zoom = 0
  private dragging = false
  private walking = false
  private bars: TokenBar[] | null = null
  private partySize = 1

  constructor(
    private engine: GameEngine,
    public token: MapToken,
    private look: TokenLook
  ) {
    this.label = look.label ? new Label(engine.theme) : null
    this.portrait.visible = false
    this.crestText = new Text({
      text: '',
      style: {
        fontFamily: 'system-ui, sans-serif',
        fontSize: 10,
        fontWeight: '700',
        fill: engine.theme.bg
      }
    })
    this.crestText.anchor.set(0.5)
    this.crestText.visible = false
    this.crestBadge.visible = false
    this.body.addChild(this.crestBack, this.clip, this.portrait, this.frame, this.deck, this.glyphLayer, this.crestBadge, this.crestText, this.bar)
    if (this.label) this.body.addChild(this.label.root)
    this.root.addChild(this.body)
    this.root.position.set(token.at.x, token.at.y)
    this.root.cullable = true
    this.body.alpha = 0
    this.body.scale.set(0.6)
    engine.tweens.to(this.body, { alpha: 1 }, 0.25)
    engine.tweens.to(this.body.scale, { x: 1, y: 1 }, 0.35, EASE.back)
    this.update(token)
  }

  get sheet(): string {
    return this.token.visitor.sheet
  }

  get key(): string {
    return this.token.visitor.token || this.token.visitor.sheet
  }

  update(token: MapToken): void {
    const oldHp = this.token.visitor.hp ?? this.token.visitor.dnd?.hp
    const nextHp = token.visitor.hp ?? token.visitor.dnd?.hp
    if (oldHp?.cur !== nextHp?.cur || oldHp?.max !== nextHp?.max) this.zoom = 0
    const moved = token.at.x !== this.token.at.x || token.at.y !== this.token.at.y
    this.token = token
    const v = token.visitor
    this.refreshArt()
    const labelChanged = this.label?.set(showName(v.name))
    if (moved && !this.dragging && !this.walking) this.engine.tweens.to(this.root.position, { x: token.at.x, y: token.at.y }, 0.35, EASE.inOut)
    if (labelChanged || !this.zoom) this.zoom = 0
  }

  setGlyphs(glyphs: TokenGlyph[]): void {
    if (JSON.stringify(glyphs) === JSON.stringify(this.glyphs)) return
    this.glyphs = glyphs
    this.hull = glyphs.find((g) => g.hull)?.hull
    this.refreshArt()
    for (const child of this.glyphLayer.removeChildren()) child.destroy({ children: true })
    for (const glyph of glyphs) {
      const colour = this.engine.theme[glyph.tone]
      const radius = glyph.mark ? Math.max(8, glyph.mark.length * 4) : 4
      const badge = new Container()
      badge.addChild(new Graphics().circle(0, 0, radius).fill(colour).stroke({ width: 1, color: this.engine.theme.bg }))
      if (glyph.mark) {
        const text = new Text({ text: glyph.mark, style: { fontSize: 11, fontWeight: 'bold', fill: this.engine.theme.bg } })
        text.anchor.set(0.5)
        badge.addChild(text)
      }
      this.glyphLayer.addChild(badge)
    }
    this.zoom = 0
  }

  private refreshArt(): void {
    const image = this.hull?.image || this.glyphs.find((g) => g.portrait)?.portrait || this.token.visitor.image
    if (image !== this.image) void this.usePortrait(image)
  }

  setBars(bars: TokenBar[] | null): void {
    const same = bars && this.bars && bars.length === this.bars.length && bars.every((b, i) => b.value === this.bars![i].value && b.colour === this.bars![i].colour)
    if (same || (!bars && !this.bars)) return
    this.bars = bars
    this.zoom = 0
  }

  setBorder(color: string): void {
    if (this.look.border === color) return
    this.look = { ...this.look, border: color }
    this.zoom = 0
  }

  /** Shows stacked party crest cards + companion count pill when traveling as a single unified Party Crest. */
  setPartySize(count: number): void {
    const clean = Math.max(1, Math.round(count))
    if (this.partySize === clean) return
    this.partySize = clean
    this.zoom = 0
  }

  private async usePortrait(image: string | null): Promise<void> {
    const generation = ++this.generation
    this.portrait.visible = false
    this.zoom = 0
    if (this.image) this.engine.assets.release(this.image)
    this.crop?.destroy(false)
    this.crop = null
    this.image = image
    const texture = image ? await this.engine.assets.use(image) : null
    if (generation !== this.generation || this.root.destroyed) return
    this.crop = texture ? (this.hull ? new Texture({ source: texture.source, frame: texture.frame.clone() }) : squareCrop(texture)) : null
    this.portrait.texture = this.crop ?? this.portrait.texture
    this.zoom = 0
    this.engine.invalidate()
  }

  get at(): Point {
    return { x: this.root.position.x, y: this.root.position.y }
  }

  walkTo(at: Point, steps: number): void {
    this.walking = true
    this.engine.tweens.cancel(this.root.position)
    this.root.position.set(at.x, at.y)
    this.body.y = -Math.abs(Math.sin(steps * Math.PI)) * STEP_HEIGHT
  }

  stopWalking(): void {
    this.walking = false
    this.engine.tweens.to(this.body, { y: 0 }, 0.12)
  }

  drag(at: Point): void {
    this.dragging = true
    this.engine.tweens.cancel(this.root.position)
    this.root.position.set(at.x, at.y)
  }

  drop(): void {
    this.dragging = false
  }

  snapBack(): void {
    this.dragging = false
    this.engine.tweens.to(this.root.position, { x: this.token.at.x, y: this.token.at.y }, 0.3, EASE.out)
  }

  layout(zoom: number): void {
    if (zoom === this.zoom) return
    this.zoom = zoom
    const side = Math.max(this.look.smallest, this.look.base * zoom)
    this.side = side
    this.root.scale.set(1 / zoom)
    const raw = this.look.base * zoom
    const far = this.look.label && raw < this.look.smallest
    const near = !this.look.label || raw >= this.look.smallest * 1.5
    const radius = side / 2
    const theme = this.engine.theme
    this.portrait.visible = !!this.crop && !far
    this.portrait.anchor.set(0.5)
    this.portrait.rotation = this.hull?.heading ?? 0
    const scale = this.crop ? side / Math.max(this.crop.width, this.crop.height) : 1
    this.portrait.scale.set(scale)
    this.clip.clear().circle(0, 0, radius).fill(theme.card)
    this.portrait.mask = this.look.label && !this.hull ? this.clip : null
    this.clip.visible = this.look.label && !this.hull
    this.glyphLayer.visible = near
    const badges = this.glyphLayer.children
    const perRow = Math.max(3, Math.floor(Math.PI * radius / 21))
    badges.forEach((badge, i) => {
      const row = Math.floor(i / perRow)
      const count = Math.min(perRow, badges.length - row * perRow)
      const angle = Math.PI * ((i % perRow + 0.5) / count - 0.5)
      const distance = radius + row * 19
      badge.position.set(Math.sin(angle) * distance, -Math.cos(angle) * distance)
    })

    this.crestBack.clear()
    if (this.partySize > 1) {
      const stacks = Math.min(2, this.partySize - 1)
      for (let i = stacks; i >= 1; i--) {
        const off = i * 4
        this.crestBack
          .circle(off, -off, radius)
          .fill({ color: this.engine.theme.card, alpha: 0.9 })
          .stroke({ width: 1.5, color: this.engine.theme.cyan, alpha: 0.72 - i * 0.14 })
      }
    }

    this.frame.clear()
    if (this.look.label) this.frame.circle(0, 0, radius)
    else this.frame.rect(-radius, -radius, side, side)
    if (!this.portrait.visible) this.frame.fill(theme.card)
    this.frame.stroke({ width: 2, color: this.look.border })
    this.deck.clear()
    this.deck.rotation = this.hull?.heading ?? 0
    if (this.hull) {
      if (!this.portrait.visible) {
        const length = radius * 0.88
        this.deck.poly([-length, -length / 2, length / 2, -length / 2, length, 0, length / 2, length / 2, -length, length / 2]).fill(theme.dim)
      }
      if (!far) {
        const count = Math.min(8, this.hull.crew)
        const columns = Math.ceil(count / 2)
        const step = Math.min(radius * 0.36, radius * 1.25 / Math.max(columns, 1))
        for (let i = 0; i < count; i++) {
          const x = (i % columns - (columns - 1) / 2) * step
          const y = count === 1 ? 0 : (i < columns ? -1 : 1) * step / 2
          this.silhouette(x, y, step / 2, theme.accent)
        }
      }
    } else if (!this.portrait.visible && this.look.label) {
      this.silhouette(0, 0, radius * 0.84, theme.dim)
    }

    this.crestBadge.clear()
    if (this.partySize > 1) {
      const bw = 20
      const bh = 14
      const bx = side / 2 - bw + 3
      const by = side / 2 - bh + 3
      this.crestBadge
        .rect(bx, by, bw, bh)
        .fill({ color: this.engine.theme.accent, alpha: 0.98 })
        .stroke({ width: 1.2, color: this.engine.theme.bg, alpha: 0.9 })
      this.crestBadge.visible = true
      this.crestText.text = `×${this.partySize}`
      this.crestText.position.set(bx + bw / 2, by + bh / 2)
      this.crestText.visible = true
    } else {
      this.crestBadge.visible = false
      this.crestText.visible = false
    }
    const hp = this.token.visitor.hp ?? this.token.visitor.dnd?.hp
    const bars = this.bars ?? (hp ? [{ value: hp.max ? hp.cur / hp.max : 0, colour: hp.max && hp.cur / hp.max < 0.4 ? this.engine.theme.alert : this.engine.theme.cyan }] : [])
    this.bar.clear()
    bars.forEach((b, i) => drawBar(this.bar, side, BAR, b.value, b.colour, this.engine.theme.bg, i * (BAR + 1)))
    this.bar.visible = near && bars.length > 0
    if (this.label) this.label.root.visible = near
    this.bar.position.set(-side / 2, side / 2 + 3)
    const under = bars.length ? bars.length * (BAR + 1) + 5 : 4
    if (this.label) this.label.root.position.set(-this.label.width / 2, side / 2 + under)
  }

  private silhouette(x: number, y: number, size: number, colour: string): void {
    this.deck.circle(x, y, size).fill(this.engine.theme.card)
      .circle(x, y - size * 0.32, size * 0.34).fill(colour)
      .ellipse(x, y + size * 0.41, size * 0.66, size * 0.32).fill(colour)
  }

  get size(): number {
    return this.side
  }

  /** Visual width/height of the token in world coordinates at the current zoom. */
  get worldSize(): number {
    const zoom = this.zoom > 0 ? this.zoom : (this.engine.camera.zoom || 1)
    const side = this.side > 0 ? this.side : Math.max(this.look.smallest, this.look.base * zoom)
    return side / zoom
  }

  destroy(): void {
    this.engine.tweens.cancel(this.body)
    this.engine.tweens.cancel(this.body.scale)
    this.engine.tweens.cancel(this.root.position)
    this.engine.input.unbind(this.root)
    if (this.image) this.engine.assets.release(this.image)
    this.crop?.destroy(false)
    this.root.removeFromParent()
    this.root.destroy({ children: true })
  }
}
