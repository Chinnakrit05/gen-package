import { z } from 'zod'
import { FONTS } from '../src/core/artwork'
import { MAX_ART_REGIONS, REGION_KINDS, type ArtworkContext, type ArtworkRegion } from '../src/core/artworkContext'
import type { PanelBox } from '../src/core/aiArtwork'

// These hints are optional and untrusted. Rebuild them from a small allowlist
// before including them in a model request, even on the local route.
const contextSchema = z.object({
  regions: z.array(z.object({
    panel: z.string().max(40), kind: z.enum(REGION_KINDS),
    x: z.number().nonnegative(), y: z.number().nonnegative(), w: z.number().positive(), h: z.number().positive(),
  })).max(MAX_ART_REGIONS),
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(6),
  fonts: z.array(z.string().refine(id => FONTS.some(f => f.id === id))).max(3),
})

export function parseArtworkContext(raw: unknown, panels: PanelBox[], append: boolean): ArtworkContext | undefined {
  const result = contextSchema.safeParse(raw)
  if (!result.success) return
  const { regions, colors, fonts } = result.data
  return {
    regions: regions.filter(r => {
      if (!append && !['front', 'back', 'hole', 'zip', 'valve'].includes(r.kind)) return false
      const panel = panels.find(p => p.print && p.id === r.panel)
      return panel && r.x + r.w <= panel.w + 0.1 && r.y + r.h <= panel.h + 0.1
    }),
    colors: append ? colors : [],
    fonts: append ? fonts : [],
  }
}

const label: Record<ArtworkRegion['kind'], string> = {
  front: 'หน้าซอง', back: 'หลังซอง', hole: 'เว้นรูเจาะ', valve: 'เว้นวาล์ว', zip: 'เว้นซิป',
  text: 'ข้อความเดิม', image: 'ภาพเดิม', nutrition: 'ตารางเดิม', shape: 'รูปทรงเดิม', path: 'เส้นเดิม',
}

export function describeArtworkContext({ regions, colors, fonts }: ArtworkContext): string[] {
  const lines: string[] = []
  if (colors.length) lines.push('ชุดสีเดิม ' + colors.join(' '))
  if (fonts.length) lines.push('ฟอนต์เดิม ' + fonts.join(', '))
  if (regions.length) {
    lines.push('พิกัดในแต่ละแผง (มม.) เว้นข้อความและจุดเด่นให้พ้นรูเจาะ ซิป วาล์ว และเนื้อหาเดิม ถ้าหลังซองแยกสองส่วนอย่าให้ข้อความข้ามรอยต่อ')
    for (const r of regions) {
      const mm = (n: number) => +n.toFixed(1)
      lines.push(`- ${r.panel} ${label[r.kind]} x=${mm(r.x)}–${mm(r.x + r.w)} y=${mm(r.y)}–${mm(r.y + r.h)}`)
    }
  }
  return lines
}
