import { expect, it } from 'vitest'
import { canAutoReload } from './contextLoss'

it('ภาพ 3D หลุด: โหลดเองสามครั้งต่อนาที เกินนั้นให้ผู้ใช้กด แล้วนับใหม่เมื่อพ้นหนึ่งนาที', () => {
  expect(canAutoReload([], 0)).toBe(true)
  expect(canAutoReload([0, 1000], 2000)).toBe(true)
  expect(canAutoReload([0, 1000, 2000], 3000)).toBe(false)
  expect(canAutoReload([0, 1000, 2000], 60_500)).toBe(true)
})
