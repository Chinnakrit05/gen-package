import { distanceTo, gaussianBlur, marchingSquares, simplifyLoop, chaikinLoop, loopArea } from './stickerContour'
import { isVectorSrc } from './imageDpi'
import { applyColorStages, colorStagesKey, type ColorMatrix } from './imageStyle'

// ส่วนที่ต้องอ่านพิกเซลจริงของรูป (canvas) สำหรับสไตล์รูปภาพ — artwork.ts เรียกใช้ทั้งทาง SVG และ canvas
//   1) `tonedImage` รูปที่คูณเมทริกซ์สีแล้ว (3D/PDF/ใบสเปก) — blueprint/SVG ใช้ feColorMatrix แทน
//   2) `silhouettePaths` เส้นรอบ "ตัวรูปจริง" (ตาม alpha + มาสก์) ขยายออกเป็นระยะ มม. → ขอบสติกเกอร์/เงา
//      เป็น path เวกเตอร์ชุดเดียว ใช้ทั้ง <path> ในไฟล์ SVG และ Path2D บน canvas จอกับไฟล์จึงตรงกัน

// ---- ทะเบียนรูปที่ถอดรหัสแล้ว (ตัววาด SVG เป็นฟังก์ชัน sync จึงต้องโหลดไว้ก่อน) ----
const images = new Map<string, HTMLImageElement>()
const loading = new Map<string, Promise<HTMLImageElement | null>>()
const alias = new Map<string, string>() // blob ของพรีวิวสีพิมพ์ → รูปต้นฉบับ (alpha เดียวกัน)
const IMAGES_MAX = 60
const srcOf = (src: string) => alias.get(src) ?? src

export function aliasStyledImage(url: string, src: string) {
  if (url !== src) alias.set(url, srcOf(src))
}
export const dropStyledAlias = (url: string) => void alias.delete(url)

export const styledImage = (src: string): HTMLImageElement | undefined => images.get(srcOf(src))

export function loadStyledImage(raw: string): Promise<HTMLImageElement | null> {
  const src = srcOf(raw)
  const hit = images.get(src)
  if (hit) return Promise.resolve(hit)
  let job = loading.get(src)
  if (!job) {
    job = new Promise((resolve) => {
      const im = new Image()
      im.onload = () => {
        images.set(src, im)
        if (images.size > IMAGES_MAX) images.delete(images.keys().next().value as string)
        loading.delete(src)
        resolve(im)
      }
      im.onerror = () => { loading.delete(src); resolve(null) }
      im.src = src
    })
    loading.set(src, job)
  }
  return job
}

// คีย์สั้นของรูป — ไม่ต่อ data URL ทั้งก้อนลงคีย์แคช
const ids = new Map<string, number>()
let idSeq = 0
function idOf(raw: string): number {
  const src = srcOf(raw)
  let id = ids.get(src)
  if (id === undefined) {
    id = ++idSeq
    ids.set(src, id)
    if (ids.size > 200) ids.delete(ids.keys().next().value as string)
  }
  return id
}

function newCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  const ctx = c.getContext('2d', { willReadFrequently: true })
  return ctx ? [c, ctx] : null
}

// ---- 1) โทนสี ----
const toned = new Map<string, HTMLCanvasElement>()
const TONED_BUDGET = 24_000_000 // พิกเซลรวมในแคช (~96 MB)

