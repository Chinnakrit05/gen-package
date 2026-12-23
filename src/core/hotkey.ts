/**
 * คีย์ลัดตัวอักษร a–z ที่ใช้ได้ทุกภาษาของแป้นพิมพ์ (ผู้ใช้ขอ 23 ธ.ค. 2026): แป้นไทย Ctrl+Z ได้ e.key = 'ผ'
 * → e.key เป็นอักษรละติน = เชื่อตัวอักษร (AZERTY/Dvorak ตรงกับที่พิมพ์บนปุ่ม), ภาษาอื่น = ดูตำแหน่งปุ่มจาก e.code
 */
export function isLetterKey(e: { key: string; code: string }, letter: string): boolean {
  const k = e.key.toLowerCase()
  return /^[a-z]$/.test(k) ? k === letter : e.code === `Key${letter.toUpperCase()}`
}
