import type { GraphNodeIO, GraphNodeResult, MapInputSpec, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn } from '../io'

type Grid = { width: number; height: number; values: Float32Array }
type Comp = number | Grid

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function sampleComp(comp: Comp, px: number, py: number, width: number, height: number): number {
  if (typeof comp === 'number') return Number.isFinite(comp) ? comp : 0
  if (comp.width > 0 && comp.height > 0) {
    const sx = comp.width === width ? px : Math.min(comp.width - 1, Math.floor((px / width) * comp.width))
    const sy = comp.height === height ? py : Math.min(comp.height - 1, Math.floor((py / height) * comp.height))
    const v = comp.values[sy * comp.width + sx]
    return Number.isFinite(v) ? v : 0
  }
  return 0
}

function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// Perceptually weighted squared RGB distance (emphasizes green & dark separation)
function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db
}

function countFgNeighbors(fg: Uint8Array, px: number, py: number, width: number, height: number): number {
  let n = 0
  for (let dy = -1; dy <= 1; dy++) {
    const ny = py + dy
    if (ny < 0 || ny >= height) continue
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue
      const nx = px + dx
      if (nx < 0 || nx >= width) continue
      if (fg[ny * width + nx]) n++
    }
  }
  return n
}

import { ColorPort, FloatPort, IntPort } from '../ports'

export class SpriteClarifierNode extends MapNodeDef {
  readonly id = 'mod_sprite_clarifier'
  readonly label = 'Sprite Clarifier'
  readonly group = 'Mask & Shape Ops'
  readonly order = 290
  readonly description = 'Sharpens, keys, preserves thin details, and splits a character image into clean map-ready masks.'

  readonly inputs: readonly MapInputSpec[] = [
    new ColorPort('color', 'Color', { wireOnly: true, hint: 'Color field to clarify, such as the Color output of an Image node.' }),
    new IntPort('colors', 'Palette Colors', { default: 6, span: { min: 2, max: 16, step: 1 }, hint: 'Number of distinct colors to snap the character into.' }),
    new FloatPort('clarity', 'Clarity', { default: 0.55, hint: 'Sharpens small details like eyes and boosts color separation before quantizing.' }),
    new FloatPort('preserveThin', 'Thin Strands', { default: 0.8, hint: 'Rescues faint strokes and bridges 1-cell gaps on halos, blades, and thin edges.' }),
    new FloatPort('bgTolerance', 'Key Background', { default: 0.14, hint: 'Flood-removes solid corner backgrounds (0 disables auto-keying; alpha still works).' }),
    new FloatPort('outline', 'Outline', { default: 1, hint: 'Darkens a 1-cell border around the character in the Color output.' }),
    new FloatPort('inkThreshold', 'Ink Detail', { default: 0.28, section: 'Settings', hint: 'Sensitivity for extracting dark internal features like eyes and lineart.' }),
    new FloatPort('despeckle', 'Despeckle', { default: 0.35, section: 'Settings', hint: 'Removes isolated low-contrast 1-cell noise while keeping sharp features.' }),
  ]

  readonly outputs: readonly MapOutputSpec[] = [
    new ColorPort('color', 'Color', { hint: 'Crisp, palette-snapped, outlined RGBA character.' }),
    new FloatPort('silhouette', 'Silhouette', { hint: 'Clean foreground mask of the character.' }),
    new FloatPort('highlights', 'Highlights', { hint: 'Brightest character regions (wings, hair, halos, light armor).' }),
    new FloatPort('midtones', 'Midtones', { hint: 'Mid-value character regions (capes, tunics, skin, armor).' }),
    new FloatPort('shadows', 'Shadows', { hint: 'Darkest character regions (boots, leather, deep folds).' }),
    new FloatPort('ink', 'Ink & Features', { hint: 'Mask of outlines and dark internal details like eyes and seams.' }),
    new FloatPort('outline', 'Outline', { hint: '1-cell border mask around the character.' }),
    new FloatPort('paletteId', 'Palette ID', { hint: 'Clean 0–1 color band ID sorted dark to light for custom biome splits.' }),
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('color')
    if (!src || src.kind !== 'number' || !Array.isArray(src.lanes) || src.lanes.length === 0) {
      io.issue('Wire a Color field (such as an Image node) into Color.')
      return {}
    }

    const width = Math.floor(io.width)
    const height = Math.floor(io.height)
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      io.issue('Map dimensions must be positive numbers.')
      return {}
    }

