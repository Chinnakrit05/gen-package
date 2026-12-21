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
