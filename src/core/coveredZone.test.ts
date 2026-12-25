import { describe, expect, it } from 'vitest'
import { layerLabels, layerRows, makeNutritionEl, parseDeco, type Deco, type ShapeEl, type TextEl } from './artwork'
import { coveredItems } from './coveredZone'
import { getMaterial } from './materials'
import { generatePouch, POUCH_STYLES } from './pouch'

const pillow = generatePouch({ W: 150, D: 40, H: 220 }, getMaterial('pouch-foil'), { style: 'pillow' }).label
const text = (x: number, over: Partial<TextEl> = {}): TextEl =>
  ({ id: `t${x}`, type: 'text', text: 'ก', color: '#000000', size: 5, w: 5, x, y: 50, rot: 0, ...over })
const rect = (id: string, over: Partial<ShapeEl> = {}): ShapeEl =>
  ({ id, type: 'shape', shape: 'rect', x: 0, y: 0, w: 60, h: 60, rot: 0, fill: '#000000', stroke: 'none', strokeW: 0, ...over })

describe('ช่วงที่ครีบซีลพับทับ (U1 รายงาน Chips)', () => {
  it('มีเฉพาะซองหลังกลาง กว้างเท่าครีบ ติดแนวพับครีบด้านซ้ายของแผ่น', () => {
    for (const s of POUCH_STYLES) {
      const { covered } = generatePouch({ W: 150, D: 40, H: 220 }, getMaterial('pouch-foil'), { style: s.id }).label
      expect(!!covered, s.id).toBe(s.id === 'pillow')
    }
    expect(pillow.covered).toMatchObject([{ x: 8, y: 0, w: 8, h: pillow.height }])
  })
  it('นับข้อความที่ล้ำเข้าไป ไม่นับที่ชิดแนวพอดี ชิ้นซ่อน และพื้นหลัง', () => {
    const zone = pillow.covered![0]
    const hit = coveredItems(pillow, zone, [text(12), text(16), text(9, { id: 'h', hidden: true }), rect('bg')])
    expect(hit.map((d) => d.id)).toEqual(['t12'])
  })
  it('ชื่อซีกหลังแยกกัน ตามที่อ่านจากด้านหลังถุง', () => {
    expect(pillow.faces!.map((f) => f.en)).toEqual(['Fin seal', 'Back, right half', 'Front', 'Back, left half', 'Fin seal'])
  })
})

describe('ชื่อในเลเยอร์ (U6 รายงานกระปุกโลหะ)', () => {
  it('ป้ายซ้ำต่อเลขตามลำดับวาด ชิ้นที่ตั้งชื่อแล้ว/ข้อความ/ชิ้นเดียวไม่ต่อเลข', () => {
    const decos: Deco[] = [rect('a'), rect('b', { name: 'ใบชา' }), rect('c'), rect('d', { shape: 'star' }), text(1), text(2)]
    expect([...layerLabels(decos).values()]).toEqual(['สี่เหลี่ยม 1', 'ใบชา', 'สี่เหลี่ยม 2', 'ดาว', 'ก', 'ก'])
  })
  it('ชื่อกลุ่มเก็บในไฟล์และขึ้นที่หัวกลุ่ม; ไม่มีกลุ่ม = ทิ้งชื่อ', () => {
    const load = (o: object) => parseDeco({ ...rect('a'), ...o })!
    expect(load({ groupId: 'g', groupName: 'ลายใบไม้' }).groupName).toBe('ลายใบไม้')
    expect(load({ groupName: 'ลายใบไม้' }).groupName).toBeUndefined()
    const rows = layerRows([rect('a', { groupId: 'g', groupName: 'ลายใบไม้' }), rect('b', { groupId: 'g' })])
    expect(rows[0]).toMatchObject({ kind: 'head', name: 'ลายใบไม้' })
  })
})

it('ตารางโภชนาการใหม่เริ่มที่ 0 ทุกค่า (U8 รายงาน Chips)', () => {
  const n = makeNutritionEl(pillow)
  const values = [n.energy, n.energyFat, ...n.rows.flatMap((r) => [r.value, r.rdi]), ...n.vitamins.flatMap((v) => [v.value, v.rdi])]
  for (const v of values) expect(parseFloat(v || '0')).toBe(0)
})
