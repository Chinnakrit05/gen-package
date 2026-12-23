import { describe, expect, it } from 'vitest'
import { applyColorStages, duoPairs, imageColorStages, imageToneFilterSVG, lumaOf, parseImageAdjust, parseImageBorder, parseImageTone, stageHex } from './imageStyle'
import { fieldFromAlpha, traceExtent } from './imageStyleRender'
import { hasImageMask, imageBorderSVG, parseDeco, scaleDecos, svgArtworkLayer, type ImageEl } from './artwork'
import { designPalette } from './designColors'
import { proofDeco, proofHex } from './softProof'

const img = (over: Partial<ImageEl> = {}): ImageEl => ({
  id: 'im', type: 'image', src: 'data:image/png;base64,AAA', aspect: 1, w: 40, h: 40, x: 10, y: 20, rot: 0, ...over,
})
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

describe('โทนสีของรูป (เมทริกซ์สี)', () => {
  it('ไม่มีสไตล์/ปรับเป็น 0 = ไม่มีชั้นสี', () => {
    expect(imageColorStages({})).toEqual([])
    expect(imageColorStages({ adjust: { bright: 0 } })).toEqual([])
    expect(imageToneFilterSVG('a', [])).toBe('')
  })
  it('ขาวดำได้เทาเท่ากันสามช่อง ขาว/ดำคงเดิม', () => {
    const st = imageColorStages({ tone: { kind: 'mono' } })
    const [r, g, b] = rgb(stageHex('#d03050', st))
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(1)
    expect(stageHex('#ffffff', st)).toBe('#ffffff')
    expect(stageHex('#000000', st)).toBe('#000000')
  })
  it('ดูโอโทน: ดำ = สีมืด ขาว = สีสว่าง แม้ปรับคอนทราสต์', () => {
    for (const adjust of [undefined, { contrast: 60 }]) {
      const st = imageColorStages({ tone: { kind: 'duo', color: '#154049', color2: '#fbf3df' }, adjust })
      expect(stageHex('#000000', st)).toBe('#154049')
      expect(stageHex('#ffffff', st)).toBe('#fbf3df')
    }
  })
  it('สีเดียว: ทุกพิกเซลเป็นสีที่ตั้ง ความโปร่งใสคงเดิม และไม่สนค่าปรับละเอียด', () => {
    const px = new Uint8ClampedArray([200, 10, 30, 77, 0, 0, 0, 0])
    applyColorStages(px, imageColorStages({ tone: { kind: 'solid', color: '#102030' }, adjust: { bright: 80 } }))
    expect([...px]).toEqual([16, 32, 48, 77, 16, 32, 48, 0])
  })
  it('ปรับละเอียดไปถูกทิศ', () => {
    const st = (adjust: object) => imageColorStages({ adjust })
    expect(lumaOf(stageHex('#808080', st({ bright: 50 })))).toBeGreaterThan(lumaOf('#808080'))
    expect(lumaOf(stageHex('#404040', st({ contrast: 50 })))).toBeLessThan(lumaOf('#404040'))
    const [r, g, b] = rgb(stageHex('#c04040', st({ sat: -100 })))
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(1)
    const warm = rgb(stageHex('#808080', st({ temp: 60 })))
    const cool = rgb(stageHex('#808080', st({ temp: -60 })))
    expect(warm[0]).toBeGreaterThan(warm[2])
    expect(cool[2]).toBeGreaterThan(cool[0])
  })
  it('คู่สีดูโอโทนมาจากสีของงาน เข้ม → สว่าง ไม่ซ้ำ', () => {
    const p = duoPairs(['#FBF3DF', '#7a1020', '#7a1020'])
    expect(p[0]).toEqual(['#7a1020', '#fbf3df'])
    expect(p).toHaveLength(5)
    expect(new Set(p.map(String)).size).toBe(5)
    expect(duoPairs([])[0]).toEqual(['#154049', '#fbf3df'])
  })
})

