import { Container, Graphics, Text } from 'pixi.js'
import type { GameTheme } from '../engine/theme'

export class Label {
  readonly root = new Container()
  private back = new Graphics()
  private text: Text
  private accentColor: string | null = null

  constructor(
    private theme: GameTheme,
    size = 11,
    private upper = false
  ) {
    this.text = new Text({
      text: '',
      style: {
        fontFamily: theme.font,
        fontSize: size,
        fill: theme.text,
        fontWeight: upper ? '700' : '600',
        letterSpacing: upper ? 1.4 : 0.2
      }
    })
    this.text.position.set(8, 2.5)
    this.root.addChild(this.back, this.text)
  }

  setAccent(color: string | null): void {
    if (this.accentColor === color) return
    this.accentColor = color
    this.redraw()
  }

  set(value: string): boolean {
    const shown = this.upper ? value.toUpperCase() : value
    if (this.text.text === shown) return false
    this.text.text = shown
    this.redraw()
    return true
  }

  private redraw(): void {
    const w = this.width
    const h = this.height
    this.back.clear()
    this.back
      .roundRect(0, 0, w, h, 3)
      .fill({ color: this.theme.bg, alpha: 0.92 })
      .stroke({ width: 1, color: this.accentColor ?? this.theme.line, alpha: 0.85 })
    if (this.accentColor) {
      this.back.rect(1, 2, 2.5, Math.max(2, h - 4)).fill({ color: this.accentColor, alpha: 0.95 })
    }
  }

  get width(): number {
    return this.text.width + 16
  }

  get height(): number {
    return this.text.height + 5
  }
}
