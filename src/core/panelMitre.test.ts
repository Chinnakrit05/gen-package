import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { computeMatrices } from './fold'
import { hingeInsets, insetRing, mitredSlabGeometry, restInsets, slabInsets } from './panelMitre'
import { getTemplate } from './templates'
import { getMaterial } from './materials'
import type { Panel } from './types'
import { P, rect } from './templates/shared'

// แผ่นหนาตัดเฉียงที่รอยพับ: พับครบแล้วผิวในของแผงแม่กับแผงลูกต้องมาชนกันที่มุมใน (ไม่ซ้อนเนื้อ ไม่มีผิวร่วมระนาบ)
const d = 2

const verts = (geo: THREE.BufferGeometry, m: THREE.Matrix4) => {
  const pos = geo.attributes.position
  const out: THREE.Vector3[] = []
  for (let i = 0; i < pos.count; i++) out.push(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m))
  return out
}

function pair(angle: number) {
  const panels: Panel[] = [
    { id: 'base', parentId: null, outline: rect(0, 0, 100, 60), stage: 0 },
    { id: 'wall', parentId: 'base', outline: rect(0, 60, 100, 100), hingeA: P(0, 60), hingeB: P(100, 60), foldAngle: angle, stage: 0 },
  ]
  const ins = hingeInsets(panels, d)
  const M = computeMatrices(panels, 1)
  const geo = (p: Panel) => mitredSlabGeometry(p.outline, [], d, ins.get(p.id)!)!
  return { ins, base: verts(geo(panels[0]), M.get('base')!), wall: verts(geo(panels[1]), M.get('wall')!) }
}

