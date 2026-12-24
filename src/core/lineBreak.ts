// เครื่องหมายที่ห้ามขึ้นต้นบรรทัด (T19 รายงาน ai-pilot รอบ 3): ไม้ยมก ไปยาลน้อย จุลภาค วงเล็บปิด ฯลฯ
// Intl.Segmenter แยกเครื่องหมายเป็นคำของตัวเอง ตัวตัดบรรทัดจึงดันไปต้นบรรทัดใหม่ได้ → ผนวกเข้ากับคำก่อนหน้า
const NO_LINE_START = /^[ๆฯ,.;:!?%)\]}’”»…]+$/u

/** รวมเครื่องหมายที่ห้ามขึ้นต้นบรรทัดเข้ากับคำก่อนหน้า ("ต่าง ๆ" รวมทั้งช่องว่างหน้าไม้ยมก) — ข้อความรวมเท่าเดิม */
export function keepWithPrevious(tokens: string[]): string[] {
  const out: string[] = []
  for (const tok of tokens) {
    const last = out[out.length - 1]
    if (last === undefined || !NO_LINE_START.test(tok)) out.push(tok)
    else if (last.trim()) out[out.length - 1] = last + tok
    else if (out.length > 1 && /^[ๆฯ]/.test(tok)) {
      out.pop()
      out[out.length - 1] += last + tok
    } else out.push(tok)
  }
  return out
}