/** รูปที่แต่งสีแล้ว ความละเอียดพอสำหรับวาดกว้าง `px` พิกเซล (ตอนลากแถบ 3D วาดร่างเล็ก จึงคำนวณภาพเล็กตาม) */
export function tonedImage(img: CanvasImageSource, src: string, stages: readonly ColorMatrix[], px: number, aspect: number): CanvasImageSource {
  if (!stages.length) return img
  const el = img as HTMLImageElement
  let w = el.naturalWidth || Number(el.width) || 0
  let h = el.naturalHeight || Number(el.height) || 0
  if (isVectorSrc(src) || !w || !h) {
    // เวกเตอร์: วาดใหม่ที่ขนาดใช้งาน (ปัดขึ้นเป็นกำลังสอง ไม่ให้แคชแตกทุกครั้งที่ย่อขยาย)
    w = Math.min(4096, 2 ** Math.ceil(Math.log2(Math.max(64, px))))
    h = Math.min(4096, w / aspect)
  } else {
    while (w / 2 >= px && w > 64 && h > 64) { w /= 2; h /= 2 }
  }
  w = Math.max(1, Math.round(w))
  h = Math.max(1, Math.round(h))
  const base = `${idOf(src)}|${w}x${h}|`
  const key = base + colorStagesKey(stages)
  const hit = toned.get(key)
  if (hit) {
    toned.delete(key)
    toned.set(key, hit)
    return hit
  }
  const made = newCanvas(w, h)
  if (!made) return img
  const [c, ctx] = made
  try {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, w, h)
    const d = ctx.getImageData(0, 0, w, h)
    applyColorStages(d.data, stages)
    ctx.putImageData(d, 0, 0)
  } catch {
    return img
  }
  toned.set(key, c)
  let total = 0
  for (const v of toned.values()) total += v.width * v.height
  for (const [k, v] of toned) {
    if (total <= TONED_BUDGET || k === key) break
    total -= v.width * v.height
    toned.delete(k)
  }
  return c
}

// ---- 2) เส้นรอบตัวรูป ----
const MASK_PX = 720 // ด้านยาวของ mask — พอให้ขอบคมที่ 300 dpi หลังเกลี่ย แต่ยังคำนวณทันตอนลาก
const ALPHA_ON = 64

interface Field { dist: Float32Array; mask: Uint8Array; w: number; h: number; s: number; ox: number; oy: number }
const fields = new Map<string, Field>()
const paths = new Map<string, string>()

/** mask → path ขยายออก `extent` มม. (พิกัด = (พิกเซล + ½)/s + origin) เก็บรูในไว้ เติมแบบ evenodd — pure, ทดสอบได้
 * outer = เฉพาะเส้นรอบนอก (ไม่เอารูด้านใน/เศษจุดเล็กที่ค้างจากการลบพื้นหลัง) — ใช้กับเส้นขอบรูป */
export function traceExtent(f: Field, extent: number, unit = 1, outer = false): string {
  // ศูนย์กลางพิกเซลที่ติดอยู่ลึกจากขอบจริงครึ่งพิกเซล → เส้นที่ระยะ d = extent·s + ½
  const field = extent > 0
    ? f.dist.map((d) => extent * f.s + 0.5 - d)
    : gaussianBlur(f.mask, f.w, f.h, 0.7)
  const minPts = 6
  let loops = marchingSquares(field, f.w, f.h, extent > 0 ? 0 : 0.5).filter((l) => l.length >= minPts)
  if (outer && loops.length) {
    const areas = loops.map(loopArea) // เส้นนอกกับเส้นรูเดินคนละทิศ → เครื่องหมายพื้นที่ต่างกัน
    const big = areas.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a))
    loops = loops.filter((_, i) => areas[i] / big > 0.001)
  }
  return loops
    .map((l) => simplifyLoop(chaikinLoop(splitLong(simplifyLoop(l, 0.35), 3), 2), 0.08))
    .map((l) => `M ${l.map((p) => `${r3(((p.x + 0.5) / f.s + f.ox) * unit)} ${r3(((p.y + 0.5) / f.s + f.oy) * unit)}`).join(' L ')} Z`)
    .join(' ')
}
// แบ่งขอบยาวเป็นช่วงสั้นก่อนเกลี่ยโค้ง — Chaikin ตัดมุมทีละ ¼ ของความยาวขอบ: กรอบสี่เหลี่ยมที่เหลือ 4 จุดจะเบี้ยวเป็นแปดเหลี่ยม
function splitLong(loop: { x: number; y: number }[], max: number) {
  return loop.flatMap((p, i) => {
    const q = loop[(i + 1) % loop.length]
    const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / max))
    return Array.from({ length: n }, (_, k) => ({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n }))
  })
}
const r3 = (n: number) => Math.round(n * 1000) / 1000

export function fieldFromAlpha(alpha: ArrayLike<number>, w: number, h: number, s: number, ox: number, oy: number): Field {
  const mask = new Uint8Array(w * h)
  for (let i = 0; i < mask.length; i++) mask[i] = alpha[i] >= ALPHA_ON ? 1 : 0
  return { dist: distanceTo(mask, w, h), mask, w, h, s, ox, oy }
}

