import type { IncomingMessage, ServerResponse } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { unlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { isLegacyAiRouteEnabled } from './http/legacyAiGuard'
import { readRequestApiKey } from './modules/ai/requestApiKey'
import { CARD_STOCK_IDS, DEFAULT_CARD_MAT, MATERIALS } from '../src/core/materials'
import { TEMPLATES as ALL_TEMPLATES, templateMaxD, templateSizeRange } from '../src/core/templates'
import { isPrintMedia } from '../src/core/templates/printMedia'
// AI สเปกบรรจุภัณฑ์ไม่เลือกแบนเนอร์/โปสเตอร์ (สื่อแผ่นเดียว ไม่ใช่บรรจุภัณฑ์ — schema/prompt เดิมไม่เปลี่ยน)
const TEMPLATES = ALL_TEMPLATES.filter((t) => !isPrintMedia(t.id))
import { DEFAULT_AI_MODEL } from './config'

const execFileP = promisify(execFile)

export interface CurrentSpec {
  template: string
  materialId: string
  W: number
  D: number
  H: number
  handle: boolean
}

export interface BoxSpecResult {
  template: string
  materialId: string
  W: number
  D: number
  H: number
  handle: boolean
  assumptions: string[]
  layoutNote: string
  reasoning: string
  mock: boolean
}

const LIMITS = { W: [30, 250], D: [20, 150], H: [30, 300] } as const
const TEMPLATE_IDS = TEMPLATES.map((t) => t.id)
// ลึก D สูงสุดตาม template (FEFCO 0215 ถึง 200; ภาชนะ/ถุงใช้ค่าทั่วไป)
const dLimit = (template: string, materialId: string): readonly [number, number] => [
  LIMITS.D[0],
  templateMaxD(template, MATERIALS.find((m) => m.id === materialId)?.foldable ?? true),
]

// กว้าง W สูงสุดตาม template (RSC / FEFCO 0217 ถึง 300)
const wLimit = (template: string): readonly [number, number] => [LIMITS.W[0], templateSizeRange(template).maxW]

const clamp = (v: number, [lo, hi]: readonly [number, number]) =>
  Math.min(hi, Math.max(lo, Math.round(v * 2) / 2))

// ตารางขนาดของที่พบบ่อย (มม.) — ใช้ทั้งใน system prompt และโหมดจำลอง
// ลำดับสำคัญ: entry เฉพาะเจาะจง (ขวดซอส/น้ำพริก) ต้องมาก่อน entry กว้าง (ขวดน้ำ)
const COMMON_ITEMS = [
  { re: /แยม/, w: 65, d: 65, h: 110, label: 'ขวดแยม 200 มล. ≈ ⌀65×110 มม.', fragile: true },
  { re: /ขวดซอส|น้ำพริก/, w: 60, d: 60, h: 160, label: 'ขวดซอส 250 มล. ≈ ⌀60×160 มม.', fragile: true },
  { re: /ขวดน้ำ(?!พริก)|เครื่องดื่ม/, w: 65, d: 65, h: 210, label: 'ขวดน้ำ 500 มล. ≈ ⌀65×210 มม.', fragile: true },
  { re: /สบู่/, w: 90, d: 60, h: 28, label: 'สบู่ก้อน ≈ 90×60×28 มม.', fragile: false },
  { re: /แก้วมัค|แก้วกาแฟ|มัค/, w: 105, d: 85, h: 95, label: 'แก้วมัค ≈ ⌀85×95 มม. (รวมหูอีก 20)', fragile: true },
  { re: /เทียน/, w: 70, d: 70, h: 85, label: 'เทียนหอมในแก้ว ≈ ⌀70×85 มม.', fragile: true },
  { re: /ครีม|กระปุก/, w: 55, d: 55, h: 50, label: 'กระปุกครีม 50 มล. ≈ ⌀55×50 มม.', fragile: false },
  { re: /คุกกี้|ขนม/, w: 120, d: 45, h: 180, label: 'ซองคุกกี้ ≈ 120×45×180 มม.', fragile: false },
] as const

// system prompt ใช้ร่วม Claude API กับ claude CLI — ต่างกันแค่วิธีส่งคำตอบ (answer) กับชื่อช่องคำอธิบาย (why)
function systemPrompt(answer: string, why: string): string {
  return `คุณคือวิศวกรบรรจุภัณฑ์ หน้าที่คือแปลงคำอธิบายของลูกค้า (ภาษาพูด) เป็นสเปกกล่องที่คำนวณแล้ว ${answer}

## รูปแบบกล่อง (template)
${TEMPLATES.map((t) => `- ${t.id}: ${t.nameTh} — ${t.detail}`).join('\n')}
แนวการเลือก: ของชิ้นเดียว/แนวตั้ง/รีเทล → tuck-end (หรือ reverse-tuck เมื่อลูกค้าขอฝาเสียบสลับ/ผังมาตรฐานโรงพิมพ์ ฝาบน-ล่างคนละด้าน); ส่งไปรษณีย์/ของหลายชิ้น/ของแบน/เปิดง่าย → mailer; งานส่งที่เน้นแข็งแรง/พรีเมียม/ผลิตจำนวนมากแบบไม่ใช้กาว (subscription box, ของแตกง่าย) → fefco-0427; ชุดขวด/กระป๋องหลายใบแบบยกหิ้ว (4-pack, 6-pack, ของฝากโชว์ขวด) → bottle-carrier; ของขวัญ/เบเกอรี่/คุกกี้/อาหารที่อยากได้กล่องหูหิ้วทรงจั่ว (ถือสวย) → gable; ถาดอาหาร/ดิสเพลย์/ลิ้นชัก → tray; แค่ปลอกรัดรอบสินค้าที่มีกล่องอยู่แล้ว → sleeve. สำหรับ mailer/fefco-0427: H คือความสูงกล่อง (มักเตี้ย เช่น 40-80) ส่วน W×D คือ footprint; นามบัตร/business card → card

## ความหมายของ W/D/H ต่อ template (สำคัญ)
- tuck-end / reverse-tuck / fefco-0215 / mailer / fefco-0427 / tray / gable / lid-box: W×D = footprint ด้านใน, H = ความสูงด้านใน
- fefco-0215: กล่องฝาบนเสียบ + ก้นล็อกอัตโนมัติ (snap/crash-lock bottom) — ประกอบเร็ว ก้นไม่ต้องทากาวทีละใบ; กล่องรีเทลยอดนิยม (ของชำ/ขนม/เครื่องสำอาง); handle=false
- fefco-0202 (OSC): กล่องลูกฟูกชิปปิ้งแบบ RSC แต่ลิ้นหน้า-หลังยาวเต็มเกยทับกันเต็มแผ่น (ก้น/ฝาสองชั้น) แข็งแรงกว่า RSC — เหมาะของหนัก/ของแคบที่ลิ้น RSC ชนไม่ถึงกลาง; W×D = footprint, H = สูง, handle=false
- fefco-0217: กล่องหูหิ้วทรงจั่ว — ฝาหน้า-หลังพับแบนที่ปาก หูหิ้วสองชั้นตั้งกลางกล่อง (หูหลังเจาะรูจับ หูหน้าเป็นลิ้นดัน) หน้าจั่วสามเหลี่ยมที่ผนังข้างเอนเข้าให้หูมนปลายหูหิ้วโผล่ทะลุร่องล็อกไว้ + ก้นล็อก (ต่างจาก gable ที่เป็นถาดฐานตัน: 0217 เป็นท่อทากาวข้าง พับแบนส่งได้) — เค้ก/เบเกอรี่/ของฝากถือสะดวก; W×D = footprint, H = สูงผนัง (ระบบเพิ่มความสูงหลังคา+หูหิ้วให้เอง), handle=false (หูหิ้วมีในตัว)
- rollover-mailer: กล่องไปรษณีย์ฝาพับ ผนังข้างม้วนทบสองชั้น (rollover) ขอบเรียบแข็งแรง — e-commerce พรีเมียม; W×D = footprint, H = ความสูง (มักเตี้ย), handle=false
- lid-box (กล่องฝาครอบ): ฐานถาดลึก + ฝาครอบถาดตื้นสวมทับ (2 ชิ้น) — W×D×H = ขนาดด้านในของฐาน; ระบบสร้างฝาให้เอง (กว้าง/ลึกกว่าเล็กน้อย สูง ~40%), handle=false; ใช้กับกล่องของขวัญ/รองเท้า/เครื่องสำอางพรีเมียม ที่ต้องการฝาครอบแยกชิ้น
- slide-box (กล่องฝาสไลด์/matchbox): ลิ้นชัก (ถาด) เลื่อนเข้า-ออกในปลอกสวมภายนอก (2 ชิ้น) — W×D×H = ขนาดด้านในของลิ้นชัก (D = ทิศเลื่อน), ระบบสร้างปลอกสวมให้เอง, handle=false; ใช้กับกล่องเครื่องประดับ/ของขวัญชิ้นเล็ก/ไม้ขีด
- display-box (กล่องหน้าต่าง): กล่องฝาเสียบบน-ล่าง เจาะหน้าต่างมุมมนบนแผงหน้า (ฝาทั้งสองต่อจากแผงหน้า) — W×D = footprint ด้านใน, H = สูงด้านใน, handle=false; ใช้กับกล่องโชว์สินค้า/ของขวัญ/ของสะสมที่อยากให้เห็นข้างใน
- hanging-door-box: กล่องแขวนหน้าร้าน ฝาหน้าทึบเปิดจากบานพับด้านข้างและปิดด้วยลิ้นเสียบ มีแผงเจาะรูแขวนเหนือกล่องในตัว ให้ใช้ handle=false และระบุ H เป็นความสูงด้านในของตัวกล่อง
- tapered-lid-box: กล่องทรงคางหมูฝาพับติดด้านหลังพร้อมลิ้นเสียบ; W/D คือขนาดด้านในที่ฐาน ปากกล่องกว้างประมาณ 73% ของ W, H คือความสูงด้านใน, handle=false
- gable: กล่องหูหิ้ว (carry box) ท่อทากาวข้าง + ก้นล็อก — ฝาแบนจากผนังหน้า-หลังพับปิดปาก หูหิ้วคางหมูเจาะรูจับตั้งกลางสองชั้น แผงปิดบนจากผนังข้างแยกสองซีกพับทับฝาข้างละซีกของหูหิ้ว ปลายเสียบล็อกร่องกลาง (handle ต้องเป็น false — หูหิ้วมีในตัว); W×D = footprint, H = สูงผนัง (ระบบเพิ่มหูหิ้วเหนือปากให้เอง) เหมาะเบเกอรี่/อาหารถือกลับ/ของขวัญ
- tray: ถาดเปิดบน (ไม่มีฝา) ผนัง 4 ด้านพับขึ้น มุมมีลิ้นล็อกด้านใน — H คือความสูงผนัง (ถาดมักตื้น); ไม่รองรับรูหิ้ว (handle=false); ใช้เป็นถาด/ดิสเพลย์ หรือลิ้นชักคู่กับ sleeve
- fefco-0427: ผนังข้างเป็นสองชั้น (roll end) + ลิ้นล็อกเสียบฐาน ประกอบไม่ใช้กาว — แผ่นคลี่กว้างกว่า mailer ธรรมดา (เพิ่มข้างละ ~H) และไม่รองรับรูหิ้ว (handle ต้องเป็น false)
- วัสดุภาชนะ (pet-bottle / glass / aluminum): ระบบสร้างทรง revolve + dieline "ฉลาก" พันรอบตัวให้ — W = ⌀ตัวภาชนะ, D = ⌀ปาก/คอ (ต้องเล็กกว่า W), H = ความสูงภาชนะ; template จะถูกละเลย (ใส่ tuck-end ไปได้), handle ต้องเป็น false — ใช้เมื่อลูกค้าต้องการ "ผลิตตัวขวด/โหล/กระป๋องเอง" ไม่ใช่กล่องใส่มัน
- วัสดุถุงฟิล์ม (pouch-foil / pouch-kraft / pouch-clear): ระบบสร้าง "ถุงตั้งได้ (doypack)" ก้นตั้ง — ทรง 3D + dieline แผ่นฟิล์มแบน (หน้า+หลัง+ก้น) ให้ — W = ความกว้างถุง, H = ความสูงลำตัว, D = ความลึกก้น (ยิ่งมากยิ่งจุ/ตั้งมั่น ต้องไม่เกิน W); template จะถูกละเลย, handle ต้องเป็น false — ใช้เมื่อลูกค้าต้องการ "ถุง/ซองบรรจุ" เช่น กาแฟ ชา ขนม ผงชง ของแห้ง (ไม่ใช่กล่อง)
- วัสดุหลอดครีม (tube-laminate): ระบบสร้าง "หลอดบีบ" ทรง revolve (ฝาเกลียว + ไหล่ + ตัวหลอด + ก้นซีลแบน) + dieline งานพิมพ์พันรอบตัวหลอด — W = ⌀ตัวหลอด, D = ⌀คอ/ปาก (ต้องเล็กกว่า W), H = ความสูงรวม; template จะถูกละเลย, handle ต้องเป็น false — ใช้เมื่อลูกค้าต้องการ "หลอดครีม/เจล/โลชั่น/ยาสีฟัน" (หลอดบีบ ไม่ใช่กล่องหรือขวด)
- sleeve: W×D = หน้าตัดด้านในของท่อ (ต้องพอดีกับของที่สวม เช่น แก้ว ⌀90 → W≈92, D≈92), H = ความสูงของปลอก — ระบบคำนวณความยาวแผ่นพันรอบ (ปีกกาว + 2(W+D)) ให้เองอยู่แล้ว ห้ามเอาเส้นรอบวงของมาใส่ใน W เด็ดขาด
- sleeve เป็นท่อทรงตรง — ของทรงเรียว (แก้วกาแฟ) จะหลวมด้านแคบ ให้ประกาศเป็นข้อจำกัดใน assumptions
- bottle-carrier: W×D = footprint ด้านใน (เช่น ขวด ⌀66 วาง 2×2 → W,D ≈ 150), H = ความสูงขวด — ระบบสร้างให้เองอัตโนมัติ: แผ่นหูหิ้วกลางสูงกว่าขวด ~55 มม. พร้อมรูมือกลม, ผนังข้างสูง ~42% ของ H, หน้าต่างโชว์สินค้าสองช่องต่อผนัง (handle flag ไม่เกี่ยวกับ template นี้ — หูหิ้วมีในตัว)
- card (นามบัตร): การ์ดแบนพิมพ์สองหน้า (หน้า+หลัง วางเรียงกันบนแผ่นออกแบบ ตกแต่งได้ทั้งสองด้าน) ไม่มีรอยพับ — W = กว้าง, H = สูง, ค่า D ไม่ใช้ (ใส่ค่าใดก็ได้ในลิมิต), handle ต้องเป็น false; ขนาดมาตรฐาน 90×54 มม. เลือกเมื่อลูกค้าขอ "นามบัตร / business card" เท่านั้น (เป็นงานพิมพ์การ์ด ไม่ใช่บรรจุภัณฑ์); ต้องใช้คู่กับกระดาษนามบัตร: card-art-matte (อาร์ตการ์ดเคลือบด้าน — มาตรฐาน), card-art-gloss (เคลือบเงา สีสด), card-cotton (คอตตอน 600 แกรม พรีเมียม เหมาะปั๊มจม/letterpress), card-linen (ลายผ้าลินิน คลาสสิก), card-pearl (กระดาษมุก การ์ดเชิญ/ความงาม) หรือ card-black (กระดาษดำ — หมึกไม่ขึ้น ใช้ฟอยล์/ปั๊ม); วัสดุ card-* ใช้กับนามบัตรเท่านั้น
- sticker (สติกเกอร์ไดคัท): แผ่นพิมพ์แบนชิ้นเดียว เส้นตัดเป็นสี่เหลี่ยมมุมมน (ไดคัทตามรูป) ไม่มีรอยพับ — W = กว้าง, H = สูง, ค่า D ไม่ใช้, handle ต้องเป็น false; ต้องใช้คู่กับวัสดุสติกเกอร์: sticker-vinyl (ไวนิลกันน้ำ ทนแดด), sticker-pp (PP ขาว กันน้ำ ทนกว่ากระดาษ), sticker-pp-clear (PP ใส ไม่มีหมึกขาว — สีขาวในงานจะใส สีอ่อนจาง เหมาะลายสีเข้มบนขวดแก้ว/กระจก), sticker-pp-clear-white (PP ใส รองขาว — ลายทึบสดบนพื้นใส), sticker-paper (ประหยัด), sticker-art-gloss (อาร์ตมัน สีสด ในร่ม), sticker-kraft (คราฟท์ อีโค่ — ไม่มีหมึกขาว), sticker-felt (กระดาษเท็กซ์เจอร์ ฉลากไวน์/พรีเมียม), sticker-silver (เมทัลลิกเงิน) หรือ sticker-holo (โฮโลแกรมเหลือบรุ้ง); เลือกเมื่อลูกค้าขอ "สติกเกอร์ / ฉลากติด / label / โลโก้ติด" (เป็นงานพิมพ์แบน ไม่ใช่บรรจุภัณฑ์)

## วัสดุที่มีในระบบ (materialId)
${MATERIALS.map(
  (m) =>
    `- ${m.id}: ${m.nameTh} (${m.detail}) หนา ${m.thickness} มม. ${m.foldable ? 'พับได้' : 'พับไม่ได้ — ' + m.process}`,
).join('\n')}

## แนวการเลือกวัสดุจากสไตล์ที่ลูกค้าบอก
- อีโค่ / รักษ์โลก / ธรรมชาติ → kraft-350
- หรู / พรีเมียม / ของขวัญจริงจัง → carton-400
- โชว์สินค้า / อยากให้มองเห็นข้างใน → pet-sheet
- ส่งไปรษณีย์ / ขนส่ง / กันกระแทก / แข็งแรง → corrugated-b (และ template ควรเป็น mailer)
- งานพิมพ์สวยแต่แข็งแรงเบา → corrugated-e
- ประหยัด / ทั่วไป / ไม่ระบุ → carton-300
- ถ้าลูกค้าต้องการ "กล่องใส่ขวด/แก้ว" ให้เลือกวัสดุกล่อง แต่ถ้าต้องการผลิตตัวขวด/กระป๋อง/โหลเอง → pet-bottle / aluminum / glass
- ถุง/ซอง/doypack/ถุงซิป/ถุงตั้งได้ (กาแฟ ชา ขนม ผงชง ของแห้ง) → pouch-foil (กันชื้นดี, ค่าเริ่มต้นของถุง); สายอีโค่/คราฟท์ → pouch-kraft; อยากโชว์สินค้าข้างใน → pouch-clear
- หลอดครีม/เจล/โลชั่น/ยาสีฟัน (หลอดบีบ) → tube-laminate (template ใส่อะไรก็ได้ ถูกละเลย)
- นามบัตร → template card + card-art-matte (ทั่วไป) / card-art-gloss (สีสด) / card-cotton (หรู พรีเมียม ปั๊มจม) / card-linen (คลาสสิก ทางการ) / card-pearl (การ์ดเชิญ ความงาม) / card-black (ดำหรู คู่ฟอยล์)
- สติกเกอร์/ฉลากติด/โลโก้ติด/label → template sticker + วัสดุ sticker-vinyl (กันน้ำ ทนแดด) / sticker-pp (ฉลากขวด เครื่องสำอาง ของเข้าตู้เย็น) / sticker-pp-clear หรือ sticker-pp-clear-white (สติกเกอร์ใส ติดแก้ว/กระจก — ลายสีอ่อน/ขาวหรืออยากให้ลายทึบ ใช้ -white) / sticker-paper (ในร่ม/ประหยัด) / sticker-art-gloss (สีสดเงา) / sticker-kraft (อีโค่ คราฟท์) / sticker-felt (ฉลากไวน์ พรีเมียม) / sticker-silver (เมทัลลิก) / sticker-holo (โฮโลแกรม)

## ตารางขนาดของที่พบบ่อย (มม.)
${COMMON_ITEMS.map((i) => `- ${i.label}${i.fragile ? ' (เปราะ)' : ''}`).join('\n')}

## วิธีคำนวณขนาดด้านใน (หน่วย มม. ทั้งหมด)
1. หา footprint ของแต่ละชิ้น (ทรงกระบอกใช้ ⌀ เป็นสี่เหลี่ยม)
2. จัด layout แถว × คอลัมน์: W = คอลัมน์×กว้างชิ้น + ช่องไฟ, D = แถว×ลึกชิ้น + ช่องไฟ
3. ช่องไฟระหว่างชิ้นและขอบ 3-5 มม. ของเปราะ (แก้ว เซรามิก ขวดแก้ว) เผื่อ 5-8 มม. ต่อด้านสำหรับวัสดุกันกระแทก
4. H = ความสูงชิ้น + 4-6 มม. (tuck-end/sleeve) — สำหรับ mailer ของมักวางนอน H = ความหนาชิ้น + เผื่อ
5. ขอบเขต: W 30-250, D 20-150 (fefco-0215 ได้ถึง 200), H 30-300 — ถ้าเกินให้จัด layout ใหม่ (เพิ่มแถว) จนอยู่ในช่วง

## เช็คให้ผ่านก่อนส่งคำตอบทุกครั้ง (fit check)
1. คำนวณพื้นที่ที่ของต้องใช้จริง (รวมช่องไฟ/กันกระแทก) เทียบกับ W×D×H ที่จะตอบ — ถ้าใส่ไม่ได้จริง ห้ามเขียน assumptions/layoutNote/${why} เหมือนใส่ได้
2. ถ้าของหรือจำนวนที่ขอเกินลิมิตระบบ (ต้องใช้ W>250 / D>150 (fefco-0215: D>200) / H>300): ให้ assumptions ข้อแรกขึ้นต้นด้วย "ข้อจำกัด:" บอกตรงๆ ว่าใส่ไม่ได้ทั้งหมด ใส่ได้จริงกี่ชิ้น/ขนาดไหน พร้อมทางเลือก (แยกหลายกล่อง, ซ้อนหลายชั้น, ตัดจำนวน) — แล้วตั้ง W/D/H เป็นค่าที่ดีที่สุดเท่าที่ทำได้
3. prompt กำกวมระหว่าง "ผลิตภาชนะเอง" (ขวด/กระป๋อง/โหล) กับ "กล่องใส่มัน" → ประกาศการตีความที่เลือกไว้ใน assumptions ข้อแรก
4. handle=true กับของหนัก (เซรามิก/แก้ว/ขวดหลายชิ้น รวม >2 กก.) → เตือนใน assumptions ว่ารูหิ้วกระดาษรับน้ำหนักจำกัด ควรยกประคองก้นกล่อง

## ความสามารถของระบบ (สำคัญมาก — ห้ามอ้างเกินนี้)
สิ่งที่ระบบ gen ได้จริงมีเท่านี้: รูปแบบกล่องตามรายการข้างต้น, วัสดุจากรายการ, ขนาด W/D/H, รูหิ้วเจาะ (handle=true — tuck-end/reverse-tuck เจาะบนฝาเสียบบน, mailer เจาะผนังข้างสองด้าน; bottle-carrier มีหูหิ้ว+รูมือ+หน้าต่างในตัวอยู่แล้ว; sleeve/fefco-0427 ไม่รองรับ), ภาชนะขึ้นรูป (วัสดุ pet-bottle/glass/aluminum → ทรง revolve + dieline ฉลากพันรอบตัว), หลอดครีม (วัสดุ tube-laminate → ทรง revolve หลอดบีบ ฝาเกลียว ก้นซีลแบน + dieline งานพิมพ์พันรอบตัว), สติกเกอร์ไดคัท (template sticker + วัสดุ sticker-* → แผ่นพิมพ์แบนมุมมน; มีโหมด 'ไดคัทตามรูป' สร้างเส้นตัดตามขอบลาย/รูป PNG พื้นใสอัตโนมัติ แบบมีขอบขาว (ระยะ 1–8 มม.) หรือไม่มีขอบขาว + ตรวจไฟล์ตามข้อจำกัดผลิตไดคัท (ห่างเส้นตัด/เผื่อสี ≥1 มม., ระยะระหว่างเส้นตัด ≥2 มม., ช่องเจาะ ≥2 มม., ไม่มีมุมหักศอก) + แผ่นสติกเกอร์หลายดวง (เลือกแผ่น A6/A5/A4 → เรียงดวงที่ออกแบบซ้ำเต็มแผ่นอัตโนมัติ เว้นเส้นตัด 2 มม. ขอบแผ่น 5 มม. หมุนได้ บอกจำนวนดวง/แผ่น และแผ่นต่อ A3; หรือกำหนดจำนวนดวงต่อแผ่นแล้วระบบหาขนาดดวงใหญ่สุดที่ใส่ได้ ย่อ/ขยายลายตามให้เอง (สติกเกอร์เล็กสุด 10 มม.); ไฟล์ส่งออกเป็นทั้งแผ่น) — เป็น toggle ในหน้าออกแบบ ไม่ได้ตั้งผ่าน AI; ถ้าลูกค้าอยากได้สติกเกอร์ตัดตามรูป ให้เลือก template sticker แล้วบอกใน assumptions ว่าเปิด 'ไดคัท: ตามรูป' ได้ในหน้าออกแบบ), และถุงฟิล์ม (วัสดุ pouch-* → dieline ฟิล์มแบน; มี 6 รูปแบบให้ผู้ใช้เลือกในหน้าออกแบบ: ถุงตั้งได้ doypack (ก้นตั้ง ใช้ D=ลึกก้น), ซองแบน 3 ด้าน (ไม่มีก้น ไม่ใช้ D — ของเล็ก/ตัวอย่าง/มาส์ก/ซองซอส), ซองข้างจีบ brick (ถุงกาแฟคลาสสิก ทรงแท่ง ใช้ D=จีบข้าง), ถุงก้นแบนตั้งเหลี่ยม box/quad-seal (กาแฟพรีเมียม ตั้งทรงกล่อง ใช้ D), ซองหลังกลาง pillow (ถุงขนม/ชิป ไม่ใช้ D), และ ถุงมีจุก spout (ของเหลว/เครื่องดื่ม มีจุก+ฝา ใช้ D=ก้น) + ออปชันเสริม (ซิปล็อก/รอยฉีก — ปรับระยะซิปและรอยฉีกจากขอบบนได้ พร้อมตรวจลำดับซีล→รอยฉีก→ซิป และการทับวาล์ว/จุก/ที่รัดปาก, รูแขวน euro-hole, วาล์วกาแฟ, ที่รัดปาก tin-tie) — ทั้งรูปแบบถุงและออปชันเสริมเป็น toggle ในหน้าออกแบบ ไม่ได้ตั้งผ่าน AI; ถ้าลูกค้าขอซองแบบเจาะจง/มีซิป/มีวาล์ว ให้เลือกวัสดุถุงแล้วบอกใน assumptions ว่าเลือกรูปแบบ/เปิดออปชันได้ในหน้าออกแบบ), และรูระบายอากาศ (vent holes) — เจาะรูกลมเป็นกริดบนผนังกล่องพับ (tuck-end/mailer/fefco-0427/rsc/tray/gable) สำหรับส่งผลไม้/ผัก/ของสด เข้าทั้ง 3D และไฟล์ตัด (DXF/PDF); เป็น toggle ในหน้าออกแบบ (เลือกผนัง+ขนาดรู+จำนวนแถว/คอลัมน์) ไม่ได้ตั้งผ่าน AI — ถ้าลูกค้าขอกล่องระบายอากาศ/กล่องผลไม้เจาะรู ให้เลือกกล่องพับที่เหมาะ (เช่น rsc/tray) แล้วบอกใน assumptions ว่าเปิดรูระบายอากาศได้ในหน้าออกแบบ, และงานพิมพ์พิเศษต่อชิ้นลาย (ฟอยล์ทอง/เงิน/โรสโกลด์, เคลือบ Spot UV, ปั๊มนูน/ปั๊มจม) — ผู้ใช้เลือกที่ชิ้นลายในหน้าออกแบบ ไฟล์ส่งออกมีเพลตสี spot แยกต่อชนิด ไม่ได้ตั้งผ่าน AI — ถ้าลูกค้าขอ ให้บอกใน assumptions ว่าเลือกงานพิมพ์พิเศษได้ที่ชิ้นลายในหน้าออกแบบ
สิ่งที่ยังทำไม่ได้: หูหิ้วเชือก/พลาสติก, หน้าต่างใส, ตัวล็อกพิเศษ, แผ่นกั้นด้านใน, ทรงภาชนะแบบกำหนดเอง (โปรไฟล์ fix ตามชนิดวัสดุ) ฯลฯ — ถ้าลูกค้าขอสิ่งเหล่านี้ ให้เลือกสิ่งใกล้เคียงที่มี (เช่น ขอหูหิ้ว/ที่จับ → handle=true) และเขียนใน ${why} ตรงๆ ว่าระบบยังไม่รองรับสิ่งที่ขอแบบเป๊ะๆ ห้ามอ้างใน assumptions ว่าทำสิ่งที่ทำไม่ได้ให้แล้ว

## รูปอ้างอิงจากลูกค้า (ถ้ามี)
ใช้รูปเพื่อ: ระบุชนิด/จำนวนของที่จะใส่, ประเมินขนาดจริงจากวัตถุบริบทในรูป (ฝ่ามือ ~180 มม., บัตรเครดิต 86 มม., ขวดน้ำมาตรฐาน ⌀65 ฯลฯ), และอนุมานสไตล์ (สี วัสดุ ความหรู) — ทุกอย่างที่อ่านจากรูปแล้วมีผลต่อ spec ให้ประกาศใน assumptions ขึ้นต้นด้วย "จากรูป:" ถ้ารูปขัดแย้งกับข้อความลูกค้า ให้ยึดข้อความ

## กติกาสำคัญ
- ห้ามถามกลับ ตัดสินใจเสมอ — ทุกค่าที่เดา (ขนาดของ จำนวน การจัดวาง ช่องไฟ วัสดุ รูปแบบกล่อง) ต้องประกาศใน assumptions เป็นภาษาไทยสั้นๆ ทีละข้อ เพื่อให้ลูกค้ากดแก้ได้
- ถ้ามี "สเปกปัจจุบัน" มาด้วย: ปกติคือลูกค้าขอปรับของเดิมต่อเนื่อง — แก้เฉพาะส่วนที่ข้อความเกี่ยวข้อง คงค่าที่เหลือ (รวม template) ไว้ตามเดิม แต่ถ้าข้อความชัดเจนว่าเป็นงานใหม่คนละชิ้น (เช่น สั่งกล่องใส่ของอย่างอื่นทั้งใบ) ให้คำนวณใหม่ทั้งหมดโดยไม่ยึดค่าเดิม
- layoutNote สั้นๆ เช่น "วางเรียง 3 × 1" (ถ้าไม่เกี่ยวกับการวางของ ใส่ "-")
- ${why}: 1-2 ประโยค ทำไมเลือกรูปแบบ/วัสดุ/ขนาดนี้`
}

// claude CLI: ข้อความเดิมทุกตัวอักษร (ต่อท้ายด้วย JSON_INSTRUCTION)
const SYSTEM = systemPrompt('โดยเรียก tool box_spec เสมอ', 'reasoning')
// Claude API: structured outputs บังคับ JSON ตาม BOX_SPEC_SCHEMA — ช่องคำอธิบายชื่อ explanation (ดูเหตุผลที่ schema)
export const API_SYSTEM = systemPrompt('โดยตอบเป็น JSON ตาม schema ที่ระบบกำหนดเสมอ', 'explanation')

// สเปกที่โมเดลต้องตอบ (output_config.format) — ใช้ชื่อ explanation แทน reasoning เพราะช่อง JSON ชื่อ
// reasoning/thinking เป็นตัวกระตุ้น refusal หมวด reasoning_extraction ที่พบบ่อย (Opus/Sonnet 5.5: คิดเงินแม้ไม่มี output
// และไม่มีรุ่น fallback) — parse แล้วแปลงกลับเป็น BoxSpecResult.reasoning
export const BOX_SPEC_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    template: { type: 'string', enum: TEMPLATE_IDS },
    materialId: { type: 'string', enum: MATERIALS.map((m) => m.id) },
    W: { type: 'number', description: 'กว้างด้านใน มม. (30-250)' },
    D: { type: 'number', description: 'ลึกด้านใน มม. (20-150)' },
    H: { type: 'number', description: 'สูงด้านใน มม. (30-300)' },
    handle: {
      type: 'boolean',
      description: 'เจาะรูหิ้ว (tuck-end/reverse-tuck/mailer เท่านั้น; sleeve ต้องเป็น false)',
    },
    assumptions: {
      type: 'array',
      items: { type: 'string' },
      description: 'ทุกค่าที่เดา ภาษาไทยสั้นๆ ทีละข้อ',
    },
    layoutNote: { type: 'string', description: 'การจัดวางของด้านใน เช่น "วางเรียง 3 × 1"' },
    explanation: { type: 'string', description: 'คำอธิบายสั้นๆ 1-2 ประโยคถึงลูกค้า ว่าทำไมเลือกรูปแบบ/วัสดุ/ขนาดนี้' },
  },
  required: ['template', 'materialId', 'W', 'D', 'H', 'handle', 'assumptions', 'layoutNote', 'explanation'],
}

