import { elCenter, elH, isCurvedText, isInked, textLineH, textLinesOf, textLineWidth, type Deco, type TextEl } from './artwork'

// เตือนตอนปรับขนาดบรรจุภัณฑ์ (T2–T4 รายงานขวด ai-pilot 24 ธ.ค. 2026): ลายย่อ/บีบตามแผงเองแล้วผู้ใช้ไม่รู้ว่าพิมพ์ไม่ได้แล้ว
// ดูจากลายที่เห็นตอนนี้ล้วน ๆ ไม่จำสถานะก่อนย่อ — แก้จนหายแล้วคำเตือนหายเอง

/** ความสูงฟอนต์เล็กสุดที่พิมพ์แล้วยังพออ่านได้ (~5 pt) — เกณฑ์ทั่วไป โรงพิมพ์แต่ละแห่งต่างกันได้ */
export const MIN_READ_TEXT_MM = 1.8

export const smallTexts = (decos: readonly Deco[]): TextEl[] =>
  decos.filter((d): d is TextEl => d.type === 'text' && isInked(d) && !!d.text.trim() && d.size < MIN_READ_TEXT_MM - 1e-6)

interface Box { x0: number; x1: number; y0: number; y1: number }

// กรอบของแต่ละบรรทัดที่มีตัวอักษรจริง (บรรทัดว่างไม่นับ — งานจริงใช้บรรทัดว่างสอดข้อความสองชิ้นเข้าด้วยกัน)
// อักษรโค้ง/เอียงไม่ใช่มุมฉาก = ไม่ตัดสิน
function lineBoxes(d: Deco): Box[] {
  if (!isInked(d) || d.opacity === 0 || Math.abs(d.rot % 90) > 1e-6) return []
  const c = elCenter(d)
  let local: Box[]
  if (d.type === 'nutrition') local = [{ x0: -d.w / 2, x1: d.w / 2, y0: -elH(d) / 2, y1: elH(d) / 2 }]
  else if (d.type === 'text' && !isCurvedText(d)) {
    const lines = textLinesOf(d)
    const lh = textLineH(d)
    local = lines.flatMap((line, i) => {
      if (!line.trim()) return []
      const w = lines.length === 1 && !d.boxW ? d.w : Math.min(d.w, textLineWidth(d, line))
      const x0 = (d.w - w) * (d.align === 'center' ? 0.5 : d.align === 'right' ? 1 : 0) - d.w / 2
      const y = lh * (i + 0.5 - lines.length / 2)
      return [{ x0, x1: x0 + w, y0: y - d.size / 2, y1: y + d.size / 2 }]
    })
  } else return []
  const quarter = ((Math.round(d.rot / 90) % 4) + 4) % 4
  return local.map(({ x0, x1, y0, y1 }) => {
    const [a, b, e, f] = quarter === 1 ? [-y1, -y0, x0, x1] : quarter === 2 ? [-x1, -x0, -y1, -y0] : quarter === 3 ? [y0, y1, -x1, -x0] : [x0, x1, y0, y1]
    return { x0: c.x + a, x1: c.x + b, y0: c.y + e, y1: c.y + f }
  })
}

/** ข้อความ/ตารางโภชนาการที่ตัวอักษรทับกัน (คู่ละครั้ง) — ข้อความเดียวกันซ้อนเยื้องกัน = ตั้งใจทำเงา ไม่นับ */
export function textClashes(decos: readonly Deco[]): [Deco, Deco][] {
  const items = decos.map((d) => ({ d, boxes: lineBoxes(d) })).filter((i) => i.boxes.length)
  const out: [Deco, Deco][] = []
  items.forEach((a, i) => {
    for (const b of items.slice(i + 1)) {
      if (a.d.type === 'text' && b.d.type === 'text' && a.d.text === b.d.text) continue
      const hit = a.boxes.some((u) => b.boxes.some((v) => {
        const dx = Math.min(u.x1, v.x1) - Math.max(u.x0, v.x0)
        const dy = Math.min(u.y1, v.y1) - Math.max(u.y0, v.y0)
        // แตะกันนิดเดียว/ช่องว่างในกรอบฟอนต์ ยังอ่านได้ ไม่นับ
        return dx > Math.min(0.5, 0.25 * Math.min(u.x1 - u.x0, v.x1 - v.x0)) && dy > 0.4 * Math.min(u.y1 - u.y0, v.y1 - v.y0)
      }))
      if (hit) out.push([a.d, b.d])
    }
  })
  return out
}

export const THIN_LABEL_MM = 15

/** ฉลากถูกบีบจนเกือบหาย (ไหล่สูง/ตัวเตี้ย) — ฉลากเตี้ยที่ผู้ใช้ตั้งเองไม่นับ */
export function labelSqueezed(height: number, wanted?: number): boolean {
  if (wanted === undefined) return height < THIN_LABEL_MM
  return height < wanted - 0.5 && (height < THIN_LABEL_MM || height < wanted / 2)
}
