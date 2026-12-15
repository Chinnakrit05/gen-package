import { refitTable } from './tableOps'
import { faceBounds, makePathEl, makeShapeEl, measureText, newId, type Deco, type RawAnchor, type ShapeEl, type TextEl } from './artwork'
import type { Dieline } from './types'

// Native paths keep these library shapes editable and supported by every existing export.
export function makeLibraryShape(dieline: Dieline, kind: 'heart' | 'cross' | 'arrow' | 'ribbon' | BubbleKind | RibbonKind | CloudKind | GeoKind) {
  // กรอบจัตุรัสจาก makeShapeEl (หัวใจ/กากบาท/ลูกศรสมส่วน 1:1); ริบบิ้นเป็นแถบกว้าง 2.5:1 กึ่งกลางเดิม
  const sq = makeShapeEl(dieline, 'rect')
  const box = kind === 'ribbon'
    ? { x: sq.x + sq.w / 2 - sq.w * 0.75, y: sq.y + sq.h / 2 - sq.w * 0.3, w: sq.w * 1.5, h: sq.w * 0.6 }
    : sq
  if (isBubble(kind) || isRibbonKind(kind) || isCloudKind(kind) || isGeoKind(kind)) {
    // กล่องคำพูด/ริบบิ้นตามสัดส่วนของแบบ: ด้านยาวเท่ากรอบจัตุรัส กึ่งกลางเดิม — วงโค้งในแบบเป็นวงกลมจริง
    const { anchors, aspect } = isBubble(kind) ? { anchors: bubbleAnchors(kind), aspect: BUBBLE_ASPECT } : isCloudKind(kind) ? cloudShape(kind) : isGeoKind(kind) ? geoShape(kind) : ribbonShape(kind)
    const bw = aspect >= 1 ? sq.w : sq.w * aspect
    const bh = aspect >= 1 ? sq.w / aspect : sq.w
    const bx = sq.x + sq.w / 2 - bw / 2
    const by = sq.y + sq.h / 2 - bh / 2
    const P = (u: number, v: number) => ({ x: bx + u * bw, y: by + v * bh })
    const path = makePathEl(anchors.map((a) => {
      const p = P(a.x, a.y)
      const i = a.ix != null && a.iy != null ? P(a.ix, a.iy) : null
      const q = a.ox != null && a.oy != null ? P(a.ox, a.oy) : null
      return { ...p, ...(i ? { ix: i.x, iy: i.y } : {}), ...(q ? { ox: q.x, oy: q.y } : {}) }
    }), true)
    return path ? { ...path, fill: '#00a896', stroke: 'none', strokeW: 0 } : null
  }
  if (kind === 'heart') {
    // ร่องบน/ปลายล่างเป็นมุมแหลม (อนุพันธ์ = 0) — ไม่ใส่แขนความยาวศูนย์ ไม่งั้นมือจับแขนซ้อนทับจุด
    const arm = (a: { x: number; y: number }, hx: number, hy: number) =>
      Math.hypot(hx - a.x, hy - a.y) > 1e-6 ? { x: box.x + hx * box.w, y: box.y + hy * box.h } : null
    const path = makePathEl(heartAnchors().map((a) => {
      const i = arm(a, a.ix, a.iy)
      const o = arm(a, a.ox, a.oy)
      return {
        x: box.x + a.x * box.w, y: box.y + a.y * box.h,
        ...(i ? { ix: i.x, iy: i.y } : {}),
        ...(o ? { ox: o.x, oy: o.y } : {}),
      }
    }), true)
    return path ? { ...path, fill: '#00a896', stroke: 'none', strokeW: 0 } : null
  }
  const points = LIBRARY_POLYGONS[kind]
  const path = makePathEl(points.map(([x, y]) => ({ x: box.x + x * box.w, y: box.y + y * box.h })) as RawAnchor[], true)
  return path ? { ...path, fill: '#00a896', stroke: 'none', strokeW: 0 } : null
}

// จุดของรูปทรงในกรอบหน่วย [0,1]² — ใช้ทั้งตอนสร้างชิ้นและไอคอนในคลังองค์ประกอบ (หน้าตาตรงกับชิ้นที่ได้)
export const LIBRARY_POLYGONS: Record<'cross' | 'arrow' | 'ribbon', [number, number][]> = {
  cross: [[.35, 0], [.65, 0], [.65, .35], [1, .35], [1, .65], [.65, .65], [.65, 1], [.35, 1], [.35, .65], [0, .65], [0, .35], [.35, .35]],
  arrow: [[.5, 0], [1, .5], [.68, .5], [.68, 1], [.32, 1], [.32, .5], [0, .5]],
  ribbon: [[0, .25], [.2, .25], [.2, .15], [.8, .15], [.8, .25], [1, .25], [.9, .5], [1, .75],
    [.8, .75], [.8, .85], [.2, .85], [.2, .75], [0, .75], [.1, .5]],
}

