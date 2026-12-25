import { storedStickerCut } from './stickerContour'
import { parseProject, type Project } from './project'

// นำเข้า/ส่งออก "งาน" หนึ่งชิ้นเป็นไฟล์ .genpkg.json — เพื่อสำรอง ย้ายเครื่อง หรือส่งให้ลูกค้า/โรงงานเปิดต่อ
// ไฟล์เป็นข้อมูลล้วน (parse ด้วย JSON.parse) ไม่ execute อะไร; นำเข้าแล้วสร้าง id ใหม่เสมอ กันชนกับงานที่มีอยู่

export const PROJECT_FILE_VERSION = 45 // 45: ชื่อกลุ่ม BaseEl.groupName · 44: ความสูงแถวตารางที่ตั้งไว้ BaseEl.cell.h · 43: สไตล์รูปภาพ ImageEl.tone/adjust/border/outline/fx · 42: BaseEl.cell (ช่องตารางแบบปกติ) · 41: ShapeEl.flat (หลายเหลี่ยมด้านแบนอยู่บน) · 40: ลายพื้นในรูปทรง ShapeEl.pattern/PathEl.pattern · 39: ขอบนอกแบบสติกเกอร์ ShapeEl.outline/PathEl.outline · 38: เงา/เรืองแสงรูปทรง ShapeEl.fx/PathEl.fx · 37: สไตล์เส้นขอบ dash short/dot · 36: รูปทรงเป็นรูเจาะ/หน้าต่าง cutout · 35: ขอบตรารูปทรง ShapeEl.edge · 34: เส้นรอบรูปเพิ่มของ path จากรวม/หักลบรูปร่าง PathEl.subpaths · 33: ไล่สีพื้นแพ็กเกจ fillGrad · 32: ไล่สีรอบจุด/ข้าวหลามตัด GradientDef.kind · 31: ไล่สีหลายจุด+ความทึบ GradientDef.stops · 30: มุมมนรูปทรง ShapeEl.radius · 29: ระยะตัดตก bleed · 28: ขวดหกเหลี่ยม vesselPolygon · 27: กล่องข้อความกว้างคงที่ TextEl.boxW · 26: ยืด/บีบข้อความ TextEl.sx · 25: text italic/underline · 17: เอฟเฟกต์ข้อความ TextEl.fx · 18: ระยะห่างตัวอักษร ls + ไล่สีตัวอักษร grad · 19: งานพิมพ์พิเศษ finish · 20: ระยะห่างระหว่างดวงสติกเกอร์ sheetGap · 21: รูปแบบถุงตั้งก้น K pouchStyle 'kseal' · 22: ขวดเหลี่ยม rectDepth · 23: ตำแหน่งจุกมุม pouchAddons.spoutAt · 24: รอยฉีกแยกจากซิป pouchAddons.tear
const APP_TAG = 'gen-package'

// รูปแบบไฟล์: ห่อ project ไว้ใน envelope มี app/schemaVersion เพื่อ migrate ได้ในอนาคต
interface ProjectFile {
  app: typeof APP_TAG
  schemaVersion: number
  exportedAt: number
  project: {
    name: string
    live: Project['live']
    qty: number
    fillColor: string | null
    fillImage?: Project['fillImage']
    fillGrad?: Project['fillGrad']
    labelStyle?: Project['labelStyle']
    neckH?: Project['neckH']
    rectDepth?: Project['rectDepth']
    vesselPolygon?: Project['vesselPolygon']
    shoulderH?: Project['shoulderH']
    shoulderStyle?: Project['shoulderStyle']
    labelBox?: Project['labelBox']
    capStyle?: Project['capStyle']
    capColor?: Project['capColor']
    bleed?: Project['bleed']
    pouchStyle?: Project['pouchStyle']
    zipper?: Project['zipper']
    pouchAddons?: Project['pouchAddons']
    vents?: Project['vents']
    stickerCut?: Project['stickerCut']
    decos: Project['decos']
    history: Project['history']
    histIdx: number
  }
}

// ชื่อไฟล์ปลอดภัยข้ามแพลตฟอร์ม — ตัดอักขระต้องห้ามของ Windows/POSIX ออก
/** ชื่องานที่ปลอดภัยสำหรับเป็นชื่อไฟล์ (ตัดอักขระต้องห้ามของ Windows/macOS) — ไม่มีชื่อ = fallback */
export function safeFileBase(name: string, fallback = 'งาน'): string {
  return name.trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60) || fallback
}

export function projectFileName(name: string): string {
  return `${safeFileBase(name)}.genpkg.json`
}

