import { isInked, rotatedSelectionBounds, type Deco } from './artwork'
import { designPalette } from './designColors'
import { ZIP_HALF, type Pouch } from './pouch'
import type { PanelBox } from './aiArtwork'
import type { ArtworkAnchorPanel } from './artworkResize'
import type { Dieline } from './types'

// Panel-local, in mm. Never serialize the user's existing text, asset bytes, layer names or IDs.
export const REGION_KINDS = ['front', 'back', 'hole', 'zip', 'valve', 'text', 'image', 'nutrition', 'shape', 'path'] as const
export type ArtworkRegion = {
  panel: string
  kind: typeof REGION_KINDS[number]
  x: number
  y: number
  w: number
  h: number
}
export type ArtworkContext = { regions: ArtworkRegion[]; colors: string[]; fonts: string[] }
export const MAX_ART_REGIONS = 40
export type ArtworkPouch = Pick<Pouch, 'zipY' | 'valveAt' | 'hangHoles'>

export function artworkContext(
  panels: PanelBox[],
  dieline: Pick<Dieline, 'panels'>,
  anchors: readonly ArtworkAnchorPanel[] = [],
  pouch?: ArtworkPouch | null,
  existing: readonly Deco[] = [],
): ArtworkContext {
  const regions: ArtworkRegion[] = []
  const printable = panels.filter(p => p.print)
  const mm = (n: number) => Math.round(n * 10) / 10
  function add(p: PanelBox, kind: ArtworkRegion['kind'], x0: number, y0: number, x1: number, y1: number) {
    if (regions.length >= MAX_ART_REGIONS) return
    const x = mm(Math.max(x0 - p.x0, 0)), y = mm(Math.max(y0 - p.y0, 0))
    const w = mm(Math.min(x1, p.x1) - p.x0 - x), h = mm(Math.min(y1, p.y1) - p.y0 - y)
    if (w > 0 && h > 0) regions.push({ panel: p.id, kind, x, y, w, h })
  }
  for (const a of anchors) {
    const panel = printable.find(p => p.id === a.sourcePanelId)
    if (panel && a.id.startsWith('pouch-')) {
      add(panel, a.id === 'pouch-front-body' ? 'front' : 'back', a.x0, a.y0, a.x1, a.y1)
    }
  }
  for (const p of printable) {
    if (pouch) {
      if (pouch.zipY !== undefined) add(p, 'zip', p.x0, pouch.zipY - ZIP_HALF, p.x1, pouch.zipY + ZIP_HALF)
      for (const { x, y, r } of pouch.hangHoles) add(p, 'hole', x - r, y - r, x + r, y + r)
      if (pouch.valveAt) {
        const { x, y, r } = pouch.valveAt
        add(p, 'valve', x - r, y - r, x + r, y + r)
      }
    }
    for (const hole of dieline.panels.find(panel => panel.id === p.id)?.holes ?? []) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      for (const { x, y } of hole) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y)
        x1 = Math.max(x1, x); y1 = Math.max(y1, y)
      }
      add(p, 'hole', x0, y0, x1, y1)
    }
  }
  const visible = existing.filter(d => isInked(d) && d.opacity !== 0)
  // Reserve the budget for copy and photographs before ornaments on a busy canvas.
  const priority = { text: 0, nutrition: 0, image: 1, shape: 2, path: 2 }
  for (const d of visible.sort((a, b) => priority[a.type] - priority[b.type])) {
    if (regions.length >= MAX_ART_REGIONS) break
    const b = rotatedSelectionBounds([d], [d.id])
    if (b) for (const p of printable) add(p, d.type, b.x0, b.y0, b.x1, b.y1)
  }
  const colors = designPalette({ decos: visible }).colors.slice(0, 6).map(c => c.hex)
  const fonts = [...new Set(visible.flatMap(d => d.type === 'text' && d.font ? [d.font] : []))].slice(0, 3)
  return { regions, colors, fonts }
}
