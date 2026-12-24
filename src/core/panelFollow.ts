import type { ArtworkAnchorPanel } from './artworkResize'
import { elCenter, elH, elW, filmFaces, isCurvedText, rotatedSelectionBounds, scaleDecos, textLinesOf, textLineWidth, type Deco } from './artwork'
import type { Dieline } from './types'

// ลายตามแผงเมื่อเปลี่ยนขนาด/วัสดุ/รูปแบบฉลาก (T3 รายงาน ai-pilot รอบ 3; ผู้ใช้ตัดสินใจ 24 ธ.ค. 2026) — ใช้ทุกบรรจุภัณฑ์ ทุกชิ้น:
// คงขนาดลาย ย่อเฉพาะเมื่อล้นแผง. ลายบนแผงเดียวกันเลื่อน/ย่อเป็น "ชุดเดียว" (เลื่อนทีละชิ้นแล้วโลโก้หลายชิ้นเหลื่อม ข้อความชิดซ้ายหลุดแนว)
// แผงสั้นลง: บีบช่องว่างระหว่างแถวก่อน (เหลือ ≥ GAP_KEEP) แล้วค่อยย่อ; ชิ้นที่ปูเต็มความกว้าง/สูงแผงยืดตามแผง ไม่ถูกย่อ

type Rect = { x0: number; x1: number; y0: number; y1: number }
type Axis = 'x' | 'y'
export interface FollowRegion extends Rect {
  id: string
  /** ด้าน/แผงที่ไม่ทับกัน — ใช้หาว่าชิ้นพาดกี่แผง (false = โซนย่อยที่ซ้อนอยู่ในแผง) */
  tile: boolean
}

const boxOf = (ring: readonly { x: number; y: number }[]): Rect => ({
  x0: Math.min(...ring.map((p) => p.x)), x1: Math.max(...ring.map((p) => p.x)),
  y0: Math.min(...ring.map((p) => p.y)), y1: Math.max(...ring.map((p) => p.y)),
})

/** แผง + ด้านของแผ่นหลายด้าน + โซนพิมพ์เฉพาะแบบ (ตัวถุง/หน้าขวดหกเหลี่ยม จาก artworkResize) */
export function followRegions(dieline: Dieline, zones: readonly ArtworkAnchorPanel[] = []): FollowRegion[] {
  const seen = new Map<string, number>()
  const faces = filmFaces(dieline).map(({ name, x0, x1, y0, y1 }) => {
    const n = (seen.get(name) ?? 0) + 1
    seen.set(name, n)
    return { id: `face:${name}:${n}`, tile: true, x0, x1, y0, y1 }
  })
  return [
    ...zones.filter((z) => z.sourcePanelId).map(({ id, x0, x1, y0, y1 }) => ({ id, tile: false, x0, x1, y0, y1 })),
    ...faces,
    ...dieline.panels.filter((p) => p.outline.length).map((p) => ({ id: p.id, tile: !faces.length, ...boxOf(p.outline) })),
  ]
}

interface Base {
  deco: Deco // ชิ้นก่อนถูกย่อ/เลื่อน
  regions: readonly FollowRegion[]
  last: Deco // ผลล่าสุดที่วางไว้ — ผู้ใช้แก้เองหลังจากนั้น = เริ่มอ้างอิงใหม่ทั้งแผง
}
/** จำขนาด/ตำแหน่งต้นทางระหว่างใช้งาน: ย่อแผงแล้วขยายกลับได้ของเดิมเป๊ะ (ไม่เก็บลงงาน) */
export type FollowMemory = Map<string, Base[]>
const MEMORY_DEPTH = 40 // ต่อชิ้น — พอให้ย้อน (undo) กลับไปขนาดระหว่างทางแล้วยังรู้ขนาดเดิม

const geometryOf = (d: Deco) => ({
  x: d.x, y: d.y, rot: d.rot, w: d.w,
  ...('h' in d ? { h: d.h } : {}),
  ...('radius' in d && d.radius !== undefined ? { radius: d.radius } : {}),
  ...('strokeW' in d && d.strokeW !== undefined ? { strokeW: d.strokeW } : {}),
  ...(d.type === 'image' && d.border ? { border: d.border } : {}),
  ...(d.type === 'text' ? { size: d.size, boxW: d.boxW } : {}),
  ...(d.cell ? { cell: d.cell } : {}),
})
// ความกว้างข้อความถูกวัดใหม่จากฟอนต์จริงหลังวาด (คลาดไม่ถึง 1%) ไม่ใช่การแก้ของผู้ใช้
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol
const sameGeometry = (a: Deco, b: Deco) => {
  if (a.type !== b.type) return false
  if (a.type === 'text' && b.type === 'text') {
    const tol = Math.max(0.1, a.w * 0.02)
    return a.text === b.text && a.size === b.size && a.boxW === b.boxW && a.rot === b.rot
      && near(a.w, b.w, tol) && near(a.x, b.x, tol) && near(a.y, b.y, 0.05)
  }
  return JSON.stringify(geometryOf(a)) === JSON.stringify(geometryOf(b))
}

