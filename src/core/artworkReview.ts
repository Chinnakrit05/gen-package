import {
  compileArtworkPlan, estimateTextWidth, textBlockSize, type ArtIssue, type ArtworkPlan,
  type CompileArtworkOptions, type CompiledArtwork, type MeasureText, type PanelBox,
} from './aiArtwork'
import { elH, textLineY, type Deco } from './artwork'
import type { ArtworkRegion } from './artworkContext'

type Box = { x: number; y: number; w: number; h: number }
type Layer = { index: number; deco: Deco; box: Box; lines: Box[] }

const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

// ใช้บรรทัดที่พิมพ์จริง เว้นช่องไฟระหว่างบรรทัดและปลายว่างของบรรทัดสั้น
function copyLines(d: Deco, box: Box, measure: MeasureText): Box[] {
  if (d.rot || d.finish || (d.opacity ?? 1) < 1) return []
  if (d.type === 'nutrition') return [box]
  if (d.type !== 'text' || d.curve || d.fx || d.grad || d.strokeW) return []
  return d.text.split('\n').flatMap((text, i, lines) => {
    if (!text.trim()) return []
    const w = lines.length === 1 ? d.w : textBlockSize({ ...d, text, weight: d.weight === 700 ? 700 : 400 }, measure).w
    const x = d.x + (d.w - w) * (d.align === 'center' ? 0.5 : d.align === 'right' ? 1 : 0)
    return [{ x, y: textLineY(d, i) - d.size / 2, w, h: d.size }]
  })
}

function collides(a: Layer, b: Layer): boolean {
  // คำเดิมซ้อนเยื้องกันอาจทำเงาหรือขอบไว้เอง
  if (a.deco.type === 'text' && b.deco.type === 'text' && a.deco.text === b.deco.text) return false
  return a.lines.some((u) => b.lines.some((v) => {
    const dx = Math.min(u.x + u.w, v.x + v.w) - Math.max(u.x, v.x)
    const dy = Math.min(u.y + u.h, v.y + v.h) - Math.max(u.y, v.y)
    return dx > Math.min(u.w, v.w) * 0.4 && dy > Math.min(u.h, v.h) * 0.45
  }))
}

// ต้องรู้สีทั้งกรอบ จึงไม่เดาสีของรูป พื้นไล่สี หรือส่วนที่มีหลายชั้นผสมกัน
function solidCover({ deco: d, box: b }: Layer, target: Box): string | null {
  if (d.type !== 'shape' || d.shape !== 'rect' || d.fill === 'none' || d.rot || d.finish || d.grad ||
      d.pattern || d.cutout || d.radius || d.edge || d.fx || d.outline || (d.opacity ?? 1) < 1) return null
  const pad = d.stroke === 'none' ? 0 : d.strokeW / 2
  return b.x + pad <= target.x && b.y + pad <= target.y &&
    b.x + b.w - pad >= target.x + target.w && b.y + b.h - pad >= target.y + target.h ? d.fill : null
}

