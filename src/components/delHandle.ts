/**
 * ตำแหน่งกากบาทลบ ในพิกัดของกลุ่มมือจับ (ก่อนหมุนตามชิ้น) — อยู่มุมขวาบนบนจอของกรอบตั้งตรงที่ครอบกล่องหลังหมุน
 * `screenRot` = มุมชิ้น + มุมมอง (องศา) แล้วเยื้องออกทแยงขึ้นขวา `gap`; มุม 0 = มุมขวาบนของกล่องเยื้อง gap เท่าเดิม
 */
export function delHandlePos(x: number, y: number, w: number, h: number, screenRot: number, gap: number): { x: number; y: number } {
  const a = (screenRot * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const ex = Math.abs(cos) * (w / 2) + Math.abs(sin) * (h / 2)
  const ey = Math.abs(sin) * (w / 2) + Math.abs(cos) * (h / 2)
  const sx = ex + gap
  const sy = -ey - gap
  // จากแกนจอกลับเข้าแกนชิ้น = หมุน −screenRot
  return { x: x + w / 2 + sx * cos + sy * sin, y: y + h / 2 - sx * sin + sy * cos }
}

/**
 * กากบาทลบวางทับชิ้นเล็กข้าง ๆ หรือไม่ (U2 รายงาน Chips: คลิกชิ้นข้างเคียงแล้วชิ้นที่เลือกถูกลบแทน) — ทับ = ซ่อนกากบาท
 * ไม่ย้ายที่ เพราะกากบาทต้องอยู่มุมเดิมเสมอ; ลบด้วยปุ่มถังขยะ/Delete แทน
 * ดูเฉพาะชิ้นเล็ก (ด้านสั้น ≤ 4 เท่าของรัศมี) — ชิ้นใหญ่/พื้นหลังยังมีที่ว่างให้คลิก
 * `at` = จุดกลางกากบาท, `hit` = รัศมีพื้นที่กด, `boxes` = กรอบชิ้นอื่น — หน่วยแผ่นเดียวกันทั้งหมด
 */
export function delCoversItem(at: { x: number; y: number }, hit: number, boxes: readonly { x0: number; y0: number; x1: number; y1: number }[]): boolean {
  return boxes.some((b) => Math.min(b.x1 - b.x0, b.y1 - b.y0) <= hit * 4 && Math.hypot((b.x0 + b.x1) / 2 - at.x, (b.y0 + b.y1) / 2 - at.y) <= hit)
}