// หัวใจ = เส้นโค้งเบซิเยร์ 10 จุดบนเส้นโค้งหัวใจพาราเมตริก (x = 16 sin³a, y = 13cos a − 5cos 2a − 2cos 3a − cos 4a)
// แขนจับ = อนุพันธ์ × ช่วงพารามิเตอร์/3 (Hermite → เบซิเยร์) — คลาดจากเส้นจริง ≤ 0.7% ของขนาด
// เดิมเป็นเส้นตรง 64 ช่วง ขยายใหญ่แล้วเห็นเป็นเหลี่ยม (ผู้ใช้แจ้ง 7 ธ.ค. 2026); จุดที่ 52° = ยอดพู (บนสุด) ให้กรอบชิ้นพอดีเส้นโค้ง
const HEART_PARAMS = [0, 25, 52, 90, 135, 180, 225, 270, 308, 335]
export function heartAnchors() {
  const X = (a: number) => (16 * Math.sin(a) ** 3 + 16) / 32
  const Y = (a: number) => (13 - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))) / 30
  const dX = (a: number) => (48 * Math.sin(a) ** 2 * Math.cos(a)) / 32
  const dY = (a: number) => (13 * Math.sin(a) - 10 * Math.sin(2 * a) - 6 * Math.sin(3 * a) - 4 * Math.sin(4 * a)) / 30
  const as = HEART_PARAMS.map((d) => (d * Math.PI) / 180)
  const n = as.length
  const gap = (from: number, to: number) => (((to - from) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
  return as.map((a, i) => {
    const hin = gap(as[(i - 1 + n) % n], a) / 3
    const hout = gap(a, as[(i + 1) % n]) / 3
    return {
      x: X(a), y: Y(a),
      ix: X(a) - dX(a) * hin, iy: Y(a) - dY(a) * hin,
      ox: X(a) + dX(a) * hout, oy: Y(a) + dY(a) * hout,
    }
  })
}

// ---- กล่องคำพูด (ผู้ใช้ขอ 9 ธ.ค. 2026): เหลี่ยม / วงรี / ความคิด (เมฆ) / มุมมน / มนมาก — หางชี้ลงซ้าย ----
// สร้างในพิกัดจริงกว้าง BUBBLE_ASPECT สูง 1 (วงโค้งเป็นวงกลม) แล้วหารแต่ละแกนเป็นกรอบหน่วย [0,1]²
// จุดสุดขอบของเส้นโค้งอยู่ที่จุด anchor (มุมโค้งเริ่ม/จบที่ขอบ, เมฆใช้ยอดลอนเป็น anchor) → กรอบชิ้นพอดีรูป
export type BubbleKind = 'bubble-square' | 'bubble-oval' | 'bubble-cloud' | 'bubble-round' | 'bubble-soft'
export const BUBBLE_KINDS: BubbleKind[] = ['bubble-square', 'bubble-oval', 'bubble-cloud', 'bubble-round', 'bubble-soft']
export const isBubble = (k: string): k is BubbleKind => (BUBBLE_KINDS as string[]).includes(k)
export const BUBBLE_ASPECT = 1.25
export interface UnitAnchor { x: number; y: number; ix?: number; iy?: number; ox?: number; oy?: number }

const KAPPA = 0.5523
const BODY_H = 0.8 // ตัวกล่อง 0..0.8 หาง 0.8..1

// สี่เหลี่ยมมุมโค้งรัศมี r + หางที่ขอบล่าง (ฐาน t0..t0+tw ปลาย tipX ที่ y = 1) เดินตามเข็มนาฬิกา
function roundedBubble(r: number, t0: number, tw: number, tipX: number): UnitAnchor[] {
  const W = BUBBLE_ASPECT
  const B = BODY_H
  const k = r * KAPPA
  const out: UnitAnchor[] = []
  const corner = (ax: number, ay: number, ox: number, oy: number, bx: number, by: number, ix: number, iy: number) => {
    out.push({ x: ax, y: ay, ox, oy }, { x: bx, y: by, ix, iy })
  }
  if (r > 0) {
    corner(W - r, 0, W - r + k, 0, W, r, W, r - k) // ขวาบน
    corner(W, B - r, W, B - r + k, W - r, B, W - r + k, B) // ขวาล่าง
  } else out.push({ x: W, y: 0 }, { x: W, y: B })
  out.push({ x: t0 + tw, y: B }, { x: tipX, y: 1 }, { x: t0, y: B }) // หาง
  if (r > 0) {
    corner(r, B, r - k, B, 0, B - r, 0, B - r + k) // ซ้ายล่าง
    corner(0, r, 0, r - k, r, 0, r - k, 0) // ซ้ายบน
  } else out.push({ x: 0, y: B }, { x: 0, y: 0 })
  // จุดซ้ำ (มุมโค้งชนกันพอดี เช่น ด้านตรงยาว 0) — รวมเป็นจุดเดียวคงแขนทั้งสองข้าง
  const merged: UnitAnchor[] = []
  for (const a of out) {
    const prev = merged[merged.length - 1]
    if (prev && Math.abs(prev.x - a.x) < 1e-9 && Math.abs(prev.y - a.y) < 1e-9) merged[merged.length - 1] = { ...prev, ...a, x: prev.x, y: prev.y }
    else merged.push(a)
  }
  const first = merged[0]
  const last = merged[merged.length - 1]
  if (merged.length > 1 && Math.abs(first.x - last.x) < 1e-9 && Math.abs(first.y - last.y) < 1e-9) {
    merged[0] = { ...first, ix: last.ix, iy: last.iy }
    merged.pop()
  }
  return merged
}

// เมฆ: ลอน n ลูกรอบวงรี — จุดต่อระหว่างลอนเป็นมุมหัก ยอดลอนเป็นจุดเรียบ (แขนขนานคอร์ด); ลอนช่วงล่างซ้ายแทนด้วยหางแหลม
function cloudBubble(n = 12, withTail = true): UnitAnchor[] {
  const cx = BUBBLE_ASPECT / 2
  const cy = 0.4
  const a = BUBBLE_ASPECT * 0.43
  const b = 0.31
  // จุดต่อลอนแบ่งตาม "ความยาวเส้นรอบวงรี" เท่ากัน (เดิมแบ่งตามมุม — ลอนด้านข้างยาวกว่าบน/ล่าง) และเริ่มครึ่งช่วงจากยอดบน
  // ให้ลอนหนึ่งอยู่กึ่งกลางด้านบนพอดี → สมมาตรซ้าย-ขวา (n คู่ — ผู้ใช้แจ้งรูปร่างไม่สมมาตร 15 ธ.ค. 2026)
  const SAMPLES = 720
  const cum: number[] = [0]
  for (let k = 1; k <= SAMPLES; k++) {
    const t0 = -Math.PI / 2 + ((k - 1) * 2 * Math.PI) / SAMPLES, t1 = -Math.PI / 2 + (k * 2 * Math.PI) / SAMPLES
    cum.push(cum[k - 1] + Math.hypot(a * (Math.cos(t1) - Math.cos(t0)), b * (Math.sin(t1) - Math.sin(t0))))
  }
  const total = cum[SAMPLES]
  const angleAt = (len: number) => {
    const L = ((len % total) + total) % total
    let lo = 0, hi = SAMPLES
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= L) lo = mid; else hi = mid }
    const f = (L - cum[lo]) / (cum[hi] - cum[lo] || 1)
    return -Math.PI / 2 + ((lo + f) * 2 * Math.PI) / SAMPLES
  }
  const thAt = Array.from({ length: n }, (_, i) => angleAt(((i + 0.5) * total) / n))
  const th = (i: number) => { const k = ((i % n) + n) % n; return thAt[k] + Math.floor(i / n) * 2 * Math.PI }
  const J = (i: number) => ({ x: cx + a * Math.cos(th(i)), y: cy + b * Math.sin(th(i)) })
  const nrm = (i: number) => { const t = th(i), dx = Math.cos(t) / a, dy = Math.sin(t) / b, l = Math.hypot(dx, dy); return { x: dx / l, y: dy / l } }
  // ลอนที่กึ่งกลางใกล้มุม 125° (ล่างซ้าย ในพิกัด y ลง) กลายเป็นหางแหลม
  const want = (125 * Math.PI) / 180
  const gap = (t: number) => Math.abs(Math.atan2(Math.sin(t - want), Math.cos(t - want)))
  let tail = withTail ? 0 : -1
  if (withTail) for (let i = 1; i < n; i++) if (gap((th(i) + th(i + 1)) / 2) < gap((th(tail) + th(tail + 1)) / 2)) tail = i
  const inJ: ({ x: number; y: number } | null)[] = Array(n).fill(null) // แขนเข้าของจุดต่อ (จากลอนก่อนหน้า)
  const out: { junction: number; after: UnitAnchor[] }[] = []
  for (let i = 0; i < n; i++) {
    const p = J(i), q = J(i + 1), np = nrm(i), nq = nrm(i + 1)
    const c = Math.hypot(q.x - p.x, q.y - p.y)
    if (i === tail) {
      const mid = (th(i) + th(i + 1)) / 2
      out.push({ junction: i, after: [{ x: cx + a * 1.32 * Math.cos(mid) - 0.05, y: cy + b * 1.32 * Math.sin(mid) + 0.1 }] })
      continue
    }
    const h = c * 0.34 // ความสูงลอน
    const tx = (q.x - p.x) / c, ty = (q.y - p.y) / c
    const apex = { x: (p.x + q.x) / 2 + ((np.x + nq.x) / 2) * h, y: (p.y + q.y) / 2 + ((np.y + nq.y) / 2) * h }
    inJ[(i + 1) % n] = { x: q.x + nq.x * h * 0.62, y: q.y + nq.y * h * 0.62 }
    out.push({ junction: i, after: [{ x: apex.x, y: apex.y, ix: apex.x - tx * c * 0.3, iy: apex.y - ty * c * 0.3, ox: apex.x + tx * c * 0.3, oy: apex.y + ty * c * 0.3 }] })
  }
  const res: UnitAnchor[] = []
  for (const { junction: i, after } of out) {
    const p = J(i), np = nrm(i)
    const c = Math.hypot(J(i + 1).x - p.x, J(i + 1).y - p.y)
    const ox = i === tail ? null : { x: p.x + np.x * c * 0.34 * 0.62, y: p.y + np.y * c * 0.34 * 0.62 }
    const ix = inJ[i]
    res.push({ x: p.x, y: p.y, ...(ix ? { ix: ix.x, iy: ix.y } : {}), ...(ox ? { ox: ox.x, oy: ox.y } : {}) }, ...after)
  }
  return res
}

