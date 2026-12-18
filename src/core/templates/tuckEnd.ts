import type { BoxParams, Dieline, DimMark, Material, Panel, Segment, Vec2 } from '../types'
import { P, TONGUE_IN, dustFlap, fmt, obroundPath, obroundPts, roundedRectPath, roundedRectPts, tongueDepth, tongueFlap, tuckSlit } from './shared'

// กล่องฝาเสียบ — สองผัง ใช้ตัวสร้างชุดเดียว:
// · straight tuck (tuck-end): ปีกทากาว | ข้างซ้าย | หน้า | ข้างขวา | หลัง — ฝาเสียบบน+ล่างอยู่ที่แผงหลังทั้งคู่
// · reverse tuck (reverse-tuck): ปีกทากาว | หลัง | ข้างซ้าย | หน้า | ข้างขวา — ฝาบนที่แผงหลัง ฝาล่างที่แผงหน้า (คนละฝั่ง)
//   ปีกกาวต่อจากแผงหลัง ทากาวด้านในผนังข้างขวา (ผังมาตรฐานโรงพิมพ์ ECMA A20.20.03.01)
// ลิ้นกันฝุ่นอยู่ที่ผนังข้าง มุมนอกมน + ไหล่ล็อกฝั่งผนังที่ลิ้นเสียบสอดลง; ปลายรอยพับลิ้นมีร่องล็อก (slit) เกี่ยวไหล่นั้น
// W,D,H ที่รับเข้ามาคือขนาด "ด้านใน" — แปลงเป็นระยะ score โดยบวก 2t ต่อแกน
// เพื่อให้ปริมาตรภายในหลังพับ (ผนังหนา t ทุกด้าน) เท่ากับ W×D×H พอดี
export function generateTuckEndBox(box: BoxParams, mat: Material): Dieline {
  return buildTuckBox(box, mat, 'straight')
}

export function generateReverseTuckBox(box: BoxParams, mat: Material): Dieline {
  return buildTuckBox(box, mat, 'reverse')
}

// กล่องหน้าต่าง (display-box): ผังเดียวกับ reverse tuck แต่ฝาบนและฝาล่างอยู่ที่แผงหน้าทั้งคู่ + เจาะหน้าต่างมุมมนกลางแผงหน้า
// (ลิ้นเสียบสอดลงแนบผนังหลังทั้งสองปลาย — ไหล่ล็อกของลิ้นกันฝุ่นจึงอยู่ฝั่งที่ติดผนังหลัง)
export function generateWindowTuckBox(box: BoxParams, mat: Material): Dieline {
  return buildTuckBox(box, mat, 'window')
}

type Col = { x0: number; x1: number }
type TuckLayout = 'straight' | 'reverse' | 'window'

// หน้าต่างบนแผงหน้า (มม. จากขอบแผง): ข้างละ ~13% ของกว้าง บน/ล่าง ~11% ของสูง มุมมน — ตามผังกล่องหน้าต่างมาตรฐาน
export function windowRect(Wp: number, Hp: number) {
  const mx = Math.max(6, 0.13 * Wp)
  const my = Math.max(8, 0.11 * Hp)
  const r = Math.min(5, (Wp - 2 * mx) / 4, (Hp - 2 * my) / 4)
  return { mx, my, r }
}