/**
 * path เส้นรอบตัวรูปที่ระยะขยาย `extent` (พิกัดกึ่งกลางชิ้น) — '' เมื่อวาดไม่ได้
 * ทุกค่าอยู่ใน "ขนาดมาตรฐาน" (ด้านยาว 100) แล้วคูณ `unit` กลับเป็นมม. → ย่อขยายรูปแบบคงสัดส่วนใช้แผนที่ระยะชุดเดิม ลากแล้วไม่หน่วง
 * geo = ค่าที่มีผลต่อรูปร่าง (สัดส่วน/ครอป/มาสก์/เส้นขอบ), half = ครึ่งกรอบที่ตัวรูปกินพื้นที่
 */
export function silhouettePath(
  src: string, geo: string, half: { x: number; y: number }, extent: number, unit: number,
  paint: (ctx: CanvasRenderingContext2D, s: number) => void, outer = false,
): string {
  // กรอบเผื่อปัดเป็นขั้น → เลื่อนแถบความหนา/ย่อขยายแล้วใช้ field เดิม
  const pad = Math.ceil((extent + 1) / 8) * 8
  const fk = `${idOf(src)}|${geo}|${pad}`
  const pk = `${fk}|${extent}|${unit}|${outer}`
  const done = paths.get(pk)
  if (done !== undefined) return done
  let f = fields.get(fk)
  if (!f) {
    const W = 2 * (half.x + pad)
    const H = 2 * (half.y + pad)
    const s = MASK_PX / Math.max(W, H)
    const made = newCanvas(W * s, H * s)
    if (!made) return ''
    const [c, ctx] = made
    try {
      ctx.translate(c.width / 2, c.height / 2)
      paint(ctx, s)
      const px = ctx.getImageData(0, 0, c.width, c.height).data
      const alpha = new Uint8Array(c.width * c.height)
      for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3]
      f = fieldFromAlpha(alpha, c.width, c.height, s, -c.width / 2 / s, -c.height / 2 / s)
    } catch {
      return ''
    }
    fields.set(fk, f)
    if (fields.size > 12) fields.delete(fields.keys().next().value as string)
  }
  const d = traceExtent(f, extent, unit, outer)
  paths.set(pk, d)
  if (paths.size > 200) paths.delete(paths.keys().next().value as string)
  return d
}

// ---- รูปทึบทั้งกรอบไหม (JPEG/ภาพถ่ายที่ยังไม่ลบพื้นหลัง) — ใช้เตือนก่อนทำขอบสติกเกอร์ และเลือกว่าเส้นขอบเดินตามกรอบหรือตามตัวรูป ----
const opaque = new Map<number, boolean>()
export async function isOpaqueImage(src: string): Promise<boolean> {
  return opaqueOf(src, (await loadStyledImage(src)) ?? undefined)
}
export function opaqueOf(src: string, img: CanvasImageSource | undefined): boolean {
  const id = idOf(src)
  const hit = opaque.get(id)
  if (hit !== undefined) return hit
  let out = false
  const made = img && newCanvas(256, 256)
  if (img && made) {
    try {
      made[1].drawImage(img, 0, 0, 256, 256)
      const d = made[1].getImageData(0, 0, 256, 256).data
      out = true
      for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { out = false; break }
    } catch { /* อ่านพิกเซลไม่ได้ = ไม่เตือน */ }
  }
  opaque.set(id, out)
  return out
}

/** พิกเซลที่แต่งสีแล้วฝังลงไฟล์ SVG แทน filter (โปรแกรมโรงพิมพ์บางตัวไม่อ่าน filter) — เวกเตอร์คืน null ใช้ filter ต่อ */
export async function bakeTonedSrc(src: string, stages: readonly ColorMatrix[], aspect: number): Promise<string | null> {
  if (!stages.length || isVectorSrc(src)) return null
  const img = await loadStyledImage(src)
  if (!img) return null
  const c = tonedImage(img, src, stages, Infinity, aspect)
  if (!(c instanceof HTMLCanvasElement)) return null
  return /^data:image\/jpe?g/i.test(src) ? c.toDataURL('image/jpeg', 0.92) : c.toDataURL('image/png')
}
