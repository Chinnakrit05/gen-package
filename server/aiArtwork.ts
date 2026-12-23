// AI ออกแบบ "หน้าตา" ลงบน template ที่มี: คำสั่ง + รูปอ้างอิง + โลโก้ → แผนงานศิลป์ (src/core/aiArtwork) → client แปลงเป็น Deco
// วงรอบร่วมของ local และ cloud ตรวจทั้งผังแผง เลเยอร์หลังจัดวาง และภาพแนบ ภายใน MAX_ROUNDS
// เฉพาะ HTTP handler ท้ายไฟล์ที่เปิดแค่ local dev (isLegacyAiRouteEnabled)
import type { IncomingMessage, ServerResponse } from 'node:http'
import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import Anthropic from '@anthropic-ai/sdk'
import {
  ART_MIN_TEXT_MM,
  ART_SAFE_MM,
  ARTWORK_SCHEMA,
  checkArtworkPlan,
  compileArtworkPlan,
  describeArtIssues,
  parseArtworkPlan,
  type ArtFrontZone,
  type ArtIssue,
  type ArtworkPlan,
  type PanelBox,
} from '../src/core/aiArtwork'
import { FONTS } from '../src/core/artwork'
import type { ArtworkContext } from '../src/core/artworkContext'
import { reviewArtwork } from '../src/core/artworkReview'
import { describeArtworkContext, parseArtworkContext } from './artworkContext'
import { addAiUsage, isAiModelChoice, type AiModelChoice, type AiUsageReport } from '../shared/contracts/aiModels'
import { getMaterial, MATERIALS } from '../src/core/materials'
import { PRESETS } from '../src/core/presets'
import {
  boxSpecModelOptions,
  cliEnv,
  extractJson,
  hasClaudeCli,
  parseImage,
  readBody,
  resolveClaudeBin,
  send,
  SERVER_FALLBACK_BETA,
  type ClaudeUsage,
  type RefImage,
} from './boxSpec'
import { DEFAULT_AI_MODEL } from './config'
import { isLegacyAiRouteEnabled } from './http/legacyAiGuard'
import { readRequestApiKey } from './modules/ai/requestApiKey'
import { ARTWORK_MOTIF_GUIDE, expandArtworkMotifs } from './artworkMotifs'

const execFileP = promisify(execFile)

export const MAX_ROUNDS = 2
const MAX_TOKENS = 10_000
const COMPACT_TOKENS = 5_000
const COMPACT_TIMEOUT_MS = 80_000
const LOCAL_ARTWORK_LIMITS = { timeoutMs: 130_000, maxRetries: 0, budgetMs: 220_000 }
export const MAX_IMAGES = 4
const MAX_PANELS = 80

export type ImageRole = 'reference' | 'logo' | 'product'
const imageLabel: Record<ImageRole, string> = { reference: 'รูปอ้างอิงสไตล์', logo: 'โลโก้ของลูกค้า', product: 'ภาพสินค้าจริง' }
export interface ArtworkImage extends RefImage {
  role: ImageRole
  assetId?: string // เฉพาะ logo / product ใช้แทนรูปจริงตอนแปลง (src "asset:<id>")
  aspect?: number
  note?: string
}

export interface ArtworkRequest {
  prompt: string
  kind: 'box' | 'vessel' | 'pouch'
  template: string
  materialId: string
  box: { W: number; D: number; H: number }
  sheet: { w: number; h: number }
  panels: PanelBox[]
  fillColor: string | null
  existing: number // จำนวนชิ้นงานเดิม (0 = งานว่าง)
  context?: ArtworkContext
  previousBrief?: string
  images: ArtworkImage[]
  front?: ArtFrontZone | null // ภาชนะทรงกระบอก: ช่วงด้านหน้าที่อ่านได้ตรง (client คำนวณจาก labelFrontZone)
  // รุ่นที่ผู้ทดสอบเลือก (ช่วงพัฒนา) — route เป็นคนตัดสินว่าจะใช้หรือไม่ (cloud: isAiModelChoiceEnabled; production ไม่ใช้)
  model?: AiModelChoice
}

export interface ArtworkRound {
  attempt: number
  plan: ArtworkPlan | null
  issues: ArtIssue[]
  ok: boolean
}

export interface ArtworkResult {
  ok: boolean
  plan: ArtworkPlan | null
  issues: ArtIssue[]
  rounds: ArtworkRound[]
  model: string
  mock: boolean
  // โทเคนจริง + ค่าใช้จ่ายรวมทุกรอบ (เฉพาะ backend api ช่วงพัฒนา — CLI/จำลองไม่มี)
  usage?: AiUsageReport | null
}

// raw = JSON ที่แกะได้ (null = คำตอบไม่มี JSON object → designArtwork ส่งกลับให้แก้เป็นรอบถัดไป), text = คำตอบดิบไว้เล่นซ้ำในรอบแก้
export type AskArtwork = (messages: Anthropic.MessageParam[], compact?: boolean) => Promise<{ raw: unknown; model: string; text?: string }>

// โมเดลตอบกลับมาแต่ใช้ไม่ได้ (refusal / ถูกตัดที่ max_tokens) — cloud แยก refusal ไว้บอกผู้ใช้ให้ปรับคำขอ และคืนเครดิต
// (คำตอบที่ไม่มี JSON ไม่ใช่ error: คืน raw null ให้วงรอบส่งกลับไปแก้)
export class ArtworkResponseError extends Error {
  constructor(readonly reason: 'refusal' | 'max_tokens', message: string) {
    super(message)
    this.name = 'ArtworkResponseError'
  }
}

// หมดงบเวลารวมทุกรอบ (cloud) ก่อนเริ่มรอบถัดไป — designArtwork คืนแบบล่าสุดที่มีแทนการล้มทั้งคำขอ
export class ArtworkDeadlineError extends Error {
  constructor() {
    super('หมดเวลาออกแบบ')
    this.name = 'ArtworkDeadlineError'
  }
}

// A single attempt ran out of time. The caller may still have time for a
// shorter retry, unlike an exhausted request deadline.
export class ArtworkAttemptTimeout extends Error {
  constructor() {
    super('หมดเวลาออกแบบในรอบนี้')
    this.name = 'ArtworkAttemptTimeout'
  }
}

// รอบหนึ่งต้องมีเวลาอย่างน้อยเท่านี้ ไม่งั้นไม่เริ่ม (เริ่มแล้วโดน timeout = เสียเงินเปล่า)
const MIN_ROUND_MS = 45_000

export interface ApiAskLimits {
  timeoutMs: number
  maxRetries: number
  deadlineMs?: number // epoch ms: งบเวลารวมทุกรอบ (cloud ต้องจบก่อน maxDuration ของ function)
}

function attemptTimeout(timeoutMs: number, deadlineMs: number | undefined, compact: boolean): number {
  const remaining = deadlineMs === undefined ? Infinity : deadlineMs - Date.now()
  if (remaining < MIN_ROUND_MS) throw new ArtworkDeadlineError()
  return Math.min(timeoutMs, remaining, compact ? COMPACT_TIMEOUT_MS : Infinity)
}