function luminance(hex: string): number {
  const channel = (start: number) => {
    const s = parseInt(hex.slice(start, start + 2), 16) / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** ตรวจหลังจัดพอดีแผงแล้ว ฝั่งเว็บส่ง compiled ก่อนแปลงรูปเพื่อใช้กรอบจากฟอนต์จริงได้เลย */
export function reviewArtwork(
  plan: ArtworkPlan, panels: PanelBox[], options: CompileArtworkOptions & { regions?: ArtworkRegion[] } = {},
  compiled: CompiledArtwork = compileArtworkPlan(plan, panels, options),
): ArtIssue[] {
  const issues: ArtIssue[] = []
  const byPanel = new Map<string, Layer[]>()
  // ตัวแปลงคงลำดับชั้น แต่อาจข้ามบางชิ้น ดัชนีที่รายงานต้องอ้างชิ้นในแผนเดิม
  const dropped = new Set(compiled.warnings.filter((w) => ['panel-unknown', 'glue-panel', 'image-unresolved'].includes(w.code)).map((w) => w.index))
  const uncertain = new Set<string>()
  let cursor = 0
  plan.elements.forEach((e, index) => {
    if (dropped.has(index)) {
      if (e.type === 'image') uncertain.add(e.panel)
      return
    }
    const d = compiled.decos[cursor++]
    if (!d || d.hidden || d.opacity === 0) return
    if (d.rot || (d.type === 'text' && d.curve)) uncertain.add(e.panel)
    const box = { x: d.x, y: d.y, w: d.w, h: elH(d) }
    const layers = byPanel.get(e.panel) ?? []
    layers.push({ index, deco: d, box, lines: copyLines(d, box, options.measure ?? estimateTextWidth) })
    byPanel.set(e.panel, layers)
  })

  for (const [panel, layers] of byPanel) {
    const { x0: left, y0: top } = panels.find((p) => p.id === panel)!
    const reserved = options.regions?.filter(r => r.panel === panel && ['hole', 'zip', 'valve', 'text', 'nutrition'].includes(r.kind))
    for (const a of layers) {
      // Protect copy already printed on the working design, as well as physical openings.
      const blocked = reserved?.find(r => {
        const rect = { x: left + r.x, y: top + r.y, w: r.w, h: r.h }
        return a.lines.some(line => intersects(line, rect)) ||
          ((r.kind === 'text' || r.kind === 'nutrition') && !!solidCover(a, rect))
      })
      if (blocked) {
        const what = blocked.kind === 'zip' ? 'ซิป' : blocked.kind === 'valve' ? 'วาล์ว' : blocked.kind === 'hole' ? 'รูเจาะ' : 'ข้อความเดิม'
        issues.push({ severity: 'error', code: 'area-occupied', index: a.index,
          message: `แผง ${panel} ชิ้นที่ ${a.index + 1} ทับ${what} ขยับให้พ้นกรอบ x=${blocked.x} y=${blocked.y} ขนาด ${blocked.w}×${blocked.h} มม.` })
        if (issues.length >= 5) return issues
        continue
      }
      if (!a.lines.length) continue
      const touching = layers.filter((b) => b !== a && intersects(a.box, b.box))
      const above = touching.filter((b) => b.index > a.index)
      const cover = above.find((b) => solidCover(b, a.box))
      const conflict = above.find((b) => collides(a, b))
      const index = a.index
      const subject = `แผง ${panel} ชิ้นที่ ${index + 1}`
      if (cover) {
        issues.push({ severity: 'error', code: 'text-covered', index,
          message: `${subject} ถูกชิ้นที่ ${cover.index + 1} บังทั้งชิ้น ให้ย้ายพื้นสีไว้ใต้ข้อความ` })
      } else if (conflict) {
        const y = Math.max(a.box.y, conflict.box.y) - top
        issues.push({ severity: 'error', code: 'text-overlap', index,
          message: `${subject} ทับชิ้นที่ ${conflict.index + 1} ใกล้ y=${y.toFixed(1)} มม. ขยับให้มีช่องว่างระหว่างข้อความ` })
      } else if (a.deco.type === 'text' && !above.length && !uncertain.has(panel)) {
        const under = touching.at(-1)
        const bg = under ? solidCover(under, a.box) : plan.background ? null : plan.fillColor
        if (!bg) continue
        const ink = luminance(a.deco.color), paper = luminance(bg)
        // เกณฑ์อนุรักษ์นิยมสำหรับสีที่กลืนกันชัดเจนเท่านั้น
        if ((Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05) < 2) {
          issues.push({ severity: 'error', code: 'text-contrast', index,
            message: `${subject} สี ${a.deco.color} กลืนกับพื้น ${bg} ลองใช้ตัวอักษรสี${paper > 0.18 ? 'เข้ม' : 'อ่อน'}ขึ้น` })
        }
      }
      if (issues.length >= 5) return issues
    }
  }
  return issues
}
