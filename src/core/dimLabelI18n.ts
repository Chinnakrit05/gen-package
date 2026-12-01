import type { Dieline } from './types'

// คำในป้ายบอกขนาด/ป้ายกำกับบนแผ่นคลี่ที่ generator สร้างเป็นภาษาไทย → อังกฤษ (pure)
// ป้ายประกอบจากคำชุดจำกัด + ตัวเลข จึงแทนทีละคำ (ยาวก่อน — ภาษาไทยไม่มีเว้นวรรคคั่นคำ)
// เพิ่มป้ายใหม่ใน generator ต้องเพิ่มคำที่นี่ด้วย (`dimLabelI18n.test` ตรวจว่าไม่เหลืออักษรไทย)
const TERMS: [string, string][] = [
  ['ที่รัดปาก (tin-tie)', 'Tin-tie'],
  ['ขอบฟันปลา (รอยฉีก)', 'Zigzag tear edge'],
  ['(จากขอบบน)', '(from top)'],
  ['หน้า (front)', 'Front'],
  ['หลัง (back)', 'Back'],
  ['พื้นที่บรรจุ', 'Fill area'],
  ['ซีลข้าง', 'Side seal'],
  ['ซีลบน', 'Top seal'],
  ['ซีลล่าง', 'Bottom seal'],
  ['ครีบซีล', 'Fin seal'],
  ['สูงฉลาก', 'Label height'],
  ['ยาวฉลาก', 'Label length'],
  ['จีบข้าง', 'Side gusset'],
  ['จุกมุม', 'Corner spout'],
  ['รูแขวน', 'Hang hole'],
  ['ซิปล็อก', 'Zipper'],
  ['รอยฉีก', 'Tear notch'],
  ['รอบวง', 'Circumference'],
  ['ยาวท่อ', 'Tube length'],
  ['พิมพ์ได้', 'Printable'],
  ['ห้ามพิมพ์', 'No print'],
  ['รอยต่อ', 'Seam'],
  ['กลางหน้า', 'Front centre'],
  ['กลางหลัง', 'Back centre'],
  ['สันพับ', 'Fold'],
  ['กว้างซอง', 'Sachet width'],
  ['กว้างหน้า', 'Front width'],
  ['กว้างถุง', 'Pouch width'],
  ['ลิ้นชัก', 'Drawer'],
  ['ปลอกสวม', 'Sleeve'],
  ['หูหิ้ว', 'Handle'],
  ['(ลึก', '(depth'],
  ['วาล์ว', 'Valve'],
  ['กว้าง', 'Width'],
  ['ผนัง', 'Wall'],
  ['ซีล', 'Seal'],
  ['สูง', 'Height'],
  ['ก้น', 'Base'],
  ['จุก', 'Spout'],
  ['ซิป', 'Zip'],
  ['กาว', 'Glue'],
  ['ฐาน', 'Base'],
  ['ฝา', 'Lid'],
]

export function dimLabelEn(label: string): string {
  let out = label
  for (const [th, en] of TERMS) if (out.includes(th)) out = out.split(th).join(en)
  return out
}

// สำเนาแผ่นคลี่ที่ป้ายบอกขนาด/ป้ายกำกับเป็นภาษาอังกฤษ — แผง/เส้นตัดเป็นชุดเดิม (ไม่ copy)
export function localizeDieline(d: Dieline, lang: 'th' | 'en'): Dieline {
  if (lang !== 'en') return d
  return {
    ...d,
    dims: d.dims.map((m) => ({ ...m, label: dimLabelEn(m.label) })),
    captions: d.captions?.map((c) => ({ ...c, text: dimLabelEn(c.text) })),
  }
}
