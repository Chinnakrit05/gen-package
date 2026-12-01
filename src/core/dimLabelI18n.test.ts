import { describe, expect, it } from 'vitest'
import { dimLabelEn, localizeDieline } from './dimLabelI18n'
import { TEMPLATES } from './templates'
import { MATERIALS, getMaterial } from './materials'
import { generateVessel } from './vessel'
import { generatePouch, POUCH_STYLES } from './pouch'
import type { Dieline } from './types'

const TH = /[฀-๿]/

// ทุกป้ายบอกขนาด/ป้ายกำกับที่ generator สร้าง ต้องแปลเป็นอังกฤษได้ครบ (โหมด EN ของ UI/ไฟล์ส่งออก)
function thaiLeft(d: Dieline): string[] {
  const en = localizeDieline(d, 'en')
  return [...en.dims.map((m) => m.label), ...(en.captions ?? []).map((c) => c.text)].filter((s) => TH.test(s))
}

describe('dimLabelI18n', () => {
  it('แปลคำในป้ายเป็นอังกฤษ คงตัวเลข', () => {
    expect(dimLabelEn('ก้น 40 (ลึก 80)')).toBe('Base 40 (depth 80)')
    expect(dimLabelEn('ซีลบน 5')).toBe('Top seal 5')
    expect(dimLabelEn('รอยฉีก 12 (จากขอบบน)')).toBe('Tear notch 12 (from top)')
  })

  it('ภาษาไทยคืนแผ่นเดิม', () => {
    const d = TEMPLATES[0].generate(TEMPLATES[0].defaults, getMaterial('carton-300'))
    expect(localizeDieline(d, 'th')).toBe(d)
  })

  it('กล่องทุกแบบไม่เหลืออักษรไทยในป้าย', () => {
    for (const tp of TEMPLATES) {
      const mat = tp.id === 'card' ? getMaterial('card-art-matte') : tp.id === 'sticker' ? getMaterial('sticker-vinyl') : getMaterial('carton-300')
      expect(thaiLeft(tp.generate(tp.defaults, mat)), tp.id).toEqual([])
    }
  })

  it('ภาชนะ/หลอดทุกวัสดุไม่เหลืออักษรไทยในป้าย', () => {
    for (const mat of MATERIALS.filter((m) => !m.foldable && m.form !== 'pouch')) {
      const v = generateVessel({ W: 65, D: 28, H: 205 }, mat)
      expect(thaiLeft(v.label), mat.id).toEqual([])
      // ฉลากแผ่นหน้า (ไม่พันรอบ) มีป้ายชุดอื่น
      const front = generateVessel({ W: 65, D: 28, H: 205 }, mat, 'body', { label: { w: 60 } })
      expect(thaiLeft(front.label), mat.id + ' front').toEqual([])
    }
  })

  it('ถุงทุกรูปแบบ + ออปชันเสริมไม่เหลืออักษรไทยในป้าย', () => {
    const mat = getMaterial('pouch-foil')
    for (const st of POUCH_STYLES) {
      for (const tear of ['notch', 'zigzag'] as const) {
        const p = generatePouch({ W: 140, D: 80, H: 215 }, mat, {
          style: st.id,
          zipper: true,
          addons: { hangHole: true, valve: true, tinTie: true, tear },
        })
        expect(thaiLeft(p.label), `${st.id}/${tear}`).toEqual([])
      }
      const corner = generatePouch({ W: 140, D: 80, H: 215 }, mat, { style: st.id, addons: { spoutAt: 'left' } })
      expect(thaiLeft(corner.label), `${st.id}/corner`).toEqual([])
    }
  })
})
