// ลบพื้นหลังสีเรียบแบบไม้กายสิทธิ์ (pure — ทำงานบน RGBA ของรูป ไม่แตะ DOM) — ผู้ใช้ขอ 19 ธ.ค. 2026
//
// เลือกพิกเซล "พื้น" ที่สีใกล้สีอ้างอิง (ระยะ RGB ≤ tol) แบบเติมจากจุดที่คลิกเฉพาะส่วนที่ติดกัน หรือทั้งภาพ
// แล้วทำให้โปร่งใส; ขอบชิ้นงานแถบ 2 พิกเซลที่เป็นสีผสมพื้น+ชิ้นงาน (antialias/JPEG) ได้ความทึบตามสัดส่วนผสม
// และล้างสีพื้นที่ปนอยู่ (แยกสี: C = a·F + (1−a)·B → F) — ไม่งั้นโลโก้ JPEG พื้นขาวมีขอบขาวรอบตัวเมื่อวางบนพื้นเข้ม
// ไม่ใช้โมเดล: เหมาะกับโลโก้/รูปสินค้าบนพื้นสีเดียว (พื้นไล่สี/เงา/รูปถ่ายต้องใช้วิธีอื่น)

export interface Rgba {
  data: Uint8ClampedArray
  width: number
  height: number
}

export type Rgb = [number, number, number]

/** ความใกล้เคียงของสีบนแถบ (0–100) → ระยะ RGB */
export const BG_TOL_DEFAULT = 15
export const tolDistance = (pct: number) => Math.max(0, Math.min(100, pct)) * 2.2
/** ระยะ RGB ช่วงขอบนุ่มต่อจาก tol */
export const featherDistance = (tol: number) => Math.max(24, tol * 0.75)
/** พิกเซลที่โปร่งเกือบหมดนับเป็นพื้นแล้ว (เติมผ่านได้ ไม่ใช่สีอ้างอิง) */
const CLEAR = 8

const dist = (d: Uint8ClampedArray, i: number, c: Rgb) => {
  const r = d[i] - c[0]
  const g = d[i + 1] - c[1]
  const b = d[i + 2] - c[2]
  return Math.sqrt(r * r + g * g + b * b)
}

export const pixelColor = (img: Rgba, x: number, y: number): Rgb | null => {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return null
  const i = (Math.floor(y) * img.width + Math.floor(x)) * 4
  if (img.data[i + 3] < CLEAR) return null
  return [img.data[i], img.data[i + 1], img.data[i + 2]]
}

/**
 * สีพื้นหลังจากขอบรูป: พิกเซลทึบบนเส้นขอบทั้งสี่ด้าน ≥ 60% สีใกล้กัน (ระยะ ≤ 40) = สีพื้นเดียว → คืนสีเฉลี่ยกลุ่มนั้น
 * ไม่ได้ (ขอบหลายสี/โปร่งใสแล้ว) = null — ปุ่ม "อัตโนมัติ" ใช้ไม่ได้ ต้องคลิกเลือกสีเอง
 */
export function borderColor(img: Rgba): Rgb | null {
  const { data, width: w, height: h } = img
  const idx: number[] = []
  const step = Math.max(1, Math.floor((w + h) / 400))
  for (let x = 0; x < w; x += step) idx.push(x * 4, ((h - 1) * w + x) * 4)
  for (let y = 0; y < h; y += step) idx.push(y * w * 4, (y * w + w - 1) * 4)
  const opaque = idx.filter((i) => data[i + 3] >= 200)
  if (opaque.length < idx.length * 0.5) return null
  // หากลุ่มใหญ่สุดด้วยถังสีหยาบ 32 ระดับต่อช่อง แล้วเฉลี่ยพิกเซลที่ใกล้ถังนั้น
  const buckets = new Map<number, number>()
  let best = -1
  let bestN = 0
  for (const i of opaque) {
    const k = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)
    const n = (buckets.get(k) ?? 0) + 1
    buckets.set(k, n)
    if (n > bestN) { bestN = n; best = k }
  }
  const seed: Rgb = [((best >> 10) & 31) * 8 + 4, ((best >> 5) & 31) * 8 + 4, (best & 31) * 8 + 4]
  let r = 0, g = 0, b = 0, n = 0
  for (const i of opaque) {
    if (dist(data, i, seed) > 40) continue
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++
  }
  if (n < opaque.length * 0.6) return null
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
}

export interface RemoveOptions {
  /** สีพื้นที่จะลบ */
  color: Rgb
  /** ระยะ RGB (ดู `tolDistance`) */
  tol: number
  /** จุดเริ่มเติม (พิกเซล) — ไม่ใส่ + contiguous = เริ่มจากขอบรูปทุกจุดที่สีใกล้ (โหมดอัตโนมัติ) */
  seeds?: [number, number][]
  /** true = เฉพาะส่วนที่ติดกับจุดเริ่ม, false = ทุกพิกเซลที่สีใกล้ทั้งภาพ (รวมช่องในตัวอักษร) */
  contiguous: boolean
}

