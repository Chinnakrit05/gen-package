import { describe, expect, it } from 'vitest'
import { borderColor, hasTransparency, removeBackground, tolDistance, type Rgb, type Rgba } from './bgRemove'

// รูปทดสอบ: พื้นขาว + วงแหวนแดง (มีช่องขาวตรงกลาง ไม่ติดพื้นนอก) + ขอบวงแหวนเป็นสีผสมแดง-ขาว (เหมือน antialias/JPEG)
function ringImage(size = 40): Rgba {
  const data = new Uint8ClampedArray(size * size * 4)
  const c = size / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - c, y + 0.5 - c)
      let col: Rgb = [255, 255, 255]
      if (r >= 8 && r <= 14) col = [200, 30, 30]
      else if ((r > 14 && r < 15) || (r > 7 && r < 8)) col = [228, 143, 143] // ครึ่งแดงครึ่งขาว
      const i = (y * size + x) * 4
      data.set([...col, 255], i)
    }
  }
  return { data, width: size, height: size }
}

const alphaAt = (img: Rgba, x: number, y: number) => img.data[(y * img.width + x) * 4 + 3]

describe('bgRemove', () => {
  it('หาสีพื้นจากขอบรูป: พื้นขาว = ขาว, ขอบหลายสี = null', () => {
    expect(borderColor(ringImage())).toEqual([255, 255, 255])
    const mixed = ringImage(20)
    for (let x = 0; x < 20; x++) mixed.data.set(x % 2 ? [0, 0, 0, 255] : [0, 200, 0, 255], x * 4)
    for (let y = 0; y < 20; y++) mixed.data.set(y % 2 ? [0, 0, 255, 255] : [250, 200, 0, 255], (y * 20) * 4)
    for (let x = 0; x < 20; x++) mixed.data.set(x % 3 ? [90, 0, 90, 255] : [0, 90, 90, 255], (19 * 20 + x) * 4)
    for (let y = 0; y < 20; y++) mixed.data.set(y % 3 ? [120, 120, 0, 255] : [0, 0, 120, 255], (y * 20 + 19) * 4)
    expect(borderColor(mixed)).toBeNull()
  })

  it('อัตโนมัติ (ติดกัน): ลบพื้นนอก คงช่องกลางวงแหวนที่ไม่ติดพื้นนอก', () => {
    const img = ringImage()
    const { image, removed } = removeBackground(img, { color: [255, 255, 255], tol: tolDistance(15), contiguous: true })
    expect(removed).toBeGreaterThan(0)
    expect(alphaAt(image, 0, 0)).toBe(0)
    expect(alphaAt(image, 20, 20)).toBe(255) // ช่องกลาง
    expect(alphaAt(image, 20, 9)).toBe(255) // เนื้อวงแหวน
    expect(img.data[3]).toBe(255) // ไม่แก้รูปเดิม
  })

  it('ทั้งภาพ: ช่องกลางวงแหวนถูกลบด้วย', () => {
    const { image } = removeBackground(ringImage(), { color: [255, 255, 255], tol: tolDistance(15), contiguous: false })
    expect(alphaAt(image, 20, 20)).toBe(0)
    expect(alphaAt(image, 20, 9)).toBe(255)
  })

  it('คลิกจุดเดียว (ติดกัน) ที่ช่องกลาง: ลบเฉพาะช่องกลาง พื้นนอกยังอยู่', () => {
    const { image } = removeBackground(ringImage(), { color: [255, 255, 255], tol: tolDistance(15), contiguous: true, seeds: [[20, 20]] })
    expect(alphaAt(image, 20, 20)).toBe(0)
    expect(alphaAt(image, 0, 0)).toBe(255)
  })

  it('ขอบสีผสม: โปร่งครึ่งหนึ่งและล้างสีขาวออก เหลือสีแดงของชิ้นงาน (ไม่มีขอบขาว)', () => {
    const img = ringImage()
    const { image } = removeBackground(img, { color: [255, 255, 255], tol: tolDistance(15), contiguous: true })
    // หาพิกเซลขอบนอกที่เป็นสีผสม
    let found = false
    for (let p = 0; p < img.width * img.height; p++) {
      const i = p * 4
      if (img.data[i] !== 228 || img.data[i + 1] !== 143) continue
      const x = p % img.width, y = Math.floor(p / img.width)
      if (Math.hypot(x + 0.5 - 20, y + 0.5 - 20) < 14) continue // เอาเฉพาะขอบนอก
      found = true
      const a = image.data[i + 3]
      expect(a).toBeGreaterThan(60)
      expect(a).toBeLessThan(230)
      // สีที่แยกพื้นออกแล้วเข้มใกล้แดงเดิม (ช่อง G/B ต่ำกว่าสีผสมเดิมมาก)
      expect(image.data[i + 1]).toBeLessThan(110)
      expect(image.data[i]).toBeGreaterThan(180)
    }
    expect(found).toBe(true)
  })

  it('ความใกล้เคียง 0 = ลบเฉพาะสีตรงเป๊ะ; พิกเซลโปร่งอยู่แล้วไม่นับซ้ำ', () => {
    const img = ringImage()
    img.data.set([250, 250, 250, 255], 0)
    const strict = removeBackground(img, { color: [255, 255, 255], tol: 0, contiguous: false })
    expect(alphaAt(strict.image, 1, 0)).toBe(0)
    expect(hasTransparency(strict.image)).toBe(true)
    const again = removeBackground(strict.image, { color: [255, 255, 255], tol: 0, contiguous: true })
    expect(again.removed).toBe(0)
  })

  it('สีอ่อนของชิ้นงานที่ติดพื้น (ไม่ใช่สีผสมพื้น+ชิ้นงาน) คงทึบ', () => {
    // พื้นขาว, คอลัมน์ 10 = เหลืองอ่อน ติดพื้น, คอลัมน์ 11–20 = น้ำเงินเข้ม
    const w = 30, h = 10
    const data = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const col = x === 10 ? [255, 240, 150] : x > 10 && x <= 20 ? [20, 30, 110] : [255, 255, 255]
      data.set([...col, 255], (y * w + x) * 4)
    }
    const { image } = removeBackground({ data, width: w, height: h }, { color: [255, 255, 255], tol: tolDistance(15), contiguous: true })
    expect(alphaAt(image, 0, 5)).toBe(0)
    expect(alphaAt(image, 10, 5)).toBe(255)
    expect(alphaAt(image, 15, 5)).toBe(255)
  })
})
