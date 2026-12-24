/**
 * โทนของภาพตัวอย่าง (ช่องเอฟเฟกต์ข้อความ/ภาพย่อเลเยอร์) — ให้ CSS เลือกพื้นที่ตัดกับสีของชิ้น
 * 'light' = สีอ่อน (ครีม/ขาว) มองไม่เห็นบนช่องขาว, 'dark' = สีเข้ม มองไม่เห็นบนช่องโหมดมืด, 'mid' = เห็นได้ทั้งสองพื้น
 */
export type PreviewTone = 'light' | 'mid' | 'dark'

const LIGHT_LUMA = 0.72
const DARK_LUMA = 0.35

function toneOf(luma: number): PreviewTone {
  return luma > LIGHT_LUMA ? 'light' : luma < DARK_LUMA ? 'dark' : 'mid'
}

const luma = (r: number, g: number, b: number) => (0.299 * r + 0.587 * g + 0.114 * b) / 255

/** โทนจากสีของชิ้น (#rrggbb; ไล่สี = ส่งทุกจุดสี ใช้ค่าเฉลี่ย) — ค่าที่ไม่ใช่สี hex ถูกข้าม */
export function colorsTone(colors: readonly string[]): PreviewTone {
  const lumas = colors.flatMap((c) => {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c)
    return m ? [luma(parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16))] : []
  })
  return lumas.length ? toneOf(lumas.reduce((a, b) => a + b, 0) / lumas.length) : 'mid'
}

/** โทนจากพิกเซล RGBA ของภาพย่อ ถ่วงด้วยความทึบ (พื้นโปร่งใสไม่นับ) */
export function pixelsTone(data: ArrayLike<number>): PreviewTone {
  let sum = 0
  let weight = 0
  for (let i = 0; i + 3 < data.length; i += 4) {
    const a = data[i + 3]
    if (!a) continue
    sum += luma(data[i], data[i + 1], data[i + 2]) * a
    weight += a
  }
  return weight ? toneOf(sum / weight) : 'mid'
}
