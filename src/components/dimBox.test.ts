import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { measuredPiece, scenePoints } from '../core/boxCamera'
import { getMaterial } from '../core/materials'
import { TEMPLATES } from '../core/templates'
import { buildAuto } from './DimBadge3D'

const FLAT = ['banner', 'poster', 'sticker', 'card']
const boxes = TEMPLATES.filter((t) => !FLAT.includes(t.id))

describe('เส้นบอกขนาด 3D ของกล่อง: ป้ายตรงแกน และความยาวตรงตัวเลข', () => {
  for (const t of boxes)
    it(t.id, () => {
      for (const matId of ['carton-300', 'corrugated-b'])
        for (const size of [t.defaults, { W: 150, D: 150, H: 180 }, { W: 100, D: 40, H: 40 }, { W: 60, D: 140, H: 90 }]) {
          const mat = getMaterial(matId)
          const d = t.generate(size, mat)
          const pts = scenePoints(d, 1, { tilt: t.tilt, spin: t.spin, depth: t.foldDepth(size, mat) })
          const ids = measuredPiece(d, { tilt: t.tilt, spin: t.spin, depth: t.foldDepth(size, mat) })
          let k = 0
          const inBody = d.panels.flatMap((p) => p.outline.map(() => [pts[k++], ids.has(p.id)] as const)).filter((x) => x[1]).map((x) => x[0])
          const m = buildAuto(new THREE.Box3().setFromPoints(pts), [{ label: 'W', mm: size.W }, { label: 'D', mm: size.D }, { label: 'H', mm: size.H }], 'mm', 'th', new THREE.Box3().setFromPoints(inBody))
          expect(m.map((x) => x.label[0])).toEqual(['W', 'H', 'D'])
          for (const [i, mm] of [size.W, size.H, size.D].entries()) {
            const len = m[i].p1[i] - m[i].p0[i]
            expect(Math.abs(len - mm), `${matId} ${JSON.stringify(size)} แกน ${'xyz'[i]} ยาว ${len.toFixed(1)} ป้าย ${mm}`).toBeLessThanOrEqual(16)
          }
        }
    })
})