function buildTuckBox(box: BoxParams, mat: Material, layout: TuckLayout): Dieline {
  const reverse = layout !== 'straight'
  const windowed = layout === 'window'
  const { W, D, H } = box
  const t = mat.thickness

  const Wp = W + 2 * t
  const Dp = D + 2 * t
  const Hp = H + 2 * t

  const glueW = Math.max(12, 10 + 2 * t)
  const taper = 4
  // ฝาเสียบกว้าง×ยาวเต็มกล่อง (Wp×Dp) วางบนขอบผนังอื่นที่เตี้ยกว่า t ฝั่งปลายนั้น — ปิดแล้วคลุมเต็ม ไม่เห็นขอบผนังรอบฝา
  // (เดิมฝาแคบกว่าข้างละ tuckIn และสั้นกว่า t ลงระหว่างผนัง — ผู้ใช้แจ้งฝาปิดไม่สนิท 18 ธ.ค. 2026)
  const cover = Dp
  const tongue = tongueDepth(Dp)
  // ระยะหลบข้างของ flap ต้องกันเนื้อวัสดุหนา t ชนผนัง/ลิ้นข้างเคียงหลังพับ
  const dustIn = Math.max(1.5, 2 * t + 0.5)
  const tuckIn = Math.max(1, t + 0.5)
  const dustH = Math.max(8, Math.min(0.75 * Dp, Wp / 2 - dustIn - 2) - t)
  const layer = t + 0.05

  // คอลัมน์ของผนังตามผัง (x เริ่มหลังปีกกาว)
  const x1 = glueW
  const seq: [string, number][] = reverse
    ? [['back', Wp], ['side-left', Dp], ['front', Wp], ['side-right', Dp]]
    : [['side-left', Dp], ['front', Wp], ['side-right', Dp], ['back', Wp]]
  const col: Record<string, Col> = {}
  let x = x1
  for (const [id, w] of seq) {
    col[id] = { x0: x, x1: x + w }
    x += w
  }
  const x5 = x
  const top = cover + tongue
  const bot = top + Hp

  const width = x5
  const height = bot + cover + tongue

  const back = col['back']
  const front = col['front']
  const sideL = col['side-left']
  const sideR = col['side-right']
  const topHost = windowed ? front : back // ฝาบนอยู่แผงหลัง (เปิดฝาจากด้านหน้า); กล่องหน้าต่าง = แผงหน้า
  const topHostId = windowed ? 'front' : 'back'
  const botHost = reverse ? front : back
  const botHostId = reverse ? 'front' : 'back'
  // ลิ้นเสียบสอดลงแนบผนังฝั่งตรงข้ามบานพับฝา: ฝาบน (ที่แผงหลัง) → ผนังหน้า; ฝาล่าง → ผนังหน้า (straight) / ผนังหลัง (reverse)
  // ไหล่ล็อกของลิ้นกันฝุ่นจึงอยู่ปลายที่ติดผนังนั้น ('a' = ปลายซ้ายบนแผ่นคลี่)
  // ผนังข้างขวาของผัง reverse ติดผนังหลังผ่านปีกกาว (ขอบขวาสุด) → ปลาย 'b'
  const lockTop: Record<'side-left' | 'side-right', 'a' | 'b'> = windowed
    ? { 'side-left': 'a', 'side-right': 'b' }
    : { 'side-left': 'b', 'side-right': 'a' }
  const lockBot: Record<'side-left' | 'side-right', 'a' | 'b'> = reverse
    ? { 'side-left': 'a', 'side-right': 'b' } // ฝาล่างที่แผงหน้า → ลิ้นแนบผนังหลัง
    : { 'side-left': 'b', 'side-right': 'a' }

  // รูหิ้วเจาะ (die-cut handle) บนฝาเสียบบน — เจาะจริงทั้งใน 3D และ blueprint
  const holeLen = Math.min(90, (Wp - 2 * tuckIn) * 0.6)
  const holeThick = Math.min(22, cover * 0.45)
  const hasHandle = !!box.handle && holeLen >= 40 && holeThick >= 10
  const holeCx = (topHost.x0 + topHost.x1) / 2
  const holeCy = top - cover / 2

  const tiTop = top - cover
  const tiBot = bot + cover
  // ขอบบน/ล่างของแต่ละผนัง: ผนังที่เป็นบานพับฝาสูงเต็ม ที่เหลือ (รวมปีกกาว) เตี้ยลง t ให้ฝาวางทับ
  const yT = (id: string) => (id === topHostId ? top : top + t)
  const yB = (id: string) => (id === botHostId ? bot : bot - t)
  const gT = top + t
  const gB = bot - t

  // หน้าต่างมุมมนกลางแผงหน้า (กล่องหน้าต่าง)
  const win = windowed ? windowRect(front.x1 - front.x0, bot - top) : null
  const winBox = win ? { x0: front.x0 + win.mx, y0: top + win.my, x1: front.x1 - win.mx, y1: bot - win.my, r: win.r } : null

  const rect = (xa: number, ya: number, xb: number, yb: number): Vec2[] => [P(xa, ya), P(xb, ya), P(xb, yb), P(xa, yb)]
  const up = P(0, -1)
  const down = P(0, 1)

  const dust = (c: Col, y: number, dir: 1 | -1, lock: 'a' | 'b') =>
    dustFlap(P(c.x0 + dustIn, y), P(c.x1 - dustIn, y), dir === -1 ? up : down, dustH, lock)
  const tongueOf = (c: Col, y: number, dir: 1 | -1) =>
    tongueFlap(P(c.x0 + tuckIn + TONGUE_IN, y), P(c.x1 - tuckIn - TONGUE_IN, y), dir === -1 ? up : down, tongue)

  const dTL = dust(sideL, gT, -1, lockTop['side-left'])
  const dTR = dust(sideR, gT, -1, lockTop['side-right'])
  const dBL = dust(sideL, gB, 1, lockBot['side-left'])
  const dBR = dust(sideR, gB, 1, lockBot['side-right'])
  const tgTop = tongueOf(topHost, tiTop, -1)
  const tgBot = tongueOf(botHost, tiBot, 1)

  // --- panels สำหรับ 3D (มุมโค้งถูกแตกเป็นเส้นตรงสั้นๆ) ---
  const frontHoles = winBox ? [roundedRectPts(winBox.x0, winBox.y0, winBox.x1, winBox.y1, winBox.r)] : undefined
  // กล่องหน้าต่าง: viewer หันแผงตรงข้ามรากเข้ากล้อง → ใช้แผงหลังเป็นราก ให้แผงหน้า (หน้าต่าง) หันหากล้อง
  const body: Panel[] = windowed
    ? [
        { id: 'back', parentId: null, outline: rect(back.x0, yT('back'), back.x1, yB('back')), stage: 0 },
        {
          id: 'glue', parentId: 'back',
          outline: [P(x1, gT), P(0, gT + taper), P(0, gB - taper), P(x1, gB)],
          hingeA: P(x1, top), hingeB: P(x1, bot), foldAngle: -90, stage: 0, zOffset: layer,
        },
        {
          id: 'side-left', parentId: 'back', outline: rect(sideL.x0, yT('side-left'), sideL.x1, yB('side-left')),
          hingeA: P(back.x1, top), hingeB: P(back.x1, bot), foldAngle: 90, stage: 0,
        },
        {
          id: 'front', parentId: 'side-left', outline: rect(front.x0, yT('front'), front.x1, yB('front')), holes: frontHoles,
          hingeA: P(sideL.x1, top), hingeB: P(sideL.x1, bot), foldAngle: 90, stage: 0,
        },
        {
          id: 'side-right', parentId: 'front', outline: rect(sideR.x0, yT('side-right'), sideR.x1, yB('side-right')),
          hingeA: P(front.x1, top), hingeB: P(front.x1, bot), foldAngle: 90, stage: 0,
        },
      ]
    : reverse
    ? [
        { id: 'front', parentId: null, outline: rect(front.x0, yT('front'), front.x1, yB('front')), stage: 0 },
        {
          id: 'side-left', parentId: 'front', outline: rect(sideL.x0, yT('side-left'), sideL.x1, yB('side-left')),
          hingeA: P(front.x0, top), hingeB: P(front.x0, bot), foldAngle: -90, stage: 0,
        },
        {
          id: 'back', parentId: 'side-left', outline: rect(back.x0, yT('back'), back.x1, yB('back')),
          hingeA: P(sideL.x0, top), hingeB: P(sideL.x0, bot), foldAngle: -90, stage: 0,
        },
        {
          id: 'glue', parentId: 'back',
          outline: [P(x1, gT), P(0, gT + taper), P(0, gB - taper), P(x1, gB)],
          hingeA: P(x1, top), hingeB: P(x1, bot), foldAngle: -90, stage: 0, zOffset: layer,
        },
        {
          id: 'side-right', parentId: 'front', outline: rect(sideR.x0, yT('side-right'), sideR.x1, yB('side-right')),
          hingeA: P(front.x1, top), hingeB: P(front.x1, bot), foldAngle: 90, stage: 0,
        },
      ]
    : [
        { id: 'front', parentId: null, outline: rect(front.x0, yT('front'), front.x1, yB('front')), stage: 0 },
        {
          id: 'side-left', parentId: 'front', outline: rect(sideL.x0, yT('side-left'), sideL.x1, yB('side-left')),
          hingeA: P(front.x0, top), hingeB: P(front.x0, bot), foldAngle: -90, stage: 0,
        },
        {
          id: 'glue', parentId: 'side-left',
          outline: [P(x1, gT), P(0, gT + taper), P(0, gB - taper), P(x1, gB)],
          hingeA: P(x1, top), hingeB: P(x1, bot), foldAngle: -90, stage: 0, zOffset: layer,
        },
        {
          id: 'side-right', parentId: 'front', outline: rect(sideR.x0, yT('side-right'), sideR.x1, yB('side-right')),
          hingeA: P(front.x1, top), hingeB: P(front.x1, bot), foldAngle: 90, stage: 0,
        },
        {
          id: 'back', parentId: 'side-right', outline: rect(back.x0, yT('back'), back.x1, yB('back')),
          hingeA: P(sideR.x1, top), hingeB: P(sideR.x1, bot), foldAngle: 90, stage: 0,
        },
      ]

  const panels: Panel[] = [
    ...body,
    {
      id: 'dust-tl', parentId: 'side-left', outline: dTL.pts,
      hingeA: P(sideL.x0, gT), hingeB: P(sideL.x1, gT), foldAngle: 90, stage: 1, zOffset: layer,
    },
    {
      id: 'dust-tr', parentId: 'side-right', outline: dTR.pts,
      hingeA: P(sideR.x0, gT), hingeB: P(sideR.x1, gT), foldAngle: 90, stage: 1, zOffset: layer,
    },
    {
      id: 'dust-bl', parentId: 'side-left', outline: dBL.pts,
      hingeA: P(sideL.x0, gB), hingeB: P(sideL.x1, gB), foldAngle: -90, stage: 1, zOffset: layer,
    },
    {
      id: 'dust-br', parentId: 'side-right', outline: dBR.pts,
      hingeA: P(sideR.x0, gB), hingeB: P(sideR.x1, gB), foldAngle: -90, stage: 1, zOffset: layer,
    },
    {
      id: 'tuck-top', parentId: topHostId, outline: rect(topHost.x0, tiTop, topHost.x1, top),
      holes: hasHandle ? [obroundPts(holeCx, holeCy, holeLen, holeThick)] : undefined,
      hingeA: P(topHost.x0, top), hingeB: P(topHost.x1, top), foldAngle: 90, stage: 2,
    },
    {
      id: 'tongue-top', parentId: 'tuck-top', outline: tgTop.pts,
      hingeA: P(topHost.x0 + tuckIn, tiTop), hingeB: P(topHost.x1 - tuckIn, tiTop), foldAngle: 90, stage: 3, zOffset: layer, tuck: true,
    },
    {
      id: 'tuck-bot', parentId: botHostId, outline: rect(botHost.x0, bot, botHost.x1, tiBot),
      hingeA: P(botHost.x0, bot), hingeB: P(botHost.x1, bot), foldAngle: -90, stage: 2,
    },
    {
      id: 'tongue-bot', parentId: 'tuck-bot', outline: tgBot.pts,
      hingeA: P(botHost.x0 + tuckIn, tiBot), hingeB: P(botHost.x1 - tuckIn, tiBot), foldAngle: -90, stage: 3, zOffset: layer, tuck: true,
    },
  ]

  // --- เส้นสำหรับ blueprint (มุมโค้งใช้ Q curve จริง) ---
  // เส้นตัดของ flap รวม "ไหล่" (ช่วงหลบข้าง) ไว้ในเส้นเดียว เพื่อให้ตัดชิ้นงานขาดครบวง
  // ส่วนเส้นพับยาวเท่าช่วงที่ flap เกาะจริงเท่านั้น
  const cut = (d: string): Segment => ({ kind: 'cut', d })
  const crease = (d: string): Segment => ({ kind: 'crease', d })

  const dustCut = (c: Col, y: number, f: { d: string }) =>
    `M ${c.x0} ${y} L ${c.x0 + dustIn} ${y} ${f.d} L ${c.x1} ${y}`

  // ฝาเสียบ: ขอบข้างผนังบานพับช่วงที่สูงกว่าผนังข้างเคียง (t) → ขอบข้างฝา → ขอบหน้าฝาถึงร่องล็อกตามแนวพับลิ้น
  // → ลิ้นมุมมน → ร่องล็อก/ขอบหน้าฝาฝั่งขวา → ขอบข้างฝา (แยกเป็น 3 เส้นตัด); ขอบขวาสุดของแผ่น (x5) มีเส้นตัดยาวอยู่แล้ว
  const lidCuts = (c: Col, y: number, dir: 1 | -1, tg: { d: string }): Segment[] => {
    const yi = y - dir * cover
    const l = c.x0 + tuckIn
    const r = c.x1 - tuckIn
    const tl = l + TONGUE_IN
    const slit = tuckSlit(r - l)
    const yEnd = c.x1 === x5 ? y : y + dir * t
    return [
      cut(`M ${c.x0} ${y + dir * t} L ${c.x0} ${yi} L ${l + slit} ${yi}`),
      cut(`M ${tl} ${yi} ${tg.d}`),
      cut(`M ${r - slit} ${yi} L ${c.x1} ${yi} L ${c.x1} ${yEnd}`),
    ]
  }
  const tongueCrease = (c: Col, yi: number) => {
    const l = c.x0 + tuckIn
    const r = c.x1 - tuckIn
    const slit = tuckSlit(r - l)
    return crease(`M ${l + slit} ${yi} L ${r - slit} ${yi}`)
  }

  // ขอบบน/ล่างของผนังที่ไม่มีฝา = เส้นตัดตรง
  const plainTop = windowed ? [back] : [front]
  const plainBot = reverse ? [back] : [front]
  const lastId = seq[seq.length - 1][0]

  const segments: Segment[] = [
    cut(`M ${x1} ${gT} L 0 ${gT + taper} L 0 ${gB - taper} L ${x1} ${gB}`),
    ...plainTop.map((c) => cut(`M ${c.x0} ${gT} L ${c.x1} ${gT}`)),
    ...plainBot.map((c) => cut(`M ${c.x0} ${gB} L ${c.x1} ${gB}`)),
    cut(`M ${x5} ${yT(lastId)} L ${x5} ${yB(lastId)}`),
    cut(dustCut(sideL, gT, dTL)),
    cut(dustCut(sideR, gT, dTR)),
    cut(dustCut(sideL, gB, dBL)),
    cut(dustCut(sideR, gB, dBR)),
    ...lidCuts(topHost, top, 1, tgTop),
    ...lidCuts(botHost, bot, -1, tgBot),
    // รอยพับแนวตั้งระหว่างผนัง (ปีกกาว + 3 รอยระหว่าง 4 ผนัง)
    // (ช่วงที่ทั้งสองข้างมีเนื้อ: ปลายบน/ล่างมีผนังเตี้ยอย่างน้อยหนึ่งข้างเสมอ)
    ...[x1, ...seq.slice(0, 3).map(([id]) => col[id].x1)].map((xc) => crease(`M ${xc} ${gT} L ${xc} ${gB}`)),
    crease(`M ${sideL.x0 + dustIn} ${gT} L ${sideL.x1 - dustIn} ${gT}`),
    crease(`M ${sideR.x0 + dustIn} ${gT} L ${sideR.x1 - dustIn} ${gT}`),
    crease(`M ${topHost.x0} ${top} L ${topHost.x1} ${top}`),
    crease(`M ${sideL.x0 + dustIn} ${gB} L ${sideL.x1 - dustIn} ${gB}`),
    crease(`M ${sideR.x0 + dustIn} ${gB} L ${sideR.x1 - dustIn} ${gB}`),
    crease(`M ${botHost.x0} ${bot} L ${botHost.x1} ${bot}`),
    tongueCrease(topHost, tiTop),
    tongueCrease(botHost, tiBot),
  ]
  if (hasHandle) segments.push(cut(obroundPath(holeCx, holeCy, holeLen, holeThick)))
  if (winBox) segments.push(cut(roundedRectPath(winBox.x0, winBox.y0, winBox.x1, winBox.y1, winBox.r)))

  // เส้นบอก W ใต้ผนังกว้างที่ไม่มีฝาล่าง (straight = หน้า, reverse = หลัง)
  const wCol = plainBot[0]
  const dims: DimMark[] = [
    { a: P(wCol.x0, bot + 12), b: P(wCol.x1, bot + 12), label: `W ${fmt(Wp)}` },
    { a: P(sideL.x0, gT - dustH - 8), b: P(sideL.x1, gT - dustH - 8), label: `D ${fmt(Dp)}` },
    { a: P(-8, top), b: P(-8, bot), label: `H ${fmt(Hp)}` },
    { a: P(0, -10), b: P(x5, -10), label: fmt(width) },
    { a: P(x5 + 10, 0), b: P(x5 + 10, height), label: fmt(height) },
  ]

  return { width, height, segments, panels, dims }
}
