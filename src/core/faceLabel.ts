// ชื่อด้านของแต่ละแผง (สำหรับป้ายกำกับจาง ๆ) — คืน null เมื่อไม่รู้จัก/ไม่ควรกำกับ (ลิ้นกันฝุ่น/ลิ้นเสียบ/หูมุม/ชั้นทบ ซ่อนตอนประกอบ)
// แผ่นที่แผงเดียวมีหลายด้าน (ฟิล์มถุง/ฉลากพันรอบ) ส่ง `Dieline.faces` มาเอง ไม่ผ่านฟังก์ชันนี้
export function faceLabel(id: string): { th: string; en: string } | null {
  const FRONT = { th: 'หน้า', en: 'Front' }
  const BACK = { th: 'หลัง', en: 'Back' }
  const SIDE = { th: 'ด้านข้าง', en: 'Side' }
  const LID = { th: 'ฝา', en: 'Lid' }
  const BASE = { th: 'ฐาน', en: 'Base' }
  const GLUE = { th: 'ลิ้นกาว', en: 'Glue tab' }
  // กล่องสองชิ้น: b- ถาดฐาน / l- ถาดฝา (ฝาครอบ), d- ลิ้นชัก / s- ปลอก (กล่องลิ้นชัก)
  const piece = /^([bdls])-(.+)$/.exec(id)
  if (piece) {
    const [, k, rest] = piece
    if (k === 's') return rest === 'glue' ? GLUE : faceLabel(rest)
    if (rest === 'base') return k === 'l' ? LID : k === 'd' ? { th: 'ฐานลิ้นชัก', en: 'Drawer base' } : BASE
    if (['front', 'back', 'left', 'right'].includes(rest))
      return k === 'l' ? { th: 'ขอบฝา', en: 'Lid rim' } : k === 'd' ? { th: 'ผนังลิ้นชัก', en: 'Drawer wall' } : faceLabel(rest)
    return null
  }
  if (id === 'front' || id === 'card') return FRONT
  if (id === 'back' || id === 'card-back') return BACK
  if (['side-left', 'side-right', 'left', 'right', 'side-a', 'side-b'].includes(id)) return SIDE
  if (id === 'lid' || id === 'top' || /^(lid|tuck|cap)-/.test(id)) return LID
  if (id.startsWith('fin-') || id.startsWith('handle')) return { th: 'หูหิ้ว', en: 'Handle' }
  if (id === 'base' || id === 'bottom' || id.startsWith('base-')) return id === 'base-tab' ? null : BASE
  if (id === 'glue' || id.startsWith('glue-')) return GLUE
  if (id.startsWith('flap')) return { th: 'ลิ้น', en: 'Flap' }
  if (id.startsWith('gable')) return { th: 'หน้าจั่ว', en: 'Gable' }
  if (id === 'hanger') return { th: 'แผงแขวน', en: 'Hanger' }
  if (id === 'label' || id === 'sticker' || id === 'banner' || id === 'poster') return FRONT
  return null
}
