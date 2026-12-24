import { describe, expect, it } from 'vitest'
import { cloudProjectDocumentSchema, createProjectInputSchema, legacyImportInputSchema } from './validation'
import { FONTS, FRAMES, parseDeco, type ImageEl } from '../../../src/core/artwork'
import { TEXT_FX_KINDS } from '../../../src/core/textFx'

const validDocument = () => ({
  live: {
    template: 'tuck-end',
    materialId: 'carton-300',
    W: 80,
    D: 50,
    H: 120,
    handle: false,
  },
  qty: 500,
  fillColor: null,
  decos: [],
  history: [],
  histIdx: -1,
})

describe('cloud project validation', () => {
  it('accepts a strict minimal document without repairing values', () => {
    expect(cloudProjectDocumentSchema.parse(validDocument())).toEqual(validDocument())
  })

  it('accepts the package background gradient and rejects malformed stops', () => {
    const fillGrad = { from: '#ffffff', to: '#061fa6', angle: 0, kind: 'angular', stops: [{ color: '#ffffff', at: 0, alpha: 0.5 }, { color: '#061fa6', at: 1 }] }
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), fillColor: '#ffffff', fillGrad }).success).toBe(true)
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), fillGrad: { ...fillGrad, kind: 'spiral' } }).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), fillGrad: { ...fillGrad, stops: [{ color: '#fff', at: 2 }] } }).success).toBe(false)
  })

  it('accepts boolean-shape paths with extra rings (subpaths) and rejects degenerate rings', () => {
    const ring = [{ nx: 0, ny: 0 }, { nx: 1, ny: 0 }, { nx: 1, ny: 1 }, { nx: 0, ny: 1 }]
    const hole = [{ nx: 0.25, ny: 0.25 }, { nx: 0.25, ny: 0.75 }, { nx: 0.75, ny: 0.75 }]
    const path = { id: 'p1', type: 'path', x: 10, y: 10, w: 30, h: 30, rot: 0, anchors: ring, subpaths: [hole], closed: true, fill: '#ff0000', stroke: 'none', strokeW: 0 }
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), decos: [path] }).success).toBe(true)
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), decos: [{ ...path, subpaths: [hole.slice(0, 2)] }] }).success).toBe(false)
  })

  it('accepts cutout on shapes and paths, rejects non-boolean cutout', () => {
    const shape = { id: 's1', type: 'shape', shape: 'ellipse', x: 10, y: 10, w: 30, h: 30, rot: 0, fill: '#ff0000', stroke: 'none', strokeW: 0, cutout: true }
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), decos: [shape] }).success).toBe(true)
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), decos: [{ ...shape, cutout: 'yes' }] }).success).toBe(false)
  })

  it('accepts the shape badge edge and rejects unknown edge kinds', () => {
    const shape = { id: 's1', type: 'shape', shape: 'ellipse', x: 10, y: 10, w: 30, h: 30, rot: 0, fill: '#ff0000', stroke: 'none', strokeW: 0, edge: { kind: 'scallop', n: 24, depth: 50 } }
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), decos: [shape] }).success).toBe(true)
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), decos: [{ ...shape, edge: { kind: 'flower', n: 24, depth: 50 } }] }).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), decos: [{ ...shape, edge: { kind: 'zigzag', n: 24, depth: 50, extra: 1 } }] }).success).toBe(false)
  })

  it('ช่องตาราง: รับความสูงแถวที่ตั้งไว้ และปฏิเสธค่าผิด', () => {
    const cell = { id: 'c1', type: 'shape', shape: 'rect', fill: '#ffffff', stroke: '#000000', strokeW: 0.3, w: 20, h: 9, x: 0, y: 0, rot: 0, groupId: 'g' }
    const ok = (c: unknown) => cloudProjectDocumentSchema.safeParse({ ...validDocument(), decos: [{ ...cell, cell: c }] }).success
    expect([ok({ r: 0, c: 0 }), ok({ r: 0, c: 0, h: 5.5 })]).toEqual([true, true])
    expect([ok({ r: 0, c: 0, h: 0 }), ok({ r: 0, c: 0, h: '5' }), ok({ r: 0, c: 0, x: 1 })]).toEqual([false, false, false])
  })

  it('rejects unknown fields, unsupported registry values, and out-of-range dimensions', () => {
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), hiddenPayload: true }).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse({
      ...validDocument(),
      live: { ...validDocument().live, template: 'unknown-template' },
    }).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse({
      ...validDocument(),
      live: { ...validDocument().live, W: 999 },
    }).success).toBe(false)
  })

  it('accepts sticker cut/sheet settings, small stickers and pouch zipper positions the editor saves', () => {
    const sticker = {
      ...validDocument(),
      live: { ...validDocument().live, template: 'sticker', materialId: 'sticker-pp', W: 12, H: 12 },
      stickerCut: { shape: 'contour', border: 'white', offset: 2, sheet: 'custom', perSheet: 24, sheetW: 320, sheetH: 450, sheetMargin: 3, sheetGap: 4 },
    }
    expect(cloudProjectDocumentSchema.safeParse(sticker).success).toBe(true)
    expect(cloudProjectDocumentSchema.safeParse({
      ...validDocument(),
      live: { ...validDocument().live, W: 12 },
    }).success).toBe(false) // กล่องยังขั้นต่ำ 30
    expect(cloudProjectDocumentSchema.safeParse({
      ...sticker,
      stickerCut: { ...sticker.stickerCut, hidden: true },
    }).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse({
      ...validDocument(),
      zipper: true,
      pouchAddons: { valve: true, zipAt: 40, tearAt: 22 },
    }).success).toBe(true)
  })

  it('accepts every editor font and text effects, rejects unknown effects', () => {
    const text = (over: Record<string, unknown>) => ({
      ...validDocument(),
      decos: [{ id: 't1', type: 'text', text: 'สวัสดี', color: '#222222', size: 10, w: 30, x: 0, y: 0, rot: 0, ...over }],
    })
    for (const f of FONTS) expect(cloudProjectDocumentSchema.safeParse(text({ font: f.id })).success, f.id).toBe(true)
    const styled = cloudProjectDocumentSchema.parse(text({ italic: true, underline: true }))
    expect(styled.decos[0]).toMatchObject({ italic: true, underline: true })
    expect(cloudProjectDocumentSchema.safeParse(text({ italic: 'true' })).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse(text({ underline: 1 })).success).toBe(false)
    for (const k of TEXT_FX_KINDS) expect(cloudProjectDocumentSchema.safeParse(text({ fx: { kind: k.id } })).success, k.id).toBe(true)
    expect(cloudProjectDocumentSchema.safeParse(text({
      fx: { kind: 'double', color: '#ffffff', color2: '#000000', width: 8, width2: 4 }, ls: -5, grad: { from: '#111111', to: '#222222', angle: 10 },
    })).success).toBe(true)
    expect(cloudProjectDocumentSchema.safeParse(text({ fx: { kind: 'neon' } })).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse(text({ fx: { kind: 'drop', blur: 999 } })).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse(text({ fx: { kind: 'drop', extra: 1 } })).success).toBe(false)
  })

  it('requires immutable asset IDs instead of browser image URLs', () => {
    expect(cloudProjectDocumentSchema.safeParse({
      ...validDocument(),
      decos: [{
        id: 'image-1',
        type: 'image',
        src: 'data:image/png;base64,AAAA',
        aspect: 1,
        x: 0,
        y: 0,
        rot: 0,
        w: 20,
        h: 20,
      }],
    }).success).toBe(false)
  })

  it('รูปภาพ: กรอบ/ครอป + สไตล์รูปภาพผ่าน schema และค่าผิดถูกปฏิเสธ', () => {
    const { src: _src, ...stored } = parseDeco({
      id: 'i1', type: 'image', src: 'data:image/png;base64,AAAA', aspect: 1, x: 0, y: 0, rot: 0, w: 20, h: 20,
      cropX: -0.4, cropY: 1, cropZoom: 2.5,
      tone: { kind: 'duo', color: '#154049', color2: '#fbf3df' }, adjust: { bright: 20, temp: -30 },
      border: { color: '#ff0000', w: 1.5, dash: 'dot' }, outline: { width: 2, color: '#ffffff', width2: 1, color2: '#154049' }, fx: { kind: 'drop', blur: 2 },
    }) as ImageEl
    const doc = (over: Record<string, unknown> = {}) => cloudProjectDocumentSchema.safeParse({
      ...validDocument(), decos: [{ ...stored, assetId: '6f9619ff-8b86-4d01-b42d-00cf4fc964ff', ...over }],
    })
    expect(doc().error?.issues ?? []).toEqual([])
    for (const f of FRAMES) expect(doc({ frame: f.id }).success, f.id).toBe(true)
    expect(doc({ frame: 'blob' }).success).toBe(false)
    expect(doc({ tone: { kind: 'neon' } }).success).toBe(false)
    expect(doc({ adjust: { bright: 101 } }).success).toBe(false)
    expect(doc({ border: { color: '#ff0000', w: 0 } }).success).toBe(false)
  })

  it('rejects panel anchors with nonpositive geometry, out-of-panel positions, or unknown fields', () => {
    const panelAnchor = { panelId: 'front', panelW: 80, panelH: 120, u: 0.5, v: 0.2, scale: 1 }
    const doc = (over: Record<string, unknown>) => ({
      ...validDocument(),
      decos: [{
        id: 't1', type: 'text', text: 'Label', color: '#222222', size: 10, w: 30, x: 0, y: 0, rot: 0,
        panelAnchor: { ...panelAnchor, ...over },
      }],
    })
    expect(cloudProjectDocumentSchema.parse(doc({})).decos[0].panelAnchor).toEqual(panelAnchor)
    expect(cloudProjectDocumentSchema.safeParse(doc({ panelW: 0 })).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse(doc({ scale: 0 })).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse(doc({ u: 1.1 })).success).toBe(false)
    expect(cloudProjectDocumentSchema.safeParse(doc({ extra: true })).success).toBe(false)
  })

  it('rejects history indexes and operation envelopes that are not exact', () => {
    expect(cloudProjectDocumentSchema.safeParse({ ...validDocument(), histIdx: 0 }).success).toBe(false)
    expect(createProjectInputSchema.safeParse({
      workspaceId: crypto.randomUUID(),
      operationId: crypto.randomUUID(),
      name: 'งานทดสอบ',
      documentSchemaVersion: 1,
      document: validDocument(),
      actorUserId: crypto.randomUUID(),
    }).success).toBe(false)
  })

  it('requires stable, bounded legacy source identity and a SHA-256 hash', () => {
    const input = {
      workspaceId: crypto.randomUUID(),
      operationId: crypto.randomUUID(),
      sourceInstallationId: crypto.randomUUID(),
      sourceProjectKey: 'projects:0',
      sourceHash: 'a'.repeat(64),
      name: 'งานเดิม',
      documentSchemaVersion: 1,
      document: validDocument(),
    }
    expect(legacyImportInputSchema.safeParse(input).success).toBe(true)
    expect(legacyImportInputSchema.safeParse({ ...input, sourceHash: 'not-a-hash' }).success).toBe(false)
    expect(legacyImportInputSchema.safeParse({ ...input, sourceProjectKey: '' }).success).toBe(false)
  })
})