export function serializeProject(p: Project): string {
  const file: ProjectFile = {
    app: APP_TAG,
    schemaVersion: PROJECT_FILE_VERSION,
    exportedAt: Date.now(),
    // ไม่เก็บ id/updatedAt — ผู้นำเข้าจะกำหนดใหม่ (id ใหม่กันชน, เวลาแก้ = ตอนนำเข้า)
    project: {
      name: p.name,
      live: p.live,
      qty: p.qty,
      fillColor: p.fillColor,
      // เก็บเฉพาะเมื่อมีรูปพื้น — งานปกติ round-trip เหมือนเดิม
      ...(p.fillImage ? { fillImage: p.fillImage } : {}),
      ...(p.fillGrad ? { fillGrad: p.fillGrad } : {}),
      ...(p.labelStyle && p.labelStyle !== 'body' ? { labelStyle: p.labelStyle } : {}),
      ...(p.neckH !== undefined ? { neckH: p.neckH } : {}),
      ...(p.rectDepth !== undefined ? { rectDepth: p.rectDepth } : {}),
      ...(p.vesselPolygon ? { vesselPolygon: true } : {}),
      ...(p.shoulderH !== undefined ? { shoulderH: p.shoulderH } : {}),
      ...(p.shoulderStyle && p.shoulderStyle !== 'round' ? { shoulderStyle: p.shoulderStyle } : {}),
      ...(p.labelBox && Object.keys(p.labelBox).length ? { labelBox: p.labelBox } : {}),
      ...(p.capStyle && p.capStyle !== 'none' ? { capStyle: p.capStyle } : {}),
      ...(p.capColor ? { capColor: p.capColor } : {}),
      ...(p.bleed !== undefined ? { bleed: p.bleed } : {}),
      ...(p.pouchStyle && p.pouchStyle !== 'stand' ? { pouchStyle: p.pouchStyle } : {}),
      ...(p.zipper ? { zipper: true } : {}),
      ...(p.pouchAddons && Object.keys(p.pouchAddons).length ? { pouchAddons: p.pouchAddons } : {}),
      ...(p.vents && p.vents.on ? { vents: p.vents } : {}),
      ...(p.stickerCut && storedStickerCut(p.stickerCut) ? { stickerCut: p.stickerCut } : {}),
      decos: p.decos,
      history: p.history,
      histIdx: p.histIdx,
    },
  }
  return JSON.stringify(file, null, 2)
}

export type ImportResult =
  | { ok: true; project: Project; warnings: string[] }
  | { ok: false; error: string }

export function parseProjectFile(text: string, lang: 'th' | 'en' = 'th'): ImportResult {
  const M = (th: string, en: string) => (lang === 'en' ? en : th)
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: M('ไฟล์นี้ไม่ใช่ JSON ที่ถูกต้อง', 'This file is not valid JSON') }
  }
  if (typeof data !== 'object' || data === null) {
    return { ok: false, error: M('โครงสร้างไฟล์ไม่ถูกต้อง', 'The file structure is invalid') }
  }
  const o = data as Record<string, unknown>
  if (o.app !== APP_TAG) {
    return { ok: false, error: M('ไม่ใช่ไฟล์งานของ gen-package', 'This is not a gen-package project file') }
  }
  const ver = Number(o.schemaVersion)
  if (!Number.isFinite(ver) || ver > PROJECT_FILE_VERSION) {
    return {
      ok: false,
      error: M(`ไฟล์นี้มาจากเวอร์ชันใหม่กว่า (schema ${o.schemaVersion}) — อัปเดตแอปก่อนนำเข้า`, `This file comes from a newer version (schema ${o.schemaVersion}) — update the app before importing`),
    }
  }

  const src = o.project as Record<string, unknown> | undefined
  const p = parseProject(src, 0)
  if (!p) {
    return { ok: false, error: M('ข้อมูลงานเสียหายหรืออ้างถึงรูปแบบ/วัสดุที่ระบบไม่รู้จัก', 'The project data is damaged or refers to an unknown style/material') }
  }

  // parseProject ซ่อมค่าที่ผิดเงียบ ๆ (clamp ขนาดให้อยู่ในช่วง, ตัด history ที่ยาวเกิน)
  // เก็บรายการเตือนเท่าที่ตรวจได้ เพื่อบอกผู้ใช้ว่าไฟล์ต้นทางกับที่นำเข้าอาจไม่ตรงเป๊ะ
  // (รูปแบบ/วัสดุที่ไม่รู้จักจะทำให้ parseProject คืน null ไปแล้วข้างบน จึงไม่ต้องเตือนที่นี่)
  const warnings: string[] = []
  const srcSpec = (src?.live ?? {}) as Record<string, unknown>
  const clamped = (['W', 'D', 'H'] as const).filter(
    (k) => Number.isFinite(Number(srcSpec[k])) && Number(srcSpec[k]) !== p.live[k],
  )
  if (clamped.length) {
    warnings.push(M(`ขนาด ${clamped.join('/')} เกินช่วงที่รองรับ — ปรับให้อยู่ในช่วงแล้ว`, `Size ${clamped.join('/')} was out of range — adjusted to fit`))
  }
  const srcHist = Array.isArray(src?.history) ? src!.history.length : 0
  if (srcHist > p.history.length) {
    warnings.push(M(`ประวัติเวอร์ชันยาวเกิน — เก็บ ${p.history.length} เวอร์ชันล่าสุด`, `Version history was too long — kept the latest ${p.history.length}`))
  }

  // id/updatedAt ใหม่เสมอ แม้ไฟล์จะพก id มา — กันชนกับงานที่เปิดอยู่
  p.id = crypto.randomUUID()
  p.updatedAt = Date.now()
  return { ok: true, project: p, warnings }
}