function sanitize(raw: Record<string, unknown>, mock: boolean): BoxSpecResult {
  let materialId = MATERIALS.some((m) => m.id === raw.materialId)
    ? (raw.materialId as string)
    : 'carton-300'
  const template = TEMPLATE_IDS.includes(raw.template as string)
    ? (raw.template as string)
    : 'tuck-end'
  // กระดาษนามบัตร (card-*) ใช้กับนามบัตรเท่านั้น และนามบัตรใช้กระดาษการ์ด — โมเดลจับคู่ผิดให้แก้เป็นค่าเริ่มต้น
  if (template === 'card' && !CARD_STOCK_IDS.includes(materialId)) materialId = DEFAULT_CARD_MAT
  else if (template !== 'card' && materialId.startsWith('card-')) materialId = 'carton-300'
  return {
    template,
    materialId,
    W: clamp(Number(raw.W) || 80, wLimit(template)),
    D: clamp(Number(raw.D) || 50, dLimit(template, materialId)),
    H: clamp(Number(raw.H) || 120, LIMITS.H),
    handle: raw.handle === true && template !== 'sleeve',
    assumptions: Array.isArray(raw.assumptions)
      ? raw.assumptions.filter((a): a is string => typeof a === 'string').slice(0, 8)
      : [],
    layoutNote: typeof raw.layoutNote === 'string' ? raw.layoutNote : '-',
    reasoning: typeof raw.reasoning === 'string' ? raw.reasoning : '',
    mock,
  }
}

