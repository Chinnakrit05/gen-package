import type { Dieline, Vec2 } from './types'
import { pathToPolylines } from './dxf'
import type { Guides } from './guides'
import { dimTextSize } from './templates/shared'
import { fileDimGap, fileDimTick, layoutFileDims } from './dimLayout'
import { hexToCmyk } from './designColors'

// Export dieline เป็น PDF สเกล 1:1 สำหรับพิมพ์ตรวจและส่งโรงงาน
//
// เขียน PDF เองแทนการลงไลบรารี เพราะไฟล์นี้มีแค่เส้นกับข้อความสั้น ๆ
// (ตัวแตกเส้นโค้งใช้ซ้ำจาก dxf.ts) การลง jspdf/pdf-lib จะบวม bundle
// หลายร้อย KB เพื่อฟีเจอร์ที่ไม่ได้ใช้เลย
//
// เลเยอร์: ใช้ Optional Content Group (OCG) ซึ่งเป็นเลเยอร์จริงของ PDF —
// Acrobat/Illustrator กดปิด-เปิดได้ ทำให้ปิดเลเยอร์ dims ก่อนส่งโรงงานได้
// เหมือนฝั่ง SVG ไม่ต้องมานั่งลบเส้นทีละเส้น
//
// หมายเหตุ: ป้าย ASCII ("W 80.8") ใช้ฟอนต์ Helvetica มาตรฐาน (base-14) จึงไม่ต้องฝังฟอนต์;
// ป้ายภาษาไทย ("รอบวง 207.3" ฯลฯ) Helvetica ไม่มีอักษร → ผู้เรียก (เบราว์เซอร์) render เป็นภาพ 1 บิต
// (`PdfTextMask`, ImageMask = ทาสีปัจจุบันเฉพาะจุดตัวอักษร พื้นโปร่ง) ส่งมาทาง dimMasks;
// ไม่มี mask (เช่นในเทสต์ node) → ตัดอักขระนอก ASCII ทิ้ง เหลือตัวเลข แทนการขึ้นเครื่องหมายคำถาม

const K = 72 / 25.4 // มม. → point (หน่วยของ PDF)

const n = (v: number) => (Math.abs(v) < 1e-6 ? 0 : v).toFixed(3)

// ไฟล์ผลิตใช้ CMYK (งานพิมพ์บรรจุภัณฑ์คิดสีเป็น CMYK) — แปลง RGB hex → C M Y K แบบตรง
// (ไม่มี ICC profile) พอสำหรับสีเส้น die-line/สีพื้นเวกเตอร์; โรงพิมพ์ที่ต้องการสีแม่นมาก
// ค่อยแปลงซ้ำด้วยโปรไฟล์ของตัวเอง ส่วนภาพลาย (raster) ยังเป็น RGB (canvas พ่น CMYK JPEG ไม่ได้)
// ใช้คู่กับ operator K (เส้น) / k (เติม) แทน RG / rg
// สูตรเดียวกับตารางสีในใบสเปก (designColors.hexToCmyk) — ค่า CMYK ที่โรงพิมพ์เห็นในใบสเปกตรงกับไฟล์ผลิต
const cmyk = (hex: string) => hexToCmyk(hex).map((v) => v.toFixed(3)).join(' ')

const CUT = '#e30613'
const CREASE = '#009640'
const DIM = '#1b6ea8'
const SAFE = '#1b6ea8'
const BLEED = '#c0158a'

// PDF string: หนี \ ( ) และตัดอักขระนอก ASCII ทิ้ง (Helvetica แสดงไม่ได้อยู่ดี)
// การคุม PDF ให้เป็น ASCII ล้วนยังทำให้ความยาวสตริง = จำนวนไบต์ ซึ่ง xref ต้องใช้
const pdfStr = (s: string) =>
  '(' + s.replace(/[\\()]/g, (c) => '\\' + c).replace(/[^\x20-\x7e]/g, '?') + ')'

// ความกว้างตัวอักษร Helvetica แบบประมาณ ใช้จัดข้อความให้อยู่กึ่งกลางเส้นบอกขนาด
const CHAR_W: Record<string, number> = { ' ': 0.278, '.': 0.278, ',': 0.278 }
const textWidth = (s: string, size: number) =>
  size * [...s].reduce((w, c) => w + (CHAR_W[c] ?? (/[A-Z]/.test(c) ? 0.7 : 0.556)), 0)

