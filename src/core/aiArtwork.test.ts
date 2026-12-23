import { describe, expect, it } from 'vitest'
import {
  ART_MIN_TEXT_MM,
  ARTWORK_SCHEMA,
  checkArtworkPlan,
  compileArtworkPlan,
  fitText,
  labelFrontZone,
  estimateTextWidth,
  measureArtworkText,
  FRONT_GAP_MM,
  panelBoxes,
  parseArtworkPlan,
  sanitizeSvg,
  textBlockSize,
} from './aiArtwork'
import { parseDecos, svgArtworkLayer, textAnchorX, withTextW } from './artwork'
import { hexLabelAnchorPanels, hexLabelFrontZone, pouchAnchorPanels } from './artworkResize'
import { getMaterial } from './materials'
import { generatePouch } from './pouch'
import { TEMPLATES } from './templates'
import { generateVessel } from './vessel'

const tuckEnd = () => {
  const tp = TEMPLATES.find((t) => t.id === 'tuck-end')!
  return tp.generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
}

const plan = (elements: unknown[], extra: Record<string, unknown> = {}) => ({ name: 'ทดสอบ', fillColor: '#f3e9d2', background: null, elements, explanation: 'x', ...extra })

describe('ARTWORK_SCHEMA', () => {
  it('ใช้เฉพาะ keyword ที่ structured outputs รับ (เหมือนภาษาแผง)', () => {
    const banned = ['minimum', 'maximum', 'multipleOf', 'minLength', 'maxLength', 'minItems', 'maxItems', 'pattern', 'uniqueItems', 'format']
    // ตรวจ keyword ของ schema เท่านั้น เช่น `pattern` เป็นชื่อ property ของชิ้นงานได้
    const walk = (s: unknown) => {
      if (typeof s !== 'object' || s === null) return
      const o = s as Record<string, unknown>
      for (const k of Object.keys(o)) expect(banned, k).not.toContain(k)
      if (o.type === 'object') {
        expect(o.additionalProperties).toBe(false)
        expect(o.required).toEqual(Object.keys(o.properties as object))
      }
      for (const [key, value] of Object.entries(o)) {
        if (key === 'properties') Object.values(value as object).forEach(walk)
        else walk(value)
      }
    }
    walk(ARTWORK_SCHEMA)
  })
})

describe('panelBoxes', () => {
  it('ให้กรอบทุกแผงของ tuck-end พร้อมบทบาท และ glue เป็นแผงห้ามพิมพ์', () => {
    const boxes = panelBoxes(tuckEnd())
    const ids = boxes.map((b) => b.id)
    expect(ids).toEqual(expect.arrayContaining(['front', 'back', 'side-left', 'side-right', 'glue', 'tuck-top']))
    const front = boxes.find((b) => b.id === 'front')!
    expect(front.w).toBeGreaterThan(80) // ระยะ score บวกความหนาแล้ว
    expect(front.h).toBeCloseTo(120, 6) // ผนังหน้าเตี้ยกว่าผนังหลัง (บานพับฝาเสียบ) ปลายละ t ให้ฝาวางทับ
    expect(front.print).toBe(true)
    expect(boxes.find((b) => b.id === 'glue')!.print).toBe(false)
    expect(front.role).toMatch(/หน้า/)
  })
})

describe('parseArtworkPlan', () => {
  it('รับแผนปกติ ตัดชิ้นที่ผิดชนิดทิ้งพร้อม error', () => {
    const r = parseArtworkPlan(plan([
      { type: 'text', panel: 'front', x: 10, y: 20, text: 'รังทอง', size: 12, color: '#123456', weight: '700', anchor: 'center' },
      { type: 'blob', panel: 'front', x: 0, y: 0 },
      { type: 'shape', panel: 'front', x: 0, y: 100, shape: 'rect', w: 60, h: 10, fill: '#ff0000', stroke: 'none', strokeW: 0 },
    ]))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.plan.elements).toHaveLength(2)
    expect(r.plan.elements[0]).toMatchObject({ type: 'text', weight: 700, anchor: 'center', color: '#123456' })
    expect(r.issues.some((i) => i.code === 'type-unknown')).toBe(true)
    expect(r.plan.fillColor).toBe('#f3e9d2')
  })

  it('ปฏิเสธแผนที่ไม่มีชิ้นงานหรือไม่ใช่ object', () => {
    expect(parseArtworkPlan(null).ok).toBe(false)
    expect(parseArtworkPlan(plan([])).ok).toBe(false)
  })

  it('ตัด curve ออกจากข้อความไทย (สระ/วรรณยุกต์หลุดตอนดัดโค้ง) แต่คงไว้กับละติน', () => {
    const r = parseArtworkPlan(plan([
      { type: 'text', panel: 'front', x: 0, y: 0, text: 'น้ำผึ้ง', size: 10, color: '#000000', curve: 40 },
      { type: 'text', panel: 'front', x: 0, y: 0, text: 'HONEY', size: 10, color: '#000000', curve: 40 },
    ]))
    if (!r.ok) throw new Error('parse')
    expect((r.plan.elements[0] as { curve?: number }).curve).toBeUndefined()
    expect((r.plan.elements[1] as { curve?: number }).curve).toBe(40)
    expect(r.issues.some((i) => i.code === 'curve-thai')).toBe(true)
  })

  it('preset ที่ไม่มี = error, asset/svg ผ่านตัวกรอง', () => {
    const r = parseArtworkPlan(plan([
      { type: 'image', panel: 'front', x: 0, y: 0, w: 20, src: 'preset:nope:#ff0000' },
      { type: 'image', panel: 'front', x: 0, y: 0, w: 20, src: 'asset:logo' },
      { type: 'image', panel: 'front', x: 0, y: 0, w: 20, src: 'svg:<svg viewBox="0 0 10 20"><script>alert(1)</script><rect width="10" height="20" onclick="x()" fill="#fff"/></svg>' },
    ]))
    if (!r.ok) throw new Error('parse')
    expect(r.plan.elements.map((e) => e.type)).toEqual(['image', 'image'])
    expect(r.issues.some((i) => i.code === 'preset-unknown')).toBe(true)
    const svg = (r.plan.elements[1] as { src: string }).src
    expect(svg.startsWith('svg:<svg')).toBe(true)
    expect(svg).not.toMatch(/script|onclick/)
  })
})