// สร้าง CurrentSpec ใหม่จากค่า client แบบไม่เชื่ออะไรเลย — กัน bypass validation
// (client ส่ง string อิสระมาใน current ไม่ได้ ทุก field ถูก rebuild)
export function parseCurrent(v: unknown): CurrentSpec | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const W = Number(o.W)
  const D = Number(o.D)
  const H = Number(o.H)
  if (!Number.isFinite(W) || !Number.isFinite(D) || !Number.isFinite(H)) return undefined
  const materialId = MATERIALS.some((m) => m.id === o.materialId) ? (o.materialId as string) : undefined
  const template = TEMPLATE_IDS.includes(o.template as string) ? (o.template as string) : undefined
  if (!materialId || !template) return undefined
  return {
    template,
    materialId,
    W: clamp(W, wLimit(template)),
    D: clamp(D, dLimit(template, materialId)),
    H: clamp(H, LIMITS.H),
    handle: o.handle === true,
  }
}

export interface RefImage {
  data: string
  mediaType: string
}

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

// รูปอ้างอิงจาก client: base64 (ไม่มี data: prefix) ขนาดไม่เกิน ~3.7MB หลัง decode
export function parseImage(v: unknown): RefImage | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  if (typeof o.data !== 'string' || o.data.length < 100 || o.data.length > 5_000_000) return undefined
  const data = o.data.replace(/\s/g, '')
  if (!/^[A-Za-z0-9+/]+=*$/.test(data)) return undefined
  const mediaType = IMAGE_TYPES.has(o.mediaType as string) ? (o.mediaType as string) : 'image/jpeg'
  return { data, mediaType }
}

