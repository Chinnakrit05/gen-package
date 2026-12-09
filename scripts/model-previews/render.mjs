// ภาพตัวอย่างการ์ด "ประเภทบรรจุภัณฑ์" ของ Editor V2 (แผงโมเดล) — เรนเดอร์จาก 3D ของแอปเอง แทนไอคอนลายเส้น
// ถ่ายจาก viewer หลักของ V2 (พื้นโปร่งใส แสงค่าเริ่มต้น มุมกล้องเริ่มต้น พับเสร็จ — ชุดเดียวกับภาพ Figma 3 ภาพเดิม)
// โดยบังคับ preserveDrawingBuffer ให้อ่านพิกเซล WebGL ได้ แล้ววางกึ่งกลางพื้นขาวสัดส่วนการ์ด 103:98 → src/assets/editor-v2/previews/<id ของตัวเลือก>.webp (modelAssets glob เอง)
//   node scripts/showcase/bundle-core.mjs && node scripts/model-previews/render.mjs [id ...]
// ต้องมี dev server โหมด local-demo (ค่าเริ่มต้น http://localhost:5175 — ตั้ง PREVIEW_BASE_URL ได้)
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const CHROME = process.env.PACKIT_E2E_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = process.env.PREVIEW_BASE_URL ?? 'http://localhost:5175'
const OUT = 'src/assets/editor-v2/previews'
const core = await import(pathToFileURL(path.resolve('tmp/showcase/core.mjs')).href)