    const kTarget = clamp(Math.round(numIn(io, 'colors', 6)), 2, 16)
    const clarity = clamp(numIn(io, 'clarity', 0.55), 0, 2)
    const preserveThin = clamp(numIn(io, 'preserveThin', 0.8), 0, 1)
    const bgTol = clamp(numIn(io, 'bgTolerance', 0.14), 0, 1)
    const outlineStrength = clamp(numIn(io, 'outline', 1), 0, 1)
    const inkThreshold = clamp(numIn(io, 'inkThreshold', 0.28), 0, 1)
    const despeckle = clamp(numIn(io, 'despeckle', 0.35), 0, 1)

    const lanes = src.lanes as Comp[]
    const rLane = lanes[0]
    const gLane = lanes.length >= 3 ? lanes[1] : lanes[0]
    const bLane = lanes.length >= 3 ? lanes[2] : lanes[0]
    const aLane = lanes.length >= 4 ? lanes[3] : 1

    const total = width * height
    const srcR = new Float32Array(total)
    const srcG = new Float32Array(total)
    const srcB = new Float32Array(total)
    const srcA = new Float32Array(total)

    let hasAlpha = false
    for (let py = 0; py < height; py++) {
      const row = py * width
      for (let px = 0; px < width; px++) {
        const i = row + px
        srcR[i] = clamp(sampleComp(rLane, px, py, width, height), 0, 1)
        srcG[i] = clamp(sampleComp(gLane, px, py, width, height), 0, 1)
        srcB[i] = clamp(sampleComp(bLane, px, py, width, height), 0, 1)
        const a = clamp(sampleComp(aLane, px, py, width, height), 0, 1)
        srcA[i] = a
        if (a < 0.95) hasAlpha = true
      }
    }

    // 1. Foreground extraction: alpha mask + optional edge flood-fill background key
    const fg = new Uint8Array(total)
    const alphaCutoff = 0.45 - preserveThin * 0.25
    for (let i = 0; i < total; i++) {
      fg[i] = !hasAlpha || srcA[i] >= alphaCutoff ? 1 : 0
    }

    if (bgTol > 0 && !hasAlpha) {
      const corners = [0, width - 1, (height - 1) * width, total - 1]
      const bgTolSq = bgTol * bgTol * 9
      let bestCorner = corners[0]
      let bestMatches = -1
      for (const c of corners) {
        let matches = 0
        for (const other of corners) {
          if (colorDistSq(srcR[c], srcG[c], srcB[c], srcR[other], srcG[other], srcB[other]) <= bgTolSq) {
            matches++
          }
        }
        if (matches > bestMatches) {
          bestMatches = matches
          bestCorner = c
        }
      }

      const bgR = srcR[bestCorner]
      const bgG = srcG[bestCorner]
      const bgB = srcB[bestCorner]

      const visited = new Uint8Array(total)
      const queue = new Int32Array(total)
      let head = 0
      let tail = 0

      const trySeed = (idx: number) => {
        if (visited[idx]) return
        if (!fg[idx] || colorDistSq(srcR[idx], srcG[idx], srcB[idx], bgR, bgG, bgB) <= bgTolSq) {
          visited[idx] = 1
          fg[idx] = 0
          queue[tail++] = idx
        }
      }

      for (let x = 0; x < width; x++) {
        trySeed(x)
        trySeed((height - 1) * width + x)
      }
      for (let y = 1; y < height - 1; y++) {
        trySeed(y * width)
        trySeed(y * width + width - 1)
      }

      while (head < tail) {
        const cur = queue[head++]
        const cx = cur % width
        const cy = (cur - cx) / width
        if (cx > 0) trySeed(cur - 1)
        if (cx + 1 < width) trySeed(cur + 1)
        if (cy > 0) trySeed(cur - width)
        if (cy + 1 < height) trySeed(cur + width)
      }
    }

