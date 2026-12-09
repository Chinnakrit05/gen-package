import { describe, expect, it } from 'vitest'
import { getTemplate, templateSizeRange } from './index'
import { BANNER_DPI, BANNER_PRESETS, POSTER_PRESETS, bannerMm, bannerPx, generateBanner, generatePoster, matchPreset } from './printMedia'
import { parseSpec } from '../project'
import { convertLabelNumbers } from '../units'
import { getMaterial } from '../materials'

describe('แบนเนอร์/โปสเตอร์', () => {
  it('แผงเดียวเต็มแผ่น ป้ายขนาดแบนเนอร์เป็น px โปสเตอร์เป็นมม.', () => {
    const b = generateBanner({ W: bannerMm(1080), D: 55, H: bannerMm(1920), handle: false })
    expect(b.panels.map((p) => p.id)).toEqual(['banner'])
    expect([b.width, b.height]).toEqual([270, 480])
    expect(b.dims.map((d) => d.label)).toEqual(['W 1080 px', 'H 1920 px'])
    const p = generatePoster({ W: 297, D: 55, H: 420, handle: false })
    expect(p.panels.map((x) => x.id)).toEqual(['poster'])
    expect(p.dims.map((d) => d.label)).toEqual(['W 297', 'H 420'])
  })

  it('ภาพส่งออกที่ BANNER_DPI ได้พิกเซลตรงขนาดแบนเนอร์', () => {
    for (const ps of BANNER_PRESETS) {
      expect(Math.round(bannerMm(ps.w) * (BANNER_DPI / 25.4))).toBe(ps.w)
      expect(bannerPx(bannerMm(ps.h))).toBe(ps.h)
    }
  })

  it('ขนาดเริ่มต้น/สำเร็จรูปทุกตัวอยู่ในช่วงของ template และ parseSpec ไม่ตัดทิ้ง', () => {
    for (const [id, presets, toMm] of [['banner', BANNER_PRESETS, bannerMm], ['poster', POSTER_PRESETS, (v: number) => v]] as const) {
      const r = templateSizeRange(id)
      const tp = getTemplate(id)
      expect(matchPreset(id, tp.defaults.W, tp.defaults.H)).toBeDefined()
      for (const ps of presets) {
        for (const [w, h] of [[ps.w, ps.h], [ps.h, ps.w]]) {
          const spec = parseSpec({ template: id, materialId: 'card-art-matte', W: toMm(w), D: 55, H: toMm(h), handle: false })!
          expect([spec.W, spec.H], `${id} ${ps.id}`).toEqual([toMm(w), toMm(h)])
          expect(Math.max(spec.W, spec.H)).toBeLessThanOrEqual(Math.max(r.maxW, r.maxH))
        }
      }
    }
    // กล่องยังถูกตัดที่เพดานเดิม
    expect(parseSpec({ template: 'tuck-end', materialId: 'carton-300', W: 600, D: 50, H: 600, handle: false })).toMatchObject({ W: 250, H: 300 })
  })

  it('ป้าย px ไม่ถูกแปลงหน่วยเป็น ซม./นิ้ว', () => {
    expect(convertLabelNumbers('W 1080 px', 'cm')).toBe('W 1080 px')
    expect(convertLabelNumbers('W 297', 'cm')).toBe('W 29.7')
  })

  it('template สร้างได้ด้วยกระดาษการ์ด', () => {
    for (const id of ['banner', 'poster']) {
      const tp = getTemplate(id)
      expect(tp.generate(tp.defaults, getMaterial('card-art-matte')).panels).toHaveLength(1)
    }
  })
})