describe('sanitizeSvg', () => {
  it('เก็บแท็กวาดรูปและ gradient ตัด script/style/image/use/event/ลิงก์ภายนอก', () => {
    const dirty = `<?xml version="1.0"?><!-- c --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="400" height="200">
      <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient>
      <style>.x{fill:red}</style></defs>
      <rect width="200" height="100" fill="url(#g)" style="stroke:red" onload="evil()"/>
      <image href="http://evil/x.png" width="10" height="10"/>
      <use href="#g"/>
      <a href="javascript:alert(1)"><circle cx="10" cy="10" r="5" fill="url(http://evil)"/></a>
      <text x="5" y="50" font-size="12" fill="#333">สวัสดี &amp; hi &lt;3</text>
      <foreignObject><div>x</div></foreignObject>
    </svg>`
    const r = sanitizeSvg(dirty)
    expect(r).not.toBeNull()
    const svg = r!.svg
    expect(r!.aspect).toBeCloseTo(2)
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 200 100" width="512" height="256"/)
    expect(svg).toContain('<linearGradient id="g"')
    expect(svg).toContain('fill="url(#g)"')
    expect(svg).toContain('<text x="5" y="50" font-size="12" fill="#333">สวัสดี &amp; hi &lt;3</text>')
    for (const bad of ['<style', '<image', '<use', '<a ', 'javascript', 'onload', 'style=', 'foreignObject', 'evil', '<?xml', '<!--']) {
      expect(svg, bad).not.toContain(bad)
    }
    // circle อยู่ใต้ <a> ที่ถูกตัดทั้งก้อน
    expect(svg).not.toContain('<circle')
  })

  it('ไม่มี viewBox แต่มี width/height → สร้าง viewBox; ไม่ใช่ svg หรือว่างเปล่า → null', () => {
    expect(sanitizeSvg('<svg width="30" height="10"><rect width="30" height="10"/></svg>')!.aspect).toBeCloseTo(3)
    expect(sanitizeSvg('<div>x</div>')).toBeNull()
    expect(sanitizeSvg('<svg viewBox="0 0 10 10"><defs></defs></svg>')).toBeNull()
    expect(sanitizeSvg('<svg viewBox="0 0 10 10"><rect width="1" height="1"></svg>')).toBeNull() // ปิดแท็กไม่ครบ
  })
})

describe('Copilot letter spacing', () => {
  it.each([estimateTextWidth, measureArtworkText])('only adds tracking between graphemes, including spaces (%s)', measure => {
    const width = (text: string, ls: number) => textBlockSize({ text, size: 5, ls }, measure).w
    expect(width('ที่นี่', 20) - width('ที่นี่', 0)).toBeCloseTo(1)
    expect(width('A B', 20) - width('A B', 0)).toBeCloseTo(2)
    expect(width('A B', -10) - width('A B', 0)).toBeCloseTo(-1)
    expect(width('A', 60)).toBe(width('A', 0))
    expect(width('', -10)).toBeGreaterThanOrEqual(1)
    expect(width('AA\nBBB', 20)).toBe(width('BBB', 20))
  })

  it('keeps the measured centre of each MUNA panel after the editor remeasures its lines', () => {
    const boxes = panelBoxes(tuckEnd())
    const cases = [
      { panel: 'front', text: 'JASMINE SOAP', ls: 60, size: 3, weight: 400 },
      { panel: 'side-left', text: 'NIGHT\nJASMINE', ls: 8, size: 6, weight: 700 },
    ]
    for (const sample of cases) {
      const box = boxes.find(b => b.id === sample.panel)!
      const p = parseArtworkPlan(plan([{
        type: 'text', anchor: 'center', font: 'kanit', color: '#ffffff', x: box.w / 2, y: 20, ...sample,
      }]))
      if (!p.ok) throw new Error('parse')
      const { decos: [d] } = compileArtworkPlan(p.plan, boxes, { measure: measureArtworkText, anchorPanels: true })
      if (d.type !== 'text') throw new Error('expected text')
      expect(d.text).toBe(sample.text)
      expect(d.w).toBeCloseTo(withTextW(d).w, 8)
      expect(textAnchorX(withTextW(d))).toBeCloseTo(box.x0 + box.w / 2, 8)
      expect(d.panelAnchor?.u).toBeCloseTo(0.5, 8)
    }
  })

  it('uses the same spacing at the wrap threshold and after shrinking', () => {
    const e = { text: 'AB CD', size: 5, ls: 40 }
    for (const measure of [estimateTextWidth, measureArtworkText]) {
      const width = textBlockSize(e, measure).w
      expect(fitText(e, width, 20, measure).text).toBe('AB CD')
      expect(fitText(e, width - 0.1, 20, measure).text).toBe('AB\nCD')
      const small = fitText(e, width - 0.1, 6, measure)
      expect(small.size).toBeLessThan(e.size)
      expect(small.text).toBe(e.text)
      expect(small.w).toBeCloseTo(textBlockSize({ ...e, size: small.size }, measure).w)
    }
  })
})

