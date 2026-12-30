import type { TokenGlyph } from '@shared/game/core/Component'
import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js'
import type { Point } from '@shared/shapes'
import { showName } from '@shared/ids'
import type { MapToken } from '../../components/maps/TokenLayer'
import type { GameEngine } from '../engine/GameEngine'
import { EASE } from '../engine/Tweens'
import { drawBar } from '../draw/bar'
import { Label } from '../draw/label'
import { circularPortraitTexture } from '../draw/portrait'

export interface TokenBar {
  value: number
  colour: string
}

export type TokenRole = 'party' | 'companion' | 'friendly' | 'hostile' | 'neutral' | 'being'

export interface TokenLook {
  base: number
  smallest: number
  label: boolean
  border: string
  role?: TokenRole
}

const BAR_HEIGHT = 4.5
const STEP_HEIGHT = 3.5
const CREST_HEIGHT = 15
/** How far a medallion is scaled from the size it was drawn at before it is drawn again while still zooming. */
const MOST_STRETCH = 1.25

/** The time a frame gives to drawing tokens again at a new size. */
const REDRAW_MS = 2

/**
 * Draws tokens again at the size a zoom left them, as many as a frame has time for (one at least). True once all are
 * drawn at the size they have; until then it is to be called again next frame.
 */
export function redrawTokens(views: readonly Pick<TokenView, 'stale' | 'redraw'>[], zooming: boolean): boolean {
  const end = performance.now() + REDRAW_MS
  for (const view of views) {
    if (!view.stale(zooming)) continue
    view.redraw()
    if (performance.now() >= end) break
  }
  return !views.some((view) => view.stale(false))
}

/**
 * Virtual Tabletop (VTT) sculpted medallion token for Play View:
 * - Pre-clipped circular portrait textures (zero PixiJS v8 Graphics stencil masks -> zero top-left stretch bugs)
 * - Ground drop shadow + double-bevel metallic rim + role-distinct silhouettes (party crown, hostile spikes, ally crest)
 * - Real fanned companion mini-medallions + party count shield when traveling as a unified Party Crest
 * - Readable at high zoom (portraits & role halos stay crisp even when zoomed far out)
 */
export class TokenView {
  readonly root = new Container()
  private body = new Container()
  /** The portrait with its rings: everything that grows with the token. */
  private medal = new Container()
  private shadow = new Graphics()
  private halo = new Graphics()
  private crestBack = new Container()
  private discBg = new Graphics()
  private portrait = new Sprite()
  private deck = new Graphics()
  private frame = new Graphics()
  private glyphLayer = new Container()
  private glyphs: TokenGlyph[] = []
  private hull?: TokenGlyph['hull']
  private generation = 0
  private crestBadge = new Graphics()
  private crestText: Text
  private bar = new Graphics()
  private label: Label | null
  private image: string | null = null
  private crop: Texture | null = null
  private companionImages: (string | null)[] = []
  private companionSprites: Sprite[] = []
  private companionTextures: (Texture | null)[] = []
  private companionGen = 0
  private side = 0
  private zoom = 0
  /** What it shows changed, so it is drawn again before the next frame. */
  private dirty = true
  /** The size its medallion was last drawn at; in between it is only scaled. */
  private drawnSide = 1
  private drawnFar = false
  private crestWidth = 0
  private barCount = 0
  private dragging = false
  private walking = false
  private hovered = false
  private selected = false
  private bars: TokenBar[] | null = null
  private partySize = 1

  constructor(
    private engine: GameEngine,
    public token: MapToken,
    private look: TokenLook
  ) {
    this.label = look.label ? new Label(engine.theme) : null
    this.label?.setAccent(look.border)
    this.portrait.visible = false
    this.portrait.anchor.set(0.5)
    this.crestText = new Text({
      text: '',
      style: {
        fontFamily: engine.theme.font,
        fontSize: 9.5,
        fontWeight: '800',
        fill: engine.theme.bg,
        letterSpacing: 0.4
      }
    })
    this.crestText.anchor.set(0.5)
    this.crestText.visible = false
    this.crestBadge.visible = false
    this.medal.addChild(this.shadow, this.halo, this.crestBack, this.discBg, this.portrait, this.deck, this.frame)
    this.body.addChild(this.medal, this.glyphLayer, this.crestBadge, this.crestText, this.bar)
    if (this.label) this.body.addChild(this.label.root)
    this.root.addChild(this.body)
    this.root.position.set(token.at.x, token.at.y)
    // Keep cullable false on scaled VTT tokens so PixiJS v8 bounds culling never glitches or stretches them.
    this.root.cullable = false
    this.body.alpha = 0
    this.body.scale.set(0.68)
    engine.tweens.to(this.body, { alpha: 1 }, 0.22)
    engine.tweens.to(this.body.scale, { x: 1, y: 1 }, 0.32, EASE.back)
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
    if (oldHp?.cur !== nextHp?.cur || oldHp?.max !== nextHp?.max) this.dirty = true
    const moved = token.at.x !== this.token.at.x || token.at.y !== this.token.at.y
    this.token = token
    const v = token.visitor
    this.refreshArt()
    const labelChanged = this.label?.set(showName(v.name))
    if (moved && !this.dragging && !this.walking) this.engine.tweens.to(this.root.position, { x: token.at.x, y: token.at.y }, 0.35, EASE.inOut)
    if (labelChanged) this.dirty = true
  }