const COMPACT_RETRY = 'ตอบแบบกระชับในรอบนี้ ใช้ไม่เกิน 24 ชิ้น รักษาขอบเขตงาน รูปสินค้า โลโก้ และชื่อที่ให้ไว้ ใช้ pattern, motif หรือ preset แทน SVG ยาว ตอบ JSON ให้ครบและปิดวงเล็บ'

export const ARTWORK_SYSTEM = `คุณคือนักออกแบบกราฟิกบรรจุภัณฑ์มืออาชีพ หน้าที่คือออกแบบ "หน้าตา" (ลาย ข้อความ โลโก้ ภาพประกอบ) ลงบนแผ่นคลี่ของบรรจุภัณฑ์
ที่ลูกค้าเลือกไว้แล้ว โดยเขียนเป็น JSON ตาม schema ที่ระบบกำหนด (แผนงานศิลป์) — คุณไม่ต้องรู้ผังแผ่นคลี่ ระบบให้ "รายการแผง" พร้อมขนาดและบทบาท
ทุกชิ้นงานอ้างแผงด้วย panel id และพิกัด x,y เป็น มม. จากมุมซ้ายบนของแผงนั้น ระบบจะวางลงแผ่นคลี่ วัดความกว้างข้อความด้วยฟอนต์จริง
ตัดบรรทัด/ย่อชิ้นที่ล้นแผง และกันระยะขอบ ${ART_SAFE_MM} มม. ให้เอง

## ชิ้นงาน (elements เรียงจากชั้นล่างสุดขึ้นบน: แถบสี/พื้น ก่อน แล้วค่อยรูปและข้อความ)
- text: ข้อความ (หลายบรรทัดด้วย \\n) size = ความสูงตัวอักษร มม. (ชื่อแบรนด์บนหน้ากล่อง 10-18, ชื่อสินค้า 6-10, ข้อมูล 3-4, เล็กสุด ${ART_MIN_TEXT_MM})
  anchor: "center" ทำให้ x เป็นจุดกึ่งกลางข้อความ (จัดกลางแผง: x = กว้างแผง/2) · font: ${FONTS.map((f) => `${f.id} (${f.nameTh})`).join(', ')}
  weight "700" = หนา · ls ระยะห่างตัวอักษร % · grad ไล่สีตัวอักษร · fx เอฟเฟกต์ (drop/background/hollow/splice/double/echo/glow/long) ใช้พอประมาณ
  curve ใช้ได้เฉพาะข้อความอังกฤษ/ตัวเลข (ภาษาไทยห้าม สระจะหลุด)
- shape: rect/ellipse/line/triangle/polygon/star — แถบสี กรอบ เส้นคั่น พื้นหลังป้าย (fill/stroke เป็น #rrggbb หรือ none, grad ไล่สีได้)
- image: src เป็นหนึ่งใน
  · "motif:<id>:<#พื้น>:<#สีภาพ>:<#สีเส้น>" ภาพวาดละเอียดพร้อมใช้ เปลี่ยนสีให้เข้ากับงานได้ ใช้แทน SVG ยาวเมื่อภาพเหมาะกับโจทย์
${ARTWORK_MOTIF_GUIDE}
  · "preset:<id>:<#สี>" ลายจากไลบรารี: ${PRESETS.map((p) => `${p.id} (${p.nameTh})`).join(', ')}
  · "asset:<id>" ใช้ได้เฉพาะ id ที่ให้มาเท่านั้น ใช้รูปสินค้าจริงเป็นภาพหลัก รักษาสัดส่วนและสีสินค้า โลโก้ต้องเห็นครบ ห้ามใส่ฟิลเตอร์หรือครอปโลโก้
  · "svg:<svg viewBox=\\"0 0 W H\\">…</svg>" ภาพเวกเตอร์ที่คุณวาดเอง (ภาพหลัก ไอคอน ลายประดับ บาร์โค้ดจำลอง) ใช้ path/rect/circle/ellipse/polygon/
    linearGradient ได้ ห้าม script/style/image/use/ลิงก์ภายนอก ใช้กับภาพเฉพาะที่ไม่มี motif เหมาะสม ใช้ path กระชับและไม่เกินประมาณ 1,500 ตัวอักษรต่อรูป
  w = กว้าง มม. (ละ h เพื่อรักษาสัดส่วนรูป คิดความสูงจริง w / aspect ก่อนวางข้อความถัดไป)
- path: รูปวาดเองจากจุด anchors (0..1 ในกรอบ w×h) สำหรับเส้นโค้ง/คลื่น/รูปปิดง่าย ๆ
- nutrition: ตารางโภชนาการแบบ อย. (ใช้กับอาหาร/เครื่องดื่ม) ความสูงระบบคำนวณเอง (~1.2×w)
- ทุกชิ้นมี rot (องศา), opacity, finish (ฟอยล์ทอง/เงิน/โรสโกลด์, spot UV, ปั๊มนูน/จม — ใช้กับชื่อแบรนด์หรือตราเท่านั้น ถ้าเหมาะกับงานพรีเมียม)
- fillColor = สีพื้นทั้งแพ็กเกจ; background = SVG ยืดคลุมทั้งแผ่น (ลายพื้น/ไล่สี) ใส่เมื่อต้องการพื้นที่ไม่ใช่สีเรียบ

## เลือกเครื่องมือตามโจทย์ ใช้เลเยอร์ที่แก้ต่อได้ใน PackIt
- ภาพถ่ายปรับแสงและน้ำหนักด้วย adjust (bright,contrast,sat,temp ช่วง -100..100 เริ่มทีละ 5–12) คงสีจริงของสินค้ายกเว้นเมื่อขอเปลี่ยน
  ภาพประกอบใช้ tone แบบ warm/vintage/mono/sepia หรือ duo ตามพาเลต เช่น {"kind":"duo","color":"#143748","color2":"#ffedcd"} มืดไปสว่าง
  กำหนดสีไอคอนผ่าน preset เลือกกรอบ frame เช่น arch หรือ circle กับ border เส้นบาง 0.3–0.7 มม. เฉพาะภาพที่ครอปได้
- ภาพตัดพื้นหลังใช้ outline เช่น {"color":"#fff8ea","width":1} ตามขอบจริง รูปพื้นทึบใช้กรอบแทน อย่าสัญญาว่าลบพื้นหลัง
  เงาอ่อนใช้ fx เช่น {"kind":"drop","color":"#14283f","dist":1,"angle":60,"blur":1,"alpha":22} แสง glow เหมาะกับงานนีออน
  ใช้ได้กับภาพ รูปทรง และ path เว้นที่ให้ขอบและเงา หลีกเลี่ยงเอฟเฟกต์ซ้อนกันหรือใช้ร่วมกับ finish
- ทำลายซ้ำด้วย pattern บนรูปทรงหรือ path ปิด เช่น {"kind":"stripes","color":"#d45e31","size":4,"angle":35} บนแถบข้าง
  ลาย dots/grid/checker ใช้เป็นจังหวะรอง เลือกความต่างสีต่ำเมื่ออยู่ใต้เนื้อหา มุมมนใช้ radius เส้นประใช้ dash แบบ short หรือ dot
  อย่าวาดตัวอักษรลง SVG ชื่อและข้อมูลต้องเป็น text แยกชั้น ตั้ง name ให้รู้หน้าที่ของแต่ละชั้น

## หลักการออกแบบ
- อ่านโจทย์ล่าสุดเป็นหลัก เลือกบุคลิกให้ตรงสินค้า ราคาและผู้ซื้อ จากนั้นเลือกจุดเด่นเพียงหนึ่งอย่างที่ยังจำได้เมื่อมองภาพย่อ
  ทำลำดับการอ่านจากระยะชั้นวางถึงระยะถือในมือ ใช้แกนจัดแนวและช่องไฟซ้ำทั้งงาน เลือกฟอนต์ไม่เกินสองตระกูล
  งานสดอาจใช้ตัวพิมพ์ใหญ่เยื้องแกนกับภาพตัดขอบ งานสงบอาจใช้พื้นที่ว่างกับเส้นวาดเฉพาะสินค้า เลือกองค์ประกอบใหม่ตามบรีฟ
  ไม่บังคับทุกงานให้เป็นตราวงกลม หัวกลาง ภาพกลาง แถบล่าง ใช้ชิ้นตกแต่งเท่าที่ช่วยสื่อสินค้า
- อ่านบทบาทของแผงจากรายการที่ระบบให้: ผนังหน้า = ชื่อแบรนด์ ชื่อสินค้า สโลแกน ภาพหลัก ปริมาณสุทธิ · ผนังหลัง = ส่วนประกอบ วิธีใช้/เก็บ ผู้ผลิต
  บาร์โค้ด เลขทะเบียน · ผนังข้าง = จุดขาย/ตารางโภชนาการ · ฝา = แบรนด์ซ้ำเล็ก ๆ · ปีกทากาว ห้ามวาง · ลิ้นกันฝุ่น/ลิ้นเสียบ วางได้แค่ลายพื้น
- ฉลากขวด/หลอด (แผง label): ด้านหน้าอยู่กึ่งกลางความกว้างของฉลาก ด้านหลังอยู่สองข้าง (ซ้าย-ขวาสุดคือหลังขวด) · ถุง: แผง front/back แยก หรือ film ผืนเดียว
- ใช้สีไม่เกิน 3-4 สี มีลำดับชั้นชัด (ใหญ่-กลาง-เล็ก) เว้นที่ว่าง ไม่ยัดจนแน่น ตัวอักษรสีตัดกับพื้นให้อ่านออก
- งานทั้งแพ็กเกจให้เก็บผนังหลังและข้างที่มีพื้นที่จริงด้วย ทำกริดข้อมูลหลังให้หัวข้อและเนื้อหาตรงแนวเดียวกัน
  นำรูปทรงหรือเส้นจากด้านหน้ามาต่อยอดที่ด้านข้าง ให้แถบต่อระดับเดียวกันเมื่อพับ ข้างแคบทำลายแทนการบีบตัวหนังสือ
  ใช้ถ้อยคำสั้นตามประเภทสินค้า ไม่ใส่ตารางอาหารบนกล่องสินค้าทั่วไป ไม่เอาประโยคสั่งงานไปพิมพ์ลงชิ้นงาน
- เมื่อ motif ตรงกับโจทย์ ใช้สีที่เห็นเส้นชัด เช่น งานสวนหลังฝนใช้ rain-window คู่กับ leaf-panel ด้านข้าง
  งานอื่นให้คิดภาพจากวัตถุดิบ รูปทรงสินค้า หรืออักษรย่อแบรนด์ อย่าใช้ภาพสวนหรือสีตัวอย่างซ้ำโดยไม่มีเหตุผล
- ตัวอย่างชิ้นภาพที่สมบูรณ์: {"type":"image","panel":"front","x":14,"y":35,"w":56,"src":"motif:rain-window:#14283f:#257d78:#d7ae6a"}
- ก่อนตอบตรวจแต่ละแผงโดยใช้ขนาดจริง คิดความสูง text = จำนวนบรรทัด × size × lh (ปกติ 1.25) เผื่อสระไทยและช่องไฟ
  ตรวจว่าข้อความอ่านได้ ไม่ทับกัน ไม่ถูกป้ายทึบบัง และภาพหรือโลโก้ไม่ตกคร่อมรอยพับ แนวซีล หรือรูเจาะ
- เส้นคั่นใช้สี่เหลี่ยมบางเติมสีหรือ shape line ที่กำหนด stroke และ strokeW ให้ชัดเจน
- ข้อมูลที่ต้องถูกต้องตามกฎหมาย (เลข อย., บาร์โค้ด GS1, ส่วนประกอบจริง, ที่อยู่ผู้ผลิต) ถ้าลูกค้าไม่ได้ให้ ให้ใส่เป็นช่องกรอก เช่น "เลขสารบบอาหาร: [กรอก]"
  ห้ามแต่งตัวเลข คำเคลม ใบรับรอง หรือค่าโภชนาการขึ้นเอง ใช้ [กรอกข้อมูลโภชนาการ] เมื่อยังไม่มีข้อมูลจริง
  หากต้องวางบาร์โค้ดจำลองให้เขียนกำกับว่า "ตัวอย่างบาร์โค้ด"
- รูปอ้างอิงให้ใช้เป็นแนวทางโทนสี อารมณ์ และตัวอักษรเท่านั้น ห้ามลอกยกมา วางโลโก้และรูปสินค้าตามคำกำกับแต่ละรูป
- งานใหม่ปกติใช้ 8–40 ชิ้นตามจำนวนแผงและโจทย์ งานเพิ่มต่อส่งเฉพาะชิ้นที่ขอ ตั้ง id สื่อความหมาย

## วิธีตอบ
- ตอบ JSON ตาม schema เท่านั้น ถ้าได้รายการข้อผิดพลาดกลับมา ให้ส่ง JSON ฉบับแก้แล้ว "ทั้งฉบับ"
- explanation: อธิบายเป็นภาษาไทยสั้น ๆ ว่าตัดสินใจออกแบบอะไรเพื่ออะไร และบอกสิ่งที่ลูกค้าต้องกรอกเอง ห้ามอ้างว่าเห็นผลเรนเดอร์หรือผ่านการตรวจพิมพ์แล้ว`