// ข้อความเป็นภาพ 1 บิต (แถวบน→ล่าง, 1 บิต/พิกเซล ชิดซ้าย เติมเต็มไบต์ท้ายแถว; 0 = หมึก)
// ขนาดจริงบนแผ่น มม. + ระยะใต้ baseline (descent) ใช้วางให้ baseline ตรงกับตำแหน่งข้อความเดิม
export interface PdfTextMask {
  w: number
  h: number
  bits: Uint8Array
  widthMm: number
  heightMm: number
  descentMm: number
}

// แปลง RGBA (จาก canvas) เป็นบิตแมสก์ 1 บิต: alpha ≥ threshold = หมึก (บิต 0)
export function packTextMask(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, threshold = 110): Uint8Array {
  const rowBytes = Math.ceil(w / 8)
  const out = new Uint8Array(rowBytes * h).fill(0xff)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] >= threshold) out[y * rowBytes + (x >> 3)] &= ~(0x80 >> (x & 7))
    }
  }
  return out
}

// RunLengthDecode (PDF): ไบต์ยาว 0..127 = คัดลอก n+1 ไบต์ถัดไป, 129..255 = ไบต์ถัดไปซ้ำ 257−n ครั้ง, 128 = จบ
// แมสก์ตัวอักษรเป็นพื้นว่างเสียส่วนใหญ่ บีบได้หลายเท่าโดยไม่ต้องใช้ zlib (ฟังก์ชันนี้ sync)
export function runLengthEncode(data: Uint8Array): Uint8Array {
  const out: number[] = []
  let i = 0
  while (i < data.length) {
    let run = 1
    while (i + run < data.length && run < 128 && data[i + run] === data[i]) run++
    if (run >= 2) {
      out.push(257 - run, data[i])
      i += run
      continue
    }
    const start = i
    while (i < data.length && i - start < 128 && !(i + 1 < data.length && data[i + 1] === data[i])) i++
    if (i === start) i++
    out.push(i - start - 1, ...data.subarray(start, i))
  }
  out.push(128)
  return Uint8Array.from(out)
}

export interface PdfArtwork {
  jpeg: Uint8Array
  w: number
  h: number
}

// เพลตสี spot หนึ่งชนิด: ชื่อ = ชื่อ Separation และชื่อเลเยอร์ (OCG); alt = สีสำรอง CMYK ตอนแสดงผล
export interface PdfSpotPlate {
  name: string
  alt: [number, number, number, number]
  loops: Vec2[][]
}

