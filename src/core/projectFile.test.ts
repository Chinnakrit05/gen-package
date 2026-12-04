import { describe, expect, it } from 'vitest'
import {
  serializeProject,
  parseProjectFile,
  projectFileName,
  PROJECT_FILE_VERSION,
} from './projectFile'
import { freshProject, type Project } from './project'

function sampleProject(): Project {
  const p = freshProject(1)
  p.name = 'กล่องชาเขียว'
  p.live = { template: 'mailer', materialId: 'carton-300', W: 120, D: 80, H: 60, handle: false }
  p.qty = 2500
  p.fillColor = '#0f6e56'
  p.decos = [
    { id: 'a1', type: 'text', text: 'ORGANIC', color: '#ffffff', size: 12, w: 40, x: 10, y: 20, rot: 0 },
  ]
  p.history = [
    { label: 'แบบตั้งต้น', spec: { template: 'mailer', materialId: 'carton-300', W: 120, D: 80, H: 60, handle: false } },
  ]
  p.histIdx = 0
  return p
}

it('round-trips V2 text styling without losing artwork in older project files', () => {
  const p = sampleProject()
  p.decos = [{ ...p.decos[0], type: 'text', text: 'PackIt', color: '#154049', size: 8, w: 30, italic: true, underline: true }]
  const result = parseProjectFile(serializeProject(p))
  expect(result.ok).toBe(true)
  if (result.ok) expect(result.project.decos[0]).toMatchObject({ italic: true, underline: true, text: 'PackIt' })
  const legacy = JSON.parse(serializeProject(sampleProject()))
  legacy.schemaVersion = 24
  const oldResult = parseProjectFile(JSON.stringify(legacy))
  expect(oldResult.ok).toBe(true)
  if (oldResult.ok) expect(oldResult.project.decos[0]).toMatchObject({ text: 'ORGANIC' })
})

describe('projectFile: round-trip', () => {
  it('discards malformed panel anchoring without losing the artwork or its visible placement', () => {
    const project = sampleProject()
    const file = JSON.parse(serializeProject(project))
    file.project.decos[0].panelAnchor = { panelId: 'front', panelW: 80, panelH: 120, u: 0.5, v: 0.2, scale: 0 }
    const parsed = parseProjectFile(JSON.stringify(file))
    expect(parsed.ok && parsed.project.decos).toEqual(project.decos)
  })

  it('serialize → parse คืนค่าครบทุกฟิลด์ที่ผู้ใช้แก้', () => {
    const p = sampleProject()
    const res = parseProjectFile(serializeProject(p))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const q = res.project
    expect(q.name).toBe(p.name)
    expect(q.live).toEqual(p.live)
    expect(q.qty).toBe(p.qty)
    expect(q.fillColor).toBe(p.fillColor)
    expect(q.decos).toEqual(p.decos)
    expect(q.history).toEqual(p.history)
    expect(q.histIdx).toBe(p.histIdx)
    expect(res.warnings).toEqual([])
  })

  it('สติกเกอร์ไดคัทตามรูป: เก็บเฉพาะเมื่อไม่ใช่ค่าเริ่มต้น และอ่านกลับได้ครบ', () => {
    const p = sampleProject()
    p.live = { template: 'sticker', materialId: 'sticker-vinyl', W: 60, D: 60, H: 60, handle: false }
    p.stickerCut = { shape: 'contour', border: 'none', offset: 2.5 }
    const res = parseProjectFile(serializeProject(p))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.project.stickerCut).toEqual({ shape: 'contour', border: 'none', offset: 2.5 })

    p.stickerCut = { shape: 'rect', border: 'white', offset: 2 }
    expect(JSON.parse(serializeProject(p)).project.stickerCut).toBeUndefined()
  })

  it('ความสูงคอขวด: เก็บเฉพาะเมื่อตั้งเอง และอ่านกลับได้', () => {
    const p = sampleProject()
    p.live = { template: 'tuck-end', materialId: 'pet-bottle', W: 40, D: 20, H: 75.5, handle: false }
    expect(JSON.parse(serializeProject(p)).project.neckH).toBeUndefined()
    p.neckH = 22.5
    const res = parseProjectFile(serializeProject(p))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.project.neckH).toBe(22.5)
  })

  it('ไหล่ขวด: เก็บความสูง/ทรงเมื่อตั้งเอง (ทรงโค้งมน = ค่าเริ่มต้นไม่เก็บ)', () => {
    const p = sampleProject()
    p.live = { template: 'tuck-end', materialId: 'glass', W: 60, D: 40, H: 100, handle: false }
    p.shoulderStyle = 'round'
    expect(JSON.parse(serializeProject(p)).project.shoulderStyle).toBeUndefined()
    p.shoulderH = 12
    p.shoulderStyle = 'flat'
    const res = parseProjectFile(serializeProject(p))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.project.shoulderH).toBe(12)
    expect(res.project.shoulderStyle).toBe('flat')
  })

  it('ฉลากกำหนดเอง: เก็บเฉพาะคีย์ที่ตั้ง และอ่านกลับได้', () => {
    const p = sampleProject()
    p.live = { template: 'tuck-end', materialId: 'pet-bottle', W: 60, D: 25, H: 150, handle: false }
    expect(JSON.parse(serializeProject(p)).project.labelBox).toBeUndefined()
    p.labelBox = { y: 20.5, h: 45, w: 120 }
    const res = parseProjectFile(serializeProject(p))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.project.labelBox).toEqual({ y: 20.5, h: 45, w: 120 })
  })

  it('ฝาขวด + หมุนฉลาก: เก็บเมื่อตั้ง และอ่านกลับได้', () => {
    const p = sampleProject()
    p.live = { template: 'tuck-end', materialId: 'glass', W: 60, D: 25, H: 150, handle: false }
    p.capStyle = 'none'
    expect(JSON.parse(serializeProject(p)).project.capStyle).toBeUndefined()
    p.capStyle = 'pump'
    p.capColor = '#112233'
    p.labelBox = { rot: 180 }
    const res = parseProjectFile(serializeProject(p))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.project.capStyle).toBe('pump')
    expect(res.project.capColor).toBe('#112233')
    expect(res.project.labelBox).toEqual({ rot: 180 })
  })

  it('นำเข้าได้ id ใหม่เสมอ (กันชนกับงานที่เปิดอยู่)', () => {
    const p = sampleProject()
    const res = parseProjectFile(serializeProject(p))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.project.id).not.toBe(p.id)
    expect(res.project.id).toBeTruthy()
  })

  it('ไฟล์ที่เขียนออกมาอ่านง่าย (JSON มี indent) และมี envelope ครบ', () => {
    const s = serializeProject(sampleProject())
    const o = JSON.parse(s)
    expect(o.app).toBe('gen-package')
    expect(o.schemaVersion).toBe(PROJECT_FILE_VERSION)
    expect(typeof o.exportedAt).toBe('number')
    // ไม่พก id/updatedAt ออกไป — ผู้นำเข้ากำหนดใหม่
    expect(o.project.id).toBeUndefined()
    expect(o.project.updatedAt).toBeUndefined()
    expect(s.includes('\n')).toBe(true)
  })
})

