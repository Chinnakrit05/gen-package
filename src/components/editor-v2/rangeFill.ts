import type { CSSProperties } from 'react'

// ตัวแปร --fill (%) ของแถบเลื่อน V2: รางส่วนที่ผ่านแล้วเป็นสีเขียว (#02C39A) ส่วนที่เหลือเทา — CSS ชุดเดียวใน editor-v2.css
export function rangeFill(value: number, min: number, max: number): CSSProperties {
  const pct = max > min ? ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100 : 0
  return { '--fill': `${pct}%` } as CSSProperties
}
