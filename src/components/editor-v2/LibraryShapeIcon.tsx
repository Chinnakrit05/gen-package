import { shapeVertices } from '../../core/artwork'
import { BUBBLE_ASPECT, bubbleAnchors, cloudShape, geoShape, heartAnchors, isCloudKind, isGeoKind, isRibbonKind, LIBRARY_POLYGONS, ribbonShape, type BubbleKind, type CloudKind, type GeoKind, type RibbonKind, type UnitAnchor } from '../../core/editorElements'

// ไอคอนในคลังองค์ประกอบ V2 (ผู้ใช้แจ้ง 9 ธ.ค. 2026 — เดิมภาพ Figma คนละขนาด ขอบบน/ล่างและระยะห่างไม่ตรงกัน):
// ทุกชิ้นวาดในช่อง 50 โดยรูปจริงเต็มกรอบเดียวกัน 3..47 (44) — ขอบบน/ล่าง/ซ้าย/ขวาของทุกรูปในแถวจึงตรงกัน;
// ใช้จุดชุดเดียวกับชิ้นที่ได้จริง (shapeVertices / editorElements) หน้าตาไอคอนจึงตรงกับสิ่งที่ใส่ลงแบบ
export type LibraryIconKind = 'rect' | 'triangle' | 'ellipse' | 'line' | 'star' | 'polygon' | 'heart' | 'cross' | 'arrow' | 'table' | 'ribbon' | BubbleKind | RibbonKind | CloudKind | GeoKind

const LO = 3
const S = 44
const f = (n: number) => Math.round(n * 100) / 100
// จุดในกรอบหน่วย → พิกัดไอคอน (box = กรอบย่อยในหน่วย 0..1 ของช่อง 44)
const pts = (ps: [number, number][], box = { x: 0, y: 0, w: 1, h: 1 }) =>
  ps.map(([x, y]) => `${f(LO + (box.x + x * box.w) * S)},${f(LO + (box.y + y * box.h) * S)}`).join(' ')

// จุดยอดของรูปหลายเหลี่ยม/ดาว ยืดให้กรอบจริงเต็มช่อง (shapeVertices วางจุดบนวงรี — ดาวปลายล่างไม่ถึงขอบ)
function fitted(shape: 'star' | 'polygon' | 'triangle', sides?: number, flat?: boolean): [number, number][] {
  const v = shapeVertices(shape, 1, 1, sides, flat)
  const xs = v.map((p) => p.x)
  const ys = v.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  return v.map((p) => [(p.x - x0) / (x1 - x0), (p.y - y0) / (y1 - y0)])
}

function heartD() {
  const a = heartAnchors()
  // ยอดพูของเส้นโค้งหัวใจต่ำกว่าขอบบนกรอบหน่วยเล็กน้อย → ยืดแนวตั้งให้ยอดพูแตะขอบบนเหมือนรูปอื่น
  const y0 = Math.min(...a.map((p) => p.y))
  const P = (x: number, y: number) => `${f(LO + x * S)} ${f(LO + ((y - y0) / (1 - y0)) * S)}`
  let d = `M ${P(a[0].x, a[0].y)}`
  for (let i = 0; i < a.length; i++) {
    const p = a[i]
    const q = a[(i + 1) % a.length]
    d += ` C ${P(p.ox, p.oy)} ${P(q.ix, q.iy)} ${P(q.x, q.y)}`
  }
  return `${d} Z`
}

// path ปิดจากจุดกรอบหน่วย (แขนเบซิเยร์ตามจุด; ไม่มีแขน = เส้นตรง) วางในกรอบย่อย box
function unitPathD(as: UnitAnchor[], box: { x: number; y: number; w: number; h: number }) {
  const P = (x: number, y: number) => `${f(LO + (box.x + x * box.w) * S)} ${f(LO + (box.y + y * box.h) * S)}`
  let d = `M ${P(as[0].x, as[0].y)}`
  for (let i = 0; i < as.length; i++) {
    const p = as[i]
    const q = as[(i + 1) % as.length]
    d += ` C ${P(p.ox ?? p.x, p.oy ?? p.y)} ${P(q.ix ?? q.x, q.iy ?? q.y)} ${P(q.x, q.y)}`
  }
  return `${d} Z`
}

