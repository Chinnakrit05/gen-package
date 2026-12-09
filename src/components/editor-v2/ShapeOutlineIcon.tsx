// ไอคอนขอบนอกแบบสติกเกอร์ (ออกแบบเอง 9 ธ.ค. 2026): ดาวพื้นเขียวชุดสีเดียวกับไอคอนขอบตรา/เงา
// ไม่มี = ดาวเปล่า · ขอบเดียว = วงขาวมนรอบดาว + เส้นบางบอกขอบไดคัท · สองชั้น = ขาวใน + เข้มนอก — ขนาดช่อง 44×30
const INK = '#154049'
const FILL = '#02c39a'
const STAR = (() => {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 ? 4.4 : 10
    pts.push(`${(22 + r * Math.cos(a)).toFixed(2)},${(15.6 + r * Math.sin(a)).toFixed(2)}`)
  }
  return pts.join(' ')
})()

export function ShapeOutlineIcon({ kind }: { kind: 'single' | 'double' | null }) {
  const ring = (w: number, color: string) => <polygon points={STAR} fill={color} stroke={color} strokeWidth={w} strokeLinejoin="round" />
  return (
    <svg viewBox="0 0 44 30" aria-hidden="true">
      {kind === 'double' && ring(9.4, INK)}
      {kind === 'single' && ring(6.6, '#9fb7bb')}
      {kind && ring(5.2, '#ffffff')}
      <polygon points={STAR} fill={FILL} stroke={INK} strokeWidth={kind ? 0 : 1.2} strokeLinejoin="round" />
    </svg>
  )
}