const KIND_TH: Record<ArtworkRequest['kind'], string> = { box: 'กล่อง', vessel: 'ฉลากภาชนะ (ขวด/โหล/หลอด)', pouch: 'ถุงฟิล์ม' }
const FLAT_JOBS = new Map([['card', 'นามบัตร'], ['poster', 'โปสเตอร์'], ['banner', 'แบนเนอร์'], ['sticker', 'สติกเกอร์']])

export function buildArtworkUserContent(req: ArtworkRequest): string {
  const mat = MATERIALS.find((m) => m.id === req.materialId)
  const flat = req.kind === 'box' && FLAT_JOBS.get(req.template)
  const lines: string[] = [
    `ชนิดงาน: ${flat || KIND_TH[req.kind]} (template ${req.template}) วัสดุ ${mat ? `${mat.nameTh} (${mat.id})` : req.materialId} ขนาด W×D×H = ${req.box.W}×${req.box.D}×${req.box.H} มม.`,
    `แผ่นคลี่ ${req.sheet.w.toFixed(1)}×${req.sheet.h.toFixed(1)} มม. — แผงที่วางชิ้นงานได้ (id: กว้าง×สูง มม. — บทบาท):`,
    ...req.panels.filter((p) => p.print).map((p) => `- ${p.id}: ${p.w.toFixed(1)}×${p.h.toFixed(1)} — ${p.role}`),
    req.fillColor ? `สีพื้นปัจจุบัน ${req.fillColor}` : 'ยังไม่มีสีพื้น',
    req.existing > 0
      ? `งานนี้มีชิ้นงานเดิม ${req.existing} ชิ้น ออกแบบต่อจากเดิม ส่งเฉพาะชั้นใหม่ตามคำขอ ห้ามวาดซ้ำหรือทับของเดิม ให้ fillColor และ background เป็น null`
      : 'ออกแบบใหม่ทั้งงาน',
  ]
  if (flat) lines.push('เป็นงานแผ่นแบน ใช้เนื้อหาที่เหมาะกับงานนี้ ไม่ต้องใส่ข้อมูลข้างกล่อง')
  else if (req.kind === 'box') lines.push(
    'ขนาดและพิกัดของทุกแผงเป็นมุมอ่านตรงหลังพับแล้ว จัดแต่ละแผงจากซ้ายบนเหมือนมองเข้าหาด้านนั้น อ่านฝาบนจากขอบด้านหน้า',
    'ใช้ rot=0 กับข้อความ โลโก้ และตารางตามปกติ ระบบหมุนทั้งชุดลงแผ่นคลี่ให้เอง ห้ามหมุนชดเชยรอยพับซ้ำ เว้นแต่ลูกค้าตั้งใจให้เอียงหรือหมุนเพิ่ม',
    'วางภาพที่มีทิศทางในแผงของมัน ใช้ background ทั้งแผ่นเฉพาะพื้นหรือลายที่ไม่มีทิศทาง',
  )
  if (req.context) lines.push(...describeArtworkContext(req.context))
  if (req.front) {
    const fw = req.front.x1 - req.front.x0
    lines.push(
      `ด้านหน้าที่อ่านได้ตรงของภาชนะทรงกระบอก: แผง ${req.front.panel} ช่วง x = ${req.front.x0.toFixed(1)}–${req.front.x1.toFixed(1)} มม. (กว้าง ${fw.toFixed(1)} มม.) — ` +
        `ชื่อแบรนด์ ข้อความหลัก และโลโก้ต้องอยู่ในช่วงนี้และกว้างไม่เกิน ${fw.toFixed(0)} มม. (ส่วนที่เลยจะอ้อมขอบโค้งจนอ่านไม่ออก ระบบจะตัดบรรทัด/ย่อให้เอง); ` +
        `ด้านข้าง/ด้านหลังใช้วางข้อมูลรอง แถบสีหรือลายพื้นพันรอบได้`,
    )
  }
  if (req.images.length) {
    lines.push('รูปที่แนบมา (ตามลำดับ):')
    req.images.forEach((im, i) => {
      const placement = im.role === 'reference' ? 'ดูแนวทางเท่านั้น'
        : `${req.existing ? 'วางเมื่อขอเพิ่มเท่านั้น' : 'ต้องวาง'}ด้วย src "asset:${im.assetId ?? im.role}"${im.aspect ? ` aspect=${+im.aspect.toFixed(3)}` : ''}`
      lines.push(`[${i + 1}] ${imageLabel[im.role]} ${placement}`)
    })
  }
  if (req.previousBrief) lines.push(`บรีฟของแบบที่เลือก ใช้เมื่อขอปรับแบบเดิมเท่านั้น ยึดคำขอล่าสุดหากเปลี่ยนโจทย์\n${JSON.stringify(req.previousBrief)}`)
  lines.push(`คำขอลูกค้า: ${req.prompt}`)
  return lines.join('\n')
}

