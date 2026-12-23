import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { LangCtx } from '../i18n'
import { AiTrigger, CopilotDrawer, copilotArtworkImages, copilotImageSlots, placeholderFields, SPEC_MODE_COMING_SOON, type CopilotArtworkContext } from './CopilotDrawer'
import { resolveImageSrc } from '../core/aiArtwork'
import type { Deco } from '../core/artwork'

const current = { template: 'rsc', materialId: 'kraft-350', W: 200, D: 120, H: 80, handle: false }

describe('AiTrigger (ปุ่มสั่ง AI บน header)', () => {
  it('keeps the local AI action available by default', () => {
    const html = renderToStaticMarkup(createElement(AiTrigger, { open: false, onToggle: vi.fn() }))
    expect(html).toContain('สั่ง AI')
    expect(html).not.toContain('disabled=""')
    expect(html).not.toContain('เครดิต AI')
  })

  it('keeps Copilot available at 0 credits and shows why generation is blocked', () => {
    const reason = 'ต้องมีเครดิต AI — ดูแพ็กเกจ'
    const html = renderToStaticMarkup(createElement(AiTrigger, { open: false, onToggle: vi.fn(), blockedReason: reason, credits: 0 }))
    expect(html).not.toContain('disabled=""')
    expect(html).toContain('title="เปิดแผง Copilot · เครดิต AI: 0"')
    expect(html).toMatch(/<span class="pb-fab-zero" aria-hidden="true">0<\/span>/)
    expect(html).toContain(`<span class="sr-only"> — ${reason}</span>`)
    expect(html).toContain('aria-expanded="false"')
  })

  it('translates the trigger in English and shows remaining credits from cloud', () => {
    const en = renderToStaticMarkup(createElement(LangCtx.Provider, { value: 'en' }, createElement(AiTrigger, { open: false, onToggle: vi.fn(), blockedReason: 'AI credits for this period are used up', credits: 0 })))
    expect(en).toContain('Ask AI')
    expect(en).toContain('pb-fab-zero')
    const th = renderToStaticMarkup(createElement(AiTrigger, { open: true, onToggle: vi.fn(), credits: 7 }))
    expect(th).toContain('เครดิต AI: 7')
    expect(th).toContain('aria-expanded="true"')
  })
})

