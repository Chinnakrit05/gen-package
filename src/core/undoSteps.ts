// แบ่งก้าว undo (pure): การลาก/แถบเลื่อน/กดลูกศรถี่ ๆ รวมเป็นก้าวเดียวตามจังหวะหยุด แต่คำสั่งที่เปลี่ยน "ชุดชิ้นงาน"
// (เพิ่ม ทำสำเนา ลบ จัดกลุ่ม จัดลำดับ) เป็นก้าวของตัวเองเสมอ แม้ทำต่อกันทันที — T1 รายงาน Chips ai-pilot (25 ธ.ค. 2026)
interface Item {
  id: string
  groupId?: string
}

export function itemsChanged(a: readonly Item[], b: readonly Item[]): boolean {
  if (a === b) return false
  return a.length !== b.length || a.some((d, i) => d.id !== b[i].id || d.groupId !== b[i].groupId)
}
