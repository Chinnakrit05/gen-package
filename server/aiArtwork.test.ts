import { describe, expect, it } from 'vitest'
import { compileArtworkPlan, panelBoxes } from '../src/core/aiArtwork'
import { artworkOrientation } from '../src/core/artworkOrientation'
import { getMaterial } from '../src/core/materials'
import { TEMPLATES } from '../src/core/templates'
import { ARTWORK_SYSTEM, JSON_INSTRUCTION, ArtworkAttemptTimeout, ArtworkDeadlineError, ArtworkResponseError, buildArtworkUserContent, designArtwork, firstUserMessage, mockArtwork, parseArtworkRequest, type ArtworkRequest } from './aiArtwork'

const dieline = TEMPLATES.find((t) => t.id === 'tuck-end')!.generate({ W: 80, D: 50, H: 120, handle: false }, getMaterial('carton-300'))
const panels = panelBoxes(dieline)
const base = (): ArtworkRequest => ({
  prompt: 'ชาดอกอัญชัน 20 ซอง โทนคราม',
  kind: 'box',
  template: 'tuck-end',
  materialId: 'carton-300',
  box: { W: 80, D: 50, H: 120 },
  sheet: { w: dieline.width, h: dieline.height },
  panels,
  fillColor: null,
  existing: 0,
  images: [],
})
const png = 'iVBORw0KGgo' + 'A'.repeat(120)

describe('parseArtworkRequest', () => {
  it('รับคำขอจาก client พร้อมแผงและรูป (บทบาท reference/logo)', () => {
    const req = parseArtworkRequest({
      ...base(),
      images: [
        { data: png, mediaType: 'image/png', role: 'reference', note: 'mood' },
        { data: png, mediaType: 'image/png', role: 'logo', assetId: 'my logo!' },
      ],
    } as unknown as Record<string, unknown>)
    expect(req.panels).toHaveLength(panels.length)
    expect(req.panels.find((p) => p.id === 'glue')?.print).toBe(false)
    expect(req.images.map((i) => i.role)).toEqual(['reference', 'logo'])
    expect(req.images[1].assetId).toBe('mylogo')
  })

  it('รับรุ่นที่เลือกทดสอบเฉพาะ 3 รุ่นในรายการ ค่าอื่นเมิน (ผลลัพธ์บอกรุ่นที่ตอบจริงอยู่แล้ว)', () => {
    const pick = (model: unknown) => parseArtworkRequest({ ...base(), model } as unknown as Record<string, unknown>).model
    expect(pick('claude-haiku-5-5')).toBe('claude-haiku-5-5')
    expect(pick('claude-sonnet-5-5')).toBe('claude-sonnet-5-5')
    expect(pick('claude-opus-4-8')).toBeUndefined()
    expect(pick(42)).toBeUndefined()
    expect('model' in parseArtworkRequest(base() as unknown as Record<string, unknown>)).toBe(false)
  })

  it('ปฏิเสธ prompt ว่าง แผงผิดรูป และรูปเกินจำนวน', () => {
    expect(() => parseArtworkRequest({ ...base(), prompt: ' ' } as unknown as Record<string, unknown>)).toThrow('prompt')
    expect(() => parseArtworkRequest({ ...base(), panels: [{ id: 'front', x0: 10, y0: 0, x1: 5, y1: 10 }] } as unknown as Record<string, unknown>)).toThrow('panel')
    const many = Array.from({ length: 5 }, () => ({ data: png, mediaType: 'image/png', role: 'reference' }))
    expect(() => parseArtworkRequest({ ...base(), images: many } as unknown as Record<string, unknown>)).toThrow('images')
  })
})