// id ต้องตรงกับ ModelOption.id ใน App (กล่อง = id template, หลอด = tube, ถุง = pouch-<รูปแบบ>)
// กล่องพับ/กล่องไปรษณีย์/ขวด ใช้ภาพจาก Figma อยู่แล้ว
// นามบัตร: แผ่นขาวบางหันหน้ากล้องตรง ๆ แทบมองไม่เห็นบนพื้นขาว → `orbit` ลากหมุนกล้อง (พิกเซลจอ dx, dy) ให้เห็นเฉียงเป็นแผ่นมีความหนา
// แผ่นพิมพ์แบนบนกระดาษการ์ด (หมวดนามบัตร): นามบัตร/แบนเนอร์/โปสเตอร์
const FLAT = ['card', 'banner', 'poster']
const targets = [
  ...core.TEMPLATES.filter((tp) => !['tuck-end', 'mailer'].includes(tp.id)).map((tp) => ({
    id: tp.id,
    target: { template: tp.id, materialId: FLAT.includes(tp.id) ? core.DEFAULT_CARD_MAT : tp.id === 'sticker' ? 'sticker-vinyl' : 'carton-300' },
    orbit: FLAT.includes(tp.id) ? { dx: Number(process.env.CARD_DX ?? -35), dy: Number(process.env.CARD_DY ?? 5) } : undefined,
    edge: FLAT.includes(tp.id), // แผ่นขาวเรียบไม่มีเส้นไดคัทแบบสติกเกอร์ → ใส่ขอบ ink บางรอบเงาชิ้นให้แยกจากพื้นขาว
  })),
  { id: 'tube', target: { template: 'tuck-end', materialId: 'tube-laminate' } },
  ...core.POUCH_STYLES.map((s) => ({ id: `pouch-${s.id}`, target: { template: 'tuck-end', materialId: 'pouch-foil', pouchStyle: s.id } })),
]
const only = process.argv.slice(2)
const todo = only.length ? targets.filter((t) => only.includes(t.id)) : targets

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
await mkdir(OUT, { recursive: true })
for (const { id, target, orbit, edge } of todo) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (type === 'webgl2' || type === 'webgl') attrs = { ...(attrs || {}), preserveDrawingBuffer: true }
      return getContext.call(this, type, attrs)
    }
  })
  const page = await ctx.newPage()
  const project = core.freshProjectFor(1, target)
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.evaluate((snap) => {
    localStorage.clear()
    localStorage.setItem('gen-package-projects-v1', JSON.stringify(snap))
    localStorage.setItem('packit-auth', '1')
    localStorage.setItem('packit-editor-version', 'v2')
  }, { projects: [project], activeId: project.id, showDims: false })
  await page.reload({ waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(3000) // texture/วัสดุโหลด + กล้องจัดระยะเสร็จ
  if (orbit) {
    const box = await page.evaluate(() => {
      const viewers = [...document.querySelectorAll('canvas')].filter((el) => !el.closest('.thumb-stage') && el.getContext('webgl2'))
      viewers.sort((p, q) => q.width * q.height - p.width * p.height)
      const r = viewers[0].getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    })
    await page.mouse.move(box.x, box.y)
    await page.mouse.down()
    await page.mouse.move(box.x + orbit.dx, box.y + orbit.dy, { steps: 12 })
    await page.mouse.up()
    await page.waitForTimeout(1500) // damping ของ OrbitControls หยุดนิ่ง
  }
  // วางกึ่งกลางพื้นขาว: โมเดลกินไม่เกิน 72% ของกรอบ (ภาพ Figma เดิมเว้นขอบใกล้เคียงนี้)
  const dataUrl = await page.evaluate(async (edge) => {
    const viewers = [...document.querySelectorAll('canvas')].filter((el) => !el.closest('.thumb-stage') && el.getContext('webgl2'))
    viewers.sort((p, q) => q.width * q.height - p.width * p.height)
    const img = viewers[0]
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const g = c.getContext('2d')
    g.drawImage(img, 0, 0)
    const d = g.getImageData(0, 0, c.width, c.height).data
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      if (d[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    }
    // ภาพย่อดิบสว่างจาง (ของขาวบนพื้นขาว ด้านมืด/สว่างต่างกันนิดเดียว) → levels: ช่วงความสว่างของตัวชิ้น
    // (เปอร์เซ็นไทล์ 2–99) ยืดเป็น 0.60–0.97 ให้ด้านที่หันหนีแสงเข้มพอเห็นทรงแบบภาพ Figma (ยืดไม่เกิน 3 เท่า กันชิ้นสีเรียบเป็นจุด)
    const lum = []
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) lum.push((d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255)
    lum.sort((a, b) => a - b)
    const lo = lum[Math.floor(lum.length * 0.02)] ?? 0
    const hi = lum[Math.floor(lum.length * 0.99)] ?? 1
    const sc = Math.min(3, (0.97 - 0.6) / Math.max(1e-3, hi - lo))
    const top = 0.97 - (hi - lo) * sc // ช่วงแคบ (ยืดไม่ถึง) → ยึดฝั่งสว่างไว้ที่ 0.97
    const img2 = g.getImageData(0, 0, c.width, c.height)
    const e = img2.data
    for (let i = 0; i < e.length; i += 4) {
      for (let ch = 0; ch < 3; ch++) e[i + ch] = Math.max(0, Math.min(255, (top + (e[i + ch] / 255 - lo) * sc) * 255))
    }
    g.putImageData(img2, 0, 0)
    if (x0 <= 1 || y0 <= 1 || x1 >= c.width - 2 || y1 >= c.height - 2) throw new Error('โมเดลชนขอบ viewer (ถูกตัด)')
    const W = 412, H = 392
    const out = document.createElement('canvas')
    out.width = W
    out.height = H
    const o = out.getContext('2d')
    o.fillStyle = '#ffffff'
    o.fillRect(0, 0, W, H)
    const sw = x1 - x0 + 1, sh = y1 - y0 + 1
    const k = Math.min((W * 0.72) / sw, (H * 0.72) / sh)
    o.imageSmoothingQuality = 'high'
    // เงานุ่มใต้ชิ้น ให้ขอบชิ้นสีอ่อนไม่กลืนพื้นขาวของการ์ด
    o.filter = 'drop-shadow(0 5px 7px rgba(21, 64, 73, 0.14))'
    const dx = (W - sw * k) / 2, dy = (H - sh * k) / 2
    if (edge) {
      // เงาชิ้นสี ink วางเหลื่อม ±1 px รอบทิศใต้ภาพ = เส้นขอบบาง (เงานุ่มยังอยู่จาก filter)
      const sil = document.createElement('canvas')
      sil.width = sw
      sil.height = sh
      const sg = sil.getContext('2d')
      sg.drawImage(c, x0, y0, sw, sh, 0, 0, sw, sh)
      sg.globalCompositeOperation = 'source-in'
      sg.fillStyle = 'rgba(21, 64, 73, 0.55)'
      sg.fillRect(0, 0, sw, sh)
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
        o.drawImage(sil, 0, 0, sw, sh, dx + ox, dy + oy, sw * k, sh * k)
      }
      o.filter = 'none'
    }
    o.drawImage(c, x0, y0, sw, sh, dx, dy, sw * k, sh * k)
    return out.toDataURL('image/webp', 0.88)
  }, !!edge)
  await writeFile(path.join(OUT, `${id}.webp`), Buffer.from(dataUrl.split(',')[1], 'base64'))
  console.log('✓', id)
  await ctx.close()
}
await browser.close()
