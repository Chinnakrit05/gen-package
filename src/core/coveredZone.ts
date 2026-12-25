import { elW, rotatedSelectionBounds, type Deco } from './artwork'
import type { CoveredRegion, Dieline } from './types'

/**
 * ชิ้นเนื้อหา (ข้อความ/รูป/ตารางโภชนาการ) ที่ล้ำเข้าไปในช่วงที่อีกชั้นพับทับ — ครีบซีลของซองหลังกลาง (U1 รายงาน Chips)
 * พื้นหลังที่ปูยาวผ่านช่วงนี้ไม่นับ: รูปที่กว้างเกินครึ่งแผ่น และรูปทรง/เส้นวาดทุกชนิด
 */
export function coveredItems(dieline: Pick<Dieline, 'width'>, zone: CoveredRegion, decos: Deco[]): Deco[] {
  const tol = 0.2 // มม. ชิดแนวพอดีไม่นับว่าล้ำ
  return decos.filter((d) => {
    if (d.hidden || !(d.type === 'text' || d.type === 'nutrition' || (d.type === 'image' && elW(d) < dieline.width * 0.4))) return false
    const b = rotatedSelectionBounds([d], [d.id])
    return !!b && b.x0 < zone.x + zone.w - tol && b.x1 > zone.x + tol && b.y0 < zone.y + zone.h - tol && b.y1 > zone.y + tol
  })
}