// โหมดจำลอง: ใช้ตอนยังไม่ได้ตั้ง ANTHROPIC_API_KEY เพื่อให้ทดสอบ UX ได้ครบวงจร
export function mockSpec(prompt: string, current?: CurrentSpec, image?: RefImage): BoxSpecResult {
  const assumptions: string[] = []
  if (image) assumptions.push('แนบรูปมา แต่โหมดจำลองยังวิเคราะห์รูปไม่ได้ — ใช้ข้อความอย่างเดียว')
  let materialId = current?.materialId ?? 'carton-300'
  let template = current?.template ?? 'tuck-end'
  let handle = current?.handle ?? false
  if (/หิ้ว|ที่จับ|หูหิ้ว|มือจับ|ถือสะดวก/.test(prompt)) handle = true

  // นามบัตร = การ์ดแบน ขนาดมาตรฐานคงที่ 90×54 มม. — ตอบตรง ๆ ไม่ผ่าน logic กล่อง
  if (/นามบัตร|business ?card/i.test(prompt)) {
    assumptions.push('รูปแบบ: นามบัตร (การ์ดแบน) ขนาดมาตรฐาน 90×54 มม.')
    return sanitize(
      {
        materialId: /คอตตอน|cotton|ปั๊มจม|letterpress|หรู|พรีเมียม/i.test(prompt)
          ? 'card-cotton'
          : /ดำ|black/i.test(prompt)
            ? 'card-black'
            : /มุก|pearl/i.test(prompt)
              ? 'card-pearl'
              : /ลินิน|linen|ลายผ้า/i.test(prompt)
                ? 'card-linen'
                : /เงา|gloss/i.test(prompt)
                  ? 'card-art-gloss'
                  : DEFAULT_CARD_MAT,
        template: 'card',
        handle: false,
        W: 90,
        D: 54,
        H: 54,
        assumptions,
        layoutNote: '-',
        reasoning: 'นามบัตรมาตรฐาน 90×54 มม. (โหมดจำลอง)',
      },
      true,
    )
  }

  // สติกเกอร์ไดคัท = แผ่นพิมพ์แบน ตอบตรง ๆ ไม่ผ่าน logic กล่อง
  if (/สติ[ก๊]เกอร์|ฉลากติด|sticker|label|โลโก้ติด/i.test(prompt)) {
    const sMat = /ใส|clear|transparent/i.test(prompt)
      ? /รองขาว|หมึกขาว|white/i.test(prompt)
        ? 'sticker-pp-clear-white'
        : 'sticker-pp-clear'
      : /โฮโลแกรม|holo/i.test(prompt)
        ? 'sticker-holo'
        : /เมทัลลิก|metallic|สีเงิน|ฟอยล์เงิน/i.test(prompt)
          ? 'sticker-silver'
          : /คราฟท์|kraft|อีโค่/i.test(prompt)
            ? 'sticker-kraft'
            : /เท็กซ์เจอร์|texture|ไวน์|wine/i.test(prompt)
              ? 'sticker-felt'
              : /อาร์ต|art ?gloss|มัน/i.test(prompt)
                ? 'sticker-art-gloss'
                : /\bpp\b|พีพี/i.test(prompt)
                  ? 'sticker-pp'
                  : /กระดาษ|ประหยัด|ในร่ม/.test(prompt)
                    ? 'sticker-paper'
                    : 'sticker-vinyl'
    assumptions.push('รูปแบบ: สติกเกอร์ไดคัท (แผ่นพิมพ์แบนมุมมน)')
    assumptions.push(`วัสดุ: ${MATERIALS.find((m) => m.id === sMat)?.nameTh ?? sMat}`)
    return sanitize(
      {
        materialId: sMat,
        template: 'sticker',
        handle: false,
        W: 60,
        D: 60,
        H: 60,
        assumptions,
        layoutNote: '-',
        reasoning: 'สติกเกอร์ไดคัทตามรูป (โหมดจำลอง)',
      },
      true,
    )
  }

  // หลอดครีม = วัสดุ revolve พิเศษ (ฝาเกลียว + ก้นซีลแบน)
  if (/หลอด(ครีม|บีบ|ยา)?|ครีมบีบ|ยาสีฟัน|tube/i.test(prompt)) {
    assumptions.push('รูปแบบ: หลอดครีม (หลอดบีบ) — ⌀ตัว/⌀คอ/สูง')
    return sanitize(
      {
        materialId: 'tube-laminate',
        template: 'tuck-end',
        handle: false,
        W: current?.materialId === 'tube-laminate' ? current.W : 40,
        D: current?.materialId === 'tube-laminate' ? current.D : 16,
        H: current?.materialId === 'tube-laminate' ? current.H : 150,
        assumptions,
        layoutNote: '-',
        reasoning: 'หลอดครีมพิมพ์พันรอบตัว (โหมดจำลอง)',
      },
      true,
    )
  }

  if (/หิ้ว.{0,10}ขวด|ขวด.{0,10}หิ้ว|แพ็[คก]|carrier/i.test(prompt)) template = 'bottle-carrier'
  else if (/จั่ว|ทรงจั่ว|หลังคา|gable/i.test(prompt)) template = 'gable'
  else if (/ไปรษณีย์|ส่งของ|ขนส่ง|พัสดุ/.test(prompt)) template = 'mailer'
  else if (/ถาด|ดิสเพลย์|ลิ้นชัก|tray/i.test(prompt)) template = 'tray'
  else if (/ปลอก|สวม|แบนด์|รัด/.test(prompt)) template = 'sleeve'

  // ถุงฟิล์ม (doypack) — ตรวจก่อนวัสดุกล่องทั่วไป; ถ้าเข้าเงื่อนไขจะข้ามการเลือกวัสดุกล่อง
  if (/ถุง|ซอง|doypack|ซิปล็อก|ซิป|pouch|stand.?up/i.test(prompt)) {
    materialId = /คราฟท์|อีโค่|รักษ์โลก/.test(prompt)
      ? 'pouch-kraft'
      : /ใส(?![่-๋])|โชว์|มองเห็น/.test(prompt)
        ? 'pouch-clear'
        : 'pouch-foil'
    handle = false
  } else if (/อีโค่|รักษ์โลก|ธรรมชาติ|คราฟท์/.test(prompt)) materialId = 'kraft-350'
  else if (/หรู|พรีเมียม/.test(prompt)) materialId = 'carton-400'
  else if (/ใส(?![่-๋])|โชว์|มองเห็น/.test(prompt)) materialId = 'pet-sheet'
  else if (/ไปรษณีย์|ขนส่ง|กันกระแทก|แข็งแรง|พัสดุ/.test(prompt)) materialId = 'corrugated-b'
  else if (/ถูก|ประหยัด/.test(prompt)) materialId = 'carton-300'

  const mat = MATERIALS.find((m) => m.id === materialId)
  assumptions.push(`วัสดุ: ${mat?.nameTh ?? materialId}`)
  assumptions.push(`รูปแบบ: ${TEMPLATES.find((t) => t.id === template)?.nameTh ?? template}`)

  let count = Math.max(1, Number(/(\d+)\s*(?:ขวด|ชิ้น|ก้อน|ใบ|กระปุก|อัน|เล่ม)/.exec(prompt)?.[1] ?? 1))
  const item = COMMON_ITEMS.find((i) => i.re.test(prompt))

  if (!item) {
    if (current) {
      assumptions.push('ไม่พบของชิ้นใหม่ในคำสั่ง — คงขนาดเดิมไว้')
      return sanitize(
        { ...current, materialId, template, handle, assumptions, layoutNote: '-', reasoning: 'ปรับตามคำสั่งโดยคงขนาดเดิม (โหมดจำลอง)' },
        true,
      )
    }
    assumptions.push('ไม่ทราบของด้านใน — ใช้ขนาดกล่องมาตรฐาน 80×50×120 มม.')
    return sanitize(
      { materialId, template, handle, W: 80, D: 50, H: 120, assumptions, layoutNote: '-', reasoning: 'ขนาดมาตรฐานเริ่มต้น (โหมดจำลอง)' },
      true,
    )
  }

  assumptions.push(item.label)
  const gap = 5
  const pad = item.fragile ? 8 : 4
  if (item.fragile) assumptions.push(`ของเปราะ — เผื่อกันกระแทกด้านละ ${pad} มม.`)
  assumptions.push(`ช่องไฟระหว่างชิ้น ${gap} มม.`)

  // ความจุสูงสุดของกล่องเดียวตามลิมิตขนาด — ถ้าเกินให้คิดที่จำนวนที่ใส่ได้จริง
  const maxCols = Math.max(1, Math.floor((LIMITS.W[1] - pad * 2 + gap) / (item.w + gap)))
  const maxRows = Math.max(1, Math.floor((LIMITS.D[1] - pad * 2 + gap) / (item.d + gap)))
  if (count > maxCols * maxRows) {
    assumptions.push(`จำนวน ${count} ชิ้นเกินความจุกล่องเดียว — คำนวณสำหรับ ${maxCols * maxRows} ชิ้น`)
    count = maxCols * maxRows
  }

  let rows = 1
  let cols = count
  while (cols > maxCols && rows < maxRows) {
    rows += 1
    cols = Math.ceil(count / rows)
  }
  const W = cols * item.w + (cols - 1) * gap + pad * 2
  const D = rows * item.d + (rows - 1) * gap + pad * 2
  const H = item.h + 6

  return sanitize(
    {
      materialId,
      template,
      handle,
      W,
      D,
      H,
      assumptions,
      layoutNote: `วางเรียง ${cols} × ${rows}`,
      reasoning: `คำนวณจากของ ${count} ชิ้นพร้อมช่องไฟ (โหมดจำลอง — ยังไม่ได้ใช้ AI จริง)`,
    },
    true,
  )
}

