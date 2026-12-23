import type { ImageEl } from './artwork'
import { pointInPoly } from './guides'
import type { Dieline, Vec2 } from './types'

// ลากไฟล์รูปจากโฟลเดอร์/แอปรูปมาวางบนหน้าออกแบบ (ผู้ใช้ขอ 23 ธ.ค. 2026) — ส่วนคัดไฟล์และหาตำแหน่งวาง (pure)

/** จำนวนรูปสูงสุดต่อการวางหนึ่งครั้ง — แต่ละรูปถูกถอดรหัส/ย่อในเครื่อง ลากทั้งโฟลเดอร์มาจะค้างนาน */
export const DROP_MAX_FILES = 10
/** วางหลายรูปพร้อมกัน เยื้องกันรูปละกี่มม. */
export const DROP_STEP = 6

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif|svg)$/i
type FileLike = { name: string; type: string }

export const isSvgFile = (f: FileLike) => f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)
// บางเครื่องส่ง type ว่าง (เช่น HEIC บน Windows) จึงดูนามสกุลด้วย
const isImageFile = (f: FileLike) => f.type.startsWith('image/') || (!f.type && IMAGE_EXT.test(f.name))

/** แยกไฟล์ที่ใช้ได้ / ไม่ใช่รูป / เกินจำนวนต่อครั้ง ตามลำดับที่ลากมา */
export function pickImageFiles<T extends FileLike>(files: readonly T[]): { images: T[]; rejected: T[]; extra: number } {
  const all = files.filter(isImageFile)
  return {
    images: all.slice(0, DROP_MAX_FILES),
    rejected: files.filter((f) => !isImageFile(f)),
    extra: Math.max(0, all.length - DROP_MAX_FILES),
  }
}

/**
 * จัดรูปที่เพิ่งสร้าง (ขนาด/ตำแหน่งเริ่มต้นของ makeImageEl) ให้กึ่งกลางอยู่ที่จุดปล่อย `at` (พิกัดแผ่นคลี่)
 * แผงใต้จุดปล่อยเล็กกว่ารูป → ย่อให้อยู่ใน 80% ของแผง (แผงแคบกว่า 20 มม. เช่นปีกกาว ไม่ย่อตาม);
 * ไม่มีจุดปล่อยหรือปล่อยนอกแผ่น → ตำแหน่งเริ่มต้นกลางหน้าโชว์ — หลายรูปเยื้องกันรูปละ DROP_STEP
 */
export function placeDropped(dieline: Dieline, els: readonly ImageEl[], at: Vec2 | null): ImageEl[] {
  const inside = at && at.x >= 0 && at.y >= 0 && at.x <= dieline.width && at.y <= dieline.height ? at : null
  const panel = inside && dieline.panels.find((p) => pointInPoly(inside, p.outline))
  let limit = Infinity
  let limitH = Infinity
  if (panel) {
    const xs = panel.outline.map((p) => p.x)
    const ys = panel.outline.map((p) => p.y)
    const pw = Math.max(...xs) - Math.min(...xs)
    const ph = Math.max(...ys) - Math.min(...ys)
    if (Math.min(pw, ph) >= 20) { limit = pw * 0.8; limitH = ph * 0.8 }
  }
  return els.map((el, i) => {
    const off = i * DROP_STEP
    if (!inside) return { ...el, x: el.x + off, y: el.y + off }
    const k = Math.min(1, limit / el.w, limitH / el.h)
    const w = el.w * k
    const h = el.h * k
    return { ...el, w, h, x: inside.x - w / 2 + off, y: inside.y - h / 2 + off }
  })
}