describe('prompt building', () => {
  it('keeps the upright panel dimensions and regions through request parsing and prompts only one fold compensation', () => {
    const template = TEMPLATES.find(t => t.id === 'mailer')!
    const d = template.generate(template.defaults, getMaterial('carton-300'))
    const layout = artworkOrientation(d, template.id)
    const side = layout.sheetPanels.find(p => p.id === 'side-right')!
    const region = layout.toUpright({ panel: side.id, kind: 'hole', x: 3, y: 5, w: 9, h: 7 })
    const req = parseArtworkRequest({
      ...base(), template: template.id, panels: layout.panels, context: { regions: [region], colors: [], fonts: [] },
    })
    expect(req.panels.find(p => p.id === side.id)?.w).toBeCloseTo(side.h)
    expect(req.context?.regions).toEqual([region])
    const prompt = buildArtworkUserContent(req)
    expect(prompt).toContain('มุมอ่านตรงหลังพับ')
    expect(prompt).toContain('rot=0')
    expect(prompt).toContain('ด้านบน อ่านจากขอบหน้า')
    expect(buildArtworkUserContent({ ...base(), template: 'card' })).not.toContain('มุมอ่านตรงหลังพับ')
  })

  it('teaches editable styles without requiring the model to emit every unused property', () => {
    const schema = JSON.parse(JSON_INSTRUCTION.slice(JSON_INSTRUCTION.indexOf('{')))
    const image = schema.properties.elements.items.anyOf.find((el: { properties: { type: { enum: string[] } } }) => el.properties.type.enum[0] === 'image')
    expect(image.required).toEqual(expect.arrayContaining(['panel', 'src', 'w', 'x', 'y']))
    for (const key of ['tone', 'adjust', 'outline', 'border', 'fx', 'frame']) {
      expect(image.properties).toHaveProperty(key)
      expect(image.required).not.toContain(key)
      expect(ARTWORK_SYSTEM).toContain(key)
    }
  })

  it('separates references from actual uploads and supplies their aspect ratios', () => {
    const image = { mediaType: 'image/png', data: png }
    const images = [{ ...image, role: 'reference', assetId: 'ref' }, { ...image, role: 'product', aspect: 0.75 }, { ...image, role: 'logo', aspect: 2 }]
    const req = parseArtworkRequest({ ...base(), images })
    expect(req.images[0].assetId).toBeUndefined()
    const content = buildArtworkUserContent(req)
    expect(content).toContain('"asset:product" aspect=0.75')
    expect(content).toContain('"asset:logo" aspect=2')
    expect(content).not.toContain('asset:ref')
    expect(() => parseArtworkRequest({ ...base(), images: [...images, images[1]] })).toThrow('images')
    expect(parseArtworkRequest({ ...base(), images: [{ ...images[1], aspect: -4 }] }).images[0].aspect).toBeUndefined()
  })

  it('บอกแผง ขนาด บทบาท และรูปที่แนบ (โลโก้ระบุ asset id) และรูปมาก่อนข้อความ', () => {
    const req: ArtworkRequest = { ...base(), fillColor: '#112233', existing: 3, images: [{ data: png, mediaType: 'image/png', role: 'logo', assetId: 'logo' }] }
    const text = buildArtworkUserContent(req)
    expect(text).toContain('front:')
    expect(text).toContain('ผนังหน้า')
    expect(text).toContain('asset:logo')
    expect(text).toContain('#112233')
    expect(text).toContain('ชิ้นงานเดิม 3')
    const msg = firstUserMessage(req)
    const content = msg.content as { type: string }[]
    expect(content.map((c) => c.type)).toEqual(['text', 'image', 'text'])
  })
})

