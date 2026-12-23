import { describe, expect, it } from 'vitest'
import { compileArtworkPlan, type ArtElement, type ArtShape, type ArtText, type ArtworkPlan, type PanelBox } from './aiArtwork'
import { reviewArtwork } from './artworkReview'

const front: PanelBox = { id: 'front', x0: 80, y0: 40, x1: 160, y1: 160, w: 80, h: 120, print: true, role: 'หน้า' }
const panels = [front, { ...front, id: 'back' }, { ...front, id: 'glue', print: false }]
const title: ArtText = { type: 'text', panel: 'front', x: 40, y: 10, anchor: 'center', size: 8, color: '#202020', text: 'ชาไทย' }
const sub: ArtText = { ...title, size: 4, text: 'สูตรดั้งเดิม', y: 12 }
const band: ArtShape = { type: 'shape', panel: 'front', shape: 'rect', x: 0, y: 0, w: 80, h: 30, stroke: 'none', strokeW: 0, fill: '#252525' }
const plan = (...elements: ArtElement[]): ArtworkPlan => ({ elements, name: null, fillColor: '#fffaf0', background: null, explanation: '' })

describe('reviewArtwork', () => {
  it('ตรวจตำแหน่งจริงหลังดันเข้ากรอบ คงเลขเดิมเมื่อมีชิ้นที่ถูกตัดออก และรายงาน y ในแผง', () => {
    const issues = reviewArtwork(plan(
      { ...title, panel: 'glue' }, { ...title, panel: 'missing' },
      { type: 'image', panel: 'front', x: 0, y: 0, w: 80, src: 'asset:logo' },
      { ...title, y: -20 }, { ...sub, y: 5 },
    ), panels)
    expect(issues).toEqual([expect.objectContaining({
      code: 'text-overlap', severity: 'error', index: 3, message: expect.stringMatching(/front.*ชิ้นที่ 4.*ชิ้นที่ 5.*y=5.0/),
    })])
  })

  it('เคารพความกว้างตัวอักษรที่วัดได้ทั้งตอน compile และตอนตรวจผลที่มีอยู่แล้ว', () => {
    const artwork = plan({ ...title, text: 'A', x: 20 }, { ...sub, text: 'B', x: 30 })
    expect(reviewArtwork(artwork, panels)).toEqual([])
    const options = { measure: () => 25 }
    const compiled = compileArtworkPlan(artwork, panels, options)
    expect(reviewArtwork(artwork, panels, options)).toMatchObject([{ code: 'text-overlap' }])
    expect(reviewArtwork(artwork, panels, {}, compiled)).toMatchObject([{ code: 'text-overlap' }])
  })

  it('ตรวจข้อความที่ทับตารางโภชนาการด้วยความสูงตามจำนวนแถว', () => {
    const nutrition: ArtElement = {
      type: 'nutrition', panel: 'front', x: 20, y: 6, w: 40, serving: '', servings: '', energy: '', footnote: '',
      rows: [], vitamins: [],
    }
    const below = { ...title, y: 48 }
    expect(reviewArtwork(plan(nutrition, below), panels)).toEqual([])
    const rows = Array.from({ length: 10 }, () => ({ label: 'ไขมัน', value: '[กรอก]' }))
    expect(reviewArtwork(plan({ ...nutrition, rows }, below), panels)).toMatchObject([{ code: 'text-overlap' }])
  })

  it('แยกแผง เว้นช่องว่างท้ายบรรทัด และข้ามข้อความแบบซ้อนเงา หมุน หรือดัดโค้ง', () => {
    expect(reviewArtwork(plan(title, { ...sub, panel: 'back' }), panels)).toEqual([])
    const multi = { ...title, text: 'RIM NAM\nA' }
    expect(reviewArtwork(plan(multi, { ...sub, y: 22, x: 24, text: '5g' }), panels)).toEqual([])
    expect(reviewArtwork(plan(multi, { ...sub, y: 22 }), panels)).toMatchObject([{ code: 'text-overlap' }])
    for (const d of [{ ...title, x: 41 }, { ...sub, opacity: 0.3 }, { ...sub, rot: 12 }, { ...sub, curve: 25 }, { ...sub, fx: { kind: 'drop' as const } }]) {
      expect(reviewArtwork(plan(title, d), panels)).toEqual([])
    }
  })

  it('แยกชิ้นที่บังข้อความออกจากพื้นสีที่กลืนกันตามลำดับชั้นและใช้เฉพาะสีพื้นจริง', () => {
    expect(reviewArtwork(plan(title, band), panels)).toMatchObject([{ code: 'text-covered', index: 0 }])
    expect(reviewArtwork(plan(band, title), panels)).toMatchObject([{ code: 'text-contrast', index: 1 }])
    expect(reviewArtwork(plan({ ...title, color: '#ffffff' }), panels)).toMatchObject([{ code: 'text-contrast' }])
    expect(reviewArtwork(plan(band, { ...band, fill: '#ffffff' }, title), panels)).toEqual([])
    expect(reviewArtwork(plan({ ...band, h: 15 }, title), panels)).toEqual([])
    expect(reviewArtwork(plan(title, { ...band, opacity: 0.4 }), panels)).toEqual([])
  })

  it('ไม่เดาคอนทราสต์เมื่อมีรูป พื้นไล่สี หรือสไตล์ข้อความพิเศษ', () => {
    const white = { ...title, color: '#ffffff' }
    const image: ArtElement = { type: 'image', panel: 'front', x: 10, y: 5, w: 60, src: 'asset:product' }
    const grad = { from: '#333333', to: '#efefef', angle: 45 }
    expect(reviewArtwork(plan(image, white), panels)).toEqual([])
    expect(reviewArtwork(plan(image, white), panels, { assets: { product: { src: 'photo', aspect: 1 } } })).toEqual([])
    expect(reviewArtwork(plan({ ...band, grad }, white), panels)).toEqual([])
    expect(reviewArtwork(plan({ ...white, grad }), panels)).toEqual([])
    expect(reviewArtwork({ ...plan(white), background: '<svg viewBox="0 0 1 1"></svg>' }, panels)).toEqual([])
    expect(reviewArtwork({ ...plan(white), fillColor: null }, panels)).toEqual([])
  })

  it('จำกัดข้อเสนอแนะต่อรอบ', () => {
    const labels = Array.from({ length: 20 }, (_, i) => ({ ...title, text: String(i) }))
    expect(reviewArtwork(plan(...labels), panels)).toHaveLength(5)
  })
})
