import type { BoxParams, Dieline, Material } from '../types'
import { generateReverseTuckBox, generateTuckEndBox } from './tuckEnd'
import { generateMailerBox } from './mailer'
import { generateFefco0427, FEFCO0427_SPIN as SPIN_0427 } from './fefco0427'
import { generateSleeve } from './sleeve'
import { generateBottleCarrier } from './bottleCarrier'
import { generateTrayBox } from './tray'
import { generateGableBox } from './gable'
import { generateRSCBox } from './rsc'
import { generateCard } from './card'
import { BANNER_PRESETS, MEDIA_SIZE, POSTER_PRESETS, bannerMm, generateBanner, generatePoster, isPrintMedia } from './printMedia'
import { generateSticker } from './sticker'
import { generateLidBox } from './lidBox'
import { generateSlideBox } from './slideBox'
import { generateDisplayBox } from './displayBox'
import { generateHangingDoorBox } from './hangingDoorBox'
import { generateTaperedLidBox, TAPERED_LID_BOX_ID } from './taperedLidBox'
import { generateFefco0215 } from './fefco0215'
import { generateFefco0202 } from './fefco0202'
import { generateFefco0217 } from './fefco0217'
import { generateRolloverMailer } from './rolloverMailer'
// import { generateWedgeBox } from './wedge' // กล่องแซนวิช — ซ่อนไว้ก่อน (re-add เมื่อเปิดใช้)

export interface BoxTemplate {
  id: string
  nameTh: string
  nameEn: string
  detail: string
  detailEn: string
  defaults: BoxParams
  tilt: number
  // หมุนแผ่นในระนาบใน 3D (rad, ก่อนเอียง) — ใช้เมื่อ generate หมุนผัง dieline ให้ตรงแบบมาตรฐาน
  spin?: number
  supportsHandle: boolean
  supportsVents?: boolean // รองรับรูระบายอากาศ (กล่องทรงปิด/ถาดที่มีผนังตั้ง)
  maxD?: number // ลึก D สูงสุด (มม.) เมื่อไม่ใช่ D_MAX ทั่วไป
  maxW?: number // กว้าง W สูงสุด (มม.) เมื่อไม่ใช่ W_MAX ทั่วไป — ต้อง ≥ defaults.W ไม่งั้นงานหดหลังเปิดใหม่ (เทสต์ sizeLimits)
  foldDepth: (box: BoxParams, mat: Material) => number
  generate: (box: BoxParams, mat: Material) => Dieline
}