describe('designArtwork', () => {
  const goodPlan = {
    name: 'ทดสอบ',
    fillColor: '#1d2a78',
    background: null,
    explanation: 'ok',
    elements: [
      { type: 'text', panel: 'front', x: 40, y: 20, anchor: 'center', text: 'ฟ้าคราม', size: 12, color: '#ffffff' },
      { type: 'shape', panel: 'front', x: 0, y: 100, shape: 'rect', w: 80, h: 20, fill: '#ffffff', stroke: 'none', strokeW: 0 },
    ],
  }

  it('repairs overlapping copy even with four otherwise printable elements', async () => {
    const elements = [...goodPlan.elements, { ...goodPlan.elements[0], text: 'ขนาดทดลอง' }, { ...goodPlan.elements[0], panel: 'back' }]
    const result = await designArtwork(async messages => {
      if (messages.length === 1) return { raw: { ...goodPlan, elements }, model: 'fake' }
      expect(messages.at(-1)?.content).toMatch(/front.*ทับ.*y=/)
      return { raw: { ...goodPlan, elements: elements.map((e, i) => i === 2 ? { ...e, y: 49 } : e) }, model: 'fake' }
    }, base())
    expect(result.rounds.map(r => r.ok)).toEqual([false, true])
    expect(result.plan?.elements[2].y).toBe(49)
  })

  it('protects existing copy and backgrounds when appending and supplies the selected brief', async () => {
    const req = parseArtworkRequest({ ...base(), existing: 2, previousBrief: 'ชาคราม', context: {
      colors: ['#abcdef'], fonts: ['kanit'], regions: [{ panel: 'front', kind: 'text', x: 10, y: 20, w: 60, h: 20 }],
    } })
    expect(buildArtworkUserContent(req)).toMatch(/เฉพาะชั้นใหม่[\s\S]*#abcdef[\s\S]*kanit[\s\S]*ชาคราม/)
    const result = await designArtwork(async messages => ({
      raw: { ...goodPlan, background: '<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#000000"/></svg>', elements: [{ ...goodPlan.elements[0], y: messages.length === 1 ? 22 : 53 }] },
      model: 'fake',
    }), req)
    expect(result.rounds[0].issues[0].code).toBe('area-occupied')
    expect(result.plan).toMatchObject({ fillColor: null, background: null, elements: [{ y: 53 }] })
  })

  it('requests a missing product and keeps its editable native styles after repair', async () => {
    const req: ArtworkRequest = { ...base(), images: [{ data: png, mediaType: 'image/png', role: 'product', assetId: 'product', aspect: 2 }] }
    const product = { type: 'image', panel: 'front', src: 'asset:product', x: 12, y: 40, w: 56, adjust: { contrast: 7 }, outline: { color: '#fff9da', width: 1 } }
    const result = await designArtwork(async messages => {
      if (messages.length === 1) return { raw: goodPlan, model: 'fake' }
      expect(messages.at(-1)?.content).toContain('asset:product')
      return { raw: { ...goodPlan, elements: [...goodPlan.elements, product] }, model: 'fake' }
    }, req)
    expect(result.ok).toBe(true)
    expect(result.plan?.elements[2]).toMatchObject(product)
    const unknown = await designArtwork(async () => ({ raw: { ...goodPlan, elements: [product] }, model: 'fake' }), base())
    expect(unknown.plan).toBeNull()
    expect(unknown.issues.some(i => i.code === 'unknown-upload')).toBe(true)
  })

  it('keeps a printable first draft if a repair makes more errors', async () => {
    const title = { ...goodPlan.elements[0], color: goodPlan.fillColor }
    const result = await designArtwork(async messages => messages.length === 1
      ? { raw: { ...goodPlan, elements: [title] }, model: 'first' }
      : { raw: { ...goodPlan, elements: [title, { ...title, panel: 'bad' }] }, model: 'second' }, base())
    expect(result).toMatchObject({ ok: false, model: 'first', issues: [{ code: 'text-contrast' }] })
    expect(result.plan?.elements).toHaveLength(1)
  })

  it('งบเวลาหมดก่อนรอบแก้ → คืนแบบจากรอบแรก (ok=false) แทนการล้มทั้งคำขอ', async () => {
    let calls = 0
    const r = await designArtwork(async () => {
      calls++
      if (calls === 1) return { raw: { ...goodPlan, elements: [...goodPlan.elements, { ...goodPlan.elements[0], panel: 'lid-top' }] }, model: 'fake' }
      throw new ArtworkDeadlineError()
    }, base(), 2)
    expect(calls).toBe(2)
    expect(r.ok).toBe(false)
    expect(r.plan?.name).toBe('ทดสอบ')
    expect(r.rounds).toHaveLength(1)
    // ยังไม่มีแบบเลยตอนหมดเวลา → โยนต่อให้ service คืนเครดิต
    await expect(designArtwork(async () => { throw new ArtworkDeadlineError() }, base(), 2)).rejects.toBeInstanceOf(ArtworkDeadlineError)
  })

  it.each([
    new ArtworkAttemptTimeout(),
    new ArtworkResponseError('max_tokens', 'cut off'),
  ])('retries once in compact mode after %s and expands the resulting motif into normal SVG artwork', async (failure) => {
    let calls = 0
    const artwork = await designArtwork(async (messages, compact) => {
      if (++calls === 1) {
        expect(compact).toBe(false)
        throw failure
      }
      expect(compact).toBe(true)
      expect(messages[0]).toEqual(firstUserMessage(base()))
      expect(messages[1].content).toContain('ตอบแบบกระชับ')
      return { raw: { ...goodPlan, elements: [...goodPlan.elements, {
        type: 'image', panel: 'front', x: 13, y: 35, w: 54, src: 'motif:rain-window:#14283f:#257d78:#d7ae6a',
      }] }, model: 'fake' }
    }, base())
    expect(calls).toBe(2)
    expect(artwork.ok).toBe(true)
    expect(artwork.rounds[0].attempt).toBe(2)
    expect(artwork.plan?.elements[2]).toMatchObject({
      type: 'image', src: expect.stringMatching(/^svg:<svg.*<clipPath.*<linearGradient/),
    })
  })

  it('does not return an unusable plan when all its panels were invalid and the repair times out', async () => {
    let calls = 0
    await expect(designArtwork(async () => {
      if (++calls === 2) throw new ArtworkAttemptTimeout()
      return { raw: { ...goodPlan, elements: [{ ...goodPlan.elements[0], panel: 'missing' }] }, model: 'fake' }
    }, base())).rejects.toBeInstanceOf(ArtworkAttemptTimeout)
  })

  it('คำตอบรอบแรกไม่มี JSON → รอบแก้ได้คำตอบเดิมเป็นข้อความ assistant แล้วผ่านรอบสอง', async () => {
    const seen: unknown[] = []
    const r = await designArtwork(async (messages) => {
      seen.push(messages.length)
      if (messages.length === 1) return { raw: null, model: 'fake', text: 'ขอโทษครับ ลืมใส่ JSON' }
      expect(messages[1]).toEqual({ role: 'assistant', content: 'ขอโทษครับ ลืมใส่ JSON' })
      expect(String(messages[2].content)).toContain('คำตอบไม่ใช่ JSON object')
      return { raw: goodPlan, model: 'fake' }
    }, base(), 2)
    expect(seen).toEqual([1, 3])
    expect(r.ok).toBe(true)
    expect(r.rounds.map((x) => x.ok)).toEqual([false, true])
  })

  it('ผ่านรอบแรกเมื่อแผนถูกต้อง', async () => {
    const r = await designArtwork(async () => ({ raw: goodPlan, model: 'fake' }), base())
    expect(r.ok).toBe(true)
    expect(r.rounds).toHaveLength(1)
    expect(r.plan?.elements).toHaveLength(2)
    expect(r.model).toBe('fake')
  })

  it('อ้างแผงที่ไม่มี → ส่ง feedback ภาษาไทยกลับแล้วรับฉบับแก้ในรอบสอง', async () => {
    const seen: string[] = []
    const ask = async (messages: { role: string; content: unknown }[]) => {
      if (messages.length === 1) return { raw: { ...goodPlan, elements: [{ ...goodPlan.elements[0], panel: 'lid-top' }] }, model: 'fake' }
      seen.push(String(messages[messages.length - 1].content))
      return { raw: goodPlan, model: 'fake' }
    }
    const r = await designArtwork(ask, base())
    expect(r.ok).toBe(true)
    expect(r.rounds.map((x) => x.ok)).toEqual([false, true])
    expect(seen[0]).toContain('ไม่มีแผง "lid-top"')
    expect(seen[0]).toContain('front')
  })

  it('ชิ้นที่ผิดถูกตัดทิ้ง ถ้ายังเหลือ ≥ 4 ชิ้นดีไม่เสียรอบแก้', async () => {
    const plan = {
      ...goodPlan,
      elements: [
        ...goodPlan.elements,
        { type: 'shape', panel: 'front', x: 0, y: 0, shape: 'rect', w: 10, h: 10, fill: '#000000', stroke: 'none', strokeW: 0 },
        { type: 'shape', panel: 'front', x: 0, y: 0, shape: 'rect', w: 10, h: 10, fill: '#000000', stroke: 'none', strokeW: 0 },
        { type: 'image', panel: 'front', x: 0, y: 0, w: 10, src: 'preset:nope:#000000' },
      ],
    }
    let calls = 0
    const r = await designArtwork(async () => { calls++; return { raw: plan, model: 'fake' } }, base())
    expect(calls).toBe(1)
    expect(r.ok).toBe(true)
    expect(r.plan?.elements).toHaveLength(4)
    expect(r.issues.some((i) => i.code === 'preset-unknown')).toBe(true)
  })

  it('parse ไม่ผ่านทุกรอบ → ok:false พร้อมปัญหาของรอบสุดท้าย', async () => {
    const r = await designArtwork(async () => ({ raw: { elements: [] }, model: 'fake' }), base(), 2)
    expect(r.ok).toBe(false)
    expect(r.rounds).toHaveLength(2)
    expect(r.plan).toBeNull()
    expect(r.issues[0].code).toBe('no-elements')
  })
})

describe('mockArtwork', () => {
  it('previews a styled product in local mode and only adds new layers when continuing', () => {
    const req: ArtworkRequest = { ...base(), prompt: 'แบรนด์ KIRI ชาอู่หลง ขอบสติกเกอร์ ดูโอโทน', images: [{ data: png, mediaType: 'image/png', role: 'product', aspect: 2 }] }
    const plan = mockArtwork(req)
    const { decos } = compileArtworkPlan(plan, panels, { assets: { product: { src: 'local-photo', aspect: 2 } } })
    expect(decos).toContainEqual(expect.objectContaining({ type: 'image', src: 'local-photo', tone: expect.objectContaining({ kind: 'duo' }), outline: expect.objectContaining({ width: 1 }) }))
    expect(mockArtwork({ ...req, existing: 7 })).toMatchObject({ fillColor: null, elements: [{ type: 'image', src: 'asset:product' }] })
  })
  it('วางชื่อแบรนด์บนแผงหน้า + ข้อมูลหลัง และคอมไพล์ลง tuck-end ได้โดยไม่มีชิ้นหลุด', () => {
    const req = { ...base(), images: [{ data: png, mediaType: 'image/png', role: 'logo' as const, assetId: 'logo' }] }
    const plan = mockArtwork(req)
    expect(plan.elements.some((e) => e.panel === 'front' && e.type === 'text')).toBe(true)
    expect(plan.elements.some((e) => e.panel === 'back')).toBe(true)
    expect(plan.elements.some((e) => e.type === 'image' && e.src === 'asset:logo')).toBe(true)
    const out = compileArtworkPlan(plan, panels, { assets: { logo: { src: 'data:image/png;base64,AAAA', aspect: 1 } } })
    expect(out.decos.length).toBe(plan.elements.length)
    expect(out.warnings.filter((w) => w.code !== 'moved' && w.code !== 'text-shrunk')).toEqual([])
    expect(out.fillColor).toMatch(/^#/)
  })

  it('ชื่อแบรนด์คงสระ/วรรณยุกต์ไทย (เดิมตัดเครื่องหมายกำกับทิ้ง "ชาดอกอัญชัน" กลายเป็น "ชาดอกอ ญช")', () => {
    const brand = mockArtwork(base()).elements.find((e) => e.id === 'brand')
    expect(brand?.type === 'text' && brand.text).toBe('ชาดอกอัญชัน 20')
  })

  it('ฉลากขวด (แผง label) ก็ใช้ได้', () => {
    const req: ArtworkRequest = { ...base(), kind: 'vessel', panels: [{ id: 'label', x0: 0, y0: 0, x1: 240, y1: 90, w: 240, h: 90, role: 'ฉลาก', print: true }] }
    const plan = mockArtwork(req)
    expect(plan.elements.every((e) => e.panel === 'label')).toBe(true)
  })
})

describe('ด้านหน้าที่อ่านได้ของภาชนะทรงกระบอก (front)', () => {
  const vesselPanels = [{ id: 'label', x0: 0, y0: 0, x1: 94.2, y1: 100, w: 94.2, h: 100, role: 'ฉลาก', print: true }]
  const req = (front: unknown) => ({ ...base(), kind: 'vessel', panels: vesselPanels, front }) as unknown as Record<string, unknown>

  it('รับช่วงที่อ้างแผงจริงและอยู่ในความกว้างแผง ที่ผิดถูกเมิน (เป็นแค่คำแนะนำ ไม่ทำให้คำขอล้ม)', () => {
    expect(parseArtworkRequest(req({ panel: 'label', x0: 31.4, x1: 62.8 })).front).toEqual({ panel: 'label', x0: 31.4, x1: 62.8 })
    expect(parseArtworkRequest(req({ panel: 'nope', x0: 31.4, x1: 62.8 })).front).toBeUndefined()
    expect(parseArtworkRequest(req({ panel: 'label', x0: 50, x1: 40 })).front).toBeUndefined()
    expect(parseArtworkRequest(req({ panel: 'label', x0: 10, x1: 200 })).front).toBeUndefined()
    expect(parseArtworkRequest(req(undefined)).front).toBeUndefined()
  })

  it('บอก AI ช่วงด้านหน้าและความกว้างสูงสุดของชื่อแบรนด์/โลโก้', () => {
    const text = buildArtworkUserContent(parseArtworkRequest(req({ panel: 'label', x0: 31.4, x1: 62.8 })))
    expect(text).toContain('ด้านหน้าที่อ่านได้ตรงของภาชนะทรงกระบอก: แผง label ช่วง x = 31.4–62.8 มม. (กว้าง 31.4 มม.)')
    expect(text).toContain('กว้างไม่เกิน 31 มม.')
    expect(buildArtworkUserContent(base())).not.toContain('ด้านหน้าที่อ่านได้ตรง')
  })
})