/** จุดของกล่องคำพูดในกรอบหน่วย [0,1]² (ใช้ทั้งชิ้นที่ได้และไอคอนในคลัง) */
export function bubbleAnchors(kind: BubbleKind): UnitAnchor[] {
  const raw = kind === 'bubble-square' ? roundedBubble(0, 0.16, 0.24, 0.12)
    : kind === 'bubble-round' ? roundedBubble(0.12, 0.2, 0.22, 0.14)
    : kind === 'bubble-soft' ? roundedBubble(0.3, 0.3, 0.2, 0.22)
    : kind === 'bubble-oval' ? roundedBubble(BODY_H / 2, 0.36, 0.2, 0.28)
    : cloudBubble()
  const xs = raw.map((p) => p.x)
  const ys = raw.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const X = (v: number) => (v - x0) / (x1 - x0)
  const Y = (v: number) => (v - y0) / (y1 - y0)
  return raw.map((p) => ({
    x: X(p.x), y: Y(p.y),
    ...(p.ix != null && p.iy != null ? { ix: X(p.ix), iy: Y(p.iy) } : {}),
    ...(p.ox != null && p.oy != null ? { ox: X(p.ox), oy: Y(p.oy) } : {}),
  }))
}

// ---- ริบบิ้น/ป้ายธง (ผู้ใช้ขอ 9 ธ.ค. 2026): แถบปลายบาก · ธงปลายแหลม/ปลายหางนก มุมเหลี่ยมหรือมุมบนมน ----
export type RibbonKind = 'ribbon-banner' | 'ribbon-point' | 'ribbon-tail' | 'ribbon-point-round' | 'ribbon-tail-round' | 'ribbon-tail-wide'
export const RIBBON_KINDS: RibbonKind[] = ['ribbon-banner', 'ribbon-point', 'ribbon-tail', 'ribbon-point-round', 'ribbon-tail-round', 'ribbon-tail-wide']
export const isRibbonKind = (k: string): k is RibbonKind => (RIBBON_KINDS as string[]).includes(k)

