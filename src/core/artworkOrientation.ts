import { Euler, Vector3 } from 'three'
import { panelBoxes, type ArtworkPlan, type CompiledArtwork, type PanelBox } from './aiArtwork'
import { elCenter, type Deco } from './artwork'
import type { ArtworkRegion } from './artworkContext'
import { captureArtworkPanelAnchor } from './artworkResize'
import { computeMatrices } from './fold'
import { getTemplate } from './templates'
import type { Dieline } from './types'

type Turn = 0 | 90 | 180 | 270
type Face = { sheet: PanelBox; view: PanelBox; turn: Turn }

// Same pose as Viewer3D at fold=1. Mirroring X in the viewer changes neither
// the dot products below nor world up. Crease translations don't affect axes.
function foldedFaces(dieline: Dieline, sheets: PanelBox[], templateId?: string): Map<string, Face> {
  const faces = new Map<string, Face>()
  if (!templateId || !dieline.panels.some(p => p.hingeA && p.hingeB)) return faces
  const template = getTemplate(templateId)
  if (template.id !== templateId) return faces
  const pose = new Euler(template.tilt, 0, template.spin ?? 0)
  const matrices = computeMatrices(dieline.panels, 1)
  const axis = (id: string, x: number, y: number, z: number) =>
    new Vector3(x, y, z).transformDirection(matrices.get(id)!).applyEuler(pose)
  const frontId = ['front', 'b-front', 'd-front', 'side-a'].find(id => matrices.has(id))
  const front = frontId && axis(frontId, 0, 0, -1)
  const up = new Vector3(0, 1, 0)

  for (const sheet of sheets) {
    if (!sheet.print) continue
    const normal = axis(sheet.id, 0, 0, -1)
    const horizontal = Math.abs(normal.y) > 0.999
    // Look down on the lid from the front edge, or tip the bottom towards us.
    // Upright walls and sloped faces use the projection of world up.
    if (horizontal && !front) continue
    const target = horizontal && front ? front.clone().multiplyScalar(-Math.sign(normal.y)) : up
    const rightDot = axis(sheet.id, 1, 0, 0).dot(target)
    const upDot = axis(sheet.id, 0, 1, 0).dot(target)
    if (Math.hypot(rightDot, upDot) < 1e-6) continue
    const quarter = Math.round(Math.atan2(rightDot, upDot) * 2 / Math.PI)
    const turn = (((quarter + 4) % 4) * 90) as Turn
    const swap = turn === 90 || turn === 270
    const w = swap ? sheet.h : sheet.w, h = swap ? sheet.w : sheet.h
    const x0 = sheet.x0 + (sheet.w - w) / 2, y0 = sheet.y0 + (sheet.h - h) / 2
    const side = horizontal ? (normal.y > 0 ? 'ด้านบน อ่านจากขอบหน้า' : 'ด้านล่าง พลิกจากด้านหน้า') : 'ตั้งตรงหลังพับ'
    const view = { ...sheet, w, h, x0, y0, x1: x0 + w, y1: y0 + h, role: sheet.role + ' · ' + side }
    faces.set(sheet.id, { sheet, view, turn })
  }
  return faces
}

// Existing ink and openings are clipped against the physical sheet first.
// Undo the face turn in local coordinates before asking for new artwork.
function uprightRegion(r: ArtworkRegion, face?: Face): ArtworkRegion {
  if (!face?.turn) return r
  const { sheet, turn } = face
  const fromRight = Math.max(0, +(sheet.w - r.x - r.w).toFixed(1))
  const fromBottom = Math.max(0, +(sheet.h - r.y - r.h).toFixed(1))
  if (turn === 180) return { ...r, x: fromRight, y: fromBottom }
  if (turn === 90) return { ...r, x: r.y, y: fromRight, w: r.h, h: r.w }
  return { ...r, x: fromBottom, y: r.x, w: r.h, h: r.w }
}

// Rotate the entire composition about the panel centre. Artwork elements rotate
// around their own centres, so their centres must also move as a rigid group.
function onSheet(d: Deco, face?: Face): Deco {
  if (!face?.turn) return d
  const { sheet, turn } = face
  const c = elCenter(d)
  const x = c.x - (sheet.x0 + sheet.w / 2), y = c.y - (sheet.y0 + sheet.h / 2)
  const dx = turn === 180 ? -x : turn === 90 ? -y : y
  const dy = turn === 180 ? -y : turn === 90 ? x : -x
  const placed = { ...d, x: d.x + dx - x, y: d.y + dy - y, rot: (d.rot + turn) % 360 }
  return d.panelAnchor ? captureArtworkPanelAnchor(placed, sheet) : placed
}

/** Only Copilot uses upright face views. Editing, resizing, and saved files always use sheet coordinates. */
export function artworkOrientation(dieline: Dieline, templateId?: string) {
  const sheetPanels = panelBoxes(dieline)
  const faces = foldedFaces(dieline, sheetPanels, templateId)
  return {
    sheetPanels,
    panels: sheetPanels.map(p => faces.get(p.id)?.view ?? p),
    toUpright: (r: ArtworkRegion) => uprightRegion(r, faces.get(r.panel)),
    toSheet: (plan: ArtworkPlan, compiled: CompiledArtwork) =>
      compiled.decos.map((d, i) => onSheet(d, faces.get(plan.elements[compiled.sourceIndices[i]].panel))),
  }
}