describe('parse สไตล์รูปภาพ', () => {
  it('ค่าผิดถูกทิ้ง ค่าเกินช่วงถูกบีบ', () => {
    expect(parseImageTone({ kind: 'neon' })).toBeUndefined()
    expect(parseImageTone({ kind: 'mono', color: '#ff0000' })).toEqual({ kind: 'mono' })
    expect(parseImageAdjust({ bright: 400, sat: 'x', temp: 0 })).toEqual({ bright: 100 })
    expect(parseImageBorder({ color: 'red', w: 1 })).toBeUndefined()
    expect(parseImageBorder({ color: '#ff0000', w: 99, dash: 'dot' })).toEqual({ color: '#ff0000', w: 10, dash: 'dot' })
  })
  it('รูปเก่าไม่มีคีย์ใหม่ / รูปที่มีสไตล์อ่านกลับได้ครบ', () => {
    expect(Object.keys(parseDeco(img())!)).not.toEqual(expect.arrayContaining(['tone']))
    const e = img({ tone: { kind: 'sepia' }, adjust: { sat: 10 }, border: { color: '#ff0000', w: 2, dash: true }, outline: { width: 2, color: '#ffffff' }, fx: { kind: 'drop' } })
    expect(parseDeco(JSON.parse(JSON.stringify(e)))).toMatchObject({ tone: e.tone, adjust: e.adjust, border: e.border, outline: e.outline, fx: e.fx })
  })
})

describe('เส้นรอบตัวรูป (ขอบสติกเกอร์/เงา)', () => {
  // วงแหวน: รัศมีนอก 10 มม. รูใน 5 มม. ที่ 10 px/มม.
  const s = 10
  const n = 400
  const alpha = new Uint8Array(n * n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / s
    if (r <= 10 && r >= 5) alpha[y * n + x] = 255
  }
  const f = fieldFromAlpha(alpha, n, n, s, -20, -20)
  const radii = (d: string) => d.split('Z').filter((p) => p.trim()).map((p) => {
    const v = p.match(/-?[\d.]+/g)!.map(Number)
    const rs = v.flatMap((_, i) => (i % 2 ? [] : [Math.hypot(v[i], v[i + 1])]))
    return [Math.min(...rs), Math.max(...rs)]
  }).sort((a, b) => b[0] - a[0])
  it.each([0, 1, 2.5])('ขยาย %s มม. เท่ากันรอบตัว ทั้งขอบนอกและรู', (d) => {
    const [out, hole] = radii(traceExtent(f, d))
    for (const v of out) expect(Math.abs(v - (10 + d))).toBeLessThan(0.12)
    for (const v of hole) expect(Math.abs(v - (5 - d))).toBeLessThan(0.12)
  })
  it('outer = เฉพาะรอบนอก (เส้นขอบโลโก้) ไม่เอารูและเศษจุดเล็ก', () => {
    const a = Uint8Array.from(alpha)
    for (let y = 4; y < 7; y++) for (let x = 4; x < 7; x++) a[y * n + x] = 255
    const rs = radii(traceExtent(fieldFromAlpha(a, n, n, s, -20, -20), 0, 1, true))
    expect(rs).toHaveLength(1)
    for (const v of rs[0]) expect(Math.abs(v - 10)).toBeLessThan(0.12)
  })
  it('กรอบสี่เหลี่ยม: มุมด้านในไม่ถูกตัดเบี้ยว', () => {
    const a = new Uint8Array(n * n)
    for (let y = 50; y < 350; y++) for (let x = 50; x < 350; x++) if (Math.min(x - 50, y - 50, 349 - x, 349 - y) < 10) a[y * n + x] = 255
    const loops = traceExtent(fieldFromAlpha(a, n, n, s, -20, -20), 2).split('Z').filter((p) => p.trim()).map((p) => p.match(/-?[\d.]+/g)!.map(Number))
    const far = (v: number[]) => Math.max(...v.flatMap((_, i) => (i % 2 ? [] : [Math.hypot(v[i], v[i + 1])])))
    // รูใน 14 − 2 = 12 มม. จากกึ่งกลาง → มุมห่าง 12√2 (มุมเว้าของการขยายเป็นมุมฉาก)
    expect(Math.abs(Math.min(...loops.map(far)) - 12 * Math.SQRT2)).toBeLessThan(0.2)
  })
  it('ขยายเกินครึ่งรู = รูปิด เหลือเส้นนอกเส้นเดียว', () => {
    expect(radii(traceExtent(f, 6))).toHaveLength(1)
  })
})