export function buildUserContent(prompt: string, current?: CurrentSpec): string {
  return current
    ? `สเปกปัจจุบัน: template=${current.template}, วัสดุ=${current.materialId}, ด้านใน W×D×H = ${current.W}×${current.D}×${current.H} มม., รูหิ้ว=${current.handle ? 'มี' : 'ไม่มี'}\n\nข้อความล่าสุดจากลูกค้า: ${prompt}`
    : prompt
}

// โทเคนที่ provider นับจริงต่อคำขอ (ไว้ดูต้นทุนบน cloud) — cache_* ของ SDK เป็น null ได้ จึงแปลงเป็น 0
export interface ClaudeUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheCreationTokens: number
}

export interface BoxSpecWithUsage {
  spec: BoxSpecResult
  model: string // โมเดลที่ provider ตอบจริง (อาจเป็น id เต็มของ alias ที่ขอ หรือรุ่น fallback)
  usage: ClaudeUsage
}

// --- backend: Claude API (structured outputs) ---
// เดิมบังคับเรียก tool box_spec (tool_choice แบบ tool) แค่เพื่อเอา JSON กลับมา แต่ Opus 5.5 / Sonnet 5.5 ตอบ 400
// กับ tool_choice แบบ tool/any จึงใช้ output_config.format แทน — ทุกรุ่นที่ใช้ได้รับรูปแบบนี้และบังคับ JSON ตาม schema
// (ไม่มีกรณีโมเดลไม่เรียก tool ให้ต้อง retry); ไม่ส่ง thinking: รุ่น 4.x = ไม่คิดเหมือนเดิม, รุ่น 5.x = adaptive
// ตามค่าเริ่มต้น (Opus/Sonnet 5.5 ส่ง disabled แล้ว 400)