    // 2. Thin-strand preservation: rescue faint alpha strokes and bridge 1-cell gaps on thin lines
    if (preserveThin > 0) {
      const thinFlag = new Uint8Array(total)
      for (let py = 0; py < height; py++) {
        const row = py * width
        for (let px = 0; px < width; px++) {
          const i = row + px
          if (fg[i] && countFgNeighbors(fg, px, py, width, height) <= 3) {
            thinFlag[i] = 1
          }
        }
      }

      const softAlpha = 0.08 + (1 - preserveThin) * 0.14
      const rescued = new Uint8Array(total)

      for (let py = 1; py < height - 1; py++) {
        const row = py * width
        for (let px = 1; px < width - 1; px++) {
          const i = row + px
          if (fg[i]) continue

          const n = fg[i - width]
          const s = fg[i + width]
          const w = fg[i - 1]
          const e = fg[i + 1]
          const nw = fg[i - width - 1]
          const ne = fg[i - width + 1]
          const sw = fg[i + width - 1]
          const se = fg[i + width + 1]

          // Opposite-pair bridge along a thin strand (rejoins broken halos & thin blades)
          const bridgesThin =
            (n && s && (thinFlag[i - width] || thinFlag[i + width])) ||
            (w && e && (thinFlag[i - 1] || thinFlag[i + 1])) ||
            (nw && se && (thinFlag[i - width - 1] || thinFlag[i + width + 1])) ||
            (ne && sw && (thinFlag[i - width + 1] || thinFlag[i + width - 1]))

          // Faint anti-aliased pixel directly extending a thin strand
          const touchesThin =
            hasAlpha &&
            srcA[i] >= softAlpha &&
            (thinFlag[i - width] ||
              thinFlag[i + width] ||
              thinFlag[i - 1] ||
              thinFlag[i + 1] ||
              thinFlag[i - width - 1] ||
              thinFlag[i - width + 1] ||
              thinFlag[i + width - 1] ||
              thinFlag[i + width + 1])

          if (bridgesThin || touchesThin) {
            rescued[i] = 1
          }
        }
      }

      for (let py = 1; py < height - 1; py++) {
        const row = py * width
        for (let px = 1; px < width - 1; px++) {
          const i = row + px
          if (!rescued[i]) continue
          fg[i] = 1
          // If the bridged gap cell had near-zero alpha, inherit the color of its foreground neighbors
          if (hasAlpha && srcA[i] < 0.25) {
            let sumR = 0
            let sumG = 0
            let sumB = 0
            let cnt = 0
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue
                const ni = (py + dy) * width + (px + dx)
                if (!fg[ni] || rescued[ni]) continue
                sumR += srcR[ni]
                sumG += srcG[ni]
                sumB += srcB[ni]
                cnt++
              }
            }
            if (cnt > 0) {
              srcR[i] = sumR / cnt
              srcG[i] = sumG / cnt
              srcB[i] = sumB / cnt
            }
          }
        }
      }
    }

    // 3. Unsharp clarity + saturation boost on foreground pixels
    const workR = new Float32Array(total)
    const workG = new Float32Array(total)
    const workB = new Float32Array(total)
    const satBoost = 1 + clarity * 0.45
    const sharpAmount = clarity * 0.65

    let fgCount = 0
    for (let py = 0; py < height; py++) {
      const row = py * width
      for (let px = 0; px < width; px++) {
        const i = row + px
        if (!fg[i]) continue
        fgCount++

        let r = srcR[i]
        let g = srcG[i]
        let b = srcB[i]

        if (sharpAmount > 0) {
          let sumR = 0
          let sumG = 0
          let sumB = 0
          let count = 0
          for (let dy = -1; dy <= 1; dy++) {
            const ny = py + dy
            if (ny < 0 || ny >= height) continue
            for (let dx = -1; dx <= 1; dx++) {
              const nx = px + dx
              if (nx < 0 || nx >= width) continue
              const ni = ny * width + nx
              if (!fg[ni]) continue
              sumR += srcR[ni]
              sumG += srcG[ni]
              sumB += srcB[ni]
              count++
            }
          }
          if (count > 0) {
            r += (r - sumR / count) * sharpAmount
            g += (g - sumG / count) * sharpAmount
            b += (b - sumB / count) * sharpAmount
          }
        }

        const y = luma(r, g, b)
        workR[i] = clamp(y + (r - y) * satBoost, 0, 1)
        workG[i] = clamp(y + (g - y) * satBoost, 0, 1)
        workB[i] = clamp(y + (b - y) * satBoost, 0, 1)
      }
    }

    const outR = new Float32Array(total)
    const outG = new Float32Array(total)
    const outB = new Float32Array(total)
    const outA = new Float32Array(total)
    const outSil = new Float32Array(total)
    const outHi = new Float32Array(total)
    const outMid = new Float32Array(total)
    const outShad = new Float32Array(total)
    const outOutline = new Float32Array(total)
    const outPal = new Float32Array(total)
    const outInk = new Float32Array(total)

    if (fgCount === 0) {
      return {
        color: {
          kind: 'number',
          type: 'color',
          lanes: [
            { width, height, values: outR },
            { width, height, values: outG },
            { width, height, values: outB },
            { width, height, values: outA },
          ],
        },
        silhouette: { kind: 'number', type: 'float', lanes: [{ width, height, values: outSil }] },
        highlights: { kind: 'number', type: 'float', lanes: [{ width, height, values: outHi }] },
        midtones: { kind: 'number', type: 'float', lanes: [{ width, height, values: outMid }] },
        shadows: { kind: 'number', type: 'float', lanes: [{ width, height, values: outShad }] },
        ink: { kind: 'number', type: 'float', lanes: [{ width, height, values: outInk }] },
        outline: { kind: 'number', type: 'float', lanes: [{ width, height, values: outOutline }] },
        paletteId: { kind: 'number', type: 'float', lanes: [{ width, height, values: outPal }] },
      }
    }

    // 4. Deterministic furthest-point palette seeding (preserves small accent colors like eyes)
    const fgIndices = new Int32Array(fgCount)
    let darkestIdx = -1
    let darkestLuma = 2
    let ptr = 0
    for (let i = 0; i < total; i++) {
      if (!fg[i]) continue
      fgIndices[ptr++] = i
      const y = luma(workR[i], workG[i], workB[i])
      if (y < darkestLuma) {
        darkestLuma = y
        darkestIdx = i
      }
    }

    const k = Math.min(kTarget, fgCount)
    const palR = new Float32Array(k)
    const palG = new Float32Array(k)
    const palB = new Float32Array(k)
    const minDist = new Float32Array(fgCount).fill(1e9)

    palR[0] = workR[darkestIdx]
    palG[0] = workG[darkestIdx]
    palB[0] = workB[darkestIdx]

    for (let c = 1; c < k; c++) {
      const prevR = palR[c - 1]
      const prevG = palG[c - 1]
      const prevB = palB[c - 1]
      let farPos = 0
      let farDist = -1

      for (let p = 0; p < fgCount; p++) {
        const idx = fgIndices[p]
        const d = colorDistSq(workR[idx], workG[idx], workB[idx], prevR, prevG, prevB)
        if (d < minDist[p]) minDist[p] = d
        if (minDist[p] > farDist) {
          farDist = minDist[p]
          farPos = p
        }
      }

      const pick = fgIndices[farPos]
      palR[c] = workR[pick]
      palG[c] = workG[pick]
      palB[c] = workB[pick]
    }

    // 5. Perceptual K-means refinement
    const assign = new Int16Array(total).fill(-1)
    const sumR = new Float32Array(k)
    const sumG = new Float32Array(k)
    const sumB = new Float32Array(k)
    const counts = new Int32Array(k)

    for (let iter = 0; iter < 6; iter++) {
      sumR.fill(0)
      sumG.fill(0)
      sumB.fill(0)
      counts.fill(0)

      for (let p = 0; p < fgCount; p++) {
        const idx = fgIndices[p]
        const r = workR[idx]
        const g = workG[idx]
        const b = workB[idx]
        let bestC = 0
        let bestD = 1e9
        for (let c = 0; c < k; c++) {
          const d = colorDistSq(r, g, b, palR[c], palG[c], palB[c])
          if (d < bestD) {
            bestD = d
            bestC = c
          }
        }
        assign[idx] = bestC
        sumR[bestC] += r
        sumG[bestC] += g
        sumB[bestC] += b
        counts[bestC]++
      }

      for (let c = 0; c < k; c++) {
        if (counts[c] > 0) {
          palR[c] = sumR[c] / counts[c]
          palG[c] = sumG[c] / counts[c]
          palB[c] = sumB[c] / counts[c]
        }
      }
    }

    // Sort palette from darkest to brightest so Palette ID & tonal splits are consistent
    const order = Array.from({ length: k }, (_, i) => i).sort(
      (a, b) => luma(palR[a], palG[a], palB[a]) - luma(palR[b], palG[b], palB[b]),
    )
    const invOrder = new Int16Array(k)
    const sortedR = new Float32Array(k)
    const sortedG = new Float32Array(k)
    const sortedB = new Float32Array(k)
    const sortedY = new Float32Array(k)
    for (let i = 0; i < k; i++) {
      invOrder[order[i]] = i
      sortedR[i] = palR[order[i]]
      sortedG[i] = palG[order[i]]
      sortedB[i] = palB[order[i]]
      sortedY[i] = luma(sortedR[i], sortedG[i], sortedB[i])
    }
    for (let p = 0; p < fgCount; p++) {
      const idx = fgIndices[p]
      assign[idx] = invOrder[assign[idx]]
    }

    // 6. Contrast-aware despeckle (cleans stray pixels without erasing sharp eyes)
    if (despeckle > 0) {
      const cleaned = new Int16Array(assign)
      const hist = new Int32Array(k)
      const keepContrastSq = (1.05 - despeckle) * (1.05 - despeckle) * 2.5

      for (let py = 1; py < height - 1; py++) {
        const row = py * width
        for (let px = 1; px < width - 1; px++) {
          const i = row + px
          const cur = assign[i]
          if (cur < 0) continue

          hist.fill(0)
          let same = 0
          let bestC = cur
          let bestCnt = 0
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue
              const nc = assign[(py + dy) * width + (px + dx)]
              if (nc < 0) continue
              if (nc === cur) same++
              const cnt = ++hist[nc]
              if (cnt > bestCnt) {
                bestCnt = cnt
                bestC = nc
              }
            }
          }

          if (same === 0 && bestCnt >= 5) {
            const dSq = colorDistSq(
              sortedR[cur],
              sortedG[cur],
              sortedB[cur],
              sortedR[bestC],
              sortedG[bestC],
              sortedB[bestC],
            )
            if (dSq < keepContrastSq) cleaned[i] = bestC
          }
        }
      }
      assign.set(cleaned)
    }

    // 7. Emit clarified color, silhouette, tonal splits, 1-cell outline, palette ID, and ink
    const minY = sortedY[0]
    const ySpan = Math.max(0.001, sortedY[k - 1] - minY)
    const invK = k > 1 ? 1 / (k - 1) : 0

    for (let py = 0; py < height; py++) {
      const row = py * width
      for (let px = 0; px < width; px++) {
        const i = row + px
        if (fg[i]) {
          const c = assign[i]
          const r = sortedR[c]
          const g = sortedG[c]
          const b = sortedB[c]
          const curY = sortedY[c]
          const normY = (curY - minY) / ySpan

          outSil[i] = 1
          outPal[i] = (c + 1) / k
          outR[i] = r
          outG[i] = g
          outB[i] = b
          outA[i] = 1

          if (normY >= 0.68) outHi[i] = 1
          else if (normY >= 0.34) outMid[i] = 1
          else outShad[i] = 1

          // Detect dark internal details (eyes, mouths, armor seams) via local luminance drop
          let maxNeighborY = curY
          if (px > 0 && fg[i - 1]) maxNeighborY = Math.max(maxNeighborY, sortedY[assign[i - 1]])
          if (px + 1 < width && fg[i + 1]) maxNeighborY = Math.max(maxNeighborY, sortedY[assign[i + 1]])
          if (py > 0 && fg[i - width]) maxNeighborY = Math.max(maxNeighborY, sortedY[assign[i - width]])
          if (py + 1 < height && fg[i + width]) maxNeighborY = Math.max(maxNeighborY, sortedY[assign[i + width]])

          const isDarkFeature =
            inkThreshold > 0 &&
            ((c === 0 && curY < 0.22 && invK > 0) || maxNeighborY - curY >= 0.45 - inkThreshold * 0.35)
          if (isDarkFeature) outInk[i] = 1
        } else {
          // 1-cell outer border around the silhouette
          const touchesFg =
            (px > 0 && fg[i - 1]) ||
            (px + 1 < width && fg[i + 1]) ||
            (py > 0 && fg[i - width]) ||
            (py + 1 < height && fg[i + width])

          if (touchesFg) {
            outOutline[i] = 1
            outInk[i] = 1
            if (outlineStrength > 0) {
              outR[i] = 0.08
              outG[i] = 0.08
              outB[i] = 0.1
              outA[i] = outlineStrength
            }
          }
        }
      }
    }

    return {
      color: {
        kind: 'number',
        type: 'color',
        lanes: [
          { width, height, values: outR },
          { width, height, values: outG },
          { width, height, values: outB },
          { width, height, values: outA },
        ],
      },
      silhouette: { kind: 'number', type: 'float', lanes: [{ width, height, values: outSil }] },
      highlights: { kind: 'number', type: 'float', lanes: [{ width, height, values: outHi }] },
      midtones: { kind: 'number', type: 'float', lanes: [{ width, height, values: outMid }] },
      shadows: { kind: 'number', type: 'float', lanes: [{ width, height, values: outShad }] },
      ink: { kind: 'number', type: 'float', lanes: [{ width, height, values: outInk }] },
      outline: { kind: 'number', type: 'float', lanes: [{ width, height, values: outOutline }] },
      paletteId: { kind: 'number', type: 'float', lanes: [{ width, height, values: outPal }] },
    }
  }
}

registerMapNode(new SpriteClarifierNode())
