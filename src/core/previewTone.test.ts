import { describe, expect, it } from 'vitest'
import { colorsTone, pixelsTone } from './previewTone'

describe('โทนของภาพตัวอย่าง (U38)', () => {
  it('ครีม/ขาว = อ่อน, ดำ/กรมท่า = เข้ม, สีกลาง = กลาง', () => {
    expect(colorsTone(['#F8EBD0'])).toBe('light')
    expect(colorsTone(['#ffffff'])).toBe('light')
    expect(colorsTone(['#111111'])).toBe('dark')
    expect(colorsTone(['#1c2a50'])).toBe('dark')
    expect(colorsTone(['#02c39a'])).toBe('mid')
  })
  it('ไล่สีใช้ค่าเฉลี่ยทุกจุด และค่าที่ไม่ใช่ hex ไม่ทำให้พัง', () => {
    expect(colorsTone(['#ffffff', '#fff3d0'])).toBe('light')
    expect(colorsTone(['#ffffff', '#000000'])).toBe('mid')
    expect(colorsTone(['none', ''])).toBe('mid')
  })
  it('พิกเซล: พื้นโปร่งใสไม่นับ ภาพว่างเป็นกลาง', () => {
    expect(pixelsTone([248, 235, 208, 255, 0, 0, 0, 0])).toBe('light')
    expect(pixelsTone([10, 10, 30, 255, 255, 255, 255, 0])).toBe('dark')
    expect(pixelsTone([0, 0, 0, 0])).toBe('mid')
  })
})
