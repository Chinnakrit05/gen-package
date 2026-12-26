/** มุมในช่วง (−180, 180] — ช่วงเดียวกับช่องหมุน; ลากหมุนข้ามด้านล่างจึงไม่ได้ค่า 225 ที่ช่องหมุนรับไม่ได้ */
export function angle180(deg: number): number {
  const a = ((deg % 360) + 360) % 360
  return a > 180 ? a - 360 : a
}

/** ข้อความบนป้ายองศา (ทศนิยมไม่เกิน 1 ตำแหน่ง ลบใช้เครื่องหมาย −); `signed` = มุมที่หมุนไปของทั้งชุด บอกทิศด้วย + (ตามเข็ม) / − */
export function rotateTipText(deg: number, signed = false): string {
  const a = Math.round(deg * 10) / 10
  if (a === 0) return '0°'
  return `${a < 0 ? '−' : signed ? '+' : ''}${Math.abs(a)}°`
}

export const TIP_W = 64 // เผื่อข้อความยาวสุด "−179.5°"
export const TIP_H = 28
const EDGE = 4

/**
 * มุมซ้ายบนของป้ายองศา (px ในกรอบพื้นที่วางแบบ w×h) จากตำแหน่งเมาส์/นิ้ว — เมาส์: เยื้องล่างขวาพ้นเคอร์เซอร์, นิ้ว: เหนือนิ้วที่บังอยู่
 * ชนขอบ = พลิกไปอีกฝั่งของเมาส์ ไม่ล้นพื้นที่และไม่ถูกเคอร์เซอร์บัง
 */
export function rotateTipPos(x: number, y: number, w: number, h: number, touch: boolean): { left: number; top: number } {
  const fit = (v: number, size: number, max: number) => Math.max(EDGE, Math.min(max - EDGE - size, v))
  if (touch) {
    const above = y - 48 - TIP_H
    return { left: fit(x - TIP_W / 2, TIP_W, w), top: fit(above < EDGE ? y + 48 : above, TIP_H, h) }
  }
  const right = x + 18
  const below = y + 18
  return {
    left: fit(right + TIP_W > w - EDGE ? x - 14 - TIP_W : right, TIP_W, w),
    top: fit(below + TIP_H > h - EDGE ? y - 14 - TIP_H : below, TIP_H, h),
  }
}