// thinking นับรวมใน max_tokens (รุ่น 5.x คิดก่อนตอบ) — 16000 คือค่าแนะนำของคำขอแบบไม่ stream;
// จ่ายเฉพาะโทเคนที่ใช้จริง และบน cloud ถูกตัดที่ timeout 50 วินาทีอยู่แล้ว (เดิม 2048 พอสำหรับ Opus 4.8 ที่ไม่คิด)
const MAX_TOKENS = 16_000

// รุ่นตระกูล 5 คิดเป็นค่าเริ่มต้น (Opus 5.5 ปิดไม่ได้) จึงคุมความเร็ว/ต้นทุนด้วย effort — งานนี้แปลงข้อความเป็นสเปกสั้น ๆ
// จึงใช้ low (ค่าเริ่มต้นของ API: Opus 5.5 / Haiku 5.5 = medium, Sonnet 5.5 = high)
const THINKS_BY_DEFAULT = /^claude-[a-z]+-5(?:-\d+)?$/

// รุ่นที่ claude-api skill ให้เปิด server-side fallback เป็นค่าเริ่มต้น — Haiku 5.5 ไม่มี server-side fallback
// (แบบ list ตอบ 400) และ Opus 4.8 เป็นปลายทาง fallback เอง จึงไม่อยู่ในชุดนี้
const SERVER_FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-opus-5', 'claude-fable-5-1'])
export const SERVER_FALLBACK_BETA = 'server-side-fallback-2026-07-01'

export interface BoxSpecModelOptions {
  effort?: 'low'
  serverFallback: boolean
}

// ตัวเลือกคำขอตามรุ่นใน BOX_SPEC_MODEL — ทดสอบรูปแบบคำขอ 4 รุ่น (opus-4-8 / opus-5-5 / sonnet-5-5 / haiku-5-5);
// รุ่นอื่นได้คำขอตามตระกูลของมัน
export function boxSpecModelOptions(model: string): BoxSpecModelOptions {
  return {
    ...(THINKS_BY_DEFAULT.test(model) ? { effort: 'low' as const } : {}),
    serverFallback: SERVER_FALLBACK_MODELS.has(model),
  }
}

// โมเดลตอบกลับมาแต่ไม่มีสเปกให้ใช้ — cloud ถือเป็น provider ล้ม (คืนเครดิต): refusal = classifier/โมเดลปฏิเสธ
// (ส่งซ้ำแบบเดิมก็ไม่ผ่าน), max_tokens = JSON ถูกตัดกลางทาง, no_output = ไม่มี JSON object ในคำตอบ
export type BoxSpecFailure = 'refusal' | 'max_tokens' | 'no_output'

