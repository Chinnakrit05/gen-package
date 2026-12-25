import { describe, expect, it } from 'vitest'
import { itemsChanged } from './undoSteps'

const a = { id: 'a' }
const b = { id: 'b' }

describe('itemsChanged', () => {
  it('เลื่อน/ปรับค่าของชิ้นเดิม = ไม่ใช่การเปลี่ยนชุดชิ้นงาน', () => {
    expect(itemsChanged([a, b], [{ ...a, x: 5 } as typeof a, b])).toBe(false)
    expect(itemsChanged([], [])).toBe(false)
  })
  it('เพิ่ม ลบ สลับลำดับ จัดกลุ่ม = เปลี่ยนชุดชิ้นงาน', () => {
    expect(itemsChanged([a], [a, b])).toBe(true)
    expect(itemsChanged([a, b], [b])).toBe(true)
    expect(itemsChanged([a, b], [b, a])).toBe(true)
    expect(itemsChanged([a, b], [{ ...a, groupId: 'g' }, { ...b, groupId: 'g' }])).toBe(true)
  })
})
