// Static assets from the Packit Figma GO reference.
import search from '../../assets/editor-v2/43835.svg'
import box from '../../assets/editor-v2/699af.svg'
import vessel from '../../assets/editor-v2/b53f6.svg'
import tube from '../../assets/editor-v2/8a5bb.svg'
// ไอคอนหมวดถุง — วาดตามไอคอนที่ผู้ใช้แนบ (7 ธ.ค. 2026; Figma ไม่มี) สี/เส้นแบบเดียวกับไอคอนหลอด
import pouch from '../../assets/editor-v2/pouch-filter.svg'
import card from '../../assets/editor-v2/43520.svg'
import sticker from '../../assets/editor-v2/c7907.svg'
import foldingBox from '../../assets/editor-v2/51e03.png'
import bottle from '../../assets/editor-v2/e9728.png'
import mailer from '../../assets/editor-v2/bd14a.png'
import foil from '../../assets/editor-v2/b8934.svg'
import paper from '../../assets/editor-v2/869b6.svg'
import color from '../../assets/editor-v2/754a1.svg'
import screw from '../../assets/editor-v2/553b6.svg'
import flipTop from '../../assets/editor-v2/b2cdb.svg'
import pump from '../../assets/editor-v2/3099f.svg'
import cylinder from '../../assets/editor-v2/9e41a.svg'
import rectangle from '../../assets/editor-v2/4d278.svg'
import polygon from '../../assets/editor-v2/8fe3a.svg'
import squareShoulder from '../../assets/editor-v2/04a37.svg'
import straightShoulder from '../../assets/editor-v2/92684.svg'
import roundShoulder from '../../assets/editor-v2/d4d58.svg'
import fullLabel from '../../assets/editor-v2/ff45f.svg'
import halfLabel from '../../assets/editor-v2/60e18.svg'
import labelTop from '../../assets/editor-v2/7a1b3.svg'
import labelMiddle from '../../assets/editor-v2/cf0ec.svg'
import labelBottom from '../../assets/editor-v2/b5044.svg'
import play from '../../assets/editor-v2/78526.svg'
import dimensions from '../../assets/editor-v2/b4dda.svg'
import lighting from '../../assets/editor-v2/7c767.svg'
import threePoint from '../../assets/editor-v2/32624.svg'
import studio from '../../assets/editor-v2/dc0ff.svg'

// ภาพตัวอย่างต่อประเภทบรรจุภัณฑ์ที่ Figma ไม่มี — เรนเดอร์จาก 3D ของแอปด้วย scripts/model-previews/render.mjs
// ชื่อไฟล์ = id ของตัวเลือกในแผงโมเดล (id template / tube / pouch-<รูปแบบ>)
const previewFiles = import.meta.glob<string>('../../assets/editor-v2/previews/*.webp', { eager: true, import: 'default' })
export const modelPreviewAssets: Record<string, string> = Object.fromEntries(
  Object.entries(previewFiles).map(([file, url]) => [file.slice(file.lastIndexOf('/') + 1, -'.webp'.length), url]),
)

export const modelTypeAssets = {
  search,
  box,
  pouch,
  vessel,
  tube,
  card,
  sticker,
  foldingBox,
  bottle,
  mailer,
} as const

export const modelMaterialAssets = {
  foil,
  paper,
  color,
  screw,
  flipTop,
  pump,
} as const

export const modelSizeAssets = {
  cylinder,
  rectangle,
  polygon,
  squareShoulder,
  straightShoulder,
  roundShoulder,
  fullLabel,
  halfLabel,
  labelTop,
  labelMiddle,
  labelBottom,
} as const

export const modelViewerAssets = {
  play,
  dimensions,
  lighting,
  threePoint,
  studio,
} as const
