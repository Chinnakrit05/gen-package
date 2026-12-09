import { describe, expect, it } from 'vitest'
import { DEFAULT_EXPORT_DPI, MAX_CANVAS_AREA, MAX_CANVAS_SIDE, effectiveExportDpi, exportPixels, parseExportDpi } from './exportDpi'

describe('ความละเอียดลายตอนส่งออก', () => {
  it('parse: รับเฉพาะตัวเลือกที่มี ที่เหลือคืนค่าเริ่มต้น', () => {
    expect(parseExportDpi('600')).toBe(600)
    expect(parseExportDpi(150)).toBe(150)
    expect(parseExportDpi('72')).toBe(DEFAULT_EXPORT_DPI)
    expect(parseExportDpi(null)).toBe(DEFAULT_EXPORT_DPI)
  })

  it('แผ่นทั่วไปได้ค่าที่เลือกเต็ม', () => {
    expect(effectiveExportDpi(600, 300, 200)).toBe(600)
    expect(exportPixels(300, 254, 127)).toEqual({ w: 3000, h: 1500 })
  })

  it('แผ่นใหญ่ลด dpi จนภาพไม่เกินเพดานด้านยาวและพื้นที่', () => {
    for (const [w, h] of [[700, 500], [1200, 200], [600, 600]]) {
      const dpi = effectiveExportDpi(600, w, h)
      expect(dpi).toBeLessThan(600)
      const px = exportPixels(dpi, w, h)
      expect(Math.max(px.w, px.h)).toBeLessThanOrEqual(MAX_CANVAS_SIDE)
      expect(px.w * px.h).toBeLessThanOrEqual(MAX_CANVAS_AREA)
      // ไม่ลดเกินจำเป็น: +1 dpi ต้องเกินเพดานใดเพดานหนึ่ง
      const more = exportPixels(dpi + 1, w, h)
      expect(Math.max(more.w, more.h) > MAX_CANVAS_SIDE || more.w * more.h > MAX_CANVAS_AREA).toBe(true)
    }
  })
})