describe('วาดสไตล์รูปลง SVG', () => {
  it('รูปธรรมดาไม่มี filter/กลุ่มเพิ่ม', () => {
    const svg = svgArtworkLayer([img()])
    expect(svg).not.toContain('filter')
    expect(svg).not.toContain('<defs>')
  })
  it('โทนใช้ feColorMatrix แบบ sRGB และเส้นขอบวาดหลังรูปตามมาสก์', () => {
    const svg = svgArtworkLayer([img({ circle: true, tone: { kind: 'mono' }, border: { color: '#ff0000', w: 2 } })])
    expect(svg).toContain('color-interpolation-filters="sRGB"')
    expect(svg).toContain('filter="url(#itone-im)"')
    expect(svg.indexOf('stroke="#ff0000"')).toBeGreaterThan(svg.indexOf('<image'))
    expect(svg).toMatch(/<ellipse[^>]*stroke-width="2"/)
  })
  it('เส้นขอบเดินตามทรงกรอบ: ไม่มีมาสก์ = สี่เหลี่ยม, มุมมน, ดาว', () => {
    const border = { color: '#ff0000', w: 1, dash: 'dot' as const }
    expect(hasImageMask(img())).toBe(false)
    expect(imageBorderSVG(img({ border }))).toMatch(/^<rect x="10" y="20" width="40" height="40" fill/)
    expect(imageBorderSVG(img({ border }))).toContain('stroke-linecap="round"')
    expect(imageBorderSVG(img({ border, radius: 5 }))).toContain('rx="5"')
    expect(imageBorderSVG(img({ border, frame: 'star' }))).toMatch(/^<path/)
    expect(imageBorderSVG(img({ border, maskShape: 'star' }))).toMatch(/^<polygon/)
  })
  it('ย่อทั้งแบบแล้วเส้นขอบบางลงตาม', () => {
    expect((scaleDecos([img({ border: { color: '#ff0000', w: 2 } })], 0.5)[0] as ImageEl).border?.w).toBe(1)
  })
})

describe('สีของสไตล์รูปในชุดสี/ดูสีแบบพิมพ์', () => {
  const pal = (e: ImageEl) => designPalette({ decos: [e], fillColor: null } as unknown as Parameters<typeof designPalette>[0])
  it('สีเดียว ดูโอโทน ขอบ และเงาถูกนับ', () => {
    const hexes = (e: ImageEl) => pal(e).colors.map((c) => c.hex.toLowerCase())
    expect(hexes(img({ tone: { kind: 'solid', color: '#123456' } }))).toEqual(['#123456'])
    expect(pal(img({ tone: { kind: 'solid', color: '#123456' } })).rasterImages).toBe(0)
    expect(hexes(img({ tone: { kind: 'duo', color: '#111111', color2: '#eeeeee' }, border: { color: '#ff0000', w: 1 }, outline: { width: 1, color: '#00ff00' }, fx: { kind: 'drop', color: '#0000ff' } })).sort())
      .toEqual(['#0000ff', '#00ff00', '#111111', '#eeeeee', '#ff0000'])
  })
  it('soft-proof แปลงสีขอบ/เงาของรูป', () => {
    const p = proofDeco(img({ border: { color: '#00ff00', w: 1 }, outline: { width: 1, color: '#0000ff' } })) as ImageEl
    expect(p.border?.color).toBe(proofHex('#00ff00'))
    expect(p.outline?.color).toBe(proofHex('#0000ff'))
  })
})