// ธงตั้ง กว้าง W สูง 1: มุมบนมนรัศมี r (0 = เหลี่ยม), ปลายล่าง point = แหลมกลาง / tail = บากเป็นหางนก ลึก d
function flag(W: number, r: number, end: 'point' | 'tail', d: number): UnitAnchor[] {
  const k = r * KAPPA
  const out: UnitAnchor[] = r > 0
    ? [{ x: 0, y: r, ox: 0, oy: r - k }, { x: r, y: 0, ix: r - k, iy: 0 }, { x: W - r, y: 0, ox: W - r + k, oy: 0 }, { x: W, y: r, ix: W, iy: r - k }]
    : [{ x: 0, y: 0 }, { x: W, y: 0 }]
  if (end === 'point') out.push({ x: W, y: 1 - d }, { x: W / 2, y: 1 }, { x: 0, y: 1 - d })
  else out.push({ x: W, y: 1 }, { x: W / 2, y: 1 - d }, { x: 0, y: 1 })
  return out
}

/** จุดของริบบิ้นในกรอบหน่วย [0,1]² + สัดส่วนกว้าง:สูงของชิ้น (ใช้ทั้งชิ้นที่ได้และไอคอน) */
export function ribbonShape(kind: RibbonKind): { anchors: UnitAnchor[]; aspect: number } {
  let W = 1
  let raw: UnitAnchor[]
  switch (kind) {
    // แถบนอนปลายบากสองข้าง ช่วงกลางคอดเล็กน้อยเหมือนผ้าที่พับปลาย
    case 'ribbon-banner': W = 2.1; raw = [[0, 0], [0.5, 0.12], [W - 0.5, 0.12], [W, 0], [W - 0.24, 0.5], [W, 1], [W - 0.5, 0.88], [0.5, 0.88], [0, 1], [0.24, 0.5]].map(([x, y]) => ({ x, y })); break
    case 'ribbon-point': W = 0.78; raw = flag(W, 0, 'point', 0.26); break
    case 'ribbon-tail': W = 0.95; raw = flag(W, 0, 'tail', 0.24); break
    case 'ribbon-point-round': W = 0.62; raw = flag(W, 0.1, 'point', 0.26); break
    case 'ribbon-tail-round': W = 0.68; raw = flag(W, 0.1, 'tail', 0.24); break
    case 'ribbon-tail-wide': W = 0.92; raw = flag(W, 0.12, 'tail', 0.3); break
  }
  const X = (v: number) => v / W
  return {
    aspect: W,
    anchors: raw.map((p) => ({
      x: X(p.x), y: p.y,
      ...(p.ix != null && p.iy != null ? { ix: X(p.ix), iy: p.iy } : {}),
      ...(p.ox != null && p.oy != null ? { ox: X(p.ox), oy: p.oy } : {}),
    })),
  }
}

