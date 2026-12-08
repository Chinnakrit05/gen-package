// คัดลอก/ตัด/วางชิ้นงานบนแบบ (Ctrl+C / Ctrl+X / Ctrl+V แบบ Canva/Figma — ผู้ใช้แจ้ง 8 ธ.ค. 2026) — pure
// คลิปบอร์ดระบบได้สองชนิด: ข้อความของชิ้นตัวอักษร (text/plain → วางในแอปอื่นได้) + ชิ้นงานเป็น JSON (DECO_CLIP_MIME → วางข้ามแท็บ)
import { cloneDeco, newGroupId, parseDecos, type Deco } from './artwork'

export const DECO_CLIP_MIME = 'application/x-packit-decos'
/** วางซ้ำแต่ละครั้งเยื้องเพิ่มทีละเท่านี้ (มม.) ให้เห็นว่าเป็นชิ้นใหม่ไม่ทับต้นฉบับพอดี */
export const PASTE_STEP = 5

/** สำเนาชุดใหม่ (id ใหม่ เยื้อง n×PASTE_STEP) — ชิ้นในกลุ่มเดียวกันได้กลุ่มใหม่ร่วมกัน ไม่ปนกับกลุ่มต้นฉบับ */
export function pasteCopies(src: readonly Deco[], n = 1): Deco[] {
  const regroup = new Map<string, string>()
  const off = PASTE_STEP * n
  return src.map((d) => {
    const c = cloneDeco(d, off, off)
    if (!d.groupId) return c
    if (!regroup.has(d.groupId)) regroup.set(d.groupId, newGroupId())
    return { ...c, groupId: regroup.get(d.groupId) }
  })
}

/** ข้อความที่ส่งเป็น text/plain — ตัวอักษรของชิ้นข้อความตามลำดับเลเยอร์ (ไม่มีข้อความ = '') */
export const decoClipText = (decos: readonly Deco[]): string =>
  decos.flatMap((d) => (d.type === 'text' && d.text.trim() ? [d.text] : [])).join('\n')

export interface DecoClipPayload {
  /** รหัสของการคัดลอกครั้งนั้น — แท็บเดียวกันใช้ชุดในหน่วยความจำ (ไม่ต้อง parse/ตัดค่า) */
  sig: string
  decos: Deco[]
}

export const encodeDecoClip = (p: DecoClipPayload): string => JSON.stringify({ app: 'packit', ...p })

/** อ่าน JSON จากคลิปบอร์ด — ผ่าน parseDecos เสมอ (มาจากนอกแท็บ อาจเป็นงานรุ่นอื่น/ถูกแก้) */
export function decodeDecoClip(raw: string): DecoClipPayload | null {
  try {
    const o = JSON.parse(raw) as { app?: unknown; sig?: unknown; decos?: unknown }
    if (o?.app !== 'packit' || typeof o.sig !== 'string') return null
    const decos = parseDecos(o.decos)
    return decos.length ? { sig: o.sig, decos } : null
  } catch {
    return null
  }
}