export const TEMPLATES: BoxTemplate[] = [
  {
    id: 'tuck-end',
    nameTh: 'กล่องฝาเสียบ (tuck end)',
    nameEn: 'Straight tuck end box',
    detail: 'เครื่องสำอาง · ยา/อาหารเสริม · ขนม · สินค้าชิ้นเดียวทั่วไป',
    detailEn: 'Cosmetics · medicine/supplements · snacks · single items',
    defaults: { W: 80, D: 50, H: 120 },
    tilt: 0,
    supportsHandle: true,
    supportsVents: true,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateTuckEndBox,
  },
  {
    id: 'reverse-tuck',
    nameTh: 'กล่องฝาเสียบสลับ (reverse tuck)',
    nameEn: 'Reverse tuck end box',
    detail: 'ผังมาตรฐานโรงพิมพ์ · ฝาบน-ล่างคนละด้าน · ยา/เครื่องสำอาง/ขนม',
    detailEn: 'Standard print layout · top and bottom tucks on opposite sides · medicine/cosmetics/snacks',
    defaults: { W: 80, D: 50, H: 120 },
    tilt: 0,
    supportsHandle: true,
    supportsVents: true,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateReverseTuckBox,
  },
  {
    id: 'mailer',
    nameTh: 'กล่องไปรษณีย์ฝาพับ (≈FEFCO 0426)',
    nameEn: 'Mailer box (≈FEFCO 0426)',
    detail: 'ส่งของออนไลน์ · กล่อง subscription · ชุดของฝากหลายชิ้น',
    detailEn: 'Online shipping · subscription boxes · multi-item gift sets',
    defaults: { W: 200, D: 140, H: 60 }, // กล่องไปรษณีย์ไทยเบอร์ A (14×20×6 ซม.)
    tilt: -Math.PI / 2,
    supportsHandle: true,
    supportsVents: true,
    foldDepth: (b, m) => b.H + m.thickness,
    generate: generateMailerBox,
  },
  {
    id: 'rollover-mailer',
    nameTh: 'กล่องไปรษณีย์ขอบม้วน (rollover mailer)',
    nameEn: 'Rollover mailer box',
    detail: 'กล่องแบรนด์พรีเมียม · ส่งเสื้อผ้า/เครื่องสำอาง · ของขวัญ',
    detailEn: 'Premium brand boxes · clothing/cosmetics shipping · gifts',
    defaults: { W: 250, D: 170, H: 90 }, // กล่องไปรษณีย์ไทยเบอร์ B (17×25×9 ซม.)
    maxD: 200,
    tilt: -Math.PI / 2,
    supportsHandle: false,
    foldDepth: (b, m) => b.H + m.thickness,
    generate: generateRolloverMailer,
  },
  {
    id: 'fefco-0427',
    nameTh: 'กล่องไปรษณีย์ฝาล็อก (FEFCO 0427)',
    nameEn: 'Locking mailer box (FEFCO 0427)',
    detail: 'ส่งหนังสือ/ของหนัก · อีคอมเมิร์ซ · สินค้ากันกระแทก',
    detailEn: 'Books/heavy items · e-commerce · protective shipping',
    defaults: { W: 200, D: 140, H: 60 }, // กล่องไปรษณีย์ไทยเบอร์ A (14×20×6 ซม.)
    tilt: -Math.PI / 2,
    spin: SPIN_0427,
    supportsHandle: false,
    supportsVents: true,
    foldDepth: (b, m) => b.H + m.thickness,
    generate: generateFefco0427,
  },
  {
    id: 'fefco-0215',
    nameTh: 'กล่องฝาบนก้นล็อก (FEFCO 0215)',
    nameEn: 'Tuck top, lock bottom box (FEFCO 0215)',
    detail: 'สินค้ารีเทลวางชั้น · เครื่องสำอาง · ขนม/อาหารแห้ง',
    detailEn: 'Shelf retail · cosmetics · snacks/dry food',
    defaults: { W: 90, D: 60, H: 150 },
    maxD: 200,
    tilt: 0,
    supportsHandle: false,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateFefco0215,
  },
  {
    id: 'fefco-0202',
    nameTh: 'กล่องลูกฟูกลิ้นเกย OSC (FEFCO 0202)',
    nameEn: 'Overlap slotted carton OSC (FEFCO 0202)',
    detail: 'ของหนัก/ทรงสูงแคบ · ขวด · อะไหล่/ชิ้นส่วน',
    detailEn: 'Heavy/tall narrow items · bottles · spare parts',
    defaults: { W: 120, D: 90, H: 180 },
    tilt: 0,
    supportsHandle: false,
    supportsVents: true,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateFefco0202,
  },
  {
    id: 'rsc',
    nameTh: 'กล่องลูกฟูก RSC (FEFCO 0201)',
    nameEn: 'Regular slotted carton RSC (FEFCO 0201)',
    detail: 'ลังขนส่งทั่วไป · สต็อก/กระจายสินค้า · สินค้าจำนวนมาก',
    detailEn: 'General shipping cartons · stock/distribution · bulk goods',
    defaults: { W: 300, D: 200, H: 110 }, // กล่องไปรษณีย์ไทยเบอร์ C (20×30×11 ซม.) — ฝาชน RSC
    maxW: 300,
    maxD: 200,
    tilt: 0,
    supportsHandle: false,
    supportsVents: true,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateRSCBox,
  },
  {
    id: 'fefco-0217',
    nameTh: 'กล่องหูหิ้วทรงจั่ว (FEFCO 0217)',
    nameEn: 'Gable carry box (FEFCO 0217)',
    detail: 'เค้ก/เบเกอรี่ · ของฝากถือกลับ · ชุดของขวัญ',
    detailEn: 'Cakes/bakery · take-home gifts · gift sets',
    defaults: { W: 300, D: 150, H: 180 },
    maxW: 300,
    tilt: 0,
    supportsHandle: false,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateFefco0217,
  },
  {
    id: 'bottle-carrier',
    nameTh: 'กล่องหูหิ้วขวด (bottle carrier)',
    nameEn: 'Bottle carrier',
    detail: 'ขวดน้ำ/น้ำผลไม้ · เบียร์คราฟท์ · ซอส/เครื่องปรุง (2-6 ขวด)',
    detailEn: 'Water/juice bottles · craft beer · sauces/condiments (2–6 bottles)',
    defaults: { W: 150, D: 150, H: 230 },
    tilt: -Math.PI / 2,
    supportsHandle: false,
    foldDepth: (b) => b.H + 55,
    generate: generateBottleCarrier,
  },
  {
    id: 'sleeve',
    nameTh: 'ปลอกสวม (sleeve)',
    nameEn: 'Sleeve',
    detail: 'แบนด์รอบกล่องอาหาร · สบู่/เทียนหอม · เซ็ตของขวัญ',
    detailEn: 'Bands around food boxes · soap/candles · gift sets',
    defaults: { W: 80, D: 50, H: 60 },
    tilt: 0,
    supportsHandle: false,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateSleeve,
  },
  {
    id: 'lid-box',
    nameTh: 'กล่องฝาครอบ (FEFCO 0300 telescope)',
    nameEn: 'Telescope lid box (FEFCO 0300)',
    detail: 'ของขวัญพรีเมียม · รองเท้า · เซ็ตเครื่องสำอาง',
    detailEn: 'Premium gifts · shoes · cosmetic sets',
    defaults: { W: 160, D: 110, H: 70 },
    tilt: -Math.PI / 2,
    supportsHandle: false,
    foldDepth: (b, m) => b.H + m.thickness,
    generate: generateLidBox,
  },
  {
    id: 'slide-box',
    nameTh: 'กล่องฝาสไลด์ (matchbox)',
    nameEn: 'Slide box (matchbox)',
    detail: 'เครื่องประดับ · ของขวัญชิ้นเล็ก · ช็อกโกแลต/ขนม',
    detailEn: 'Jewellery · small gifts · chocolate/sweets',
    defaults: { W: 90, D: 120, H: 35 },
    tilt: -Math.PI / 2,
    supportsHandle: false,
    foldDepth: (b, m) => b.H + m.thickness,
    generate: generateSlideBox,
  },
  // กล่องแซนวิช (wedge) — ซ่อนจาก UI ไว้ก่อน (generator/เทสต์ยังอยู่ใน wedge.ts) เปิดใช้ได้โดย uncomment
  // {
  //   id: 'wedge',
  //   nameTh: 'กล่องแซนวิช (wedge)',
  //   detail: 'ปริซึมสามเหลี่ยม ฐาน+ผนังหลัง+ฝาเฉียง+ผนังข้างสามเหลี่ยม — ใส่แซนวิช/ขนมชิ้นสามเหลี่ยม',
  //   defaults: { W: 120, D: 110, H: 80 },
  //   tilt: -Math.PI / 2,
  //   supportsHandle: false,
  //   foldDepth: (b, m) => b.H + m.thickness,
  //   generate: generateWedgeBox,
  // },
  {
    id: 'display-box',
    nameTh: 'กล่องหน้าต่าง (display)',
    nameEn: 'Window display box',
    detail: 'ของโชว์หน้าร้าน · ฟิกเกอร์/ของสะสม · ของขวัญโชว์สินค้า',
    detailEn: 'Shop displays · figures/collectibles · show-the-product gifts',
    defaults: { W: 120, D: 60, H: 180 },
    tilt: 0,
    supportsHandle: false,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateDisplayBox,
  },
  {
    id: 'hanging-door-box',
    nameTh: 'กล่องแขวนฝาเปิดหน้าแบบบานประตู',
    nameEn: 'Hanging box with side-opening front lid',
    detail: 'สินค้าหน้าร้าน · มีแผงเจาะรูแขวนด้านบน · เปิดฝาไปด้านข้าง',
    detailEn: 'Retail · hang-tab panel with a hole on top · lid opens to the side',
    defaults: { W: 84, D: 36, H: 128 },
    tilt: 0,
    supportsHandle: false,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateHangingDoorBox,
  },
  {
    id: TAPERED_LID_BOX_ID,
    nameTh: 'กล่องทรงคางหมูฝาพับ',
    nameEn: 'Tapered box with hinged lid',
    detail: 'กล่องของฝาก · ปากสอบ · ฝาพับติดด้านหลังพร้อมลิ้นเสียบ',
    detailEn: 'Gift boxes · tapered sides · lid hinged at the back with a tuck flap',
    defaults: { W: 142, D: 54, H: 112 },
    tilt: -Math.PI / 2,
    supportsHandle: false,
    foldDepth: (box, material) => box.H + 2 * material.thickness,
    generate: generateTaperedLidBox,
  },
  {
    id: 'tray',
    nameTh: 'กล่องถาด (open tray)',
    nameEn: 'Open tray',
    detail: 'ถาดอาหาร/เบเกอรี่ · ดิสเพลย์หน้าร้าน · ลิ้นชักคู่ปลอกสวม',
    detailEn: 'Food/bakery trays · shop displays · drawer for a sleeve',
    defaults: { W: 160, D: 110, H: 40 },
    tilt: -Math.PI / 2,
    supportsHandle: false,
    supportsVents: true,
    foldDepth: (b, m) => b.H + m.thickness,
    generate: generateTrayBox,
  },
  {
    id: 'gable',
    nameTh: 'กล่องหูหิ้วทรงจั่ว (gable)',
    nameEn: 'Gable carry box',
    detail: 'เบเกอรี่/ขนม · อาหารถือกลับ · ชุดของขวัญ',
    detailEn: 'Bakery/snacks · takeaway food · gift sets',
    defaults: { W: 200, D: 100, H: 120 },
    tilt: 0,
    supportsHandle: false,
    supportsVents: true,
    foldDepth: (b, m) => b.D + 2 * m.thickness,
    generate: generateGableBox,
  },
  {
    id: 'card',
    nameTh: 'นามบัตร (business card)',
    nameEn: 'Business card',
    detail: 'นามบัตร · การ์ดสะสม · คูปอง/การ์ดเชิญ',
    detailEn: 'Business cards · collectible cards · coupons/invitations',
    defaults: { W: 90, D: 55, H: 55 }, // นามบัตรขนาดที่โรงพิมพ์ไทยใช้ 9×5.5 ซม.
    tilt: 0,
    supportsHandle: false,
    foldDepth: () => 0,
    generate: generateCard,
  },
  {
    id: 'banner',
    nameTh: 'แบนเนอร์ (banner)',
    nameEn: 'Banner',
    detail: 'โพสต์โซเชียลมีเดีย · สตอรี่ · ภาพปก — ส่งออก PNG/JPG',
    detailEn: 'Social media posts · stories · covers — exports PNG/JPG',
    defaults: { W: bannerMm(BANNER_PRESETS[0].w), D: 55, H: bannerMm(BANNER_PRESETS[0].h) },
    tilt: 0,
    supportsHandle: false,
    foldDepth: () => 0,
    generate: generateBanner,
  },
  {
    id: 'poster',
    nameTh: 'โปสเตอร์ (poster)',
    nameEn: 'Poster',
    detail: 'งานพิมพ์ A4–A1 · ใบปลิว · ป้ายประกาศ',
    detailEn: 'Print A4–A1 · flyers · notices',
    defaults: { W: POSTER_PRESETS[1].w, D: 55, H: POSTER_PRESETS[1].h },
    tilt: 0,
    supportsHandle: false,
    foldDepth: () => 0,
    generate: generatePoster,
  },
  {
    id: 'sticker',
    nameTh: 'สติกเกอร์ไดคัท (die-cut sticker)',
    nameEn: 'Die-cut sticker',
    detail: 'ฉลากสินค้า · โลโก้แบรนด์ · สติกเกอร์ตกแต่ง',
    detailEn: 'Product labels · brand logos · decorative stickers',
    defaults: { W: 60, D: 60, H: 60 },
    tilt: 0,
    supportsHandle: false,
    foldDepth: () => 0,
    generate: (box) => generateSticker(box),
  },
]

