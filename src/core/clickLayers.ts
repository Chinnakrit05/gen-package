import { hasPattern, isCutout, type Deco } from './artwork'

// คลิกซ้ำที่ชิ้นโปร่งเพื่อเลือกชิ้นด้านล่าง (U14 รายงาน ai-pilot รอบ 3) — คลิกแรกยังได้ชิ้นบนสุดตามที่ผู้ใช้ขอ 8 ธ.ค. 2026

/** มองทะลุเห็นชิ้นด้านล่างได้: รูปทรง/เส้นวาดปิดที่ไม่มีสีพื้น และตารางโภชนาการที่ปิดพื้นขาว (รูเจาะไม่นับ — ใต้รูไม่มีลายให้เห็น) */
export function isSeeThrough(d: Deco): boolean {
  if (d.type === 'nutrition') return d.paper === false
  if (isCutout(d) || !((d.type === 'shape' && d.shape !== 'line') || (d.type === 'path' && d.closed))) return false
  return d.fill === 'none' && !d.grad && !hasPattern(d)
}

/** ชิ้นใต้จุดคลิก (บน → ล่าง) เฉพาะที่ตาเห็น: ไล่ผ่านชิ้นโปร่งจนถึงชิ้นทึบชิ้นแรก */
export function clickLayers(stack: readonly Deco[]): Deco[] {
  const solid = stack.findIndex((d) => !isSeeThrough(d))
  return stack.slice(0, solid < 0 ? undefined : solid + 1)
}

/** ชิ้นที่ได้เมื่อคลิกชิ้น `id` ที่เลือกอยู่แล้วซ้ำ: ชิ้นถัดลงไป ล่างสุดแล้ววนกลับบนสุด; ไม่มีชิ้นอื่น = null */
export function nextLayer(layers: readonly Deco[], id: string): Deco | null {
  const at = layers.findIndex((d) => d.id === id)
  return at < 0 || layers.length < 2 ? null : layers[(at + 1) % layers.length]
}
