import { Ban } from 'lucide-react'
import { useT } from '../../i18n'

// สไตล์เส้นขอบในแผงสีเส้นขอบ V2 (ดีไซน์ผู้ใช้ 8 ธ.ค. 2026): ไม่มี · ทึบ · ประยาว · ประสั้น · จุด
export type StrokeStyleId = 'none' | 'solid' | 'dash' | 'short' | 'dot'

// ไอคอนเส้นตัวอย่าง (viewBox 24) — ช่วงประคำนวณให้จบพอดีปลายทั้งสองข้าง
const LINE: Record<Exclude<StrokeStyleId, 'none'>, { dash?: string; cap: 'round' | 'butt'; x1: number; x2: number }> = {
  solid: { cap: 'round', x1: 3, x2: 21 },
  // ไอคอนขีดยาวขึ้น/ห่างน้อยลงให้อ่านง่ายที่ 24 px (ผู้ใช้แจ้งถี่เกิน 11 ธ.ค. 2026) — ไม่ใช่สัดส่วนจริงของ dashNums
  // ถี่น้อยลงอีก (ผู้ใช้แจ้งสับสน 11 ธ.ค. 2026): ประยาว 2 ขีดยาว · ประสั้น 3 ขีดสั้น — ต่างจากเส้นจุดชัด
  dash: { dash: '8 4', cap: 'butt', x1: 2, x2: 22 }, // 2 ขีด
  short: { dash: '4.8 2.8', cap: 'butt', x1: 2, x2: 22 }, // 3 ขีด
  dot: { dash: '0 3.6', cap: 'round', x1: 3, x2: 21 },
}

export function StrokeStyleRow({ value, allowNone = true, disabled, onChange }: {
  value: StrokeStyleId
  allowNone?: boolean
  disabled?: boolean
  onChange(style: StrokeStyleId): void
}) {
  const t = useT()
  const label: Record<StrokeStyleId, string> = {
    none: t('ไม่มีเส้นขอบ', 'No stroke'),
    solid: t('เส้นทึบ', 'Solid'),
    dash: t('เส้นประยาว', 'Long dash'),
    short: t('เส้นประสั้น', 'Short dash'),
    dot: t('เส้นจุด', 'Dotted'),
  }
  const ids: StrokeStyleId[] = allowNone ? ['none', 'solid', 'dash', 'short', 'dot'] : ['solid', 'dash', 'short', 'dot']
  return <div className="v2-cp-stroke-style">
    <strong>{t('สไตล์', 'Style')}</strong>
    <div className="v2-cp-stroke-opts" role="radiogroup" aria-label={t('สไตล์เส้นขอบ', 'Stroke style')}>
      {ids.map((id) => <button key={id} type="button" role="radio" aria-checked={value === id} aria-label={label[id]} title={label[id]}
        disabled={disabled} onClick={() => onChange(id)}>
        {id === 'none' ? <Ban size={18} aria-hidden="true" />
          : <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <line x1={LINE[id].x1} y1="12" x2={LINE[id].x2} y2="12" stroke="currentColor" strokeWidth="2"
              strokeLinecap={LINE[id].cap} strokeDasharray={LINE[id].dash} />
          </svg>}
      </button>)}
    </div>
  </div>
}