// ---- เมฆ (ผู้ใช้ขอ 9 ธ.ค. 2026): ฟูรอบตัว 1 แบบ + ก้นแบน 4 แบบ ----
// ก้นแบน = ส่วนบนของวงกลมเรียงซ้าย→ขวา (ยอดลอนเป็นวงโค้งวงกลมจริง) ต่อกันที่จุดตัดด้านบน + เส้นก้นตรง;
// แบ่งวงโค้งทุก 90° ตามแกน → จุดซ้าย/ขวา/บนสุดของแต่ละลอนเป็น anchor กรอบชิ้นจึงพอดีรูป
export type CloudKind = 'cloud-fluffy' | 'cloud-wide' | 'cloud-long' | 'cloud-puff' | 'cloud-round'
export const CLOUD_KINDS: CloudKind[] = ['cloud-fluffy', 'cloud-wide', 'cloud-long', 'cloud-puff', 'cloud-round']
export const isCloudKind = (k: string): k is CloudKind => (CLOUD_KINDS as string[]).includes(k)

type Circle = { x: number; r: number } // วงกลมเรียงบนเส้นก้น (x ศูนย์กลาง, r รัศมี)
function flatCloud(circles: Circle[]): UnitAnchor[] {
  const B = 1
  // วงปลายสองข้างแทบแตะเส้นก้น (จม 3%) → มุมก้นซ้าย/ขวามนต่อเนื่องแบบเมฆ ไม่เป็นมุมหัก; วงกลางจม 18%
  const cs = circles.map((c, i) => ({ x: c.x, y: B - c.r * (i === 0 || i === circles.length - 1 ? 0.97 : 0.82), r: c.r }))
  const ang = (c: { x: number; y: number }, p: { x: number; y: number }) => Math.atan2(p.y - c.y, p.x - c.x)
  // จุดตัดด้านบนของสองวง
  const meet = (a: typeof cs[0], b: typeof cs[0]) => {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
    const l = (a.r * a.r - b.r * b.r + d * d) / (2 * d)
    const h = Math.sqrt(Math.max(0, a.r * a.r - l * l))
    const mx = a.x + (dx * l) / d, my = a.y + (dy * l) / d
    const p1 = { x: mx + (dy * h) / d, y: my - (dx * h) / d }
    const p2 = { x: mx - (dy * h) / d, y: my + (dx * h) / d }
    return p1.y < p2.y ? p1 : p2
  }
  const first = cs[0], last = cs[cs.length - 1]
  const start = { x: first.x - Math.sqrt(first.r ** 2 - (B - first.y) ** 2), y: B }
  const end = { x: last.x + Math.sqrt(last.r ** 2 - (B - last.y) ** 2), y: B }
  const out: UnitAnchor[] = [{ x: start.x, y: start.y }]
  let from = start
  cs.forEach((c, i) => {
    const to = i < cs.length - 1 ? meet(c, cs[i + 1]) : end
    const a0 = ang(c, from)
    let a1 = ang(c, to)
    while (a1 <= a0) a1 += Math.PI * 2 // เดินตามเข็ม (y ลง = มุมเพิ่ม) ผ่านด้านบนของวง
    const cuts = [a0]
    for (let q = Math.ceil(a0 / (Math.PI / 2) + 1e-9) * (Math.PI / 2); q < a1 - 1e-9; q += Math.PI / 2) cuts.push(q)
    cuts.push(a1)
    for (let k = 0; k + 1 < cuts.length; k++) {
      const t0 = cuts[k], t1 = cuts[k + 1]
      const h = (4 / 3) * Math.tan((t1 - t0) / 4) * c.r
      const prev = out[out.length - 1]
      prev.ox = c.x + c.r * Math.cos(t0) - h * Math.sin(t0)
      prev.oy = c.y + c.r * Math.sin(t0) + h * Math.cos(t0)
      out.push({ x: c.x + c.r * Math.cos(t1), y: c.y + c.r * Math.sin(t1), ix: c.x + c.r * Math.cos(t1) + h * Math.sin(t1), iy: c.y + c.r * Math.sin(t1) - h * Math.cos(t1) })
    }
    from = to
  })
  return out // ปลายสุดท้าย → จุดแรก = เส้นก้นตรง
}

