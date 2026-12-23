import { describe, expect, it } from 'vitest'
import { panelBoxes, type PanelBox } from '../src/core/aiArtwork'
import { artworkContext, MAX_ART_REGIONS } from '../src/core/artworkContext'
import { pouchAnchorPanels } from '../src/core/artworkResize'
import { generatePouch } from '../src/core/pouch'
import { getMaterial } from '../src/core/materials'
import type { Deco } from '../src/core/artwork'
import { describeArtworkContext, parseArtworkContext } from './artworkContext'

const front: PanelBox = { id: 'front', x0: 80, y0: 100, x1: 160, y1: 220, w: 80, h: 120, role: 'หน้า', print: true }
const text: Deco = { id: 'secret-id', type: 'text', name: 'private layer', text: 'private copy', font: 'kanit', size: 8, x: 90, y: 112, w: 26, rot: 90, color: '#ca8921' }

describe('Copilot artwork context', () => {
  it('uses visible rotated boxes relative to the panel without exposing content, asset data, or hidden colors', () => {
    const ctx = artworkContext([front], { panels: [] }, [], null, [
      text, { ...text, id: 'hidden', hidden: true, color: '#badbad' },
      { type: 'image', id: 'photo', x: 154, y: 108, w: 24, h: 20, aspect: 1.2, rot: 0, src: 'data:image/png;base64,private' },
    ])
    expect(ctx).toEqual({ fonts: ['kanit'], colors: ['#CA8921'], regions: [
      { kind: 'text', panel: 'front', x: 18, y: 4, w: 10, h: 26 },
      { kind: 'image', panel: 'front', x: 74, y: 8, w: 6, h: 20 },
    ] })
    expect(parseArtworkContext(ctx, [front], true)).toEqual(ctx)
    expect(parseArtworkContext(ctx, [front], false)).toEqual({ fonts: [], colors: [], regions: [] })
  })

  it('maps real pouch body regions, valve, zip and hanging holes to their source panels', () => {
    for (const style of ['stand', 'pillow'] as const) {
      const pouch = generatePouch({ W: 120, D: 40, H: 180 }, getMaterial('pouch-foil'), { style, zipper: true, addons: { hangHole: true, valve: true } })
      const panels = panelBoxes(pouch.label)
      const ctx = artworkContext(panels, pouch.label, pouchAnchorPanels(panels, pouch), pouch)
      const parsed = parseArtworkContext(ctx, panels, false)!
      expect(parsed.regions.map(r => r.kind)).toEqual(expect.arrayContaining(['front', 'back', 'zip', 'valve', 'hole']))
      const body = parsed.regions.find(r => r.kind === 'front')!
      expect(body.panel).toBe(style === 'pillow' ? 'film' : 'front')
      const lines = describeArtworkContext(parsed).join('\n')
      expect(lines).toContain('เว้นวาล์ว')
      expect(lines).toContain('เว้นซิป')
    }
  })

  it('ignores extra fields, invalid bounds, unknown panels and excessive context', () => {
    const rect = { panel: 'front', kind: 'hole', x: 1, y: 1, w: 10, h: 10 }
    const valid = { regions: [rect], colors: [], fonts: [] }
    expect(parseArtworkContext({ ...valid, regions: [{ ...rect, text: 'private' }, { ...rect, panel: 'missing' }, { ...rect, x: 76 }] }, [front], false)).toEqual(valid)
    expect(parseArtworkContext({ ...valid, colors: ['bad'] }, [front], true)).toBeUndefined()
    expect(parseArtworkContext({ ...valid, fonts: ['untrusted'] }, [front], true)).toBeUndefined()
    expect(parseArtworkContext({ ...valid, regions: Array(MAX_ART_REGIONS + 1).fill(rect) }, [front], true)).toBeUndefined()
  })
})
