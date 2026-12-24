import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildVessel } from './DimBadge3D'

const box = (a: number[], b: number[]) => new THREE.Box3(new THREE.Vector3(...a), new THREE.Vector3(...b))
const dims = [{ label: 'ตัว', mm: 40 }, { label: 'คอ', mm: 24 }, { label: 'สูง', mm: 165 }]

describe('เส้นวัดของขวดที่มีฝาสูง', () => {
  it('ความยาวเส้นตรงกับตัวเลข ฝาสูง/หัวปั๊มยื่นไม่นับ และเส้นคออยู่เหนือยอดฝา', () => {
    const body = box([-20, -95, -20], [20, 70, 20])
    const all = box([-32, -95, -20], [20, 95, 20]) // หัวปั๊มสูงขึ้น 25 และยื่นซ้ายพ้นตัวขวด
    const [w, h, neck] = buildVessel(all, dims, 'mm', 'th', body)
    expect(w.p1[0] - w.p0[0]).toBe(40)
    expect(h.p1[1] - h.p0[1]).toBe(165)
    expect(h.p1[1]).toBe(70)
    expect(neck.p1[0] - neck.p0[0]).toBe(24)
    expect(neck.p0[1]).toBe(95)
  })
})