export function LibraryShapeIcon({ kind, sides, flat, grid }: { kind: LibraryIconKind; sides?: number; flat?: boolean; grid?: { cols: number; rows: number } }) {
  let body
  // ตารางแบบปกติ: กรอบมน + แถวหัวตารางพื้นจาง + เส้นแบ่งตามจำนวนคอลัมน์/แถวของแบบ (ต่างจากไอคอนตารางโภชนาการ)
  if (grid) {
    const x0 = LO + 1, y0 = LO + 5, W = S - 2, H = S - 10
    const rh = H / grid.rows, cw = W / grid.cols
    const lines = [...Array(grid.cols - 1)].map((_, i) => `M${f(x0 + cw * (i + 1))} ${y0}V${y0 + H}`).join('')
      + [...Array(grid.rows - 1)].map((_, i) => `M${x0} ${f(y0 + rh * (i + 1))}H${x0 + W}`).join('')
    return <svg className="v2-lib-icon" width="50" height="50" viewBox="0 0 50 50" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={`M${x0 + 4} ${y0}H${x0 + W - 4}A4 4 0 0 1 ${x0 + W} ${y0 + 4}V${f(y0 + rh)}H${x0}V${y0 + 4}A4 4 0 0 1 ${x0 + 4} ${y0}Z`} fill="currentColor" fillOpacity={0.25} stroke="none" />
      <rect x={x0} y={y0} width={W} height={H} rx={4} />
      <path d={lines} />
    </svg>
  }
  // ริบบิ้น/ป้ายธง: ด้านยาวเต็มช่อง กึ่งกลางอีกแกน
  if (isRibbonKind(kind) || isCloudKind(kind) || isGeoKind(kind)) {
    const { anchors, aspect } = isCloudKind(kind) ? cloudShape(kind) : isGeoKind(kind) ? geoShape(kind) : ribbonShape(kind)
    const w = aspect >= 1 ? 1 : aspect
    const h = aspect >= 1 ? 1 / aspect : 1
    return <svg className="v2-lib-icon" width="50" height="50" viewBox="0 0 50 50" fill="currentColor" aria-hidden="true"><path d={unitPathD(anchors, { x: (1 - w) / 2, y: (1 - h) / 2, w, h })} /></svg>
  }
  switch (kind) {
    case 'rect': body = <rect x={LO} y={LO} width={S} height={S} />; break
    case 'ellipse': body = <circle cx={25} cy={25} r={S / 2} />; break
    case 'line': body = <line x1={LO + 1} y1={25} x2={LO + S - 1} y2={25} stroke="currentColor" strokeWidth={2} strokeLinecap="round" />; break
    // สามเหลี่ยมมุมมนเล็กน้อยแบบไอคอนเดิม: ร่นเข้า 1.5 แล้วเส้นขอบ 3 ปลายมน → ขอบนอกยังพอดีกรอบ
    case 'triangle': body = <polygon points={pts(fitted('triangle'), { x: 1.5 / S, y: 1.5 / S, w: 1 - 3 / S, h: 1 - 3 / S })} stroke="currentColor" strokeWidth={3} strokeLinejoin="round" />; break
    case 'star': body = <polygon points={pts(fitted('star', 5))} />; break
    case 'polygon': body = <polygon points={pts(fitted('polygon', sides ?? 6, flat))} />; break
    case 'heart': body = <path d={heartD()} />; break
    // กล่องคำพูดสัดส่วน BUBBLE_ASPECT:1 กว้างเต็มช่อง กึ่งกลางแนวตั้ง (จุดชุดเดียวกับชิ้นที่ได้)
    case 'bubble-square': case 'bubble-oval': case 'bubble-cloud': case 'bubble-round': case 'bubble-soft': {
      const h = 1 / BUBBLE_ASPECT
      body = <path d={unitPathD(bubbleAnchors(kind), { x: 0, y: (1 - h) / 2, w: 1, h })} />
      break
    }
    case 'cross': case 'arrow': body = <polygon points={pts(LIBRARY_POLYGONS[kind])} />; break
    // ริบบิ้นจริงสัดส่วน 2.5:1 → กว้างเต็มช่อง สูงตามสัดส่วน กึ่งกลางแนวตั้ง
    case 'ribbon': body = <polygon points={pts(LIBRARY_POLYGONS.ribbon, { x: 0, y: 0.3, w: 1, h: 0.4 })} />; break
    // ตารางโภชนาการ = ฉลากข้อมูลโภชนาการ (ผู้ใช้ขอ 18 ธ.ค. 2026): กรอบมน + หัวเรื่องเส้นหนา + เส้นคั่นหนาใต้หัว
    // + แถว "ชื่อสารอาหาร ··· ปริมาณ" สามแถว คั่นด้วยเส้นบาง — อ่านออกว่าเป็นตารางบอกข้อมูล ไม่ใช่ตารางเปล่า
    case 'table': body = <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <rect x={LO + 1} y={LO + 1} width={S - 2} height={S - 2} rx={5} strokeWidth={2} />
      <path d="M10 11.5H31" strokeWidth={3.5} />
      <path d={`M${LO + 1} 18H${LO + S - 1}`} strokeWidth={3} strokeLinecap="butt" />
      <path d="M10 24.5H25M33 24.5H40M10 32H22M33 32H40M10 39.5H27M33 39.5H40" strokeWidth={2.2} />
      <path d="M8 28.25H42M8 35.75H42" strokeWidth={1} opacity={0.45} />
    </g>; break
  }
  return <svg className="v2-lib-icon" width="50" height="50" viewBox="0 0 50 50" fill="currentColor" aria-hidden="true">{body}</svg>
}