describe('compileArtworkPlan', () => {
  const d = tuckEnd()
  const boxes = panelBoxes(d)
  const front = boxes.find((b) => b.id === 'front')!

  it('รูปสินค้าใช้สไตล์ของ Editor ที่ยังแก้ไขได้และไม่ฝังฟิลเตอร์ซ้ำลงในต้นฉบับ', () => {
    const style = {
      frame: 'arch',
      tone: { kind: 'duo', color: '#112233', color2: '#ffddbb' },
      adjust: { bright: 5, contrast: 10, sat: -20, temp: 3 },
      border: { w: 0.5, color: '#ffd500', dash: 'dot' },
      outline: { width: 1, color: '#ffffff', width2: 0.5, color2: '#113355' },
      fx: { kind: 'drop', dist: 1, angle: 35, blur: 1.5, alpha: 25 },
    }
    const p = parseArtworkPlan(plan([
      { type: 'image', panel: 'front', x: 10, y: 12, w: 36, src: 'asset:product', radius: 6, circle: true, ...style },
    ]))
    if (!p.ok) throw new Error('parse')
    expect(p.plan.elements[0]).toMatchObject(style)
    const product = { src: 'data:image/png;base64,AAAA', aspect: 1.5 }
    const { decos } = compileArtworkPlan(p.plan, boxes, { assets: { product }, idPrefix: 'p' })
    const saved = parseDecos(JSON.parse(JSON.stringify(decos)))
    expect(saved[0]).toMatchObject({ type: 'image', ...product, w: 36, h: 24, fit: 'contain', ...style })
    expect(saved[0]).not.toHaveProperty('circle')
    expect(saved[0]).not.toHaveProperty('radius')
    const svg = svgArtworkLayer(saved)
    expect(svg.match(/<filter id="itone-p-1"/g)).toHaveLength(1)
    expect(svg.match(/<feColorMatrix/g)).toHaveLength(2)
    expect(svg).toContain('stroke="#ffd500"')
    expect(svg).toContain('<clipPath')
  })

  it('โลโก้คงต้นฉบับและสัดส่วนแม้โมเดลขอครอป เปลี่ยนสี หรือยืดภาพ', () => {
    const image = {
      type: 'image', panel: 'front', x: 10, y: 10, w: 30, h: 30, fit: 'stretch', circle: true, radius: 4,
      frame: 'heart', tone: { kind: 'solid', color: '#112233' }, adjust: { contrast: 20 },
      border: { color: '#ffffff', w: 1 }, fx: { kind: 'drop' }, outline: { width: 1, color: '#ffffff' },
    }
    const p = parseArtworkPlan(plan([
      { ...image, src: 'asset:logo', finish: 'foil-gold', opacity: 0.2 },
      { ...image, src: 'asset:product' },
    ]))
    if (!p.ok) throw new Error('parse')
    const asset = { src: 'data:image/png;base64,AAAA', aspect: 2 }
    const { decos: [logo, product] } = compileArtworkPlan(p.plan, boxes, { assets: { logo: asset, product: asset } })
    expect(logo).toMatchObject({ ...asset, w: 30, h: 15, fit: 'contain' })
    for (const k of ['circle', 'radius', 'frame', 'tone', 'adjust', 'border', 'fx', 'outline', 'finish', 'opacity']) {
      expect(logo).not.toHaveProperty(k)
    }
    expect(product).toMatchObject({ ...asset, fit: 'contain', frame: 'heart', adjust: { contrast: 20 } })
    expect(product).not.toHaveProperty('tone')
  })

  it('บีบสไตล์ให้อยู่ในช่วงที่รองรับ ข้าม null และค่าผิด เก็บรูปเดิมไว้', () => {
    const img = { type: 'image', panel: 'front', x: 12, y: 20, w: 20, src: 'preset:icon-star:#ffaa00' }
    const p = parseArtworkPlan(plan([
      {
        ...img, adjust: { sat: -500, bright: 500, temp: null, contrast: { toString: null } },
        fx: { kind: 'glow', alpha: null, blur: 200, dist: -1, angle: null, color: 'red' },
        frame: 'invalid', tone: { kind: 'invalid' }, outline: { color: 'red', width: 9 },
        border: { w: 0.01, color: '#efefef', dash: 'invalid' },
      },
      { ...img, finish: 'foil-gold', fx: { kind: 'glow' }, outline: { width: 2, color: '#ffffff' } },
      { ...img, tone: { kind: 'solid', color: '#112233' } },
    ]))
    if (!p.ok) throw new Error('parse')
    const { decos } = compileArtworkPlan(p.plan, boxes)
    expect(decos[0]).toMatchObject({ preset: 'icon-star', presetColor: '#ffaa00' })
    expect(decos[0]).toHaveProperty('adjust', { sat: -100, bright: 100 })
    expect(decos[0]).toHaveProperty('fx', { kind: 'glow', blur: 15, dist: 0 })
    expect(decos[0]).toHaveProperty('border', { color: '#efefef', w: 0.25 })
    for (const k of ['frame', 'tone', 'outline']) expect(decos[0]).not.toHaveProperty(k)
    expect(decos[1]).toHaveProperty('finish', 'foil-gold')
    for (const k of ['fx', 'outline']) expect(decos[1]).not.toHaveProperty(k)
    expect(decos[2]).not.toHaveProperty('tone')
  })

  it('เผื่อขอบรูปและสติกเกอร์ทั้งสองชั้นในพื้นที่ปลอดภัย ย่อโดยคงจุดกลาง แผงจิ๋วยังคงรูป', () => {
    const p = parseArtworkPlan(plan([{
      type: 'image', panel: 'front', x: 3, y: 25, w: 74, h: 50, src: 'asset:product',
      border: { w: 1, color: '#224466' }, outline: { width: 1, color: '#ffffff', width2: 0.5, color2: '#002244' },
    }]))
    if (!p.ok) throw new Error('parse')
    const assets = { product: { src: 'data:image/png;base64,AAAA', aspect: 1.48 } }
    const panel = { ...front, x0: 0, y0: 0, x1: 80, y1: 100, w: 80, h: 100 }
    const [d] = compileArtworkPlan(p.plan, [panel], { assets }).decos
    if (d.type !== 'image') throw new Error('image')
    expect(d.x).toBe(5)
    expect(d.w).toBe(70)
    expect(d.y + d.h / 2).toBeCloseTo(50)
    const tiny = compileArtworkPlan(p.plan, [{ ...panel, x1: 0.5, w: 0.5 }], { assets })
    expect(tiny.decos[0].w).toBeGreaterThan(0)
    expect(tiny.decos[0]).not.toHaveProperty('outline')
    expect(tiny.decos[0]).not.toHaveProperty('border')
    expect(tiny.warnings.map(w => w.code)).toContain('image-edges')
  })

  it('ใช้ลายซ้ำกับชิ้นปิด รวมทั้งขอบ เส้นประ เงาและมุมมนที่แก้ต่อได้', () => {
    const style = {
      dash: 'short', fx: { kind: 'glow', alpha: 40 }, outline: { width: 0.5, color: '#ffaa00' },
      pattern: { kind: 'stripes', color: '#114455', size: 4, angle: 25 },
    }
    const item = { panel: 'back', x: 10, y: 12, w: 40, h: 24, strokeW: 1, stroke: '#221133', fill: '#fffbee', ...style }
    const path = { ...item, type: 'path', anchors: [{ nx: 0, ny: 0 }, { nx: 1, ny: 0 }, { nx: 1, ny: 1 }] }
    const p = parseArtworkPlan(plan([
      { ...item, type: 'shape', shape: 'rect', radius: 4 },
      { ...path, closed: true }, { ...path, closed: false },
      { ...item, type: 'shape', shape: 'line', radius: 9 },
    ]))
    if (!p.ok) throw new Error('parse')
    const saved = parseDecos(compileArtworkPlan(p.plan, boxes, { idPrefix: 'v' }).decos)
    expect(saved[0]).toMatchObject({ type: 'shape', radius: 4, ...style })
    expect(saved[1]).toMatchObject({ type: 'path', ...style })
    for (const deco of saved.slice(2)) {
      expect(deco).not.toHaveProperty('pattern')
      expect(deco).not.toHaveProperty('radius')
    }
    expect(svgArtworkLayer(saved).match(/<pattern id="spat-v-/g)).toHaveLength(2)
  })

  it('fits a logo to the hexagon front and retains its real aspect and print-panel identity', () => {
    const bottle = generateVessel({ W: 80, D: 34, H: 160 }, getMaterial('glass'), 'body', {
      polygon: true, label: { w: 120 },
    })
    const panels = panelBoxes(bottle.label)
    const faceWidth = bottle.rect!.a
    const front = hexLabelFrontZone(panels, faceWidth)
    const parsed = parseArtworkPlan(plan([
      { type: 'image', panel: 'label', x: 25, y: 10, w: 70, h: 70, fit: 'stretch', src: 'asset:logo' },
      { type: 'image', panel: 'label', x: 35, y: 40, w: 20, src: 'asset:logo' },
    ]))
    if (!parsed.ok) throw new Error('parse')

    const out = compileArtworkPlan(parsed.plan, panels, {
      front,
      anchorPanels: true,
      anchorRegions: hexLabelAnchorPanels(panels, faceWidth),
      assets: { logo: { src: 'data:image/png;base64,AAAA', aspect: 2 } },
    })
    expect(parsed.plan.elements[0].panel).toBe('label')
    expect(out.decos).toEqual([
      expect.objectContaining({
        type: 'image', x: 40, w: 40, h: 20, fit: 'contain',
        panelAnchor: expect.objectContaining({ panelId: 'label-front-face', u: 0.5 }),
      }),
      expect.objectContaining({
        type: 'image', x: 40, w: 20, h: 10, fit: 'contain',
        panelAnchor: expect.objectContaining({ panelId: 'label-front-face', u: 0.25 }),
      }),
    ])
    expect(out.warnings.map(({ code }) => code)).toContain('front-fit')
  })

  it('captures fitted pouch art in its body region and retains the film panel for art outside it', () => {
    const pouch = generatePouch({ W: 100, D: 30, H: 160 }, getMaterial('pouch-foil'), { style: 'stand' })
    const panels = panelBoxes(pouch.label)
    const parsed = parseArtworkPlan(plan([
      { type: 'shape', panel: 'front', x: 12, y: 0, w: 20, h: 3, shape: 'rect', fill: '#000000', stroke: 'none', strokeW: 0 },
      { type: 'shape', panel: 'back', x: 12, y: pouch.backRect.y + 15, w: 20, h: 10, shape: 'rect', fill: '#000000', stroke: 'none', strokeW: 0 },
    ]))
    if (!parsed.ok) throw new Error('parse')

    const out = compileArtworkPlan(parsed.plan, panels, {
      anchorPanels: true,
      anchorRegions: pouchAnchorPanels(panels, pouch),
    })
    expect(out.decos).toEqual([
      expect.objectContaining({ panelAnchor: expect.objectContaining({ panelId: 'front' }) }),
      expect.objectContaining({ panelAnchor: expect.objectContaining({ panelId: 'pouch-back-body', v: 0.125 }) }),
    ])
  })

  it('แปลงพิกัดอ้างแผงเป็นพิกัดแผ่นคลี่ และ anchor center จัดกึ่งกลางด้วยความกว้างที่วัด', () => {
    const measure = () => 40
    const p = parseArtworkPlan(plan([
      { type: 'text', panel: 'front', x: front.w / 2, y: 20, anchor: 'center', text: 'ABC', size: 8, color: '#000000' },
      { type: 'shape', panel: 'back', x: 5, y: 5, shape: 'rect', w: 30, h: 10, fill: '#ff0000', stroke: 'none', strokeW: 0 },
    ]))
    if (!p.ok) throw new Error('parse')
    const out = compileArtworkPlan(p.plan, boxes, { measure, idPrefix: 't' })
    expect(out.warnings).toEqual([])
    const text = out.decos[0] as { x: number; y: number; w: number; align?: string }
    expect(text.w).toBe(40)
    expect(text.x).toBeCloseTo(front.x0 + front.w / 2 - 20, 5)
    expect(text.y).toBeCloseTo(front.y0 + 20, 5)
    expect(text.align).toBe('center')
    const back = boxes.find((b) => b.id === 'back')!
    expect(out.decos[1]).toMatchObject({ type: 'shape', x: back.x0 + 5, y: back.y0 + 5, w: 30, h: 10 })
    // ผ่าน parser ของแอปได้ครบ (ไม่โดนตัด)
    expect(parseDecos(out.decos)).toHaveLength(2)
  })

  it('ชิ้นที่ล้นแผงถูกเลื่อนเข้ากรอบ ชิ้นที่ใหญ่เกินถูกย่อ ชิ้นบนปีกกาวถูกตัด', () => {
    const p = parseArtworkPlan(plan([
      { type: 'shape', panel: 'front', x: front.w - 5, y: front.h - 5, shape: 'rect', w: 20, h: 20, fill: '#ff0000', stroke: 'none', strokeW: 0 },
      { type: 'shape', panel: 'front', x: 0, y: 0, shape: 'ellipse', w: front.w * 2, h: 10, fill: '#ff0000', stroke: 'none', strokeW: 0 },
      { type: 'shape', panel: 'glue', x: 0, y: 0, shape: 'rect', w: 5, h: 5, fill: '#ff0000', stroke: 'none', strokeW: 0 },
    ]))
    if (!p.ok) throw new Error('parse')
    const out = compileArtworkPlan(p.plan, boxes, { idPrefix: 't' })
    expect(out.decos).toHaveLength(2)
    // แถบสี/รูปทรงชนขอบแผงได้ (safe = 0) แต่ห้ามล้นออกนอกแผง
    const moved = out.decos[0] as { x: number; y: number; w: number; h: number }
    expect(moved.x + moved.w).toBeLessThanOrEqual(front.x1 + 1e-6)
    expect(moved.y + moved.h).toBeLessThanOrEqual(front.y1 + 1e-6)
    const shrunk = out.decos[1] as { w: number; h: number }
    expect(shrunk.w).toBeLessThanOrEqual(front.w + 1e-6)
    expect(shrunk.h).toBeCloseTo(10 * (shrunk.w / (front.w * 2)), 5) // ย่อตามสัดส่วน
    expect(out.warnings.map((w) => w.code).sort()).toEqual(['glue-panel', 'moved', 'shrunk'])
  })

  it('ข้อความเล็กเกินถูกขยายถึงขั้นต่ำ และข้อความยาวเกินแผงถูกลดขนาดแต่ไม่ต่ำกว่าขั้นต่ำ', () => {
    const p = parseArtworkPlan(plan([
      { type: 'text', panel: 'side-left', x: 2, y: 2, text: 'เล็ก', size: 1, color: '#000000' },
      { type: 'text', panel: 'side-left', x: 2, y: 20, text: 'ข้อความยาวมากจนเกินความกว้างของผนังข้างแน่นอน', size: 12, color: '#000000' },
    ]))
    if (!p.ok) throw new Error('parse')
    const out = compileArtworkPlan(p.plan, boxes, { idPrefix: 't' })
    const small = out.decos[0] as { size: number }
    expect(small.size).toBe(ART_MIN_TEXT_MM)
    const side = boxes.find((b) => b.id === 'side-left')!
    const long = out.decos[1] as { size: number; w: number; text: string }
    expect(long.text).toContain('\n') // ตัดบรรทัดที่ขอบคำก่อน
    expect(long.size).toBeLessThanOrEqual(12)
    expect(long.size).toBeGreaterThanOrEqual(ART_MIN_TEXT_MM)
    expect(long.w).toBeLessThanOrEqual(side.w - 6 + 1e-6)
    expect(out.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['text-min', 'text-shrunk']))
  })

  it('รูป: preset ให้ data URL + aspect ของลาย, asset จากผู้ใช้, svg ที่ AI วาด, และรูปพื้นจาก background', () => {
    const p = parseArtworkPlan(plan(
      [
        { type: 'image', panel: 'front', x: 10, y: 10, w: 20, src: 'preset:icon-star:#ffaa00' },
        { type: 'image', panel: 'front', x: 10, y: 40, w: 20, src: 'asset:logo' },
        { type: 'image', panel: 'front', x: 10, y: 70, w: 20, src: 'svg:<svg viewBox="0 0 40 20"><circle cx="10" cy="10" r="8" fill="#0f0"/></svg>' },
        { type: 'image', panel: 'front', x: 10, y: 90, w: 20, src: 'asset:missing' },
      ],
      { background: '<svg viewBox="0 0 300 300"><rect width="300" height="300" fill="#eee"/></svg>' },
    ))
    if (!p.ok) throw new Error('parse')
    const out = compileArtworkPlan(p.plan, boxes, { idPrefix: 't', assets: { logo: { src: 'data:image/png;base64,AAAA', aspect: 2 } } })
    expect(out.decos).toHaveLength(3)
    const [preset, asset, svg] = out.decos as { src: string; aspect: number; h: number; preset?: string; presetColor?: string }[]
    expect(preset.src.startsWith('data:image/svg+xml;base64,')).toBe(true)
    expect(preset.preset).toBe('icon-star')
    expect(preset.presetColor).toBe('#ffaa00')
    expect(asset.src).toBe('data:image/png;base64,AAAA')
    expect(asset.h).toBeCloseTo(10)
    expect(svg.aspect).toBeCloseTo(2)
    expect(out.fillImage?.src.startsWith('data:image/svg+xml;base64,')).toBe(true)
    expect(out.warnings.some((w) => w.code === 'image-unresolved')).toBe(true)
    expect(parseDecos(out.decos)).toHaveLength(3)
  })

  it('anchors the fitted logo to its panel and keeps the uploaded aspect when the plan requests stretching', () => {
    const parsed = parseArtworkPlan(plan([
      { type: 'image', panel: 'front', x: 10, y: 20, w: 20, h: 20, fit: 'stretch', src: 'asset:logo' },
    ]))
    if (!parsed.ok) throw new Error('parse')
    const { decos } = compileArtworkPlan(parsed.plan, boxes, {
      anchorPanels: true,
      assets: { logo: { src: 'data:image/png;base64,AAAA', aspect: 2 } },
    })
    expect(decos).toEqual([
      expect.objectContaining({
        type: 'image', w: 20, h: 10, fit: 'contain',
        panelAnchor: {
          panelId: 'front', panelW: front.w, panelH: front.h,
          u: expect.closeTo(20 / front.w, 9), v: expect.closeTo(25 / front.h, 9), scale: 1,
        },
      }),
    ])
  })

  it('checkArtworkPlan รายงานแผงที่ไม่มี และ estimateTextWidth ไม่นับสระบน/วรรณยุกต์', () => {
    const p = parseArtworkPlan(plan([{ type: 'text', panel: 'nope', x: 0, y: 0, text: 'x', size: 5, color: '#000000' }]))
    if (!p.ok) throw new Error('parse')
    const issues = checkArtworkPlan(p.plan, boxes)
    expect(issues).toHaveLength(1)
    expect(issues[0].message).toContain('front')
    expect(estimateTextWidth('น้ำ', 10)).toBeCloseTo(estimateTextWidth('นำ', 10))
    expect(estimateTextWidth('ABCD', 10, undefined, 700)).toBeGreaterThan(estimateTextWidth('ABCD', 10))
  })
})

// ภาชนะทรงกระบอก: ชื่อแบรนด์ที่กว้างเกินด้านหน้าอ้อมขอบโค้งจนอ่านไม่ออกใน 3D (ลมหาย 44 มม. บนหลอด ⌀30)
describe('labelFrontZone + compile front zone (ภาชนะทรงกระบอก)', () => {
  const C = Math.PI * 30
  const panels = [
    { id: 'label', x0: 0, y0: 0, x1: C, y1: 107.5, w: C, h: 107.5, role: 'ฉลาก', print: true },
    { id: 'glue', x0: C, y0: 0, x1: C + 8, y1: 107.5, w: 8, h: 107.5, role: 'ปีกทากาว', print: false },
  ]
  const measure = (t: string, size: number) => t.length * size * 0.6

  it('ฉลากพันรอบ: ด้านหน้ากว้าง 1/3 รอบ กึ่งกลางที่ครึ่งเส้นรอบวง; ฉลากแผ่นหน้า: กึ่งกลางแผ่น; ไม่ใช่ภาชนะ = null', () => {
    const z = labelFrontZone(panels, 30)!
    expect(z.panel).toBe('label')
    expect((z.x0 + z.x1) / 2).toBeCloseTo(C / 2, 6)
    expect(z.x1 - z.x0).toBeCloseTo(C / 3, 6)
    const frontLabel = labelFrontZone([{ ...panels[0], x1: 40, w: 40 }], 30)!
    expect((frontLabel.x0 + frontLabel.x1) / 2).toBeCloseTo(20, 6)
    expect(frontLabel.x1 - frontLabel.x0).toBeCloseTo(C / 3, 6)
    expect(labelFrontZone([{ ...panels[0], x1: 20, w: 20 }], 30)).toEqual({ panel: 'label', x0: 0, x1: 20 })
    expect(labelFrontZone([{ id: 'front', x0: 0, y0: 0, x1: 80, y1: 120, w: 80, h: 120, role: 'x', print: true }], 30)).toBeNull()
    // หลอดครีมรอยต่อข้าง: ด้านหน้าอยู่ที่ frontX (¼ รอบ) ไม่ใช่กลางแผง
    const tube = labelFrontZone(panels, 30, C / 4)!
    expect((tube.x0 + tube.x1) / 2).toBeCloseTo(C / 4, 6)
    expect(tube.x1 - tube.x0).toBeCloseTo(C / 3, 6)
  })

  it('หัวข้อหน้าภาชนะย่อเป็นบรรทัดเดียวให้อยู่ในด้านหน้า; ข้อความยาวตัดบรรทัด; ข้อความข้าง/แถบสีไม่ถูกจำกัด; รูปกว้างย่อตาม', () => {
    const front = labelFrontZone(panels, 30)!
    const zw = front.x1 - front.x0
    const p = parseArtworkPlan(plan([
      { type: 'text', panel: 'label', x: C / 2, y: 40, anchor: 'center', text: 'ลมหาย', size: 15, color: '#1a8fc4', font: 'kanit', weight: 700 },
      { type: 'text', panel: 'label', x: C / 2, y: 90, anchor: 'center', text: 'หอมสดชื่น ดั่งลมพัดผ่านทุ่งดอกไม้', size: 2.8, color: '#333333' },
      { type: 'text', panel: 'label', x: 4, y: 10, text: 'ส่วนประกอบ', size: 3, color: '#333333' },
      { type: 'image', panel: 'label', x: 12, y: 60, src: 'preset:badge-burst:#ffcc00', w: 70 },
      { type: 'shape', panel: 'label', x: 0, y: 70, shape: 'rect', w: C, h: 10, fill: '#5cc0cf', stroke: 'none', strokeW: 0 },
    ]))
    if (!p.ok) throw new Error('parse')
    const out = compileArtworkPlan(p.plan, panels, { measure, front, idPrefix: 't' })
    const [brand, body, side, img, band] = out.decos as Array<{ type: string; text?: string; size?: number; w: number; x: number }>
    expect(brand.text).toBe('ลมหาย') // ไม่ถูกตัดเป็น "ลม\nหาย"
    expect(brand.size!).toBeLessThan(15)
    expect(brand.size!).toBeGreaterThan(15 * 0.6)
    expect(brand.w).toBeLessThanOrEqual(zw + 1e-6)
    expect(brand.x).toBeGreaterThanOrEqual(front.x0 - 1e-6)
    expect(brand.x + brand.w).toBeLessThanOrEqual(front.x1 + 1e-6)
    expect(body.text).toContain('\n') // ย่อแล้วจะเล็กกว่าขั้นต่ำ → ตัดบรรทัดแทน
    expect(body.w).toBeLessThanOrEqual(zw + 1e-6)
    expect(side.size).toBe(3)
    expect(img.w).toBeCloseTo(zw, 6)
    expect(img.x).toBeCloseTo(front.x0, 6)
    expect(band.w).toBeCloseTo(C, 6)
    expect(out.warnings.filter((w) => w.code === 'front-fit').map((w) => w.index)).toEqual([0, 1, 3])
    // ไม่ส่ง front (กล่อง/ถุง) = พฤติกรรมเดิม
    const plain = compileArtworkPlan(p.plan, panels, { measure, idPrefix: 't' })
    expect((plain.decos[0] as { size: number }).size).toBe(15)
  })

  it('ตัดบรรทัดหน้าภาชนะได้แค่ในที่ว่าง — ไม่ทับข้อความถัดลงไป (เคสแบบจำลอง: แบรนด์ 13 มม. บนหลอด ⌀30)', () => {
    const front = labelFrontZone(panels, 30)!
    const zw = front.x1 - front.x0
    const p = parseArtworkPlan(plan([
      { type: 'text', panel: 'label', x: C / 2, y: 12.9, anchor: 'center', text: 'ลมหาย ครีม', size: 13.46, color: '#ffffff', font: 'prompt', weight: 700 },
      { type: 'text', panel: 'label', x: C / 2, y: 32.25, anchor: 'center', text: 'บำรุงผิว', size: 6, color: '#ffffff' },
    ]))
    if (!p.ok) throw new Error('parse')
    const [brand, product] = compileArtworkPlan(p.plan, panels, { measure, front, idPrefix: 't' }).decos as Array<{ text: string; size: number; w: number; y: number }>
    expect(brand.text).toBe('ลมหาย\nครีม') // ตัดที่ช่องว่าง ไม่หั่นกลางชื่อ
    expect(brand.w).toBeLessThanOrEqual(zw + 1e-6)
    expect(brand.y + 2 * brand.size * 1.25).toBeLessThanOrEqual(product.y - FRONT_GAP_MM + 1e-6)
    expect(product.y).toBeCloseTo(32.25, 6)
  })

  it('ย่อ/ตัดบรรทัดในที่ว่างไม่ได้ → คงข้อความเดิมพร้อมคำเตือน (ไม่ทับชิ้นด้านล่าง ไม่เล็กกว่าขั้นต่ำ)', () => {
    const front = labelFrontZone(panels, 30)!
    const p = parseArtworkPlan(plan([
      { type: 'text', panel: 'label', x: C / 2, y: 50, anchor: 'center', text: 'หอมสดชื่น ดั่งลมพัดผ่านทุ่งดอกไม้', size: 3, color: '#333333' },
      { type: 'image', panel: 'label', x: C / 2 - 10, y: 54, src: 'preset:badge-burst:#ffcc00', w: 20 },
    ]))
    if (!p.ok) throw new Error('parse')
    const out = compileArtworkPlan(p.plan, panels, { measure, front, idPrefix: 't' })
    const tagline = out.decos[0] as { text: string; size: number }
    expect(tagline.text).toBe('หอมสดชื่น ดั่งลมพัดผ่านทุ่งดอกไม้')
    expect(tagline.size).toBe(3)
    expect(out.warnings.find((w) => w.code === 'front-fit' && w.index === 0)?.message).toContain('คงไว้')
  })

  it('ย่อไม่ถึง 1% ไม่เตือน "ย่อเหลือ 100%" อีก', () => {
    const tiny = parseArtworkPlan(plan([{ type: 'shape', panel: 'label', x: 0, y: 0, shape: 'rect', w: C * 1.005, h: 10, fill: '#000000', stroke: 'none', strokeW: 0 }]))
    const big = parseArtworkPlan(plan([{ type: 'shape', panel: 'label', x: 0, y: 0, shape: 'rect', w: C * 1.25, h: 10, fill: '#000000', stroke: 'none', strokeW: 0 }]))
    if (!tiny.ok || !big.ok) throw new Error('parse')
    expect(compileArtworkPlan(tiny.plan, panels, { measure }).warnings.filter((w) => w.code === 'shrunk')).toEqual([])
    expect(compileArtworkPlan(big.plan, panels, { measure }).warnings.find((w) => w.code === 'shrunk')?.message).toContain('ย่อเหลือ 80%')
  })
})