function feedback(issues: ArtIssue[]): string {
  return `ระบบตรวจแผนแล้วพบปัญหา:\n${describeArtIssues(issues)}\n\nแก้แล้วส่ง JSON ใหม่ทั้งฉบับ (คง id เดิมเท่าที่ทำได้)`
}

// รูปแนบไปกับข้อความรอบแรกเท่านั้น (รอบแก้ไขใช้บริบทเดิม)
export function firstUserMessage(req: ArtworkRequest): Anthropic.MessageParam {
  const content: Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> = []
  req.images.forEach((im, i) => {
    content.push({ type: 'text', text: `[${i + 1}] ${imageLabel[im.role]}` })
    content.push({ type: 'image', source: { type: 'base64', media_type: im.mediaType as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif', data: im.data } })
  })
  content.push({ type: 'text', text: buildArtworkUserContent(req) })
  return { role: 'user', content }
}

export async function designArtwork(ask: AskArtwork, req: ArtworkRequest, maxRounds = MAX_ROUNDS): Promise<ArtworkResult> {
  const messages: Anthropic.MessageParam[] = [firstUserMessage(req)]
  const rounds: ArtworkRound[] = []
  const printable = new Set(req.panels.filter((p) => p.print).map((p) => p.id))
  let model = ''
  // Geometry only. The full-resolution source stays in the editor.
  const uploads = req.images.filter(im => im.role !== 'reference')
  const assets = Object.fromEntries(uploads.map(im => [im.assetId ?? im.role, { src: '', aspect: im.aspect ?? 1 }]))
  const options = { assets, front: req.front, regions: req.context?.regions }
  let best: { plan: ArtworkPlan; issues: ArtIssue[]; errors: number; model: string } | null = null
  let compact = false
  for (let attempt = 1; attempt <= maxRounds; attempt++) {
    let answer: Awaited<ReturnType<AskArtwork>>
    try {
      answer = await ask(messages, compact)
    } catch (error) {
      // งบเวลาหมดก่อนรอบแก้ แต่มีแบบจากรอบก่อนอยู่แล้ว → ส่งแบบนั้นไป (client ตัดชิ้นที่ผิดออกตอน compile) ดีกว่าล้มทั้งคำขอ
      const recoverable = error instanceof ArtworkAttemptTimeout
        || (error instanceof ArtworkResponseError && error.reason === 'max_tokens')
      if (best && (recoverable || error instanceof ArtworkDeadlineError)) break
      if (recoverable && attempt < maxRounds) {
        messages.splice(1, messages.length - 1, { role: 'user', content: COMPACT_RETRY })
        compact = true
        continue
      }
      throw error
    }
    model = answer.model
    const parsed = parseArtworkPlan(expandArtworkMotifs(answer.raw))
    let issues: ArtIssue[]
    let plan: ArtworkPlan | null = null
    let needsRepair = false
    if (!parsed.ok) issues = parsed.issues
    else {
      plan = req.existing ? { ...parsed.plan, fillColor: null, background: null } : parsed.plan
      issues = [...parsed.issues, ...checkArtworkPlan(plan, req.panels)]
      const compiled = compileArtworkPlan(plan, req.panels, options)
      const review = reviewArtwork(plan, req.panels, options, compiled)
      if (!req.existing) for (const im of uploads) {
        const src = 'asset:' + (im.assetId ?? im.role)
        if (!plan.elements.some(e => e.type === 'image' && e.src === src && printable.has(e.panel) && e.opacity !== 0)) {
          review.push({ severity: 'error', code: 'missing-upload', message: `ยังไม่ได้วาง${imageLabel[im.role]} ให้ใช้ src "${src}" บนแผงที่พิมพ์ได้` })
        }
      }
      if (compiled.warnings.some(w => w.code === 'image-unresolved')) {
        review.push({ severity: 'error', code: 'unknown-upload', message: 'ใช้เฉพาะ asset ที่ระบบระบุให้ในรายการรูปแนบ ห้ามอ้างรูปอ้างอิงเป็น asset' })
      }
      needsRepair = review.length > 0
      issues.push(...review)
      if (compiled.decos.length) {
        const errors = issues.filter(i => i.severity === 'error').length
        if (!best || errors <= best.errors) best = { plan, issues, errors, model }
      } else issues.push({ severity: 'error', code: 'no-printable-art', message: 'วางองค์ประกอบอย่างน้อยหนึ่งชิ้นบนแผงที่พิมพ์ได้' })
    }
    const ok = plan !== null && !issues.some((i) => i.severity === 'error')
    rounds.push({ attempt, plan, issues, ok })
    if (ok && plan) return { ok: true, plan, issues, rounds, model, mock: false }
    // ชิ้นที่ผิดถูกตัดทิ้งตอน parse แล้ว — ถ้ายังเหลือชิ้นดีพอ ไม่ต้องเสียรอบแก้ (ประหยัดเวลา/ค่าใช้จ่าย)
    if (plan && !needsRepair && plan.elements.filter((e) => printable.has(e.panel)).length >= 4
      && !issues.some((i) => ['panel-unknown', 'image-invalid', 'svg-invalid', 'svg-too-large'].includes(i.code))) {
      return { ok: true, plan, issues, rounds, model, mock: false }
    }
    messages.push(
      { role: 'assistant', content: answer.text || JSON.stringify(answer.raw) },
      { role: 'user', content: feedback(issues.filter((i) => i.severity === 'error')) },
    )
  }
  return { ok: false, plan: best?.plan ?? null, issues: best?.issues ?? rounds[rounds.length - 1].issues, rounds, model: best?.model ?? model, mock: false }
}

// --- backends ---

function artworkModelOptions(model: string) {
  const base = boxSpecModelOptions(model)
  return { effort: base.effort ? ('medium' as const) : undefined, serverFallback: base.serverFallback }
}

// ตัวเรียก Claude API ที่สะสม usage ทุกรอบ (cloud เก็บลง ai_requests) และเคารพงบเวลารวม: แต่ละรอบรอไม่เกินเวลาที่เหลือ
export function apiAskWithUsage(
  apiKey: string,
  model: string,
  limits: ApiAskLimits = LOCAL_ARTWORK_LIMITS,
): { ask: AskArtwork; usage: () => ClaudeUsage | null; report: () => AiUsageReport | null } {
  const client = new Anthropic({ apiKey, timeout: limits.timeoutMs, maxRetries: limits.maxRetries })
  const options = artworkModelOptions(model)
  let total: ClaudeUsage | null = null
  let report: AiUsageReport | null = null
  const ask: AskArtwork = async (messages, compact = false) => {
    const timeout = attemptTimeout(limits.timeoutMs, limits.deadlineMs, compact)
    const params = {
      model,
      max_tokens: compact ? COMPACT_TOKENS : MAX_TOKENS,
      // system + schema คงที่ทุกคำขอ → cache ไว้ (รอบแก้/คำขอซ้ำภายใน 5 นาทีอ่านจาก cache)
      system: [{ type: 'text' as const, text: ARTWORK_SYSTEM + JSON_INSTRUCTION, cache_control: { type: 'ephemeral' as const } }],
      messages,
      ...(options.effort ? { output_config: { effort: compact ? 'low' as const : options.effort } } : {}),
    }
    const requestOptions = { timeout, signal: AbortSignal.timeout(timeout) }
    const msg = await (options.serverFallback
      ? client.beta.messages.create(
          {
            ...params,
            betas: [SERVER_FALLBACK_BETA],
            // @ts-expect-error fallbacks: "default" ยังไม่อยู่ใน type ของ SDK 0.111 (ดู boxSpec.ts)
            fallbacks: 'default',
          },
          requestOptions,
        )
      : client.messages.create(params, requestOptions)).catch((error: unknown) => {
        if (requestOptions.signal.aborted || error instanceof Anthropic.APIConnectionTimeoutError
          || (error instanceof Anthropic.APIError && error.status === 504)) throw new ArtworkAttemptTimeout()
        throw error
      })
    const u = msg.usage
    const call = {
      inputTokens: u.input_tokens,
      outputTokens: u.output_tokens,
      cacheReadTokens: u.cache_read_input_tokens ?? 0,
      cacheCreationTokens: u.cache_creation_input_tokens ?? 0,
    }
    total = {
      inputTokens: (total?.inputTokens ?? 0) + call.inputTokens,
      outputTokens: (total?.outputTokens ?? 0) + call.outputTokens,
      cacheReadTokens: (total?.cacheReadTokens ?? 0) + call.cacheReadTokens,
      cacheCreationTokens: (total?.cacheCreationTokens ?? 0) + call.cacheCreationTokens,
    }
    // คำขอที่ถูกปฏิเสธ/ถูกตัดก็ถูกคิดเงินแล้ว — นับก่อนโยน error
    report = addAiUsage(report, msg.model, call)
    if (msg.stop_reason === 'refusal') throw new ArtworkResponseError('refusal', 'โมเดลปฏิเสธคำขอ ลองปรับคำอธิบายหรือรูปที่แนบ')
    if (msg.stop_reason === 'max_tokens') throw new ArtworkResponseError('max_tokens', 'แบบที่ออกแบบยาวเกินไป ถูกตัดก่อนจบ — ลองขอให้เรียบง่ายลง')
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
    return { raw: extractJson(text), model: msg.model, text }
  }
  return { ask, usage: () => total, report: () => report }
}

// schema ของงานศิลป์ส่งเป็น "ข้อความใน prompt" ทั้ง API และ CLI — ส่งเป็น structured outputs (output_config.format) ไม่ได้:
// มีช่อง nullable/anyOf ~75 ช่อง เกินเพดาน API 16 ช่องต่อคำขอ (400 "too many parameters with union types") และบีบให้ต่ำกว่านั้น
// ต้องใส่ค่าหลอกทุกช่องทุกชิ้น (คำตอบยาวขึ้นหลายพันโทเคน) — ตัว parse ใจกว้างอยู่แล้ว + คำตอบที่ไม่มี JSON ได้รอบแก้
export const JSON_INSTRUCTION =
  `\n\n## รูปแบบคำตอบ (สำคัญมาก)\nตอบเป็น JSON object เดียวตาม schema นี้เท่านั้น ละช่องที่ไม่ได้ใช้แทนการเขียน null ห้ามมีข้อความอื่นหรือ markdown fence\n` +
  // The schema is sent as text. Requiring every unused style as null wastes
  // output tokens and can truncate an otherwise valid multi-panel design.
  JSON.stringify(ARTWORK_SCHEMA, function (key, value) {
    if (key !== 'required' || !this.properties) return value
    return value.filter((name: string) => !this.properties[name].anyOf?.some((schema: { type?: string }) => schema.type === 'null'))
  })

export function cliAsk(model: string | undefined, oauthToken: string | undefined, images: ArtworkImage[]): AskArtwork {
  const deadlineMs = Date.now() + LOCAL_ARTWORK_LIMITS.budgetMs
  return async (messages, compact = false) => {
    // CLI รับรูปตรงไม่ได้ — เขียนเป็นไฟล์ชั่วคราวให้เปิดอ่านเอง (ลบทิ้งเมื่อเสร็จ)
    const dir = await mkdtemp(path.join(os.tmpdir(), 'packit-art-'))
    const files: string[] = []
    try {
      for (const im of images) {
        const ext = im.mediaType.split('/')[1].replace('jpeg', 'jpg')
        const p = path.join(dir, `ref-${files.length + 1}.${ext}`)
        files.push(p)
        await writeFile(p, Buffer.from(im.data, 'base64'), { mode: 0o600 })
      }
      const imgNote = files.length
        ? `ลูกค้าแนบรูปไว้ที่ไฟล์ (เปิดดูด้วยเครื่องมือ Read ก่อนออกแบบ):\n${files.map((f, i) => `[${i + 1}] ${imageLabel[images[i].role]}: ${f}`).join('\n')}\n\n`
        : ''
      const transcript = messages
        .map((m) => {
          const body = typeof m.content === 'string' ? m.content : m.content.map((b) => (b.type === 'text' ? b.text : '')).join('\n')
          return `## ${m.role === 'user' ? 'ลูกค้า/ระบบ' : 'คำตอบก่อนหน้าของคุณ'}\n${body}`
        })
        .join('\n\n')
      const args = [
        '-p', '--output-format', 'json', '--effort', 'low',
        '--no-session-persistence', '--setting-sources', '', '--strict-mcp-config',
        '--system-prompt', ARTWORK_SYSTEM + JSON_INSTRUCTION,
        '--tools', files.length ? 'Read' : '',
      ]
      if (files.length) {
        args.push('--permission-mode', 'dontAsk', '--allowedTools', ...files.map((file) => `Read(./${path.basename(file)})`))
      }
      if (model) args.push('--model', model)
      const timeout = attemptTimeout(LOCAL_ARTWORK_LIMITS.timeoutMs, deadlineMs, compact)
      const pending = execFileP(resolveClaudeBin(), args, { timeout, maxBuffer: 8 * 1024 * 1024, cwd: dir, env: cliEnv(oauthToken) })
      pending.child.stdin?.on('error', () => {}) // The process can exit before it reads the prompt.
      pending.child.stdin?.end(imgNote + transcript)
      const { stdout } = await pending.catch((error: unknown) => {
        if (error && typeof error === 'object' && 'killed' in error && error.killed === true) throw new ArtworkAttemptTimeout()
        throw new Error('Claude CLI ทำงานไม่สำเร็จ ตรวจการตั้งค่าแล้วลองใหม่')
      })
      const envelope = JSON.parse(stdout) as { is_error?: boolean; result?: string }
      if (envelope.is_error || typeof envelope.result !== 'string') throw new Error('Claude CLI ตอบกลับผิดรูปแบบ')
      return { raw: extractJson(envelope.result), model: model ?? 'claude-cli', text: envelope.result }
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {})
    }
  }
}

// โหมดจำลอง (ไม่มีคีย์/CLI): แบบง่าย ๆ จากคำขอ ให้ลอง UI ได้ครบวงจร
export function mockArtwork(req: ArtworkRequest): ArtworkPlan {
  const printable = req.panels.filter((p) => p.print)
  const byId = (id: string) => printable.find((p) => p.id === id)
  const main = byId('front') ?? byId('label') ?? byId('film') ?? byId('card') ?? byId('banner') ?? byId('poster') ?? byId('sticker') ?? [...printable].sort((a, b) => b.w * b.h - a.w * a.h)[0]
  if (!main) return { name: 'จำลอง', fillColor: null, background: null, elements: [], explanation: '(จำลอง) ไม่พบแผงที่พิมพ์ได้' }
  const back = byId('back')
  // \p{M}: สระ/วรรณยุกต์ไทยเป็นเครื่องหมายกำกับ ไม่ใช่ \p{L} — ไม่ใส่จะได้ "คร" แทน "ครีม"
  const words = req.prompt.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  const named = req.prompt.match(/(?:แบรนด์|brand)\s*["“]?([\p{L}\p{M}\p{N}-]+)/iu)
  const brand = named?.[1] || words.slice(0, 2).join(' ') || 'แบรนด์ของคุณ'
  const palettes = [['#1d4e5c', '#f4c27a', '#ffffff'], ['#5b2a86', '#ffd166', '#ffffff'], ['#2f5d3a', '#e9c46a', '#ffffff'], ['#8a2d3b', '#f2d7a7', '#ffffff']]
  const pal = /คราม|น้ำเงิน|blue/i.test(req.prompt) ? ['#102b46', '#e8bd78', '#fffae9']
    : /สดใส|สีสด|bright/i.test(req.prompt) ? ['#3c2187', '#ffc844', '#fff8ea']
    : palettes[[...req.prompt].reduce((h, c) => (h + c.charCodeAt(0)) % palettes.length, 0)]
  const logo = req.images.find((im) => im.role === 'logo')
  const product = req.images.find(im => im.role === 'product')
  const side = byId('side-right') ?? byId('right')
  const body = req.context?.regions.find(r => r.kind === 'front' && r.panel === main.id)
  const width = req.front ? req.front.x1 - req.front.x0 : body?.w ?? main.w
  const cx = (req.front?.x0 ?? body?.x ?? 0) + width / 2
  const top = Math.max(body?.y ?? 0, ...((req.context?.regions ?? []).filter(r => r.panel === main.id && r.kind === 'zip').map(r => r.y + r.h)))
  const height = (body ? body.y + body.h : main.h) - top
  const accent = req.context?.colors[0] ?? pal[1]
  const stripe = (p: PanelBox): ArtworkPlan['elements'][number] => ({
    type: 'shape', panel: p.id, id: 'stripe', name: 'ลายแถบข้าง', shape: 'rect', x: 0, y: 0, w: Math.min(8, p.w * 0.12), h: p.h,
    fill: 'none', stroke: 'none', strokeW: 0, pattern: { kind: 'stripes', size: 4, color: accent, angle: 45 },
  })
  if (req.existing && !product && !logo) return {
    name: 'เพิ่มลายข้าง', fillColor: null, background: null, elements: [stripe(side ?? main)],
    explanation: '(จำลอง) เพิ่มแถบลายเส้นโดยเก็บพื้นและเลเยอร์เดิม',
  }
  const heroAspect = product ? product.aspect ?? 1 : 210 / 244
  const heroW = Math.min(width * 0.7, height * 0.49 * heroAspect)
  const heroY = top + height * 0.55 - heroW / heroAspect / 2
  const heading = Math.min(14, height * 0.105, width * 1.28 / Math.max(6, [...brand].length))
  const description = named ? req.prompt.split(named[0])[1].trim().split(/สไตล์|โทน|สี|[,.]/)[0].trim().slice(0, 26) : ''
  const elements: ArtworkPlan['elements'] = [
    { type: 'text', id: 'brand', name: 'ชื่อแบรนด์', panel: main.id, x: cx, y: top + height * (logo ? 0.14 : 0.08), anchor: 'center', text: brand, size: heading, color: pal[2], font: 'pridi', weight: 700 },
    { type: 'text', id: 'product', name: 'ชื่อสินค้า', panel: main.id, x: cx, y: top + height * (logo ? 0.82 : 0.225), anchor: 'center', text: description || '[กรอกชื่อสินค้า]', size: Math.min(4.5, height * 0.04, width / 13), color: pal[1], font: 'sarabun' },
    { type: 'image', id: 'hero', name: 'ภาพหลัก', panel: main.id, x: cx - heroW / 2, y: heroY, w: heroW,
      ...(product
        ? { src: 'asset:product', fit: 'contain' as const, adjust: { contrast: 6 },
            ...(/ดูโอ|duotone/i.test(req.prompt) ? { tone: { kind: 'duo' as const, color: pal[0], color2: pal[1] } } : {}),
            ...(/สติกเกอร์|สติ๊กเกอร์|sticker/i.test(req.prompt) ? { outline: { width: 1, color: pal[2] } } : {}) }
        : { src: `motif:sun-window:${pal[0]}:#277d75:${pal[1]}` }) },
  ]
  if (logo) {
    const w = Math.min(width * 0.25, height * 0.08 * (logo.aspect ?? 1))
    elements.push({ type: 'image', id: 'logo', panel: main.id, x: cx - w / 2, y: top + height * 0.04, w, src: `asset:${logo.assetId ?? 'logo'}` })
  }
  for (const p of [byId('side-left') ?? byId('left'), side]) {
    if (!p || p.w < 18 || p.h < 32) continue
    const w = Math.min(p.w * 0.72, p.h * 0.29)
    elements.push({ type: 'image', panel: p.id, id: p.id, name: 'พรรณไม้ด้านข้าง', x: (p.w - w) / 2, y: (p.h - w * 104 / 36) / 2, w,
      src: `motif:${p === side ? 'leaf-panel' : 'grass-panel'}:${pal[0]}:#277d75:${pal[1]}` })
  }
  const lid = byId('tuck-top')
  if (lid && lid.w > 32 && lid.h > 24 && !req.context?.regions.some(r => r.panel === lid.id && r.kind === 'hole')) {
    elements.push({ type: 'image', id: 'seal', name: 'ตราฝาบน', panel: lid.id, x: lid.w / 2 - 8, y: lid.h / 2 - 8, w: 16,
      src: `motif:leaf-icon:${pal[0]}:#277d75:${pal[1]}` })
  }
  if (!logo && main.id === 'front') elements.push({ type: 'text', id: 'net', panel: main.id, x: cx, y: top + height * 0.87, anchor: 'center', text: 'ปริมาณสุทธิ [กรอก]', size: 3.4, color: pal[2], font: 'sarabun' })
  if (back && back.w >= 36 && back.h >= 72) {
    const inset = Math.max(5, back.w / 10)
    const y = Math.max(back.h * 0.14, ...((req.context?.regions ?? []).filter(r => r.panel === back.id && r.kind === 'zip').map(r => r.y + r.h + 3)))
    elements.push(
      { type: 'text', id: 'heading', panel: back.id, x: inset, y, text: 'ข้อมูลสินค้า', size: 4.5, weight: 700, color: pal[1], font: 'sarabun' },
      { type: 'shape', id: 'rule', panel: back.id, x: inset, y: y + 8, shape: 'rect', w: back.w - 2 * inset, h: 0.4, fill: pal[1], stroke: 'none', strokeW: 0 },
      { type: 'text', id: 'ingredients', panel: back.id, x: inset, y: y + 13, text: 'ส่วนประกอบ\n[กรอกรายละเอียด]\n\nวิธีเก็บรักษา\n[กรอกวิธีเก็บรักษา]', size: 3.5, lh: 1.5, color: pal[2], font: 'sarabun' },
      { type: 'text', id: 'lot', panel: back.id, x: inset, y: back.h - 22, text: 'ผลิตโดย [กรอกผู้ผลิต]\nรหัสการผลิต [กรอกรหัส]', size: 3, lh: 1.5, color: pal[2], font: 'sarabun' },
    )
  }
  const layers = req.existing ? elements.filter(e => e.type === 'image' && e.src.startsWith('asset:')) : elements
  const parsed = parseArtworkPlan(expandArtworkMotifs({
    name: `แบบจำลอง ${brand}`, fillColor: req.existing ? null : pal[0], background: null, elements: layers,
    explanation: req.existing ? '(จำลอง) เพิ่มรูปที่แนบลงบนงานเดิม' : `(จำลอง — ไม่ได้เรียก AI) วางชื่อ “${brand}” คู่กับ${product ? 'ภาพสินค้าที่แนบ' : 'ภาพประกอบ'} โปรดตรวจข้อความในวงเล็บก่อนใช้จริง`,
  }))
  if (!parsed.ok) throw new Error('สร้างแบบจำลองไม่ได้')
  return parsed.plan
}

// --- HTTP handler (Vite middleware, local dev เท่านั้น) ---

const HEX = /^#[0-9a-fA-F]{6}$/

export function parseArtworkRequest(body: Record<string, unknown>): ArtworkRequest {
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  if (!prompt || prompt.length > 2000) throw new Error('prompt')
  const kind = body.kind === 'vessel' || body.kind === 'pouch' ? body.kind : 'box'
  const template = typeof body.template === 'string' ? body.template.slice(0, 40) : 'tuck-end'
  const materialId = typeof body.materialId === 'string' && MATERIALS.some((m) => m.id === body.materialId) ? body.materialId : getMaterial('carton-300').id
  const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null)
  const b = (body.box ?? {}) as Record<string, unknown>
  const W = num(b.W, 1, 2000), D = num(b.D, 1, 2000), H = num(b.H, 1, 2000)
  if (W === null || D === null || H === null) throw new Error('box')
  const s = (body.sheet ?? {}) as Record<string, unknown>
  const sw = num(s.w, 1, 5000), sh = num(s.h, 1, 5000)
  if (sw === null || sh === null) throw new Error('sheet')
  if (!Array.isArray(body.panels) || !body.panels.length || body.panels.length > MAX_PANELS) throw new Error('panels')
  const panels: PanelBox[] = body.panels.map((p: unknown) => {
    const o = (p ?? {}) as Record<string, unknown>
    const id = typeof o.id === 'string' ? o.id.slice(0, 40) : ''
    const x0 = num(o.x0, -5000, 5000), y0 = num(o.y0, -5000, 5000), x1 = num(o.x1, -5000, 5000), y1 = num(o.y1, -5000, 5000)
    if (!id || x0 === null || y0 === null || x1 === null || y1 === null || x1 <= x0 || y1 <= y0) throw new Error('panel')
    return { id, x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, role: typeof o.role === 'string' ? o.role.slice(0, 160) : `แผง ${id}`, print: o.print !== false }
  })
  const fillColor = typeof body.fillColor === 'string' && HEX.test(body.fillColor) ? body.fillColor : null
  const existing = num(body.existing, 0, 10_000) ?? 0
  const images: ArtworkImage[] = []
  if (Array.isArray(body.images)) {
    if (body.images.length > MAX_IMAGES) throw new Error('images')
    for (const raw of body.images) {
      const im = parseImage(raw)
      if (!im) throw new Error('image')
      const o = raw as Record<string, unknown>
      const role: ImageRole = o.role === 'logo' || o.role === 'product' ? o.role : 'reference'
      const assetId = role === 'product' ? 'product' : role === 'logo' && typeof o.assetId === 'string'
        ? o.assetId.replace(/[^\w-]/g, '').slice(0, 40) : undefined
      if (role !== 'reference' && (images.some(image => image.role === role) || (role === 'logo' && assetId === 'product'))) throw new Error('images')
      const aspect = role !== 'reference' ? num(o.aspect, 0.01, 100) : null
      const note = typeof o.note === 'string' ? o.note.slice(0, 120) : undefined
      images.push({ ...im, role, ...(assetId ? { assetId } : {}), ...(aspect ? { aspect } : {}), ...(note ? { note } : {}) })
    }
  }
  // ช่วงด้านหน้า (ไม่บังคับ): ต้องอ้างแผงที่มีและอยู่ในความกว้างแผง ไม่งั้นเมิน (เป็นแค่คำแนะนำให้ AI)
  let front: ArtFrontZone | null = null
  const f = (body.front ?? null) as Record<string, unknown> | null
  if (f && typeof f === 'object' && typeof f.panel === 'string') {
    const target = panels.find((p) => p.id === f.panel)
    const x0 = num(f.x0, 0, 5000), x1 = num(f.x1, 0, 5000)
    if (target && x0 !== null && x1 !== null && x1 > x0 && x1 <= target.w + 0.5) front = { panel: target.id, x0, x1 }
  }
  // รุ่นที่เลือกทดสอบ: รับเฉพาะรุ่นในรายการ (ค่าอื่นเมิน — ผลลัพธ์บอกรุ่นที่ตอบจริงเสมอ)
  const model = isAiModelChoice(body.model) ? body.model : undefined
  const context = parseArtworkContext(body.context, panels, existing > 0)
  const previousBrief = typeof body.previousBrief === 'string' ? body.previousBrief.trim().slice(0, 1000) : ''
  return {
    prompt, kind, template, materialId, box: { W, D, H }, sheet: { w: sw, h: sh }, panels, fillColor, existing, images,
    ...(context ? { context } : {}),
    ...(previousBrief ? { previousBrief } : {}),
    ...(front ? { front } : {}),
    ...(model ? { model } : {}),
  }
}

export async function handleAiArtwork(req: IncomingMessage, res: ServerResponse, env: Record<string, string | undefined>): Promise<void> {
  if (!isLegacyAiRouteEnabled(env)) {
    send(res, 404, { error: 'endpoint นี้เปิดเฉพาะ local dev' })
    return
  }
  if (req.method !== 'POST') {
    send(res, 405, { error: 'ต้องเป็น POST เท่านั้น' })
    return
  }
  const origin = req.headers.origin
  const allowedOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5175', 'http://127.0.0.1:5175'])
  if (req.headers['sec-fetch-site'] === 'cross-site' || (origin && !allowedOrigins.has(origin))) {
    send(res, 403, { error: 'ต้องเรียกจากหน้าเว็บของแอปเท่านั้น' })
    return
  }
  if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
    send(res, 415, { error: 'content-type ต้องเป็น application/json' })
    return
  }
  let request: ArtworkRequest
  try {
    request = parseArtworkRequest(JSON.parse(await readBody(req)) as Record<string, unknown>)
  } catch {
    send(res, 400, { error: `รูปแบบคำขอไม่ถูกต้อง (prompt 1-2000 ตัวอักษร, panels 1-${MAX_PANELS}, รูปไม่เกิน ${MAX_IMAGES})` })
    return
  }
  const requestApiKey = readRequestApiKey(req.headers)
  if (requestApiKey === null) {
    send(res, 400, { error: 'รูปแบบ Anthropic API key ไม่ถูกต้อง' })
    return
  }
  const backend = requestApiKey ? 'api' : env.BOX_SPEC_BACKEND
  const apiKey = requestApiKey ?? env.ANTHROPIC_API_KEY
  // local dev: รุ่นที่เลือกในหน้าสั่ง AI มาก่อน env (ทดสอบเทียบรุ่น)
  const model = request.model ?? (env.BOX_SPEC_MODEL || DEFAULT_AI_MODEL)
  try {
    let ask: AskArtwork | null = null
    let report: (() => AiUsageReport | null) | null = null
    if (backend === 'api' || (!backend && apiKey)) {
      if (!apiKey) {
        send(res, 500, { error: 'BOX_SPEC_BACKEND=api แต่ไม่ได้ตั้ง ANTHROPIC_API_KEY' })
        return
      }
      ;({ ask, report } = apiAskWithUsage(apiKey, model, { ...LOCAL_ARTWORK_LIMITS, deadlineMs: Date.now() + LOCAL_ARTWORK_LIMITS.budgetMs }))
    } else if ((backend === 'cli' || !backend) && (await hasClaudeCli())) {
      // CLI ไม่รายงานโทเคนของ API (นับรวม overhead ของ Claude Code) จึงไม่มีสรุปค่าใช้จ่าย
      ask = cliAsk(request.model ?? env.BOX_SPEC_MODEL, env.CLAUDE_CODE_OAUTH_TOKEN, request.images)
    } else if (backend === 'cli') {
      send(res, 500, { error: 'BOX_SPEC_BACKEND=cli แต่ไม่พบคำสั่ง claude ในเครื่อง' })
      return
    }
    if (!ask) {
      const plan = mockArtwork(request)
      const issues = checkArtworkPlan(plan, request.panels)
      const result: ArtworkResult = { ok: true, plan, issues, rounds: [{ attempt: 1, plan, issues, ok: true }], model: 'mock', mock: true }
      send(res, 200, result)
      return
    }
    const result = await designArtwork(ask, request)
    send(res, 200, { ...result, usage: report?.() ?? null })
  } catch (err) {
    if (err instanceof ArtworkDeadlineError || err instanceof ArtworkAttemptTimeout) send(res, 504, { error: 'AI ใช้เวลาออกแบบเกินกำหนด ลองใหม่อีกครั้ง' })
    else if (err instanceof Anthropic.AuthenticationError) send(res, 502, { error: 'Anthropic API key ไม่ถูกต้อง' })
    else if (err instanceof Anthropic.RateLimitError) send(res, 429, { error: 'เรียกถี่เกินไป รอสักครู่แล้วลองใหม่' })
    else if (err instanceof Anthropic.APIError) {
      send(res, 502, { error: `Claude API ขัดข้อง (${err.status ?? '?'}): ${err.message.replace(/sk-ant-[\w-]+/g, '[key]').slice(0, 400)}` })
    } else send(res, 502, { error: err instanceof Error ? err.message.slice(0, 300) : 'เกิดข้อผิดพลาดภายใน' })
  }
}
