import { describe, expect, it } from 'vitest'
import type { Deco, TextEl } from './artwork'
import { labelSqueezed, MIN_READ_TEXT_MM, smallTexts, textClashes } from './sizeWarnings'

const text = (id: string, o: Partial<TextEl> = {}): TextEl =>
  ({ id, type: 'text', text: id, x: 0, y: 0, w: 30, size: 4, color: '#000000', weight: 400, align: 'left', rot: 0, ...o }) as TextEl

describe('คำเตือนตอนปรับขนาด (T2–T4 รายงานขวด)', () => {
  it('ตัวอักษรเล็กเกินอ่าน: นับเฉพาะข้อความที่พิมพ์จริง', () => {
    const decos: Deco[] = [
      text('เล็ก', { size: MIN_READ_TEXT_MM - 0.1 }), text('พอดี', { size: MIN_READ_TEXT_MM }),
      text('ซ่อน', { size: 1, hidden: true }), text('ว่าง', { size: 1, text: '  ' }),
    ]
    expect(smallTexts(decos).map((d) => d.id)).toEqual(['เล็ก'])
  })

  it('ข้อความทับกัน: เจอคู่ที่ทับ ไม่นับที่ห่างกัน ซ่อน หรือข้อความเดียวกันที่ทำเงา', () => {
    const a = text('a')
    expect(textClashes([a, text('b', { x: 10, y: 1 })])).toHaveLength(1)
    expect(textClashes([a, text('b', { y: 12 })])).toHaveLength(0)
    expect(textClashes([a, text('b', { x: 40 })])).toHaveLength(0)
    expect(textClashes([a, text('b', { hidden: true })])).toHaveLength(0)
    expect(textClashes([a, text('b', { text: 'a', x: 0.5, y: 0.5 })])).toHaveLength(0)
  })

  it('บรรทัดว่างที่สอดข้อความอีกชิ้นไว้ไม่นับว่าทับ', () => {
    const heads = text('heads', { text: 'หัวข้อ\n\nหัวข้อ', lh: 1.25 })
    expect(textClashes([heads, text('mid', { y: 5 })])).toHaveLength(0)
    expect(textClashes([heads, text('mid', { y: 0 })])).toHaveLength(1)
  })

  it('ชิ้นหมุน 90° เทียบจากกรอบหลังหมุน', () => {
    // กึ่งกลางเดียวกัน (15, 2.5) หมุนแล้วเป็นแถบตั้งที่ x≈13–17
    const v = text('v', { rot: 90 })
    expect(textClashes([v, text('far', { x: 22, w: 10, y: 10 })])).toHaveLength(0)
    expect(textClashes([v, text('hit', { x: 13, w: 10, y: 10 })])).toHaveLength(1)
  })

  it('ฉลากเกือบหาย: เทียบกับความสูงที่ตั้งไว้ ฉลากเตี้ยที่ตั้งใจไม่เตือน', () => {
    expect(labelSqueezed(6, 92)).toBe(true)
    expect(labelSqueezed(40, 92)).toBe(true)
    expect(labelSqueezed(80, 92)).toBe(false)
    expect(labelSqueezed(12, 12)).toBe(false)
    expect(labelSqueezed(6)).toBe(true)
    expect(labelSqueezed(60)).toBe(false)
  })
})