const EPS = 1e-6
const EDGE = 0.5 // มม. — ถือว่าชิดขอบแผง
const GAP_KEEP = 0.5
const area = (r: Rect) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0)
const cut = (a: Rect, b: Rect): Rect => ({ x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) })
const inside = (r: Rect, b: Rect) => b.x0 >= r.x0 - EPS && b.x1 <= r.x1 + EPS && b.y0 >= r.y0 - EPS && b.y1 <= r.y1 + EPS
const unite = (rs: Rect[]): Rect => ({
  x0: Math.min(...rs.map((r) => r.x0)), x1: Math.max(...rs.map((r) => r.x1)),
  y0: Math.min(...rs.map((r) => r.y0)), y1: Math.max(...rs.map((r) => r.y1)),
})
const lo = (r: Rect, a: Axis) => (a === 'x' ? r.x0 : r.y0)
const hi = (r: Rect, a: Axis) => (a === 'x' ? r.x1 : r.y1)

// แผงของกรอบ: อยู่ในแผงเดียวทั้งชิ้น = แผง/โซนที่เล็กสุด, พาดหลายแผง = ชุดแผงที่ทับจริง (ใช้กรอบรวม), นอกแผ่น = ไม่มี
function regionIds(b: Rect, from: readonly FollowRegion[], target: ReadonlyMap<string, FollowRegion>): string[] {
  const known = from.filter((r) => target.has(r.id))
  const within = known.filter((r) => inside(r, b)).sort((p, q) => area(p) - area(q))[0]
  if (within) return [within.id]
  const hits = known.filter((r) => r.tile).map((r) => ({ r, a: area(cut(r, b)) })).filter((h) => h.a > 0).sort((p, q) => q.a - p.a)
  // ล้นไปแผงข้าง ๆ เล็กน้อย (≤ 15% ของชิ้น) ยังนับเป็นของแผงหลัก
  return hits.filter((h, i) => i === 0 || h.a > 0.15 * area(b) || h.a > 0.5 * area(h.r)).map((h) => h.r.id).sort()
}

