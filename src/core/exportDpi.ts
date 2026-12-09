// ความละเอียดลายที่ฝังในไฟล์ PDF/AI (ผู้ใช้เลือกตอนส่งออก — ผู้ใช้ขอ 9 ธ.ค. 2026)
// ไม่ใช่ค่าของงาน: SVG/DXF/บนจอไม่ใช้ค่านี้ จำค่าล่าสุดในเบราว์เซอร์ (`EXPORT_DPI_KEY`)
export const EXPORT_DPI_OPTIONS = [150, 300, 600] as const
export const DEFAULT_EXPORT_DPI = 300
export const EXPORT_DPI_KEY = 'packit-export-dpi'

// เพดาน canvas: ด้านยาวสุดของเบราว์เซอร์หลัก ~16384 px และพื้นที่รวมจำกัดไว้ 100 ล้านพิกเซล (~400 MB RGBA)
// — เกินนี้ canvas ว่างเปล่า/แท็บล่ม; แผ่นใหญ่ที่ dpi สูงจึงลดลงเหลือค่าที่ทำได้จริง
export const MAX_CANVAS_SIDE = 16384
export const MAX_CANVAS_AREA = 100_000_000

export function parseExportDpi(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : v
  return (EXPORT_DPI_OPTIONS as readonly number[]).includes(n as number) ? (n as number) : DEFAULT_EXPORT_DPI
}

// ขนาดภาพ (พิกเซล) ของแผ่น w×h มม. ที่ dpi นี้ — ปัดแบบเดียวกับ renderArtworkCanvas
export function exportPixels(dpi: number, wMm: number, hMm: number) {
  const s = dpi / 25.4
  return { w: Math.max(1, Math.round(wMm * s)), h: Math.max(1, Math.round(hMm * s)) }
}

// dpi ที่ใช้จริง = ค่าที่เลือก แต่ไม่เกินเพดาน canvas (ปัดลงเป็นจำนวนเต็ม)
export function effectiveExportDpi(want: number, wMm: number, hMm: number): number {
  const w = Math.max(wMm, 1e-6)
  const h = Math.max(hMm, 1e-6)
  const bySide = (MAX_CANVAS_SIDE / Math.max(w, h)) * 25.4
  const byArea = Math.sqrt(MAX_CANVAS_AREA / (w * h)) * 25.4
  return Math.max(1, Math.min(want, Math.floor(Math.min(bySide, byArea))))
}