describe('CopilotDrawer', () => {
  const base = {
    open: true,
    onClose: vi.fn(),
    current,
    hasDesign: false,
    onApplySpec: vi.fn(),
    lastSnapshotId: null,
    onOpenStage: vi.fn(),
    onLoadingChange: vi.fn(),
  }

  it('renders nothing when closed and the greeting + both modes when open', () => {
    expect(renderToStaticMarkup(createElement(CopilotDrawer, { ...base, open: false, artwork: null }))).toBe('')
    const html = renderToStaticMarkup(createElement(CopilotDrawer, { ...base, artwork: null }))
    expect(html).toContain('Copilot')
    expect(html).toContain('โครงกล่องจากคำสั่ง')
    expect(html).toContain('ออกแบบหน้าตาบนแบบนี้')
    // ไม่มีบริบท artwork (ยังไม่มีแบบในงาน): โหมดหน้าตาถูกปิดพร้อมบอกเหตุผล
    expect(html).toContain('ต้องมีแบบในงานก่อน')
    expect(html).not.toContain('Anthropic API key')
    expect(html).not.toContain('แนบรูปสินค้า')
  })

  it.each(['drawer', 'panel'] as const)('offers a separate PNG/JPEG product photo control in the %s', (variant) => {
    const artwork = { existingCount: 0, prepareImages: vi.fn() } as unknown as CopilotArtworkContext
    const drawer = createElement(CopilotDrawer, { ...base, artwork, variant })
    const html = renderToStaticMarkup(drawer)
    expect(html).toMatch(/<input type="file" accept="image\/png,image\/jpeg" hidden="" aria-label="แนบรูปสินค้า"/)
    for (const label of ['แนบรูปอ้างอิง', 'แนบโลโก้', 'แนบรูปสินค้า']) {
      expect(html).toMatch(new RegExp(`<button [^>]*aria-label="${label}"`))
    }
    const en = renderToStaticMarkup(createElement(LangCtx.Provider, { value: 'en' }, drawer))
    expect(en).toContain('aria-label="Attach product photo"')
  })

  it('keeps room for 4 images total and allows replacing uploaded assets at capacity', () => {
    expect(copilotImageSlots(0, false, false).refs).toBe(3)
    expect(copilotImageSlots(0, true, true).refs).toBe(2)
    expect(copilotImageSlots(2, true, true)).toEqual({ refs: 0, logo: true, product: true })
    expect(copilotImageSlots(3, true, false)).toEqual({ refs: 0, logo: true, product: false })
    expect(copilotImageSlots(3, false, true)).toEqual({ refs: 0, logo: false, product: true })
  })

  it('sends previews with the original aspect and resolves only the product and logo to local artwork assets', () => {
    const ref = (name: string) => ({ name, base64: name + '-preview', preview: 'data:image/jpeg;base64,' + name })
    const logo = { ref: ref('logo'), asset: { src: 'data:image/png;base64,logo', aspect: 2 } }
    const product = { ref: ref('photo'), asset: { src: 'data:image/png;base64,photo', aspect: 0.6 } }
    const { images, assets } = copilotArtworkImages([ref('style')], logo, product)
    expect(images).toEqual([
      { role: 'reference', mediaType: 'image/jpeg', data: 'style-preview', note: 'style' },
      { role: 'logo', mediaType: 'image/jpeg', data: 'logo-preview', note: 'logo', assetId: 'logo', aspect: 2 },
      { role: 'product', mediaType: 'image/jpeg', data: 'photo-preview', note: 'photo', assetId: 'product', aspect: 0.6 },
    ])
    expect(resolveImageSrc('asset:logo', assets)).toEqual(logo.asset)
    expect(resolveImageSrc('asset:product', assets)).toEqual(product.asset)
    expect(resolveImageSrc('asset:style', assets)).toBeNull()
    expect(copilotArtworkImages([], null, product).assets).toEqual({ product: product.asset })
    expect(copilotArtworkImages([], null, null)).toEqual({ images: [], assets: {} })
  })

  it('tags "Box from a prompt" as Coming soon, disables it, and opens straight in artwork mode', () => {
    expect(SPEC_MODE_COMING_SOON).toBe(true)
    const artwork = { dieline: { width: 100, height: 100 }, kind: 'box', template: 'tuck-end', materialId: 'carton-300', box: { W: 70, D: 25, H: 96 }, fillColor: null, existingCount: 0, onApply: vi.fn() } as unknown as CopilotArtworkContext
    const html = renderToStaticMarkup(createElement(CopilotDrawer, { ...base, artwork }))
    expect(html).toMatch(/<button type="button" role="radio" aria-checked="false" class="cp-mode soon" disabled="" title="[^"]*">[\s\S]*?โครงกล่องจากคำสั่ง[\s\S]*?<em class="cp-soon">Coming soon<\/em>/)
    expect(html).toMatch(/aria-checked="true" class="cp-mode on"[^>]*>[\s\S]*?ออกแบบหน้าตาบนแบบนี้/)
    expect(html).toMatch(/class="primary cp-send"[^>]*>ออกแบบ<\/button>/) // ปุ่มส่งเป็นของโหมดหน้าตา (ไม่ใช่ "สร้างกล่อง")
    // ไม่มีบริบท artwork ด้วย = ไม่มีโหมดที่ใช้ได้ → ปุ่มส่งปิด
    const none = renderToStaticMarkup(createElement(CopilotDrawer, { ...base, artwork: null }))
    expect(none).toMatch(/class="primary cp-send" disabled=""/)
  })

  it('shows the dev-only model picker (Opus/Sonnet/Haiku with prices) only when modelChoice is on', () => {
    const artwork = { dieline: { width: 100, height: 100 }, kind: 'box', template: 'tuck-end', materialId: 'carton-300', box: { W: 70, D: 25, H: 96 }, fillColor: null, existingCount: 0, onApply: vi.fn() } as unknown as CopilotArtworkContext
    const on = renderToStaticMarkup(createElement(CopilotDrawer, { ...base, artwork, modelChoice: true }))
    expect(on).toContain('role="radiogroup" aria-label="รุ่น AI (ทดสอบช่วงพัฒนา)"')
    for (const [label, price] of [['Opus 5.5', '$4 / $20'], ['Sonnet 5.5', '$2 / $10'], ['Haiku 5.5', '$0.1 / $0.5']]) {
      expect(on).toContain(`<strong>${label}</strong><em>${price}</em>`)
    }
    // เริ่มที่ Basic = Haiku (ผู้ใช้ขอ 8 ธ.ค. 2026) — localStorage ไม่มีใน node จึงตกค่าเริ่มต้น
    expect(on).toMatch(/aria-checked="true" class="cp-model on"[^>]*><strong>Haiku 5\.5<\/strong>/)
    const off = renderToStaticMarkup(createElement(CopilotDrawer, { ...base, artwork }))
    expect(off).not.toContain('cp-models')
    expect(off).not.toContain('Haiku 5.5')
  })

  it('offers the API key row only when allowApiKey (local-demo) is on, and shows the paywall banner when blocked', () => {
    const local = renderToStaticMarkup(createElement(CopilotDrawer, { ...base, artwork: null, allowApiKey: true }))
    expect(local).toContain('คีย์')
    const blocked = renderToStaticMarkup(createElement(CopilotDrawer, { ...base, artwork: null, blockedReason: 'เครดิตหมด', onBlocked: vi.fn(), credits: 0 }))
    expect(blocked).toContain('เครดิตหมด')
    expect(blocked).toContain('ดูแพ็กเกจ')
    expect(blocked).toContain('เครดิตคงเหลือ 0')
  })

  it('placeholderFields pulls [กรอก…] slots out of text decos', () => {
    const decos = [
      { id: 'a', type: 'text', text: 'ที่อยู่: [กรอกที่อยู่]\nโทร: [กรอกเบอร์]', color: '#000000', size: 3, w: 10, x: 0, y: 0, rot: 0 },
      { id: 'b', type: 'text', text: 'เลข GTIN [กรอกเบอร์]', color: '#000000', size: 3, w: 10, x: 0, y: 0, rot: 0 },
      { id: 'c', type: 'shape', shape: 'rect', w: 1, h: 1, fill: '#000000', stroke: 'none', strokeW: 0, x: 0, y: 0, rot: 0 },
    ] as Deco[]
    expect(placeholderFields(decos)).toEqual(['กรอกที่อยู่', 'กรอกเบอร์'])
  })
})