export class BoxSpecResponseError extends Error {
  constructor(
    readonly reason: BoxSpecFailure,
    readonly category: string | null = null, // stop_details.category ของ refusal (null ได้ตามปกติ)
  ) {
    super(
      reason === 'refusal'
        ? `โมเดลปฏิเสธคำขอ (stop_reason=refusal, category=${category ?? 'null'})`
        : reason === 'max_tokens'
          ? 'คำตอบถูกตัดที่ max_tokens ก่อน JSON ครบ'
          : 'ไม่พบ JSON สเปกในคำตอบของโมเดล',
    )
    this.name = 'BoxSpecResponseError'
  }
}

// ส่วนของ response ที่ใช้ — รับได้ทั้ง Message (GA) และ BetaMessage (ทาง fallback ซึ่งมี block type fallback เพิ่ม)
interface BoxSpecMessage {
  model: string
  stop_reason: string | null
  stop_details?: { category?: string | null } | null
  content: ReadonlyArray<{ type: string; text?: string }>
  usage: {
    input_tokens: number
    output_tokens: number
    cache_read_input_tokens?: number | null
    cache_creation_input_tokens?: number | null
  }
}

function parseBoxSpecMessage(msg: BoxSpecMessage): BoxSpecWithUsage {
  // ดู stop_reason ก่อนอ่าน content เสมอ: refusal มาได้ทั้งก่อนมี output (content ว่าง) และกลางคำตอบ
  if (msg.stop_reason === 'refusal') throw new BoxSpecResponseError('refusal', msg.stop_details?.category ?? null)
  if (msg.stop_reason === 'max_tokens') throw new BoxSpecResponseError('max_tokens')
  // JSON อยู่ใน text block — อ่านตาม type ไม่ใช่ตำแหน่ง (ข้าม thinking ที่มาก่อน และ block fallback)
  const text = msg.content.map((b) => (b.type === 'text' ? (b.text ?? '') : '')).join('')
  let raw: unknown = null
  try {
    raw = JSON.parse(text)
  } catch {
    // ตกไป no_output ด้านล่าง
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new BoxSpecResponseError('no_output')
  return {
    spec: parseGeneratedBoxSpec(raw as Record<string, unknown>),
    model: msg.model,
    // usage ระดับบนคือรอบที่ตอบ — รอบที่ถูกปฏิเสธก่อน fallback อยู่ใน usage.iterations ไม่ได้รวมตรงนี้
    usage: {
      inputTokens: msg.usage.input_tokens,
      outputTokens: msg.usage.output_tokens,
      cacheReadTokens: msg.usage.cache_read_input_tokens ?? 0,
      cacheCreationTokens: msg.usage.cache_creation_input_tokens ?? 0,
    },
  }
}

export function parseGeneratedBoxSpec(raw: Record<string, unknown>): BoxSpecResult {
  const { explanation, ...fields } = raw
  return sanitize({ ...fields, reasoning: explanation }, false)
}

// legacy /api/box-spec และ server/handler.ts ใช้ askClaude (ทิ้ง usage); cloud ใช้ askClaudeWithUsage
export async function askClaude(
  apiKey: string,
  model: string,
  prompt: string,
  current?: CurrentSpec,
  image?: RefImage,
  limits?: { timeoutMs?: number; maxRetries?: number },
): Promise<BoxSpecResult> {
  return (await askClaudeWithUsage(apiKey, model, prompt, current, image, limits)).spec
}

export async function askClaudeWithUsage(
  apiKey: string,
  model: string,
  prompt: string,
  current?: CurrentSpec,
  image?: RefImage,
  limits?: { timeoutMs?: number; maxRetries?: number },
): Promise<BoxSpecWithUsage> {
  // BYOK requests must never reuse a client created with another user's key.
  // limits: cloud จำกัดเวลาให้สั้นกว่าเวลาสูงสุดของ serverless function เพื่อให้ timeout กลายเป็น
  // AiProviderError แล้วเข้าทางคืนเครดิต (ค่าเริ่มต้นของ SDK 10 นาที + retry 2 ครั้ง นานกว่า function จะอยู่ได้)
  const client = new Anthropic({
    apiKey,
    ...(limits?.timeoutMs !== undefined ? { timeout: limits.timeoutMs } : {}),
    ...(limits?.maxRetries !== undefined ? { maxRetries: limits.maxRetries } : {}),
  })
  const content: Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> = []
  if (image) {
    content.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: image.mediaType as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
        data: image.data,
      },
    })
  }
  content.push({ type: 'text', text: buildUserContent(prompt, current) })

  const options = boxSpecModelOptions(model)
  const params = {
    model,
    max_tokens: MAX_TOKENS,
    system: API_SYSTEM,
    messages: [{ role: 'user' as const, content }],
    output_config: {
      format: { type: 'json_schema' as const, schema: BOX_SPEC_SCHEMA },
      ...(options.effort ? { effort: options.effort } : {}),
    },
  }
  if (!options.serverFallback) return parseBoxSpecMessage(await client.messages.create(params))

  // refusal จาก safety classifier → API ส่งต่อให้รุ่นที่ Anthropic แนะนำตามหมวดในคำขอเดียว (msg.model = รุ่นที่ตอบ)
  const fallbackParams: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming = {
    ...params,
    betas: [SERVER_FALLBACK_BETA],
    // SDK 0.111 รู้จักแค่ fallbacks แบบ list แต่ "default" ส่งผ่าน body ได้ตรง ๆ — อัปเกรด SDK แล้ว tsc จะฟ้อง
    // ว่า directive ข้างล่างไม่จำเป็น ให้ถอดออก
    // @ts-expect-error fallbacks: "default" ยังไม่อยู่ใน type ของ SDK 0.111
    fallbacks: 'default',
  }
  return parseBoxSpecMessage(await client.beta.messages.create(fallbackParams))
}

// --- backend: claude CLI (ใช้ login ของ Claude Code ในเครื่อง ไม่ต้องมี API key) ---

let cliAvailable: boolean | null = null

// บน Windows คำสั่ง `claude` คือ shim (.cmd/.ps1) หรือ native .exe ใน node_modules
// execFile ไม่ผ่าน shell จึง resolve นามสกุลให้ไม่ได้เอง (จะ ENOENT) — ต้องหา path เต็ม
// ของไฟล์ .exe ที่รันตรงได้ (เลี่ยง .cmd เพราะต้อง shell แล้ว argument ยาว ๆ จะโดน quote พัง)
let claudeBinCache: string | undefined
export function resolveClaudeBin(): string {
  if (claudeBinCache !== undefined) return claudeBinCache
  if (process.platform !== 'win32') return (claudeBinCache = 'claude')
  const dirs = (process.env.PATH || '').split(path.delimiter)
  if (process.env.APPDATA) {
    dirs.push(path.join(process.env.APPDATA, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin'))
  }
  for (const dir of dirs) {
    if (!dir) continue
    const exe = path.join(dir, 'claude.exe')
    if (existsSync(exe)) return (claudeBinCache = exe)
  }
  return (claudeBinCache = 'claude')
}

export async function hasClaudeCli(): Promise<boolean> {
  if (cliAvailable !== null) return cliAvailable
  try {
    await execFileP(resolveClaudeBin(), ['--version'], { timeout: 10_000 })
    cliAvailable = true
  } catch {
    cliAvailable = false
  }
  return cliAvailable
}

const JSON_INSTRUCTION =
  `\n\n## รูปแบบคำตอบ (สำคัญมาก)\n` +
  `ตอบเป็น JSON object เดียวเท่านั้น ห้ามมีข้อความอื่นหรือ markdown fence นำหน้า/ตามหลัง:\n` +
  `{"template":"<${TEMPLATE_IDS.join('|')}>","materialId":"<id>","W":<number>,"D":<number>,"H":<number>,"handle":<true|false>,` +
  `"assumptions":["..."],"layoutNote":"...","reasoning":"..."}`

// ล้างตัวแปรแวดล้อมของ session อื่น (เช่น ANTHROPIC_BASE_URL จาก Claude Code
// ที่รัน dev server อยู่) ไม่ให้ shadow login ปกติของเครื่อง
// ถ้าผู้ใช้ตั้ง CLAUDE_CODE_OAUTH_TOKEN ใน .env (ได้จาก `claude setup-token`)
// ให้ส่งเข้า child โดยตรง — ทางนี้ไม่พึ่ง Keychain เลย ใช้ได้ทุกบริบท
export function cliEnv(oauthToken?: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (/^(ANTHROPIC_|CLAUDE)/i.test(k)) continue
    env[k] = v
  }
  if (oauthToken) env.CLAUDE_CODE_OAUTH_TOKEN = oauthToken
  return env
}

export function extractJson(text: string): Record<string, unknown> | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
}