/** จุดของเมฆในกรอบหน่วย [0,1]² + สัดส่วนกว้าง:สูง */
export function cloudShape(kind: CloudKind): { anchors: UnitAnchor[]; aspect: number } {
  const raw = kind === 'cloud-fluffy' ? cloudBubble(12, false)
    : kind === 'cloud-wide' ? flatCloud([{ x: 0.42, r: 0.3 }, { x: 0.95, r: 0.48 }, { x: 1.48, r: 0.36 }, { x: 1.86, r: 0.22 }])
    : kind === 'cloud-long' ? flatCloud([{ x: 0.36, r: 0.26 }, { x: 0.86, r: 0.42 }, { x: 1.38, r: 0.5 }, { x: 1.86, r: 0.28 }])
    : kind === 'cloud-puff' ? flatCloud([{ x: 0.38, r: 0.32 }, { x: 0.98, r: 0.55 }])
    : flatCloud([{ x: 0.6, r: 0.6 }, { x: 1.2, r: 0.38 }])
  const xs = raw.map((p) => p.x), ys = raw.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const W = x1 - x0, H = y1 - y0
  return {
    aspect: W / H,
    anchors: raw.map((p) => ({
      x: (p.x - x0) / W, y: (p.y - y0) / H,
      ...(p.ix != null && p.iy != null ? { ix: (p.ix - x0) / W, iy: (p.iy - y0) / H } : {}),
      ...(p.ox != null && p.oy != null ? { ox: (p.ox - x0) / W, oy: (p.oy - y0) / H } : {}),
    })),
  }
}

// ---- รูปร่างเรขาคณิตแบบเส้น (ผู้ใช้ขอ 9 ธ.ค. 2026): บวก · ป้ายนูน · ตั๋ว · สี่เหลี่ยมด้านขนาน/คางหมู · ทรงยู/โค้ง ·
// สามเหลี่ยมมุมฉาก · ครึ่ง/เสี้ยววงกลม · เสี้ยว/ครึ่งวงแหวน — PathEl เหมือนเมฆ/ริบบิ้น (ลากจุดแก้ได้) ----
export type GeoKind = 'geo-plus' | 'geo-barrel' | 'geo-ticket' | 'geo-para' | 'geo-para-left' | 'geo-trapezoid' | 'geo-trapezoid-down'
  | 'geo-u' | 'geo-arch' | 'geo-right-tri' | 'geo-semicircle' | 'geo-quarter' | 'geo-quarter-ring' | 'geo-half-ring'
export const GEO_KINDS: GeoKind[] = ['geo-plus', 'geo-barrel', 'geo-ticket', 'geo-para', 'geo-para-left', 'geo-trapezoid', 'geo-trapezoid-down',
  'geo-u', 'geo-arch', 'geo-right-tri', 'geo-semicircle', 'geo-quarter', 'geo-quarter-ring', 'geo-half-ring']