describe('projectFile: ปฏิเสธไฟล์เสีย', () => {
  it('ไม่ใช่ JSON', () => {
    const res = parseProjectFile('{ not json')
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.error).toContain('JSON')
  })

  it('JSON ที่ไม่ใช่ object', () => {
    expect(parseProjectFile('42').ok).toBe(false)
    expect(parseProjectFile('null').ok).toBe(false)
    expect(parseProjectFile('"hi"').ok).toBe(false)
  })

  it('ไม่มี app tag ของ gen-package', () => {
    const res = parseProjectFile(JSON.stringify({ schemaVersion: 1, project: {} }))
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.error).toContain('gen-package')
  })

  it('schema ใหม่กว่าที่รองรับ → ปฏิเสธ', () => {
    const p = sampleProject()
    const file = JSON.parse(serializeProject(p))
    file.schemaVersion = PROJECT_FILE_VERSION + 1
    const res = parseProjectFile(JSON.stringify(file))
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.error).toContain('ใหม่กว่า')
  })

  it('project อ้างถึงรูปแบบที่ระบบไม่รู้จัก → ปฏิเสธ', () => {
    const p = sampleProject()
    const file = JSON.parse(serializeProject(p))
    file.project.live.template = 'ไม่มีแบบนี้'
    const res = parseProjectFile(JSON.stringify(file))
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.error).toContain('ไม่รู้จัก')
  })

  it('ไม่มี project เลย → ปฏิเสธ', () => {
    const res = parseProjectFile(JSON.stringify({ app: 'gen-package', schemaVersion: 1 }))
    expect(res.ok).toBe(false)
  })
})

describe('projectFile: เตือนเมื่อ parse ซ่อมค่า', () => {
  it('ขนาดเกินช่วง → clamp + เตือน', () => {
    const p = sampleProject()
    const file = JSON.parse(serializeProject(p))
    file.project.live.W = 9999 // เกิน 250
    const res = parseProjectFile(JSON.stringify(file))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.project.live.W).toBe(250)
    expect(res.warnings.some((w) => w.includes('W'))).toBe(true)
  })

  it('ไม่มีการซ่อม → ไม่มีคำเตือน', () => {
    const res = parseProjectFile(serializeProject(sampleProject()))
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.warnings).toEqual([])
  })
})

describe('projectFile: ชื่อไฟล์', () => {
  it('ตัดอักขระต้องห้ามของ Windows/POSIX ออก และลงท้าย .genpkg.json', () => {
    expect(projectFileName('กล่อง/ชา:เขียว?')).toBe('กล่อง_ชา_เขียว_.genpkg.json')
    expect(projectFileName('  ')).toBe('งาน.genpkg.json')
    expect(projectFileName('a<b>c|d')).toBe('a_b_c_d.genpkg.json')
  })
})

it('ไล่สีพื้นแพ็กเกจ (fillGrad) ไป-กลับไฟล์งานครบทุกจุดสี/ชนิด; งานไม่มีไล่สีไม่มีฟิลด์', () => {
  const p = sampleProject()
  p.fillGrad = { from: '#0f6e56', to: '#ffffff', angle: 30, kind: 'diamond', stops: [{ color: '#0f6e56', at: 0 }, { color: '#ffcc00', at: 0.4, alpha: 0.5 }, { color: '#ffffff', at: 1 }] }
  const result = parseProjectFile(serializeProject(p))
  expect(result.ok).toBe(true)
  if (result.ok) expect(result.project.fillGrad).toEqual(p.fillGrad)
  expect(JSON.parse(serializeProject(sampleProject())).project.fillGrad).toBeUndefined()
})