// ลึก D สูงสุดทั่วไป — template กล่องตั้ง maxD เองได้ (เช่น FEFCO 0215 ถึง 200); ภาชนะ/ถุง (ไม่พับ) ใช้ค่าทั่วไปเสมอ
export const D_MAX = 150
export const D_MAX_ANY = 200 // เพดานรวมทุก template — schema cloud/ตัวตรวจคำขอใช้ค่านี้ แล้วตัวแปลงฝั่ง client ตัดตาม template อีกชั้น
export function templateMaxD(templateId: string, foldable: boolean): number {
  if (!foldable) return D_MAX
  return TEMPLATES.find((t) => t.id === templateId)?.maxD ?? D_MAX
}

// ช่วงขนาด W/H (มม.) ต่อ template — สติกเกอร์เล็กได้ถึง 10, แบนเนอร์/โปสเตอร์ใหญ่กว่ากล่อง (printMedia.ts), อื่น ๆ 30..W_MAX (template ตั้ง maxW เองได้) × 30..300
export const W_MAX = 250
export const W_MAX_ANY = 900 // เพดานรวมทุก template (schema cloud) — ตัวแปลงฝั่ง client ตัดตาม template อีกชั้น
export const H_MAX_ANY = 900
export function templateSizeRange(templateId: string): { min: number; maxW: number; maxH: number } {
  if (isPrintMedia(templateId)) { const r = MEDIA_SIZE[templateId]; return { min: r.min, maxW: r.max, maxH: r.max } }
  return { min: templateId === 'sticker' ? 10 : 30, maxW: TEMPLATES.find((t) => t.id === templateId)?.maxW ?? W_MAX, maxH: 300 }
}

export function getTemplate(id: string): BoxTemplate {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]
}
