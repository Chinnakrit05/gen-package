import { describe, expect, it } from 'vitest'
import { isLetterKey } from './hotkey'

describe('isLetterKey', () => {
  it('แป้นอังกฤษ ทั้งตัวเล็ก/ใหญ่ (Shift, Caps Lock)', () => {
    expect(isLetterKey({ key: 'z', code: 'KeyZ' }, 'z')).toBe(true)
    expect(isLetterKey({ key: 'Z', code: 'KeyZ' }, 'z')).toBe(true)
    expect(isLetterKey({ key: 'x', code: 'KeyX' }, 'z')).toBe(false)
  })
  it('แป้นไทย: ดูตำแหน่งปุ่ม', () => {
    for (const [key, code, letter] of [['ผ', 'KeyZ', 'z'], ['(', 'KeyZ', 'z'], ['ั', 'KeyY', 'y'], ['ก', 'KeyD', 'd'], ['เ', 'KeyG', 'g'], ['ย', 'KeyP', 'p'], ['ร', 'KeyI', 'i'], ['อ', 'KeyV', 'v']]) {
      expect(isLetterKey({ key, code }, letter)).toBe(true)
    }
    expect(isLetterKey({ key: 'ป', code: 'KeyX' }, 'z')).toBe(false)
  })
  it('AZERTY: ตัวอักษรบนปุ่มสำคัญกว่าตำแหน่ง', () => {
    expect(isLetterKey({ key: 'z', code: 'KeyW' }, 'z')).toBe(true)
    expect(isLetterKey({ key: 'w', code: 'KeyZ' }, 'z')).toBe(false)
  })
})