  setGlyphs(glyphs: TokenGlyph[]): void {
    if (JSON.stringify(glyphs) === JSON.stringify(this.glyphs)) return
    this.glyphs = glyphs
    this.hull = glyphs.find((g) => g.hull)?.hull
    this.refreshArt()
    for (const child of this.glyphLayer.removeChildren()) child.destroy({ children: true })
    for (const glyph of glyphs) {
      const colour = this.engine.theme[glyph.tone]
      const radius = glyph.mark ? Math.max(8, glyph.mark.length * 4) : 4.5
      const badge = new Container()
      badge.addChild(new Graphics().circle(0, 0, radius).fill(colour).stroke({ width: 1.5, color: this.engine.theme.bg }))
      if (glyph.mark) {
        const text = new Text({ text: glyph.mark, style: { fontSize: 10.5, fontWeight: 'bold', fill: this.engine.theme.bg } })
        text.anchor.set(0.5)
        badge.addChild(text)
      }
      this.glyphLayer.addChild(badge)
    }
    this.dirty = true
  }

  private refreshArt(): void {
    const image = this.hull?.image || this.glyphs.find((g) => g.portrait)?.portrait || this.token.visitor.image
    if (image !== this.image) void this.usePortrait(image)
  }

  setBars(bars: TokenBar[] | null): void {
    const same = bars && this.bars && bars.length === this.bars.length && bars.every((b, i) => b.value === this.bars![i].value && b.colour === this.bars![i].colour)
    if (same || (!bars && !this.bars)) return
    this.bars = bars
    this.dirty = true
  }

  setBorder(color: string, role?: TokenRole): void {
    if (this.look.border === color && (role === undefined || this.look.role === role)) return
    this.look = { ...this.look, border: color, ...(role ? { role } : {}) }
    this.label?.setAccent(color)
    this.dirty = true
  }

  setHovered(hovered: boolean): void {
    if (this.hovered === hovered) return
    this.hovered = hovered
    this.dirty = true
    this.engine.invalidate()
  }

  setSelected(selected: boolean): void {
    if (this.selected === selected) return
    this.selected = selected
    this.dirty = true
    this.engine.invalidate()
  }

  /** Shows fanned companion mini-medallions + Party count shield when traveling as a unified Party Crest. */
  setParty(count: number, companionImages: readonly (string | null)[] = []): void {
    const clean = Math.max(1, Math.round(count))
    const nextImgs = companionImages.slice(0, 3)
    const sameImgs = nextImgs.length === this.companionImages.length && nextImgs.every((img, i) => img === this.companionImages[i])
    if (this.partySize === clean && sameImgs) return
    this.partySize = clean
    if (!sameImgs) void this.loadCompanionPortraits(nextImgs)
    this.dirty = true
  }

  private releaseCompanionPortraits(): void {
    for (const img of this.companionImages) if (img) this.engine.assets.release(img)
    for (const sp of this.companionSprites) sp.texture = Texture.EMPTY
    for (const tex of this.companionTextures) tex?.destroy(true)
    this.companionImages = []
    this.companionSprites = []
    this.companionTextures = []
  }

  private async loadCompanionPortraits(images: (string | null)[]): Promise<void> {
    const gen = ++this.companionGen
    this.releaseCompanionPortraits()
    this.companionImages = [...images]
    const loaded: (Texture | null)[] = []
    for (const img of images) {
      const raw = img ? await this.engine.assets.use(img) : null
      if (gen !== this.companionGen || this.root.destroyed) return
      loaded.push(raw ? circularPortraitTexture(raw, 80) : null)
    }
    this.companionTextures = loaded
    this.dirty = true
    this.engine.invalidate()
  }