export const isGeoKind = (k: string): k is GeoKind => (GEO_KINDS as string[]).includes(k)

// ตัวสร้างเส้นปิดจากเส้นตรง + วงโค้งวงกลม (มุมเพิ่ม = ตามเข็มบนจอ y ลง; ลด = ทวนเข็ม) แบ่งโค้งทุก 90° ตามแกน
// → จุดสุดขอบเป็น anchor กรอบชิ้นพอดีรูป
class UnitPathBuilder {
  pts: UnitAnchor[] = []
  move(x: number, y: number) { this.pts.push({ x, y }); return this }
  line(x: number, y: number) { this.pts.push({ x, y }); return this }
  arc(cx: number, cy: number, r: number, a0: number, a1: number) {
    const q = Math.PI / 2
    const cuts = [a0]
    if (a1 > a0) for (let t = Math.ceil(a0 / q + 1e-9) * q; t < a1 - 1e-9; t += q) cuts.push(t)
    else for (let t = Math.floor(a0 / q - 1e-9) * q; t > a1 + 1e-9; t -= q) cuts.push(t)
    cuts.push(a1)
    for (let i = 0; i + 1 < cuts.length; i++) {
      const t0 = cuts[i], t1 = cuts[i + 1]
      const h = (4 / 3) * Math.tan((t1 - t0) / 4) * r
      const prev = this.pts[this.pts.length - 1]
      prev.ox = cx + r * Math.cos(t0) - h * Math.sin(t0)
      prev.oy = cy + r * Math.sin(t0) + h * Math.cos(t0)
      const x = cx + r * Math.cos(t1), y = cy + r * Math.sin(t1)
      this.pts.push({ x, y, ix: x + h * Math.sin(t1), iy: y - h * Math.cos(t1) })
    }
    return this
  }
  // ปิดรูป: จุดสุดท้ายซ้ำจุดแรก = รวมเป็นจุดเดียว (คงแขนเข้าของจุดสุดท้าย)
  done(): UnitAnchor[] {
    const p = this.pts
    const a = p[0], b = p[p.length - 1]
    if (p.length > 2 && Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9) {
      p[0] = { ...a, ...(b.ix != null ? { ix: b.ix, iy: b.iy } : {}) }
      p.pop()
    }
    return p
  }
}
const polyPath = (ps: [number, number][]) => ps.map(([x, y]) => ({ x, y }))

/** จุดของรูปร่างเรขาคณิตแบบเส้นในกรอบหน่วย [0,1]² + สัดส่วนกว้าง:สูง */
export function geoShape(kind: GeoKind): { anchors: UnitAnchor[]; aspect: number } {
  const P = Math.PI
  let raw: UnitAnchor[]
  switch (kind) {
    case 'geo-plus': { const a = 0.32, b = 0.68; raw = polyPath([[a, 0], [b, 0], [b, a], [1, a], [1, b], [b, b], [b, 1], [a, 1], [a, b], [0, b], [0, a], [a, a]]); break }
    case 'geo-barrel': raw = polyPath([[0, 0.08], [0.6, 0], [1.2, 0.08], [1.2, 0.82], [0.6, 0.9], [0, 0.82]]); break
    case 'geo-ticket': {
      const r = 0.16
      raw = new UnitPathBuilder().move(r, 0).line(1 - r, 0).arc(1, 0, r, P, P / 2).line(1, 1 - r).arc(1, 1, r, 1.5 * P, P)
        .line(r, 1).arc(0, 1, r, 0, -P / 2).line(0, r).arc(0, 0, r, P / 2, 0).done()
      break
    }
    case 'geo-para': raw = polyPath([[0.32, 0], [1.3, 0], [0.98, 0.8], [0, 0.8]]); break
    case 'geo-para-left': raw = polyPath([[0, 0], [0.98, 0], [1.3, 0.8], [0.32, 0.8]]); break
    case 'geo-trapezoid': raw = polyPath([[0.3, 0], [0.9, 0], [1.2, 0.8], [0, 0.8]]); break
    case 'geo-trapezoid-down': raw = polyPath([[0, 0], [1.2, 0], [0.92, 0.7], [0.28, 0.7]]); break
    case 'geo-u': raw = new UnitPathBuilder().move(0, 0).line(0.8, 0).line(0.8, 0.6).arc(0.4, 0.6, 0.4, 0, P).line(0, 0).done(); break
    case 'geo-arch': raw = new UnitPathBuilder().move(0, 1).line(0, 0.42).arc(0.42, 0.42, 0.42, P, 2 * P).line(0.84, 1).line(0, 1).done(); break
    case 'geo-right-tri': raw = polyPath([[0, 0], [1, 1], [0, 1]]); break
    case 'geo-semicircle': raw = new UnitPathBuilder().move(0, 0.5).arc(0.5, 0.5, 0.5, P, 2 * P).line(0, 0.5).done(); break
    case 'geo-quarter': raw = new UnitPathBuilder().move(0, 1).arc(1, 1, 1, P, 1.5 * P).line(1, 1).line(0, 1).done(); break
    case 'geo-quarter-ring': raw = new UnitPathBuilder().move(0, 1).arc(1, 1, 1, P, 1.5 * P).line(1, 0.45).arc(1, 1, 0.55, 1.5 * P, P).line(0, 1).done(); break
    case 'geo-half-ring': raw = new UnitPathBuilder().move(0, 0.5).arc(0.5, 0.5, 0.5, P, 2 * P).line(0.76, 0.5).arc(0.5, 0.5, 0.26, 2 * P, P).line(0, 0.5).done(); break
  }
  const xs = raw.map((p) => p.x), ys = raw.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const W = x1 - x0, H = y1 - y0
  return {
    aspect: W / H,
    anchors: raw.map((p) => ({
      x: (p.x - x0) / W, y: (p.y - y0) / H,
      ...(p.ix != null && p.iy != null ? { ix: (p.ix - x0) / W, iy: (p.iy - y0) / H } : {}),
      ...(p.ox != null && p.oy != null ? { ox: (p.ox - x0) / W, oy: (p.oy - y0) / H } : {}),
    })),
  }
}

