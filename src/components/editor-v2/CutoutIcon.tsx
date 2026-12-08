// ไอคอนไดคัท (ออกแบบเอง 8 ธ.ค. 2026): แผงกล่องพื้นเขียวขอบเข้ม + หัวใจกลางแผง —
// "พิมพ์" = หัวใจหมึกทึบบนแผง, "เจาะทะลุ" = หัวใจเป็นรูโปร่ง (ลายเส้นทแยงแบบเดียวกับรูบน blueprint) ขอบเส้นตัดประ
// ขนาดเท่าช่องอื่นในแผงสไตล์ (44×30)
const INK = '#154049'
const FILL = '#02c39a'
const HEART = 'M22 21 C14 15.5 15 9 19 9 C20.6 9 21.5 10 22 11 C22.5 10 23.4 9 25 9 C29 9 30 15.5 22 21 Z'

export function CutoutIcon({ cut }: { cut: boolean }) {
  const pid = cut ? 'cut-icon-hatch' : undefined
  return (
    <svg viewBox="0 0 44 30" aria-hidden="true">
      {cut && (
        <defs>
          <pattern id={pid} width={2.6} height={2.6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={2.6} height={2.6} fill="#fff" />
            <line x1={0} y1={0} x2={0} y2={2.6} stroke="#9fb3b8" strokeWidth={1} />
          </pattern>
        </defs>
      )}
      <rect x={8} y={3} width={28} height={24} rx={3} fill={FILL} stroke={INK} strokeWidth={1.3} />
      {cut
        ? <path d={HEART} fill={`url(#${pid})`} stroke={INK} strokeWidth={1.1} strokeDasharray="1.8 1.2" strokeLinejoin="round" />
        : <path d={HEART} fill={INK} />}
    </svg>
  )
}