  private async usePortrait(image: string | null): Promise<void> {
    const generation = ++this.generation
    // Always detach before destroying so PixiJS never renders a destroyed texture (prevents top-left stretch).
    this.portrait.visible = false
    this.portrait.texture = Texture.EMPTY
    this.dirty = true
    if (this.image) this.engine.assets.release(this.image)
    this.crop?.destroy(true)
    this.crop = null
    this.image = image
    const texture = image ? await this.engine.assets.use(image) : null
    if (generation !== this.generation || this.root.destroyed) return
    if (texture && texture.width > 0 && texture.height > 0) {
      this.crop = this.look.label && !this.hull
        ? circularPortraitTexture(texture, 128)
        : new Texture({ source: texture.source, frame: texture.frame.clone() })
      this.portrait.texture = this.crop
    }
    this.dirty = true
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

  /** Its size on screen before it is held to the smallest it may be. */
  private get raw(): number {
    return this.look.base * this.zoom
  }

  private get far(): boolean {
    return this.look.label && this.raw < this.look.smallest * 0.9
  }

  private get near(): boolean {
    return !this.look.label || this.raw >= this.look.smallest * 1.15
  }

  /** Fits it to the zoom: scaled as it was last drawn, and drawn again only when what it shows changed. */
  layout(zoom: number): void {
    if (zoom === this.zoom && !this.dirty) return
    this.zoom = zoom
    this.side = Math.max(this.look.smallest, this.raw)
    this.root.scale.set(1 / zoom)
    if (this.dirty) this.draw()
    this.place()
  }

  /** Whether it was drawn for another size than it has now; while `zooming`, only once that shows. */
  stale(zooming: boolean): boolean {
    if (this.drawnFar !== this.far) return true
    const stretch = this.side / this.drawnSide
    return zooming ? stretch > MOST_STRETCH || stretch < 1 / MOST_STRETCH : stretch !== 1
  }

  /** Draws it again at the size it has now. */
  redraw(): void {
    this.draw()
    this.place()
  }

  /** Puts everything around the medallion where its size now has it; nothing is drawn. */
  private place(): void {
    const { side, near } = this
    const far = this.drawnFar
    const radius = side / 2
    this.medal.scale.set(side / this.drawnSide)

    // Status/component glyphs along the upper arc
    this.glyphLayer.visible = near
    const badges = this.glyphLayer.children
    const perRow = Math.max(3, Math.floor((Math.PI * radius) / 21))
    badges.forEach((badge, i) => {
      const row = Math.floor(i / perRow)
      const count = Math.min(perRow, badges.length - row * perRow)
      const angle = Math.PI * (((i % perRow) + 0.5) / count - 0.5)
      const distance = radius + 6 + row * 18
      badge.position.set(Math.sin(angle) * distance, -Math.cos(angle) * distance)
    })

    // Party group shield badge
    const bx = far ? radius - this.crestWidth + 6 : -this.crestWidth / 2
    const by = radius - CREST_HEIGHT * 0.55
    this.crestBadge.position.set(bx, by)
    this.crestText.position.set(bx + this.crestWidth / 2, by + CREST_HEIGHT / 2)

    // HP / resource bar + nameplate
    const hp = this.token.visitor.hp ?? this.token.visitor.dnd?.hp
    const showBars = this.barCount > 0 && (near || Boolean(hp && hp.cur < hp.max))
    const barW = Math.max(34, side * 0.92)
    const partyDrop = this.partySize > 1 && !far ? 8 : 3
    this.bar.visible = showBars
    this.bar.scale.x = barW
    this.bar.position.set(-barW / 2, radius + partyDrop)
    const under = showBars ? partyDrop + this.barCount * (BAR_HEIGHT + 1.5) + 3 : partyDrop + 2
    if (this.label) {
      this.label.root.visible = near || this.look.role === 'party'
      this.label.root.position.set(-this.label.width / 2, radius + under)
    }
  }

  private draw(): void {
    const { side, far } = this
    this.dirty = false
    this.drawnSide = side
    this.drawnFar = far
    const radius = side / 2
    const theme = this.engine.theme
    const role = this.look.role ?? 'neutral'
    const isCircle = this.look.label && !this.hull

    // 1. Ground tabletop drop shadow
    this.shadow.clear()
    if (isCircle) {
      this.shadow.ellipse(0, radius * 0.16, radius * 1.06, radius * 0.98).fill({ color: theme.bg, alpha: 0.48 })
    } else {
      this.shadow.roundRect(-radius + 1, -radius + 4, side, side, 4).fill({ color: theme.bg, alpha: 0.45 })
    }

    // 2. Selection / hover / party-leader outer VTT aura ring
    this.halo.clear()
    if (this.selected || this.hovered) {
      const auraColor = this.selected ? theme.accent : this.look.border
      const pad = this.selected ? 5.5 : 3.5
      if (isCircle) {
        this.halo
          .circle(0, 0, radius + pad)
          .fill({ color: auraColor, alpha: this.selected ? 0.18 : 0.1 })
          .stroke({ width: this.selected ? 2 : 1.5, color: auraColor, alpha: this.selected ? 0.95 : 0.65 })
      } else {
        this.halo
          .roundRect(-(radius + pad), -(radius + pad), side + pad * 2, side + pad * 2, 5)
          .stroke({ width: 2, color: auraColor, alpha: 0.9 })
      }
    } else if (role === 'party' && far) {
      // At high altitude, give the player/party a subtle pulsing-style beacon halo so you never lose them.
      this.halo
        .circle(0, 0, radius + 4.5)
        .stroke({ width: 1.8, color: theme.accent, alpha: 0.55 })
    }

    // 3. Fanned companion mini-medallions behind the leader when traveling as a Party Crest
    for (const child of this.crestBack.removeChildren()) {
      if (!(child instanceof Sprite)) child.destroy({ children: true })
    }
    this.companionSprites = []
    if (this.partySize > 1) {
      const stacks = Math.min(3, this.partySize - 1)
      const subR = radius * 0.64
      const angles = stacks === 1 ? [-0.65] : stacks === 2 ? [-0.85, 0.85] : [-1.05, 0, 1.05]
      for (let i = 0; i < stacks; i++) {
        const ang = angles[i] - Math.PI / 2
        const cx = Math.cos(ang) * (radius * 0.78)
        const cy = Math.sin(ang) * (radius * 0.78)
        const g = new Graphics()
        g.circle(cx, cy, subR + 2).fill({ color: theme.bg, alpha: 0.92 })
        g.circle(cx, cy, subR).fill({ color: theme.card, alpha: 0.98 })
        this.crestBack.addChild(g)
        const tex = this.companionTextures[i]
        if (tex && tex.width > 0) {
          const sp = new Sprite(tex)
          sp.anchor.set(0.5)
          sp.position.set(cx, cy)
          const sc = (subR * 1.92) / Math.max(tex.width, tex.height)
          sp.scale.set(sc)
          this.crestBack.addChild(sp)
          this.companionSprites.push(sp)
        }
        const rim = new Graphics()
        rim.circle(cx, cy, subR).stroke({ width: 1.8, color: theme.cyan, alpha: 0.9 })
        this.crestBack.addChild(rim)
      }
    }

    // 4. Medallion backing disc + pre-clipped circular portrait (always visible, even at high altitude!)
    this.discBg.clear()
    if (isCircle) {
      this.discBg.circle(0, 0, radius).fill({ color: theme.card, alpha: 0.98 })
    } else {
      this.discBg.roundRect(-radius, -radius, side, side, 3).fill({ color: theme.card, alpha: 0.98 })
    }

    const hasCrop = Boolean(this.crop && this.crop.width > 0 && this.crop.height > 0)
    this.portrait.visible = hasCrop
    this.portrait.rotation = this.hull?.heading ?? 0
    if (hasCrop && this.crop) {
      const inner = isCircle ? side - 3 : side - 2
      const sc = inner / Math.max(this.crop.width, this.crop.height)
      this.portrait.scale.set(sc)
    }

    // 5. Sculpted VTT double-bevel frame + role ornaments
    this.frame.clear()
    const rimW = far ? 3 : 2.6
    if (isCircle) {
      // Dark outer contrast ring
      this.frame.circle(0, 0, radius + 1.5).stroke({ width: 2.2, color: theme.bg, alpha: 0.92 })
      // Primary role-colored metallic bezel
      this.frame.circle(0, 0, radius).stroke({ width: rimW, color: this.look.border })
      // Subtle inner specular highlight ring
      this.frame.circle(0, 0, Math.max(2, radius - 2.2)).stroke({ width: 0.9, color: theme.text, alpha: 0.25 })

      // Role-specific VTT ornaments on the bezel (readable at any zoom!)
      if (role === 'party') {
        // Crowned top chevron + cardinal compass diamonds
        const tip = radius + 5.5
        this.frame
          .poly([0, -tip, 4.5, -(radius - 0.5), -4.5, -(radius - 0.5)])
          .fill(this.look.border)
          .stroke({ width: 1, color: theme.bg })
        for (const [dx, dy] of [[radius + 1, 0], [-(radius + 1), 0], [0, radius + 1]]) {
          this.frame.poly([dx, dy - 2.5, dx + 2.5, dy, dx, dy + 2.5, dx - 2.5, dy]).fill(this.look.border)
        }
      } else if (role === 'hostile') {
        // Four outward warning spikes so hostiles read immediately even at high altitude
        const spike = radius + 4.5
        for (const [ax, ay] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          const px = -ay * 3
          const py = ax * 3
          this.frame
            .poly([ax * spike, ay * spike, ax * (radius - 0.5) + px, ay * (radius - 0.5) + py, ax * (radius - 0.5) - px, ay * (radius - 0.5) - py])
            .fill(this.look.border)
            .stroke({ width: 0.8, color: theme.bg })
        }
      } else if (role === 'companion' || role === 'being') {
        // Top diamond pip
        this.frame
          .poly([0, -(radius + 3.5), 3, -radius, 0, -(radius - 3.5), -3, -radius])
          .fill(this.look.border)
          .stroke({ width: 0.8, color: theme.bg })
      }
    } else {
      this.frame.roundRect(-radius - 1, -radius - 1, side + 2, side + 2, 4).stroke({ width: 2, color: theme.bg, alpha: 0.9 })
      this.frame.roundRect(-radius, -radius, side, side, 3).stroke({ width: rimW, color: this.look.border })
    }

    // 6. Hull / fallback silhouette (only when no portrait exists)
    this.deck.clear()
    this.deck.rotation = this.hull?.heading ?? 0
    if (this.hull) {
      if (!hasCrop) {
        const length = radius * 0.85
        this.deck.poly([-length, -length / 2, length / 2, -length / 2, length, 0, length / 2, length / 2, -length, length / 2]).fill(theme.dim)
      }
      if (!far) {
        const count = Math.min(8, this.hull.crew)
        const columns = Math.ceil(count / 2)
        const step = Math.min(radius * 0.36, (radius * 1.25) / Math.max(columns, 1))
        for (let i = 0; i < count; i++) {
          const x = ((i % columns) - (columns - 1) / 2) * step
          const y = count === 1 ? 0 : (i < columns ? -1 : 1) * (step / 2)
          this.silhouette(x, y, step / 2, theme.accent)
        }
      }
    } else if (!hasCrop && this.look.label) {
      this.silhouette(0, 0, radius * 0.72, this.look.border)
    }

    // 7. Party group shield badge (clearly marks a multi-character party at every zoom level!)
    this.crestBadge.clear()
    if (this.partySize > 1) {
      const tag = `PARTY ${this.partySize}`
      this.crestText.text = far ? `×${this.partySize}` : tag
      this.crestWidth = Math.max(22, this.crestText.width + 10)
      this.crestBadge
        .roundRect(0, 0, this.crestWidth, CREST_HEIGHT, 3)
        .fill({ color: theme.accent, alpha: 0.98 })
        .stroke({ width: 1.5, color: theme.bg, alpha: 0.95 })
      this.crestBadge.visible = true
      this.crestText.visible = true
    } else {
      this.crestBadge.visible = false
      this.crestText.visible = false
    }

    // 8. VTT HP / resource bars, one pixel wide: `place` scales them to the token
    const hp = this.token.visitor.hp ?? this.token.visitor.dnd?.hp
    const bars = this.bars ?? (hp ? [{ value: hp.max ? hp.cur / hp.max : 0, colour: hp.max && hp.cur / hp.max < 0.4 ? theme.alert : theme.cyan }] : [])
    this.bar.clear()
    this.barCount = bars.length
    bars.forEach((b, i) => drawBar(this.bar, 1, BAR_HEIGHT, b.value, b.colour, theme.bg, i * (BAR_HEIGHT + 1.5)))
  }

  private silhouette(x: number, y: number, size: number, colour: string): void {
    this.deck
      .circle(x, y - size * 0.28, size * 0.34)
      .fill(colour)
      .ellipse(x, y + size * 0.38, size * 0.62, size * 0.32)
      .fill(colour)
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
    this.portrait.texture = Texture.EMPTY
    if (this.image) this.engine.assets.release(this.image)
    this.crop?.destroy(true)
    this.releaseCompanionPortraits()
    this.root.removeFromParent()
    this.root.destroy({ children: true })
  }
}
