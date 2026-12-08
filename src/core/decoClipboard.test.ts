import { describe, expect, it } from 'vitest'
import { decodeDecoClip, decoClipText, encodeDecoClip, pasteCopies, PASTE_STEP } from './decoClipboard'
import type { Deco, ShapeEl, TextEl } from './artwork'

const shape = (id: string, groupId?: string): ShapeEl => ({
  id, type: 'shape', shape: 'rect', x: 10, y: 20, w: 30, h: 15, rot: 0, fill: '#ff0000', stroke: 'none', strokeW: 0, ...(groupId ? { groupId } : {}),
})
const text = (id: string, t: string): TextEl => ({
  id, type: 'text', text: t, x: 0, y: 0, w: 40, h: 10, rot: 0, size: 8, color: '#000000', font: 'noto',
} as TextEl)

describe('pasteCopies', () => {
  it('id ใหม่ เยื้องตามจำนวนครั้งที่วาง; กลุ่มเดิมได้กลุ่มใหม่ร่วมกัน', () => {
    const src: Deco[] = [shape('a', 'g1'), shape('b', 'g1'), shape('c')]
    const out = pasteCopies(src, 2)
    expect(out.map((d) => d.id)).not.toContain('a')
    expect(new Set(out.map((d) => d.id)).size).toBe(3)
    expect(out[0].x).toBe(10 + 2 * PASTE_STEP)
    expect(out[0].y).toBe(20 + 2 * PASTE_STEP)
    expect(out[0].groupId).toBeDefined()
    expect(out[0].groupId).not.toBe('g1')
    expect(out[1].groupId).toBe(out[0].groupId)
    expect(out[2].groupId).toBeUndefined()
  })
  it('n = 0 (ตัดแล้ววาง) อยู่ที่เดิม', () => {
    expect(pasteCopies([shape('a')], 0)[0].x).toBe(10)
  })
})

describe('clipboard payload', () => {
  it('ข้อความของชิ้นตัวอักษรเป็น text/plain', () => {
    expect(decoClipText([text('t1', 'สวัสดี'), shape('s'), text('t2', 'Hello')])).toBe('สวัสดี\nHello')
    expect(decoClipText([shape('s')])).toBe('')
  })
  it('encode → decode ผ่าน parseDecos; JSON อื่น/เสีย = null', () => {
    const p = decodeDecoClip(encodeDecoClip({ sig: 'x1', decos: [shape('a')] }))
    expect(p?.sig).toBe('x1')
    expect(p?.decos[0]).toMatchObject({ type: 'shape', shape: 'rect', w: 30 })
    expect(decodeDecoClip('{"sig":"x","decos":[]}')).toBeNull()
    expect(decodeDecoClip('not json')).toBeNull()
  })
})