/** ลบพื้นตามตัวเลือก — คืน RGBA ใหม่ (ไม่แก้ของเดิม) และจำนวนพิกเซลที่ถูกลบ */
export function removeBackground(img: Rgba, opt: RemoveOptions): { image: Rgba; removed: number } {
  const { width: w, height: h } = img
  const src = img.data
  const out = new Uint8ClampedArray(src)
  const n = w * h
  const { color, tol } = opt
  const feather = featherDistance(tol)
  // 0 = ไม่ใช่พื้น, 1 = พื้น (ลบ)
  const bg = new Uint8Array(n)
  const near = (p: number) => src[p * 4 + 3] < CLEAR || dist(src, p * 4, color) <= tol
  if (!opt.contiguous) {
    for (let p = 0; p < n; p++) if (src[p * 4 + 3] >= CLEAR && dist(src, p * 4, color) <= tol) bg[p] = 1
  } else {
    const queue = new Int32Array(n)
    let head = 0
    let tail = 0
    const push = (p: number) => {
      if (bg[p] || !near(p)) return
      bg[p] = 1
      queue[tail++] = p
    }
    if (opt.seeds?.length) {
      for (const [x, y] of opt.seeds) {
        const xi = Math.floor(x), yi = Math.floor(y)
        if (xi >= 0 && yi >= 0 && xi < w && yi < h) push(yi * w + xi)
      }
    } else {
      for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x) }
      for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1) }
    }
    while (head < tail) {
      const p = queue[head++]
      const x = p % w
      if (x > 0) push(p - 1)
      if (x < w - 1) push(p + 1)
      if (p >= w) push(p - w)
      if (p < n - w) push(p + w)
    }
    // พิกเซลที่โปร่งอยู่แล้วไม่นับเป็นการลบใหม่
    for (let p = 0; p < n; p++) if (bg[p] && src[p * 4 + 3] < CLEAR) bg[p] = 2
  }
  let removed = 0
  for (let p = 0; p < n; p++) {
    if (bg[p] === 1) { out[p * 4 + 3] = 0; removed++ }
  }
  // ขอบนุ่ม (matting): แถบ 2 พิกเซลรอบพื้นที่ถูกลบ — สีพิกเซล C ที่อยู่บนเส้นตรงระหว่างสีพื้น B กับสีชิ้นงาน F
  // (F = เพื่อนบ้านทึบในรัศมี 2 ที่ต่างจากพื้นมากสุด) เป็นสีผสมของขอบ antialias/JPEG → ความทึบ a = |C−B| / |F−B|
  // แล้วแยกสีพื้นออก F' = B + (C−B)/a; สีที่ไม่อยู่บนเส้น (เช่นสีอ่อนของชิ้นงานเองติดพื้น) คงทึบ
  const band = new Uint8Array(n)
  let ring: Uint8Array = bg
  for (let pass = 0; pass < 2; pass++) {
    const next = new Uint8Array(n)
    for (let p = 0; p < n; p++) {
      if (ring[p] || bg[p] || band[p]) continue
      const x = p % w
      if ((x > 0 && ring[p - 1]) || (x < w - 1 && ring[p + 1]) || (p >= w && ring[p - w]) || (p < n - w && ring[p + w])) next[p] = 1
    }
    for (let p = 0; p < n; p++) if (next[p]) band[p] = 1
    ring = next
  }
  const edgeTol = tol + feather
  for (let p = 0; p < n; p++) {
    if (!band[p]) continue
    const i = p * 4
    if (src[i + 3] < CLEAR) continue
    const dC = dist(src, i, color)
    if (dC < edgeTol * 0.5) {
      // แทบเป็นสีพื้น (เลยเกณฑ์เล็กน้อย) — ลบไปเลย
      out[i + 3] = 0
      removed++
      continue
    }
    const x = p % w
    const y = (p - x) / w
    let fi = -1
    let dF = 0
    for (let yy = Math.max(0, y - 2); yy <= Math.min(h - 1, y + 2); yy++) {
      for (let xx = Math.max(0, x - 2); xx <= Math.min(w - 1, x + 2); xx++) {
        const q = yy * w + xx
        if (bg[q] || src[q * 4 + 3] < 200) continue
        const d = dist(src, q * 4, color)
        if (d > dF) { dF = d; fi = q * 4 }
      }
    }
    if (fi < 0 || dF <= dC + 8) continue
    const a = dC / dF
    // C ต้องใกล้เส้น B→F: ระยะจากจุดบนเส้นที่สัดส่วน a
    let off = 0
    for (let c = 0; c < 3; c++) {
      const e = src[i + c] - (color[c] + (src[fi + c] - color[c]) * a)
      off += e * e
    }
    if (Math.sqrt(off) > Math.max(24, dF * 0.18)) continue
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(color[c] + (src[i + c] - color[c]) / a)
    out[i + 3] = Math.round(src[i + 3] * a)
  }
  return { image: { data: out, width: w, height: h }, removed }
}

/** มีพิกเซลโปร่งใสบ้างหรือยัง (รูปเดิมทึบทั้งรูป = JPEG ได้, มีโปร่ง = ต้อง PNG) */
export function hasTransparency(img: Rgba): boolean {
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] < 255) return true
  return false
}