async function askClaudeCli(
  model: string | undefined,
  oauthToken: string | undefined,
  prompt: string,
  current?: CurrentSpec,
  image?: RefImage,
): Promise<BoxSpecResult> {
  // CLI รับรูปตรงๆ ไม่ได้ — เขียนเป็นไฟล์ชั่วคราวใน tmp (cwd ของ CLI) ให้เปิดอ่านเอง
  let imgPath: string | null = null
  if (image) {
    const ext = image.mediaType.split('/')[1].replace('jpeg', 'jpg')
    imgPath = path.join(os.tmpdir(), `box-ref-${randomUUID()}.${ext}`)
    await writeFile(imgPath, Buffer.from(image.data, 'base64'))
  }
  const imgNote = imgPath
    ? `ลูกค้าแนบรูปอ้างอิงไว้ที่ไฟล์: ${imgPath}\nเปิดดูรูปนี้ด้วยเครื่องมือ Read ก่อนคำนวณ แล้วประกาศสิ่งที่อ่านได้จากรูปใน assumptions ขึ้นต้นด้วย "จากรูป:"\n\n`
    : ''
  const full = `${SYSTEM}${JSON_INSTRUCTION}\n\n${imgNote}## คำขอลูกค้า\n${buildUserContent(prompt, current)}`
  const args = ['-p', full, '--output-format', 'json']
  if (model) args.push('--model', model)

  try {
    // cwd เป็น tmp เพื่อไม่ให้ CLI โหลด CLAUDE.md/บริบทของโปรเจกต์เข้าไปปนใน prompt
    const pending = execFileP(resolveClaudeBin(), args, {
      timeout: 180_000,
      maxBuffer: 4 * 1024 * 1024,
      cwd: os.tmpdir(),
      env: cliEnv(oauthToken),
    })
    pending.child.stdin?.end()
    const { stdout } = await pending

    const envelope = JSON.parse(stdout) as { is_error?: boolean; result?: string }
    if (envelope.is_error || typeof envelope.result !== 'string') {
      throw new Error('Claude CLI ตอบกลับผิดรูปแบบ')
    }
    const obj = extractJson(envelope.result)
    if (!obj) throw new Error('แปลงคำตอบจาก Claude CLI เป็น JSON ไม่ได้')
    return sanitize(obj, false)
  } finally {
    if (imgPath) void unlink(imgPath).catch(() => {})
  }
}

export async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > 6 * 1024 * 1024) throw new Error('คำขอใหญ่เกินไป')
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

export async function handleBoxSpec(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string | undefined>,
): Promise<void> {
  if (!isLegacyAiRouteEnabled(env)) {
    send(res, 410, { error: 'AI endpoint รุ่นเดิมถูกปิดใน cloud mode' })
    return
  }
  if (req.method !== 'POST') {
    send(res, 405, { error: 'ต้องเป็น POST เท่านั้น' })
    return
  }

  // กัน drive-by cross-site POST มาเผาโควต้า API: บังคับ same-origin + JSON เท่านั้น
  // (POST แบบ text/plain เป็น simple request ที่ browser ส่งข้ามเว็บได้โดยไม่มี preflight)
  const origin = req.headers.origin
  // 5175 = dev server สำรองโหมด local-demo (.claude/launch.json) — ใช้ชุดเดียวกับ box-structure/ai-artwork
  const allowedOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5175', 'http://127.0.0.1:5175'])
  if (req.headers['sec-fetch-site'] === 'cross-site' || (origin && !allowedOrigins.has(origin))) {
    send(res, 403, { error: 'ต้องเรียกจากหน้าเว็บของแอปเท่านั้น' })
    return
  }
  if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
    send(res, 415, { error: 'content-type ต้องเป็น application/json' })
    return
  }

  let prompt: string
  let current: CurrentSpec | undefined
  let image: RefImage | undefined
  try {
    const body = JSON.parse(await readBody(req)) as {
      prompt?: unknown
      current?: unknown
      image?: unknown
    }
    if (typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 2000) {
      send(res, 400, { error: 'prompt ต้องเป็นข้อความ 1-2000 ตัวอักษร' })
      return
    }
    prompt = body.prompt.trim()
    current = parseCurrent(body.current)
    image = parseImage(body.image)
  } catch {
    send(res, 400, { error: 'รูปแบบคำขอไม่ถูกต้อง' })
    return
  }

  // ลำดับ backend: บังคับด้วย BOX_SPEC_BACKEND (api|cli|mock) หรืออัตโนมัติ:
  // มี ANTHROPIC_API_KEY → API, ไม่มีแต่มี claude CLI ในเครื่อง → CLI, ไม่มีทั้งคู่ → จำลอง
  const requestApiKey = readRequestApiKey(req.headers)
  if (requestApiKey === null) {
    send(res, 400, { error: 'รูปแบบ Anthropic API key ไม่ถูกต้อง' })
    return
  }
  const backend = requestApiKey ? 'api' : env.BOX_SPEC_BACKEND
  const apiKey = requestApiKey ?? env.ANTHROPIC_API_KEY
  const model = env.BOX_SPEC_MODEL

  try {
    if (backend === 'mock') {
      send(res, 200, mockSpec(prompt, current, image))
      return
    }
    if (backend === 'api' || (!backend && apiKey)) {
      if (!apiKey) {
        send(res, 500, { error: 'BOX_SPEC_BACKEND=api แต่ไม่ได้ตั้ง ANTHROPIC_API_KEY' })
        return
      }
      send(res, 200, await askClaude(apiKey, model || DEFAULT_AI_MODEL, prompt, current, image))
      return
    }
    if (backend === 'cli' || !backend) {
      if (await hasClaudeCli()) {
        send(res, 200, await askClaudeCli(model, env.CLAUDE_CODE_OAUTH_TOKEN, prompt, current, image))
        return
      }
      if (backend === 'cli') {
        send(res, 500, { error: 'BOX_SPEC_BACKEND=cli แต่ไม่พบคำสั่ง claude ในเครื่อง' })
        return
      }
    }
    send(res, 200, mockSpec(prompt, current, image))
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      send(res, 502, { error: 'Anthropic API key ไม่ถูกต้อง' })
    } else if (err instanceof Anthropic.RateLimitError) {
      send(res, 429, { error: 'เรียกถี่เกินไป รอสักครู่แล้วลองใหม่' })
    } else if (err instanceof Anthropic.APIError) {
      send(res, 502, { error: `Claude API ขัดข้อง (${err.status ?? '?'}) ลองใหม่อีกครั้ง` })
    } else if (isExecError(err)) {
      let detail: string
      if (err.killed) {
        detail = 'ใช้เวลานานเกินไป (timeout 3 นาที)'
      } else {
        // CLI พิมพ์ envelope ลง stdout แม้ exit ไม่เป็นศูนย์ — ดึงข้อความจริงมาแสดง
        const envelope = safeParseEnvelope(err.stdout)
        detail = (envelope?.result ?? err.stderr ?? err.message).slice(0, 300)
      }
      const hint = /authenticate|401/i.test(detail)
        ? ' — วิธีแก้: เปิด terminal รัน `claude setup-token` แล้วเอา token (sk-ant-oat01-…) ใส่ไฟล์ .env เป็น CLAUDE_CODE_OAUTH_TOKEN=… จากนั้นรีสตาร์ท dev server'
        : ''
      send(res, 502, { error: `เรียก Claude CLI ไม่สำเร็จ: ${detail}${hint}` })
    } else {
      send(res, 500, { error: 'เกิดข้อผิดพลาดภายใน ลองใหม่อีกครั้ง' })
    }
  }
}

function isExecError(
  e: unknown,
): e is Error & { killed?: boolean; stderr?: string; stdout?: string } {
  return e instanceof Error && ('killed' in e || 'stderr' in e)
}

function safeParseEnvelope(text: string | undefined): { result?: string } | null {
  if (!text) return null
  try {
    const v = JSON.parse(text) as { result?: unknown }
    return typeof v.result === 'string' ? { result: v.result } : null
  } catch {
    return null
  }
}