export function dielinePDFBytes(
  d: Dieline,
  withDims: boolean,
  artwork?: PdfArtwork,
  guides?: Guides | null,
  fillColor?: string | null,
  // หมึกขาวรอง (สติกเกอร์ฟิล์มใส): loop ปิดในพิกัดแผ่น เติมแบบ even-odd ด้วยสี spot "White"
  white?: Vec2[][] | null,
  // ภาพ 1 บิตของป้ายบอกขนาด (ลำดับตรง d.dims) — ป้ายที่เป็น null ใช้ Helvetica ตามเดิม
  dimMasks?: (PdfTextMask | null)[] | null,
  // เพลตงานพิมพ์พิเศษ (ฟอยล์/Spot UV/ปั๊ม): สี spot ต่อชนิด ทึบ 100% ตั้ง overprint (ไม่ลบหมึก CMYK ข้างใต้)
  spots?: PdfSpotPlate[] | null,
): Uint8Array {
  const dimSize = dimTextSize(d.width, d.height)
  // ป้ายหลบกัน + ขอบกระดาษพอดีป้าย (ลำดับเส้นเดิม จึงยังตรงกับ dimMasks)
  const laid = withDims ? layoutFileDims(d.dims, d.width, d.height, dimSize, dimMasks?.map((m) => m?.widthMm)) : null
  const pad = laid ? laid.pad : 5
  const pageW = (d.width + pad * 2) * K
  const pageH = (d.height + pad * 2) * K

  // พิกัดแผ่นคลี่ y ชี้ลง แต่ PDF y ชี้ขึ้น — พลิกแล้วเลื่อนตามระยะขอบ
  const tx = (x: number) => x + pad
  const ty = (y: number) => d.height - y + pad

  const strokeOf = (kind: 'cut' | 'crease') => {
    const parts: string[] = []
    for (const s of d.segments) {
      if (s.kind !== kind) continue
      for (const poly of pathToPolylines(s.d)) {
        if (poly.length < 2) continue
        parts.push(`${n(tx(poly[0].x))} ${n(ty(poly[0].y))} m`)
        for (let i = 1; i < poly.length; i++) {
          parts.push(`${n(tx(poly[i].x))} ${n(ty(poly[i].y))} l`)
        }
      }
    }
    return parts.length ? parts.join('\n') + '\nS' : ''
  }

  // แต่ละเลเยอร์ครอบด้วย q/Q เพื่อไม่ให้สี/เส้นประรั่วข้ามเลเยอร์
  const layer = (ocName: string, setup: string, body: string) =>
    body ? `q\n/OC /${ocName} BDC\n${setup}\n${body}\nEMC\nQ\n` : ''

  const cutBody = layer('OC1', `${cmyk(CUT)} K\n0.35 w\n1 J\n1 j`, strokeOf('cut'))
  const creaseBody = layer(
    'OC2',
    `${cmyk(CREASE)} K\n0.35 w\n1 J\n1 j\n[4 2.5] 0 d`,
    strokeOf('crease'),
  )

  let dimsBody = ''
  if (withDims) {
    const parts: string[] = []
    const size = dimSize
    const tk = fileDimTick(size)
    const gap = fileDimGap(size)
    for (const e of laid!.ext) parts.push(`${n(tx(e.a.x))} ${n(ty(e.a.y))} m\n${n(tx(e.b.x))} ${n(ty(e.b.y))} l`)
    for (const m of laid!.dims) {
      const vert = Math.abs(m.a.x - m.b.x) < 0.001
      const ax = tx(m.a.x)
      const ay = ty(m.a.y)
      const bx = tx(m.b.x)
      const by = ty(m.b.y)
      parts.push(`${n(ax)} ${n(ay)} m\n${n(bx)} ${n(by)} l`)
      // ขีดปลายทั้งสองข้าง ตั้งฉากกับเส้นบอกขนาด
      if (vert) {
        parts.push(`${n(ax - tk)} ${n(ay)} m\n${n(ax + tk)} ${n(ay)} l`)
        parts.push(`${n(bx - tk)} ${n(by)} m\n${n(bx + tk)} ${n(by)} l`)
      } else {
        parts.push(`${n(ax)} ${n(ay - tk)} m\n${n(ax)} ${n(ay + tk)} l`)
        parts.push(`${n(bx)} ${n(by - tk)} m\n${n(bx)} ${n(by + tk)} l`)
      }
    }
    const strokes = parts.length ? parts.join('\n') + '\nS' : ''

    const labels = laid!.dims
      .map((m, i) => {
        const vert = Math.abs(m.a.x - m.b.x) < 0.001
        const mx = tx((m.a.x + m.b.x) / 2 + (vert ? 0 : laid!.shift[i]))
        const my = ty((m.a.y + m.b.y) / 2 + (vert ? laid!.shift[i] : 0))
        const mask = dimMasks?.[i]
        if (mask) {
          // ภาพตัวอักษร: baseline วางที่เดียวกับข้อความ Helvetica (ห่างเส้น gap) จัดกึ่งกลางเส้นบอกขนาด
          const { widthMm: w, heightMm: h, descentMm: dsc } = mask
          return vert
            ? `q\n0 ${n(w)} ${n(-h)} 0 ${n(mx - gap + dsc)} ${n(my - w / 2)} cm\n/Dm${i} Do\nQ`
            : `q\n${n(w)} 0 0 ${n(h)} ${n(mx - w / 2)} ${n(my + gap - dsc)} cm\n/Dm${i} Do\nQ`
        }
        const label = m.label.replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim()
        const half = textWidth(label, size) / 2
        // แนวตั้งหมุนข้อความ 90° ให้อ่านจากล่างขึ้นบน (เมทริกซ์ 0 1 -1 0)
        const tm = vert
          ? `0 1 -1 0 ${n(mx - gap)} ${n(my - half)} Tm`
          : `1 0 0 1 ${n(mx - half)} ${n(my + gap)} Tm`
        return `BT\n/F1 ${n(size)} Tf\n${tm}\n${pdfStr(label)} Tj\nET`
      })
      .join('\n')

    dimsBody = layer('OC3', `${cmyk(DIM)} K\n${cmyk(DIM)} k\n0.25 w`, `${strokes}\n${labels}`)
  }

  // เลขวัตถุ: 1-5 คงที่ (catalog/pages/page/contents/font) จากนั้น OCG แล้วปิดท้ายด้วยภาพ
  const hasGuides = !!guides && (guides.safe.length > 0 || guides.bleed.length > 0)
  const hasFill = !!fillColor
  let num = 6
  const cutOCG = num++
  const creaseOCG = num++
  const dimsOCG = withDims ? num++ : 0
  const artOCG = artwork ? num++ : 0
  const guidesOCG = hasGuides ? num++ : 0
  const fillOCG = hasFill ? num++ : 0
  const hasWhite = !!white && white.some((l) => l.length >= 3)
  const whiteOCG = hasWhite ? num++ : 0
  // ชื่อ spot ใน PDF เป็น name object — ตัดอักขระที่ต้อง escape ออก (ชื่อของเราเป็น ASCII อยู่แล้ว)
  const plates = (spots ?? [])
    .filter((p) => p.loops.some((l) => l.length >= 3))
    .map((p) => ({ ...p, name: p.name.replace(/[^A-Za-z0-9_.-]/g, '_') }))
  const spotOCGs = plates.map(() => num++)
  const imgNum = artwork ? num++ : 0
  // ภาพป้ายไทย (เฉพาะเมื่อมีเลเยอร์ dims)
  const maskNums = (withDims ? d.dims : []).map((_, i) => (dimMasks?.[i] ? num++ : 0))
  const lastObj = num - 1

  // เลเยอร์สีพื้น: เติมสีลง polygon ของทุกแผงจริง (ล่างสุด) — vector
  let fillBody = ''
  if (hasFill && fillColor) {
    const parts: string[] = [`${cmyk(fillColor)} k`]
    for (const p of d.panels) {
      if (p.outline.length < 3) continue
      parts.push(`${n(tx(p.outline[0].x))} ${n(ty(p.outline[0].y))} m`)
      for (let i = 1; i < p.outline.length; i++) {
        parts.push(`${n(tx(p.outline[i].x))} ${n(ty(p.outline[i].y))} l`)
      }
      parts.push('h')
    }
    parts.push('f')
    fillBody = `q\n/OC /OCf BDC\n${parts.join('\n')}\nEMC\nQ\n`
  }

  // เลเยอร์หมึกขาว: สี spot (Separation) ชื่อ White แยกเพลตได้ใน RIP — สีสำรองตอนแสดงผลเป็นฟ้าอ่อน
  // ให้มองเห็นบนจอ (ขาวบนพื้นขาวจะมองไม่เห็น) วาดล่างสุด ใต้สีพื้นและลาย เหมือนลำดับพิมพ์จริง
  let whiteBody = ''
  if (hasWhite && white) {
    const parts: string[] = ['/CSW cs', '1 scn']
    for (const l of white) {
      if (l.length < 3) continue
      parts.push(`${n(tx(l[0].x))} ${n(ty(l[0].y))} m`)
      for (let i = 1; i < l.length; i++) parts.push(`${n(tx(l[i].x))} ${n(ty(l[i].y))} l`)
      parts.push('h')
    }
    parts.push('f*')
    whiteBody = `q\n/OC /OCw BDC\n${parts.join('\n')}\nEMC\nQ\n`
  }

  // เลเยอร์งานพิมพ์พิเศษ: เหนือลาย ใต้เส้นตัด — /GSop เปิด overprint ให้ RIP ไม่เจาะหมึก CMYK ใต้เพลต
  // (Spot UV/ปั๊มทำบนงานพิมพ์ ต้องคงหมึกไว้; ฟอยล์ไม่มีหมึกใต้อยู่แล้วเพราะชิ้นฟอยล์ไม่อยู่ในภาพลาย)
  const spotBody = plates
    .map((p, i) => {
      const parts: string[] = ['/GSop gs', `/CSs${i} cs`, '1 scn']
      for (const l of p.loops) {
        if (l.length < 3) continue
        parts.push(`${n(tx(l[0].x))} ${n(ty(l[0].y))} m`)
        for (let k = 1; k < l.length; k++) parts.push(`${n(tx(l[k].x))} ${n(ty(l[k].y))} l`)
        parts.push('h')
      }
      parts.push('f*')
      return `q\n/OC /OCs${i} BDC\n${parts.join('\n')}\nEMC\nQ\n`
    })
    .join('')

  // เลเยอร์ไกด์: safe (น้ำเงินประ ปิด polygon) + bleed (ม่วงประ เฉพาะขอบนอก)
  // เปลี่ยนสี/เส้นประกลางเลเยอร์ได้เพราะ state ค้างอยู่ใน q/Q เดียวกัน
  let guideBody = ''
  if (hasGuides && guides) {
    const parts: string[] = [`${cmyk(SAFE)} K`, '0.3 w', '[2 2] 0 d']
    for (const poly of guides.safe) {
      if (poly.length < 3) continue
      parts.push(`${n(tx(poly[0].x))} ${n(ty(poly[0].y))} m`)
      for (let i = 1; i < poly.length; i++) {
        parts.push(`${n(tx(poly[i].x))} ${n(ty(poly[i].y))} l`)
      }
      parts.push('h')
    }
    parts.push('S')
    parts.push(`${cmyk(BLEED)} K`, '[3 2] 0 d')
    for (const line of guides.bleed) {
      if (line.length < 2) continue
      parts.push(`${n(tx(line[0].x))} ${n(ty(line[0].y))} m`)
      for (let i = 1; i < line.length; i++) parts.push(`${n(tx(line[i].x))} ${n(ty(line[i].y))} l`)
    }
    parts.push('S')
    guideBody = `q\n/OC /OCg BDC\n${parts.join('\n')}\nEMC\nQ\n`
  }

  // เลเยอร์ artwork วาดก่อน (ล่างสุด) ให้เส้น cut/crease โชว์ทับเป็นไกด์
  // ภาพครอบพื้นที่แผ่น [pad, pad+width] × [pad, pad+height] ในหน่วย มม. (อยู่ใน K space)
  const artBody = artwork
    ? `q\n/OC /OCa BDC\n${n(d.width)} 0 0 ${n(d.height)} ${n(pad)} ${n(pad)} cm\n/Im0 Do\nEMC\nQ\n`
    : ''

  // ทั้งหน้าอยู่ในระบบ มม. โดยสเกลครั้งเดียวที่นี่ ตัวเลขในสตรีมจึงอ่านเป็น มม. ตรง ๆ
  const stream = `q\n${n(K)} 0 0 ${n(K)} 0 0 cm\n${whiteBody}${fillBody}${artBody}${spotBody}${cutBody}${creaseBody}${guideBody}${dimsBody}Q\n`

  const ocgRefs: string[] = [`${cutOCG} 0 R`, `${creaseOCG} 0 R`]
  if (dimsOCG) ocgRefs.push(`${dimsOCG} 0 R`)
  if (artOCG) ocgRefs.push(`${artOCG} 0 R`)
  if (guidesOCG) ocgRefs.push(`${guidesOCG} 0 R`)
  if (fillOCG) ocgRefs.push(`${fillOCG} 0 R`)
  if (whiteOCG) ocgRefs.push(`${whiteOCG} 0 R`)
  for (const o of spotOCGs) ocgRefs.push(`${o} 0 R`)
  const ocgList = ocgRefs.join(' ')

  const props: string[] = [`/OC1 ${cutOCG} 0 R`, `/OC2 ${creaseOCG} 0 R`]
  if (dimsOCG) props.push(`/OC3 ${dimsOCG} 0 R`)
  if (artOCG) props.push(`/OCa ${artOCG} 0 R`)
  if (guidesOCG) props.push(`/OCg ${guidesOCG} 0 R`)
  if (fillOCG) props.push(`/OCf ${fillOCG} 0 R`)
  if (whiteOCG) props.push(`/OCw ${whiteOCG} 0 R`)
  spotOCGs.forEach((o, i) => props.push(`/OCs${i} ${o} 0 R`))
  const sep = (name: string, c1: number[]) =>
    `[/Separation /${name} /DeviceCMYK << /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [${c1.join(' ')}] /N 1 >>]`
  const csEntries = [
    ...(hasWhite ? [`/CSW ${sep('White', [0.45, 0, 0.05, 0])}`] : []),
    ...plates.map((p, i) => `/CSs${i} ${sep(p.name, p.alt)}`),
  ]
  const cs = csEntries.length ? ` /ColorSpace << ${csEntries.join(' ')} >>` : ''
  const gs = plates.length ? ' /ExtGState << /GSop << /Type /ExtGState /OP true /op true /OPM 1 >> >>' : ''
  const xobjEntries = [
    ...(artwork ? [`/Im0 ${imgNum} 0 R`] : []),
    ...maskNums.flatMap((m, i) => (m ? [`/Dm${i} ${m} 0 R`] : [])),
  ]
  const xobj = xobjEntries.length ? ` /XObject << ${xobjEntries.join(' ')} >>` : ''

  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  let len = 0
  const push = (c: string | Uint8Array) => {
    const b = typeof c === 'string' ? enc.encode(c) : c
    parts.push(b)
    len += b.length
  }
  const offsets: number[] = []
  const obj = (body: string) => {
    offsets.push(len)
    push(body)
  }

  // คอมเมนต์ไบต์สูงหลัง header บอกเครื่องมือว่าไฟล์มีข้อมูล binary
  push('%PDF-1.5\n%\xE2\xE3\xCF\xD3\n')
  obj(
    `1 0 obj\n<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [${ocgList}] ` +
      `/D << /Order [${ocgList}] /ON [${ocgList}] >> >> >>\nendobj\n`,
  )
  obj('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n')
  obj(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pageW)} ${n(pageH)}] ` +
      `/Contents 4 0 R /Resources << /Font << /F1 5 0 R >>${xobj}${cs}${gs} /Properties << ${props.join(' ')} >> >> >>\nendobj\n`,
  )
  obj(`4 0 obj\n<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}endstream\nendobj\n`)
  obj('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n')
  obj(`${cutOCG} 0 obj\n<< /Type /OCG /Name ${pdfStr('cut')} >>\nendobj\n`)
  obj(`${creaseOCG} 0 obj\n<< /Type /OCG /Name ${pdfStr('crease')} >>\nendobj\n`)
  if (dimsOCG) obj(`${dimsOCG} 0 obj\n<< /Type /OCG /Name ${pdfStr('dims')} >>\nendobj\n`)
  if (artOCG) obj(`${artOCG} 0 obj\n<< /Type /OCG /Name ${pdfStr('artwork')} >>\nendobj\n`)
  if (guidesOCG) obj(`${guidesOCG} 0 obj\n<< /Type /OCG /Name ${pdfStr('guides')} >>\nendobj\n`)
  if (fillOCG) obj(`${fillOCG} 0 obj\n<< /Type /OCG /Name ${pdfStr('fill')} >>\nendobj\n`)
  if (whiteOCG) obj(`${whiteOCG} 0 obj\n<< /Type /OCG /Name ${pdfStr('White')} >>\nendobj\n`)
  spotOCGs.forEach((o, i) => obj(`${o} 0 obj\n<< /Type /OCG /Name ${pdfStr(plates[i].name)} >>\nendobj\n`))
  if (artwork) {
    offsets.push(len)
    push(
      `${imgNum} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${artwork.w} /Height ${artwork.h} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${artwork.jpeg.length} >>\nstream\n`,
    )
    push(artwork.jpeg)
    push('\nendstream\nendobj\n')
  }
  maskNums.forEach((m, i) => {
    const mask = dimMasks?.[i]
    if (!m || !mask) return
    const data = runLengthEncode(mask.bits)
    offsets.push(len)
    push(
      `${m} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${mask.w} /Height ${mask.h} ` +
        `/ImageMask true /BitsPerComponent 1 /Filter /RunLengthDecode /Length ${data.length} >>\nstream\n`,
    )
    push(data)
    push('\nendstream\nendobj\n')
  })

  const xrefPos = len
  let xref = `xref\n0 ${lastObj + 1}\n0000000000 65535 f \n`
  for (const off of offsets) xref += `${String(off).padStart(10, '0')} 00000 n \n`
  push(xref)
  push(`trailer\n<< /Size ${lastObj + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`)

  const out = new Uint8Array(len)
  let p = 0
  for (const part of parts) {
    out.set(part, p)
    p += part.length
  }
  return out
}