// ---- ตารางแบบปกติ (ผู้ใช้ขอ 9 ธ.ค. 2026): ช่องสี่เหลี่ยมมีเส้นขอบ + ข้อความกึ่งกลางทุกช่อง รวมเป็นกลุ่มเดียว (groupId) ----
// ใช้ชิ้นเดิมทั้งหมด (ShapeEl + TextEl) จึงวาด/ส่งออก/3D/สไตล์ได้ทันที; แก้ข้อความในช่อง = ดับเบิลคลิกเข้าไปในกลุ่ม
export const TABLE_PRESETS: { cols: number; rows: number }[] = [{ cols: 2, rows: 3 }, { cols: 3, rows: 4 }, { cols: 4, rows: 5 }]
export const TABLE_INK = '#154049'
export const TABLE_HEAD_FILL = '#dff3ee'
export function makeTableGroup(dieline: Dieline, cols: number, rows: number, labels: { head: (i: number) => string; cell: string }): Deco[] {
  // กว้าง 80% ของหน้าโชว์ (สูงไม่เกิน 70%) กึ่งกลางหน้า — แถวสูงพอให้ตัวอักษรอ่านได้
  const f = faceBounds(dieline)
  const fw = f.x1 - f.x0
  const fh = f.y1 - f.y0
  let width = fw * 0.8
  let rh = Math.max(5, Math.min((width / cols) * 0.4, 14))
  if (rh * rows > fh * 0.7) { const k = (fh * 0.7) / (rh * rows); rh *= k; width = Math.max(width * Math.max(k, 0.6), 20) }
  const cw = width / cols
  const height = rh * rows
  const x0 = f.x0 + fw / 2 - width / 2
  const y0 = f.y0 + fh / 2 - height / 2
  const groupId = newId()
  const size = Math.round(rh * 0.42 * 10) / 10
  const cells: ShapeEl[] = []
  const texts: TextEl[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * cw
      const y = y0 + r * rh
      cells.push({ id: newId(), type: 'shape', shape: 'rect', x, y, w: cw, h: rh, rot: 0, fill: r === 0 ? TABLE_HEAD_FILL : '#ffffff', stroke: TABLE_INK, strokeW: 0.3, groupId, cell: { r, c } })
      const text = r === 0 ? labels.head(c + 1) : labels.cell
      const weight = r === 0 ? 700 : undefined
      const tw = measureText(text, size, undefined, weight)
      texts.push({ id: newId(), type: 'text', text, color: TABLE_INK, size, w: tw, x: x + cw / 2 - tw / 2, y: y + rh / 2 - (size * 1.25) / 2, rot: 0, align: 'center', groupId, cell: { r, c }, ...(weight ? { weight } : {}) })
    }
  }
  return refitTable([...cells, ...texts], groupId) // ข้อความอยู่เหนือช่อง; ตัดบรรทัดในช่อง (tableOps)
}
