import type { BoxParams, Dieline, DimMark, Panel } from '../types'
import { P, fmt, rect } from './shared'

// สื่อแผ่นเดียวในหมวดนามบัตร (ผู้ใช้ขอ 9 ธ.ค. 2026):
//   banner = ภาพสำหรับโซเชียลมีเดีย — ขนาดคิดเป็นพิกเซล, ส่งออกเป็น PNG/JPG ตามพิกเซลพอดี
//   poster = งานพิมพ์ — ขนาดเป็นมม. (A4–A1), ส่งออก PDF แบบพิมพ์ 1:1 เหมือนนามบัตร
// ทั้งคู่เป็นแผงเดียวไม่มีรอยพับ (Viewer3D แสดงแบบแผ่นแบนเหมือนสติกเกอร์) W = กว้าง, H = สูง, ไม่ใช้ D

// แบนเนอร์: เรขาคณิตยังเป็นมม. ทั้งระบบ — 1 px = 0.25 มม. (1080 px = 270 มม.) ให้ข้อความ/รูปทรงที่ตั้งเป็นมม. ได้สัดส่วนพอดีจอ
export const BANNER_PX_PER_MM = 4
export const bannerPx = (mm: number) => Math.round(mm * BANNER_PX_PER_MM)
export const bannerMm = (px: number) => px / BANNER_PX_PER_MM
// dpi ที่ทำให้ภาพส่งออกได้พิกเซลตรงกับขนาดแบนเนอร์
export const BANNER_DPI = BANNER_PX_PER_MM * 25.4

export const PRINT_MEDIA_IDS = ['banner', 'poster'] as const
export type PrintMediaId = (typeof PRINT_MEDIA_IDS)[number]
export const isPrintMedia = (id: string): id is PrintMediaId => (PRINT_MEDIA_IDS as readonly string[]).includes(id)

export interface MediaPreset {
  id: string
  nameTh: string
  nameEn: string
  w: number // แบนเนอร์ = px, โปสเตอร์ = มม.
  h: number
}

// ขนาดยอดนิยมของแต่ละแพลตฟอร์ม (px)
export const BANNER_PRESETS: MediaPreset[] = [
  { id: 'square', nameTh: 'โพสต์สี่เหลี่ยม', nameEn: 'Square post', w: 1080, h: 1080 },
  { id: 'portrait', nameTh: 'โพสต์แนวตั้ง 4:5', nameEn: 'Portrait post 4:5', w: 1080, h: 1350 },
  { id: 'story', nameTh: 'สตอรี่ / Reels / TikTok', nameEn: 'Story / Reels / TikTok', w: 1080, h: 1920 },
  { id: 'landscape', nameTh: 'โพสต์แนวนอน / ลิงก์', nameEn: 'Landscape / link post', w: 1200, h: 630 },
  { id: 'youtube', nameTh: 'ภาพปก YouTube', nameEn: 'YouTube thumbnail', w: 1280, h: 720 },
  { id: 'cover', nameTh: 'ภาพปกเพจ / X', nameEn: 'Page / X cover', w: 1500, h: 500 },
]

// กระดาษมาตรฐาน ISO 216 (มม.) แนวตั้ง
export const POSTER_PRESETS: MediaPreset[] = [
  { id: 'a4', nameTh: 'A4', nameEn: 'A4', w: 210, h: 297 },
  { id: 'a3', nameTh: 'A3', nameEn: 'A3', w: 297, h: 420 },
  { id: 'a2', nameTh: 'A2', nameEn: 'A2', w: 420, h: 594 },
  { id: 'a1', nameTh: 'A1', nameEn: 'A1', w: 594, h: 841 },
]

// ช่วงขนาด (มม.) — แบนเนอร์ 200–2560 px, โปสเตอร์ 100–900 มม. (A1 แนวนอนได้)
export const MEDIA_SIZE: Record<PrintMediaId, { min: number; max: number }> = {
  banner: { min: bannerMm(200), max: bannerMm(2560) },
  poster: { min: 100, max: 900 },
}

// preset ที่ตรงกับขนาดปัจจุบัน (ไม่มี = กำหนดเอง)
export function matchPreset(id: PrintMediaId, W: number, H: number): MediaPreset | undefined {
  const list = id === 'banner' ? BANNER_PRESETS : POSTER_PRESETS
  const [w, h] = id === 'banner' ? [bannerPx(W), bannerPx(H)] : [Math.round(W), Math.round(H)]
  return list.find((p) => p.w === w && p.h === h)
}

function sheet(id: PrintMediaId, w: number, h: number, dims: DimMark[]): Dieline {
  const panels: Panel[] = [{ id, parentId: null, outline: rect(0, 0, w, h), stage: 0 }]
  return { width: w, height: h, segments: [{ kind: 'cut', d: `M 0 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z` }], panels, dims }
}

export function generateBanner(box: BoxParams): Dieline {
  const { W: w, H: h } = box
  // ป้ายขนาดเป็นพิกเซล — convertLabelNumbers ข้ามป้ายที่มี "px" (ไม่แปลงเป็น ซม./นิ้ว)
  return sheet('banner', w, h, [
    { a: P(0, h + 12), b: P(w, h + 12), label: `W ${bannerPx(w)} px` },
    { a: P(-10, 0), b: P(-10, h), label: `H ${bannerPx(h)} px` },
  ])
}

export function generatePoster(box: BoxParams): Dieline {
  const { W: w, H: h } = box
  return sheet('poster', w, h, [
    { a: P(0, h + 12), b: P(w, h + 12), label: `W ${fmt(w)}` },
    { a: P(-10, 0), b: P(-10, h), label: `H ${fmt(h)}` },
  ])
}