// กรอบที่ตาเห็น — กล่องข้อความกว้างคงที่นับแค่ตัวอักษร (กล่องกว้างกว่าคำมากแล้วคร่อมแผงข้าง ๆ ป้ายกับข้อความบนป้ายจะแยกกันไป)
function frame(d: Deco): Rect | null {
  if (d.type !== 'text' || !d.boxW || isCurvedText(d)) return rotatedSelectionBounds([d], [d.id])
  const w = Math.min(d.w, Math.max(0, ...textLinesOf(d).filter((l) => l.trim()).map((l) => textLineWidth(d, l))) || d.w)
  const dx = ((d.w - w) / 2) * (d.align === 'center' ? 0 : d.align === 'right' ? 1 : -1)
  const c = elCenter(d)
  const r = (d.rot * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  const half = { x: (w * Math.abs(cos) + elH(d) * Math.abs(sin)) / 2, y: (w * Math.abs(sin) + elH(d) * Math.abs(cos)) / 2 }
  const at = { x: c.x + dx * cos, y: c.y + dx * sin }
  return { x0: at.x - half.x, x1: at.x + half.x, y0: at.y - half.y, y1: at.y + half.y }
}

function scaled(d: Deco, k: number): Deco {
  if (k === 1) return d
  const next = scaleDecos([d], k)[0]
  return next.type === 'text' && next.boxW !== undefined ? { ...next, boxW: next.boxW * k } : next
}

const stretchable = (d: Deco) => Math.abs(d.rot % 90) < EPS
  && (d.type === 'shape' || d.type === 'path' || (d.type === 'image' && d.fit !== 'contain'))

interface Item {
  at: number
  base: Deco
  box: Rect
  full: Record<Axis, boolean> // ปูเต็มแกนนั้นของแผง
}

// แผนที่หนึ่งแกนของชุด: ช่วงที่มีลายเลื่อนทั้งก้อน (ลำดับแถว/แนวชิดขอบคงเดิม) ช่องว่างหดได้
interface Spans { list: [number, number][]; solid: number; gaps: number }
function spansOf(ranges: [number, number][]): Spans {
  const list: [number, number][] = []
  for (const [a, b] of [...ranges].sort((p, q) => p[0] - q[0])) {
    const top = list[list.length - 1]
    if (top && a <= top[1] + EPS) top[1] = Math.max(top[1], b)
    else list.push([a, b])
  }
  const solid = list.reduce((s, [a, b]) => s + b - a, 0)
  return { list, solid, gaps: list.length ? list[list.length - 1][1] - list[0][0] - solid : 0 }
}

function layoutBlock(items: Item[], from: Rect, to: Rect, safeMargin: number): Map<Item, Deco> {
  const out = new Map<Item, Deco>()
  const size = (r: Rect, a: Axis) => hi(r, a) - lo(r, a)
  const ratio = { x: size(to, 'x') / size(from, 'x'), y: size(to, 'y') / size(from, 'y') }
  // ชุดเนื้อหา = ชิ้นที่ไม่ได้ปูเต็มทั้งแผง; แถบปูเต็มแกนเดียวที่ชิดขอบแผงอีกแกน (แถบหัว/ท้าย) ก็ไม่นับ
  const edge = (i: Item, a: Axis): -1 | 0 | 1 => {
    const start = lo(i.box, a) <= lo(from, a) + EDGE
    const end = hi(i.box, a) >= hi(from, a) - EDGE
    return start === end ? 0 : start ? -1 : 1
  }
  const ground = (i: Item) => (i.full.x && (i.full.y || edge(i, 'y') !== 0)) || (i.full.y && edge(i, 'x') !== 0)
  const content = items.filter((i) => !ground(i))

  const plan = (a: Axis) => {
    const members = content.filter((i) => !i.full[a])
    const groups = new Map<string, [number, number]>()
    const ranges: [number, number][] = []
    for (const i of members) {
      const r: [number, number] = [lo(i.box, a), hi(i.box, a)]
      const g = i.base.groupId
      if (!g) { ranges.push(r); continue }
      const known = groups.get(g)
      if (known) { known[0] = Math.min(known[0], r[0]); known[1] = Math.max(known[1], r[1]) }
      else { groups.set(g, r); ranges.push(r) }
    }
    const spans = spansOf(ranges)
    if (!spans.list.length) return null
    const start = spans.list[0][0]
    const end = spans.list[spans.list.length - 1][1]
    const length = end - start
    const f0 = lo(from, a); const f1 = hi(from, a)
    const contained = start >= f0 - EPS && end <= f1 + EPS
    const margin = contained ? Math.min(start - f0, f1 - end, safeMargin, size(to, a) / 6) : 0
    // เดิมใหญ่เกินแผงอยู่แล้ว (ตัดตก) = คงสัดส่วนที่เกิน ไม่บีบให้พอดีแผง
    const room = contained ? size(to, a) - 2 * Math.max(0, margin) : Math.max(length, size(from, a)) * ratio[a]
    const least = spans.solid + spans.gaps * GAP_KEEP
    return { spans, start, length, room, contained, margin: Math.max(0, margin), fit: least > 0 ? room / least : 1 }
  }
  const plans = { x: plan('x'), y: plan('y') }
  // ตัวอ่านงานรับตัวอักษรไม่ต่ำกว่า 1 มม.
  const least = Math.max(0, ...content.map((i) => (i.base.type === 'text' ? Math.min(1, 1 / i.base.size) : 0)))
  const k = Math.max(least, Math.min(1, plans.x?.fit ?? 1, plans.y?.fit ?? 1))

  const mapper = (a: Axis) => {
    const p = plans[a]
    if (!p) return (c: number) => lo(to, a) + (c - lo(from, a)) * ratio[a]
    const gap = p.spans.gaps > 0 ? Math.min(k, Math.max(0, (p.room - p.spans.solid * k) / p.spans.gaps)) : k
    const length = p.spans.solid * k + p.spans.gaps * gap
    let at = lo(to, a) + (p.start + p.length / 2 - lo(from, a)) * ratio[a] - length / 2
    if (p.contained) at = Math.max(lo(to, a) + p.margin, Math.min(hi(to, a) - p.margin - length, at))
    const starts: number[] = []
    p.spans.list.forEach(([s, e], n) => {
      if (n) at += (s - p.spans.list[n - 1][1]) * gap
      starts.push(at)
      at += (e - s) * k
    })
    return (c: number) => {
      let n = p.spans.list.length - 1
      while (n > 0 && c < p.spans.list[n][0]) n--
      return starts[n] + (c - p.spans.list[n][0]) * k
    }
  }
  const map = { x: mapper('x'), y: mapper('y') }

  for (const item of items) {
    const { base, box, full } = item
    const back = ground(item)
    const center = { x: 0, y: 0 }
    const extent = { x: size(box, 'x'), y: size(box, 'y') }
    // รูป contain/ข้อความ/ชิ้นเอียงยืดแกนเดียวไม่ได้ → ขยายทั้งชิ้นให้ยังคลุมแผง
    const canStretch = stretchable(base)
    const cover = Math.max(full.x ? ratio.x : 0, full.y ? ratio.y : 0) || 1
    const own = back && !canStretch ? cover : back ? 1 : k // แถบ/ฉากที่ยืดได้คิดความหนาแยกด้านล่าง
    for (const a of ['x', 'y'] as const) {
      const c = (lo(box, a) + hi(box, a)) / 2
      if (full[a] && canStretch) {
        // คงระยะที่เลยขอบแผง (ตัดตก) เป็น มม. เท่าเดิม
        const s = lo(to, a) + lo(box, a) - lo(from, a)
        const e = hi(to, a) + hi(box, a) - hi(from, a)
        center[a] = (s + e) / 2
        extent[a] = e - s
      } else {
        // แถบหัว/ท้าย ฉากหลังชิดขอบ: เตี้ยลงตามแผง (ไม่บังข้อความที่ถูกบีบขึ้นมา) แต่ไม่หนาขึ้นเมื่อแผงโตขึ้น
        extent[a] *= back && canStretch ? Math.min(1, ratio[a]) : own
        const side = back ? edge(item, a) : 0
        center[a] = side < 0 ? lo(to, a) + lo(box, a) - lo(from, a) + extent[a] / 2
          : side > 0 ? hi(to, a) + hi(box, a) - hi(from, a) - extent[a] / 2
          : back || full[a] ? lo(to, a) + (c - lo(from, a)) * ratio[a]
          : map[a](c)
      }
    }
    let next = scaled(base, own)
    if (canStretch && (full.x || full.y) && 'h' in next) {
      const turned = Math.abs(base.rot % 180) > EPS
      next = { ...next, w: turned ? extent.y : extent.x, h: turned ? extent.x : extent.y } as Deco
    }
    // กึ่งกลางกรอบบนจออาจไม่ตรงกึ่งกลางชิ้น (อักษรโค้ง/เส้นวาด) → เลื่อนตามระยะเดิมคูณสเกล
    const c = elCenter(base)
    const off = { x: (c.x - (box.x0 + box.x1) / 2) * own, y: (c.y - (box.y0 + box.y1) / 2) * own }
    next = { ...next, x: center.x + off.x - elW(next) / 2, y: center.y + off.y - elH(next) / 2 } as Deco
    out.set(item, next)
  }
  return out
}

export function followPanels(
  decos: Deco[],
  from: readonly FollowRegion[],
  to: readonly FollowRegion[],
  memory: FollowMemory = new Map(),
  safeMargin = 3,
): Deco[] {
  const target = new Map(to.map((r) => [r.id, r]))
  // ชิ้นที่จำต้นทางไว้: หาแผงจากตำแหน่ง "ก่อนถูกย่อ" — แผงเตี้ยมากจนตัวอักษรย่อถึงขั้นต่ำ ลายจะล้นออกนอกแผง
  // ถ้าดูจากตำแหน่งปัจจุบัน ชิ้นที่ล้นจะถูกข้าม/ไปรวมผิดชุด ขยายกลับแล้วไม่คืนที่เดิม (T1 รายงานขวด 24 ธ.ค. 2026)
  interface Origin { box: Rect | null; regions: readonly FollowRegion[]; base: Deco | null }
  const current: Origin[] = decos.map((d) => ({ box: frame(d), regions: from, base: null }))
  const origins = decos.map((d, i): Origin => {
    const m = memory.get(d.id)?.find((b) => sameGeometry(b.last, d))
    if (!m) return current[i]
    const base = { ...d, ...geometryOf(m.deco) } as Deco
    const box = frame(base)
    return box && regionIds(box, m.regions, target).length ? { box, regions: m.regions, base } : current[i]
  })
  const split = () => {
    const members = new Map<string, number[]>()
    decos.forEach(({ groupId: g }, i) => {
      if (g !== undefined) members.set(g, [...(members.get(g) ?? []), i])
    })
    // กลุ่มที่ทั้งกลุ่มอยู่ในแผง/โซนเดียวไม่ถูกแยก
    const groupIds = new Map<string, string[]>()
    for (const [g, at] of members) {
      const own = at.map((i) => origins[i]).filter((o) => o.box !== null)
      if (!own.length) continue
      const mixed = own.some((o) => o.regions !== own[0].regions)
      const boxes = (mixed ? at.map((i) => current[i]) : own).map((o) => o.box).filter((b) => b !== null)
      const ids = regionIds(unite(boxes), mixed ? from : own[0].regions, target)
      if (ids.length === 1) groupIds.set(g, ids)
    }
    const blocks = new Map<string, { ids: string[]; at: number[] }>()
    decos.forEach((d, i) => {
      const { box, regions } = origins[i]
      const ids = (d.groupId && groupIds.get(d.groupId)) || (box ? regionIds(box, regions, target) : [])
      if (!ids.length) return
      const key = ids.join('|')
      const block = blocks.get(key)
      if (block) block.at.push(i)
      else blocks.set(key, { ids, at: [i] })
    })
    return [...blocks.values()]
  }
  // แผงที่มีชิ้นใหม่/ชิ้นที่ผู้ใช้แก้ปน = เริ่มอ้างอิงใหม่ทั้งแผงจากที่เห็นอยู่ (ชิ้นอาจย้ายไปชุดอื่น จึงแบ่งซ้ำจนนิ่ง)
  let blocks = split()
  for (;;) {
    const mixed = blocks.filter(({ ids, at }) => at.some((i) => origins[i].base)
      && at.some((i) => !origins[i].base || origins[i].regions !== origins[at[0]].regions || !ids.every((id) => origins[i].regions.some((r) => r.id === id))))
    if (!mixed.length) break
    for (const { at } of mixed) for (const i of at) origins[i] = current[i]
    blocks = split()
  }

  let changed = false
  const out = [...decos]
  for (const { ids, at } of blocks) {
    const now = at.map((i) => decos[i])
    const anchor = now[0].panelAnchor
    let base = now
    let source = from
    if (at.every((i) => origins[i].base)) {
      base = at.map((i) => origins[i].base!)
      source = origins[at[0]].regions
    } else if (anchor && anchor.scale < 1 && ids.length === 1 && now.every(({ panelAnchor: a }) => a && a.panelId === ids[0]
      && a.panelW === anchor.panelW && a.panelH === anchor.panelH && a.scale === anchor.scale)) {
      // ลาย AI ที่เคยถูกย่อแล้วบันทึกไว้: ขนาดต้นทางอยู่ในจุดยึดของชิ้น
      base = now.map((d) => {
        const a = d.panelAnchor!
        const s = scaled(d, 1 / a.scale)
        return { ...s, x: a.u * a.panelW - elW(s) / 2, y: a.v * a.panelH - elH(s) / 2 } as Deco
      })
      source = [{ id: anchor.panelId, tile: true, x0: 0, y0: 0, x1: anchor.panelW, y1: anchor.panelH }]
    }
    const fromRect = unite(ids.map((id) => source.find((r) => r.id === id)!))
    const toRect = unite(ids.map((id) => target.get(id)!))
    const items: Item[] = base.map((deco, n) => {
      const box = frame(deco)!
      const covers = (a: Axis) => deco.type !== 'text' && !deco.cell && lo(box, a) <= lo(fromRect, a) + EDGE && hi(box, a) >= hi(fromRect, a) - EDGE
      return { at: at[n], base: deco, box, full: { x: covers('x'), y: covers('y') } }
    })
    const placed = layoutBlock(items, fromRect, toRect, safeMargin)
    for (const item of items) {
      const current = decos[item.at]
      let next = placed.get(item)!
      const a = current.panelAnchor
      const own = a && source.find((r) => r.id === a.panelId)
      if (a && own) {
        // จุดยึดเก็บกับงาน → เปิดงานใหม่แล้วยังรู้ขนาดต้นทาง
        const c = elCenter(item.base)
        const part = (v: number, s: number, e: number) => Math.max(0, Math.min(1, (v - s) / (e - s)))
        next = { ...next, panelAnchor: {
          panelId: a.panelId, panelW: own.x1 - own.x0, panelH: own.y1 - own.y0,
          u: part(c.x, own.x0, own.x1), v: part(c.y, own.y0, own.y1), scale: elW(next) / elW(item.base),
        } }
      }
      const still = near(next.x, current.x, EPS) && near(next.y, current.y, EPS) && near(elW(next), elW(current), EPS) && near(elH(next), elH(current), EPS)
      if (still) next = current
      else changed = true
      out[item.at] = next
      const older = (memory.get(current.id) ?? []).filter((b) => !sameGeometry(b.last, next))
      memory.set(current.id, [{ deco: item.base, regions: source, last: next }, ...older].slice(0, MEMORY_DEPTH))
    }
  }
  return changed ? out : decos
}
