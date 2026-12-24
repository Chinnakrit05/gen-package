import { describe, expect, it } from 'vitest'
import { compileArtworkPlan, type ArtElement, type ArtworkPlan } from './aiArtwork'
import { elCenter, elH, rotatedSelectionBounds } from './artwork'
import { artworkContext } from './artworkContext'
import { artworkOrientation } from './artworkOrientation'
import { followPanels } from './panelFollow'
import { reviewArtwork } from './artworkReview'
import { getMaterial } from './materials'
import { getTemplate } from './templates'

const mat = getMaterial('carton-300')
const box = { W: 80, D: 50, H: 120, handle: false }
const make = (id: string) => getTemplate(id).generate(box, mat)
const plan = (...elements: ArtElement[]): ArtworkPlan => ({ name: null, explanation: '', fillColor: null, background: null, elements })
const title = { type: 'text', panel: 'tuck-top', text: 'YURA', size: 5, color: '#321234', x: 40.4, y: 31, anchor: 'center' } as const
const logo = { type: 'image', panel: 'tuck-top', src: 'asset:logo', x: 31.4, y: 9, w: 18 } as const
const options = { assets: { logo: { src: 'data:image/png;base64,AAAA', aspect: 1 } }, anchorPanels: true }

describe('Copilot folded reading direction', () => {
  it.each([
    ['tuck-end', { front: 0, back: 0, 'side-left': 0, 'side-right': 0, 'tuck-top': 180, 'tuck-bot': 180 }],
    ['reverse-tuck', { 'tuck-top': 180, 'tuck-bot': 0 }],
    ['display-box', { front: 0, back: 0, 'tuck-top': 0, 'tuck-bot': 0 }],
    ['mailer', { front: 180, back: 0, 'side-left': 270, 'side-right': 90, lid: 180, base: 180 }],
    ['fefco-0427', { front: 270, back: 90, 'side-left': 0, 'side-right': 180, lid: 270 }],
    ['rsc', { 'flap-t-front': 0, 'flap-t-back': 180, 'flap-t-sl': 270, 'flap-t-sr': 90 }],
    ['lid-box', { 'b-base': 180, 'l-base': 0 }],
    ['hanging-door-box', { top: 180, bottom: 180 }],
  ] as const)('uses the hinges and final assembly pose of %s', (id, expected) => {
    const layout = artworkOrientation(make(id), id)
    const input = plan(...Object.keys(expected).map(panel => ({ ...title, panel })))
    const out = layout.toSheet(input, compileArtworkPlan(input, layout.panels))
    expect(out.map(d => d.rot)).toEqual(Object.values(expected))
  })

  it('turns a complete lid around its centre, even with dropped inputs, and anchors it to the sheet', () => {
    const layout = artworkOrientation(make('tuck-end'), 'tuck-end')
    const input = plan({ ...title, panel: 'glue' }, logo, { ...logo, src: 'asset:missing' }, title, { ...title, panel: 'front' })
    const compiled = compileArtworkPlan(input, layout.panels, options)
    const [badge, word, front] = layout.toSheet(input, compiled)
    expect(badge).toMatchObject({ type: 'image', rot: 180, w: 18, h: 18, fit: 'contain' })
    expect(word).toMatchObject({ type: 'text', rot: 180, text: title.text })
    expect(elCenter(badge).x).toBeCloseTo(234.8)
    expect(badge.y).toBeCloseTo(36.5)
    expect(word.y).toBeCloseTo(26.25)
    expect(badge.y - (word.y + elH(word))).toBeCloseTo(4)
    expect(badge.panelAnchor?.v).toBeCloseTo(1 - 18 / 50.8)
    expect(word.panelAnchor?.v).toBeCloseTo(1 - 34.125 / 50.8)
    expect(front).toBe(compiled.decos[2])
    expect(compiled.decos[0].rot).toBe(0)
    const sheet = layout.sheetPanels.map(({ id, x0, x1, y0, y1 }) => ({ id, x0, x1, y0, y1, tile: true }))
    expect(followPanels([badge, word], sheet, sheet)).toEqual([badge, word])
  })

  it.each(['side-left', 'side-right'])('maps asymmetric copy, holes and existing print back and forth on %s', panel => {
    const dieline = make('mailer')
    const layout = artworkOrientation(dieline, 'mailer')
    const sheet = layout.sheetPanels.find(p => p.id === panel)!
    const view = layout.panels.find(p => p.id === panel)!
    expect(view.w).toBe(sheet.h)
    expect(view.h).toBe(sheet.w)
    const input = plan({ ...title, panel, x: 12, y: 7, anchor: 'left' })
    const compiled = compileArtworkPlan(input, layout.panels, options)
    const [label] = layout.toSheet(input, compiled)
    const rect = rotatedSelectionBounds([label], [label.id])!
    expect(label.panelAnchor?.panelW).toBe(sheet.w)
    expect(label.panelAnchor?.panelH).toBe(sheet.h)
    expect(rect.x0).toBeGreaterThan(sheet.x0)
    expect(rect.y0).toBeGreaterThan(sheet.y0)
    expect(rect.x1).toBeLessThan(sheet.x1)
    expect(rect.y1).toBeLessThan(sheet.y1)
    const { x0, x1, y0, y1 } = rect
    dieline.panels.find(p => p.id === panel)!.holes = [[{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }]]
    const context = artworkContext(layout.sheetPanels, dieline, [], null, [label])
    const regions = context.regions.filter(r => r.panel === panel).map(layout.toUpright)
    expect(regions.map(r => r.kind)).toEqual(['hole', 'text'])
    for (const region of regions) {
      expect(region.x).toBeCloseTo(12, 0)
      expect(region.y).toBeCloseTo(7, 0)
      expect(region.w).toBeCloseTo(label.w, 0)
      expect(region.h).toBeCloseTo(elH(label), 0)
    }
    expect(reviewArtwork(input, layout.panels, { regions }, compiled)).toMatchObject([{ code: 'area-occupied' }])
  })

  it('preserves deliberate local rotations, prior artwork and flat projects', () => {
    const layout = artworkOrientation(make('tuck-end'), 'tuck-end')
    const input = plan({ ...title, rot: 350 })
    expect(layout.toSheet(input, compileArtworkPlan(input, layout.panels))[0].rot).toBe(170)
    const card = artworkOrientation(make('card'), 'card')
    expect(card.panels).toEqual(card.sheetPanels)
    const other = artworkOrientation(make('tuck-end'))
    expect(other.panels).toEqual(other.sheetPanels)
  })
})