describe('panelMitre', () => {
  it.each([90, -90, 60])('พับ %d° ร่นผิวด้านเว้าทั้งสองแผง d·tan(θ/2)', (angle) => {
    const { ins } = pair(angle)
    const inset = d * Math.tan((Math.abs(angle) * Math.PI) / 360)
    expect([...ins.get('base')!.inner.values()]).toHaveLength(1)
    expect(Math.abs([...ins.get('base')!.inner.values()][0])).toBeCloseTo(inset, 6)
    expect(Math.abs([...ins.get('wall')!.inner.values()][0])).toBeCloseTo(inset, 6)
  })

  it.each([90, -90, 60, -120])('พับ %d° ครบแล้วสองแผงชนกันที่ระนาบแบ่งครึ่งมุม — ไม่มีจุดของแผงหนึ่งเข้าไปในเนื้ออีกแผง', (angle) => {
    const { base, wall } = pair(angle)
    // ระนาบแบ่งครึ่งมุมผ่านแนวพับ (แกน x ที่ y = −60): base อยู่ฝั่ง y < −60 ทั้งหมด wall อีกฝั่ง
    const th = (angle * Math.PI) / 180
    // ทิศของ wall หลังพับ (จากแนวพับ): หมุน (0,−1,0) รอบแกน +x ด้วย θ
    const wd = new THREE.Vector3(0, -Math.cos(th), -Math.sin(th))
    const bd = new THREE.Vector3(0, 1, 0) // base อยู่ทาง +y จากแนวพับ (พิกัด geometry y = −แผ่นคลี่)
    const n = wd.clone().sub(bd).normalize() // ตั้งฉากระนาบแบ่งครึ่ง ชี้ไปทาง wall
    const o = new THREE.Vector3(0, -60, 0)
    for (const v of base) expect(v.clone().sub(o).dot(n)).toBeLessThan(1e-6)
    for (const v of wall) expect(v.clone().sub(o).dot(n)).toBeGreaterThan(-1e-6)
  })

  it('ไม่ร่นรอยพับ ≥ 150° (ทบ — มีสันม้วน)', () => {
    const panels: Panel[] = [
      { id: 'base', parentId: null, outline: rect(0, 0, 100, 60), stage: 0 },
      { id: 'wall', parentId: 'base', outline: rect(0, 60, 100, 100), hingeA: P(0, 60), hingeB: P(100, 60), foldAngle: 180, stage: 0 },
    ]
    expect(hingeInsets(panels, d).size).toBe(0)
  })

  it('แผงลูกที่ดันชั้น (zOffset) ร่นผิวนอกเข้า d → ปลายอยู่ในเนื้อผนังแม่ทั้งหมด ไม่มีผิวร่วมระนาบผิวนอกผนัง; แผงแม่ไม่ร่น', () => {
    const panels: Panel[] = [
      { id: 'base', parentId: null, outline: rect(0, 0, 100, 60), stage: 0 },
      { id: 'flap', parentId: 'base', outline: rect(0, 60, 100, 100), hingeA: P(0, 60), hingeB: P(100, 60), foldAngle: -90, stage: 0, zOffset: 3 }, // −90 = พับเข้า +z
    ]
    const ins = hingeInsets(panels, d)
    expect(ins.has('base')).toBe(false)
    expect([...ins.get('flap')!.outer.values()]).toEqual([d])
    const M = computeMatrices(panels, 1)
    const flap = verts(mitredSlabGeometry(panels[1].outline, [], d, ins.get('flap')!)!, M.get('flap')!)
    // zOffset ดันลูกตามแนวตั้งฉากของลูก (เข้าหาเนื้อแม่) → ปลายลูกอยู่บนระนาบผิวนอกแม่ (z = 0) ได้แค่เป็นเส้น ไม่ใช่ทั้งฝาปลาย
    const onPlane = flap.filter((v) => Math.abs(v.z) < 1e-6)
    expect(onPlane.length).toBeGreaterThan(0)
    const ys = onPlane.map((v) => v.y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1e-6)
    for (const v of flap) expect(v.z).toBeGreaterThan(-1e-6) // ไม่ทะลุออกนอกผิวนอกแม่
  })

  it('ร่นแล้วรูปกลับด้าน/เล็กเกิน = null (ใช้แผ่นตรงแทน)', () => {
    const thin: [number, number][] = [[0, 0], [10, 0], [10, 1], [0, 1]]
    expect(insetRing(thin, new Map([[0, 3]]))).toBeNull()
  })

  it('ฝาวางบนขอบผนังที่เตี้ยลง (tuck-end): ผิวนอกผนังยื่นถึงผิวนอกฝา ผิวในฝาร่น → มุมนอกเส้นเดียว ไม่เป็นเส้นคู่ห่างเท่าความหนา', () => {
    const tp = getTemplate('tuck-end')
    const mat = getMaterial('corrugated-b')
    const dl = tp.generate({ ...tp.defaults }, mat)
    const t = Math.max(mat.thickness, 0.25)
    const rest = restInsets(dl.panels, t)
    // ผนังข้าง/หน้าใต้ฝาบน+ล่าง และฝาร่นผิวในสามขอบที่วางบนผนัง
    expect(rest.get('side-left')?.outer.size).toBe(2)
    expect(rest.get('front')?.outer.size).toBe(2)
    expect(rest.get('tuck-top')?.inner.size).toBe(3)
    const ins = slabInsets(dl.panels, t)
    const M = computeMatrices(dl.panels, 1)
    const world = (id: string) => {
      const p = dl.panels.find((q) => q.id === id)!
      return verts(mitredSlabGeometry(p.outline, [], t, ins.get(id)!)!, M.get(id)!)
    }
    const lid = world('tuck-top')
    const wall = world('side-left')
    const lidTop = Math.max(...lid.map((v) => v.y))
    const wallX = Math.min(...wall.map((v) => v.x)) // ผิวนอกผนังข้างซ้าย
    const wallOuterTop = Math.max(...wall.filter((v) => Math.abs(v.x - wallX) < 1e-3).map((v) => v.y))
    expect(wallOuterTop).toBeCloseTo(lidTop, 3)
    // ขอบฝาฝั่งผนังซ้าย: ผิวนอกถึงแนวผิวนอกผนัง ผิวในร่นเข้า t
    const lidOuter = lid.filter((v) => Math.abs(v.y - lidTop) < 1e-3)
    const lidInner = lid.filter((v) => Math.abs(v.y - (lidTop - t)) < 1e-3)
    expect(Math.min(...lidOuter.map((v) => v.x))).toBeCloseTo(wallX, 3)
    expect(Math.min(...lidInner.map((v) => v.x))).toBeCloseTo(wallX + t, 3)
  })

  it('ไม่มีรอยต่อวางบนขอบ = ไม่ร่นอะไรเพิ่ม (ถาดเปิดบน)', () => {
    const tp = getTemplate('tray')
    const mat = getMaterial('carton-300')
    const dl = tp.generate({ ...tp.defaults }, mat)
    for (const [, r] of restInsets(dl.panels, Math.max(mat.thickness, 0.25))) expect(r.outer.size).toBe(0)
  })

  it.each(['mailer', 'fefco-0427', 'tuck-end', 'reverse-tuck', 'display-box', 'fefco-0215', 'fefco-0202', 'rollover-mailer', 'rsc', 'lid-box', 'slide-box', 'tapered-lid-box', 'hanging-door-box', 'bottle-carrier', 'gable', 'sleeve', 'tray', 'fefco-0217'])('%s: ทุกแผงสร้างแผ่นตัดเฉียงได้', (id) => {
    const tp = getTemplate(id)
    const mat = getMaterial('corrugated-b')
    const dl = tp.generate({ ...tp.defaults }, mat)
    const ins = slabInsets(dl.panels, mat.thickness)
    expect(ins.size).toBeGreaterThan(0)
    for (const p of dl.panels) {
      const m = ins.get(p.id)
      if (!m) continue
      const g = mitredSlabGeometry(p.outline, p.holes ?? [], mat.thickness, m)
      expect(g, p.id).not.toBeNull()
      expect(g!.attributes.position.count % 3).toBe(0)
    }
  })
})
