import { memo, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { faceLabel } from '../core/faceLabel'
import { layoutDims } from '../core/dimLayout'
import { delCoversItem, delHandlePos } from './delHandle'
import { angle180, rotateTipPos, rotateTipText } from './rotateTip'
import { coveredItems } from '../core/coveredZone'
import { Captions, Grid3x3, PanelBottomDashed, PanelLeftDashed, RotateCcwSquare, Ruler, SquareDashed } from 'lucide-react'
import type { Dieline, DimMark, PaperSurface } from '../core/types'
import { fillGradSVGDef, type GradientDef, decosInRect, rotatedSelectionBounds, type SelectionTransform, elW, elH, elCenter, frameRect, isCurvedText, localFrame, MIN_ITEM_MM, flipTransform, fontCss, gradientId, gradientSVGString, hasImageMask, imageBorderSVG, imageDefsSVG, imageDrawAttrs, imageFilterUrl, imageUnderSVG, loadImageStyles, needsSilhouette, imageCoverRect, maskId, panelsBBox, fillImageRect, shapeVertices, isPolyShape, isRounded, roundedShapeD, hasEdge, edgedShapeD, dashArray, textInnerSVG, nutritionInnerSVG, pathSVG, pathDataString, pathAbsMap, pathPointEditable, isCutout, shapeUnderSVG, hasPattern, shapeSVG, type Deco, type FillImage, type ImageEl, type RawAnchor, type PathAnchor, type PathEl } from '../core/artwork'
import { clickLayers, isSeeThrough, nextLayer } from '../core/clickLayers'
import { isLetterKey } from '../core/hotkey'
import { insertPathAnchor, isPenDoubleClick, PEN_CLOSE_PX, penAlignPoints, penHit, penSnapCollapses } from '../core/penTool'
import { snapTargets, sideSnapTargets, applySnap, type SnapTargets } from '../core/snap'
import type { Guides } from '../core/guides'
import type { SheetRect } from '../core/placeInView'
import { luminance } from '../core/artworkReview'
import { dimTextSize } from '../core/templates/shared'
import { WATERMARK_ALPHA, watermarkTiles } from '../core/watermark'
import { useT } from '../i18n'
import * as studioAssets from './editor-v2/assets'
import { finishDef } from '../core/finish'
import { cutoutRings, type CutoutStatus } from '../core/cutouts'
import { holoColor } from '../core/paperSurface'
import type { ResizeAnchor } from '../core/resizeAnchor'
import { convertLabelNumbers, type LengthUnit } from '../core/units'

const DIM_COLOR = '#1b6ea8'
const DIM_GLOW_COLOR = '#00a896' // เขียว teal ของ V2 (--accent / --model-teal) — เงาป้ายขนาด/ไม้บรรทัด/ตัวเลขเส้นไกด์
const SEL_COLOR = '#1b6ea8'
const HANDLE_FILL = '#c2c8d0' // พื้นมือจับ — สีเทา ไม่กลืนกับ blueprint พื้นขาว
const SAFE_COLOR = '#1b6ea8'
const BLEED_COLOR = '#c0158a'
const DEL_COLOR = '#c0392b'
const GRID = 10 // ระยะกริด (มม.)
// ค่าตำแหน่งเส้นกริด 0..max ทีละ GRID (รวมเส้นสุดท้ายถ้าหารลงตัว)
const gridTicks = (max: number): number[] => {
  const out: number[] = []
  for (let v = 0; v <= max + 0.01; v += GRID) out.push(Math.round(v))
  return out
}

type GuideLine = { id: string; axis: 'x' | 'y'; pos: number }
// เส้นไกด์ที่จำในเบราว์เซอร์ (localStorage ต่อชิ้นงาน) — id สร้างใหม่ตอนโหลด กันชนกับเส้นที่เพิ่มทีหลัง
function loadGuides(key: string | null): { lines: GuideLine[]; visible: boolean } {
  if (!key) return { lines: [], visible: true }
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as { lines?: unknown; visible?: unknown } | null
    const lines = Array.isArray(raw?.lines)
      ? raw.lines.flatMap((g: { axis?: unknown; pos?: unknown }): GuideLine[] =>
          (g?.axis === 'x' || g?.axis === 'y') && typeof g.pos === 'number' && Number.isFinite(g.pos)
            ? [{ id: `gd${guideSeq++}`, axis: g.axis, pos: g.pos }]
            : [])
      : []
    return { lines, visible: raw?.visible !== false }
  } catch {
    return { lines: [], visible: true }
  }
}
function saveGuides(key: string, lines: GuideLine[], visible: boolean) {
  try {
    if (!lines.length && visible) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify({ lines: lines.map(({ axis, pos }) => ({ axis, pos: Math.round(pos * 10) / 10 })), visible }))
  } catch {
    /* โหมดส่วนตัว/พื้นที่เต็ม — เส้นไกด์ยังใช้ได้ในหน้านี้ */
  }
}

const SNAP_COLOR = '#ff7a00'
const GUIDE_LINE = '#154049' // ตัวเส้นไกด์ที่ลากเอง (ผู้ใช้กำหนด 2 ธ.ค. 2026 — ลอง #E7F4F7 แล้วกลับมาสีนี้)
const GUIDE_COLOR = '#154049' // ตัวเลขระยะของเส้นไกด์
const GUIDE_GLOW = '#E7F4F7' // เงาสว่างรอบตัวเลขระยะ
let guideSeq = 0
const SNAP_PX = 6 // ระยะดูดบนจอ (พิกเซล) — แปลงเป็น มม. ตามซูมปัจจุบัน จะได้รู้สึกคงที่ทุกขนาดแผ่น
const MIN_SIZE = MIN_ITEM_MM // ขนาดต่ำสุดตอนย่อ (มม.) — App คุมต่ำสุดตามชนิดอีกชั้น
// มือจับของชิ้นที่เลือก กำหนดเป็นพิกเซลบนจอ (แปลงเป็น มม. ตามซูมด้วย hpx) — ไม่โตตามการซูมเข้า
const HANDLE_PX = 6 // ครึ่งขนาดมือจับมุม
const HANDLE_MIN_PX = 3.5 // เล็กสุดเมื่อชิ้นเล็กบนจอ
const HANDLE_SLOP_PX = 3 // กดมือจับแล้วขยับไม่ถึงนี้ = คลิก ไม่ใช่ลาก
// พื้นที่คลิกของเส้น (เส้นตรง/เส้นปากกาไม่มีพื้น) กว้างอย่างน้อยเท่านี้บนจอ (px) — เส้นจริงบางไม่กี่พิกเซล คลิกโดนยาก (ผู้ใช้แจ้ง 8 ธ.ค. 2026)
const LINE_HIT_PX = 14
const HANDLE_HIT_PX = 10 // ครึ่งขนาดพื้นที่กดของมือจับมุม (ใหญ่กว่าที่เห็น ให้จับง่าย)
const ROT_GAP_PX = 22 // ระยะก้านหมุนเหนือกรอบ
const ROT_R_PX = 7
const DEL_GAP_PX = 16 // กากบาทลบเยื้องออกนอกมุมขวาบน
const DEL_R_PX = 8
const ANCHOR_PX = 5.5 // จุด anchor/แขน bezier ของเส้น
const EDGE_LONG_PX = 9 // ครึ่งความยาวแถบมือจับกลางขอบ (ตามแนวขอบ)
const EDGE_SHORT_PX = 3.5 // ครึ่งความหนาแถบมือจับกลางขอบ
const EDGE_MIN_GAP_PX = 2 // ที่ว่าง (ครึ่งหนึ่ง) ระหว่างพื้นที่กดของมุมน้อยกว่านี้ ไม่แสดงมือจับกลางขอบ
const RULER_GAP_PX = 18 // ระยะตัวเลขไม้บรรทัดห่างแผ่น/ป้ายบอกขนาด (px บนจอ)
const NARROW_FACE_MM = 16 // ช่วงแคบกว่านี้ ป้ายด้านตั้งตามแนวแถบ
const EDGE_MIN_VISIBLE_PX = 3 // ครึ่งความยาวแถบกลางขอบอย่างน้อยเท่านี้ (มองเห็นได้แม้กล่องเตี้ย)

// ตัวเลขอยู่ฝั่ง "นอก" ของเส้นบอกขนาดเสมอ (ฝั่งที่ห่างจากกึ่งกลางแผ่น `center`) — ไม่เบียดเข้าหา dieline
// มุมตัวอักษร (องศา ในพิกัดแผ่น) ให้อ่านได้บนจอเมื่อมุมมองหมุน `rot`: มุมรวมบนจอตกช่วงกลับหัว (90°, 270°] → พลิก 180°
// (หลักเดียวกับแบบวิศวกรรม — ตัวอักษรขนานเส้นแต่ไม่กลับหัว)
function readableAngle(base: number, rot: number): number {
  const a = (((base + rot) % 360) + 360) % 360
  return a > 90 && a <= 270 ? base + 180 : base
}

// ตัวเลขอยู่ฝั่ง "นอก" ของเส้นบอกขนาดเสมอ (ฝั่งที่ห่างจากกึ่งกลางแผ่น `center`) — ไม่เบียดเข้าหา dieline;
// วางจากจุดกึ่งกลางกล่องข้อความ (dominant-baseline central) แยกจากมุมตัวอักษร จึงพลิกให้อ่านได้ตอนหมุนมุมมองโดยตำแหน่งไม่ย้ายฝั่ง
function Dim({ d, lengthUnit = 'mm', fs = 6, textFilter, center, rot = 0 }: { d: DimMark; lengthUnit?: LengthUnit; fs?: number; textFilter?: string; center?: { x: number; y: number }; rot?: number }) {
  // ตัวเลขบน dieline เป็นระยะ score (มม.) ทั้งหมด — แปลงตามหน่วยที่เลือกตอนแสดง
  const label = convertLabelNumbers(d.label, lengthUnit)
  const tick = fs * 0.42 // ขีดปลาย/ระยะห่างข้อความ ย่อตามขนาดตัวอักษร
  const gap = fs / 3
  const vert = Math.abs(d.a.x - d.b.x) < 0.001
  const mx = (d.a.x + d.b.x) / 2
  const my = (d.a.y + d.b.y) / 2
  // ฝั่งนอก: เส้นตั้งทางขวาของกึ่งกลาง → ตัวเลขขวาเส้น; เส้นนอนใต้กึ่งกลาง → ตัวเลขใต้เส้น (ไม่มี center = ซ้าย/บนแบบเดิม)
  const side = center && (vert ? mx > center.x : my > center.y) ? 1 : -1
  const off = side * (gap + fs * 0.5)
  const tx = vert ? mx + off : mx
  const ty = vert ? my : my + off
  const angle = readableAngle(vert ? -90 : 0, rot)
  return (
    <g stroke={DIM_COLOR} strokeWidth={0.8} vectorEffect="non-scaling-stroke">
      <line x1={d.a.x} y1={d.a.y} x2={d.b.x} y2={d.b.y} vectorEffect="non-scaling-stroke" />
      {vert ? (
        <>
          <line x1={d.a.x - tick} y1={d.a.y} x2={d.a.x + tick} y2={d.a.y} vectorEffect="non-scaling-stroke" />
          <line x1={d.b.x - tick} y1={d.b.y} x2={d.b.x + tick} y2={d.b.y} vectorEffect="non-scaling-stroke" />
        </>
      ) : (
        <>
          <line x1={d.a.x} y1={d.a.y - tick} x2={d.a.x} y2={d.a.y + tick} vectorEffect="non-scaling-stroke" />
          <line x1={d.b.x} y1={d.b.y - tick} x2={d.b.x} y2={d.b.y + tick} vectorEffect="non-scaling-stroke" />
        </>
      )}
      <text
        x={tx}
        y={ty}
        transform={angle ? `rotate(${angle} ${tx} ${ty})` : undefined}
        textAnchor="middle"
        dominantBaseline="central"
        stroke="none"
        fill={DIM_COLOR}
        fontSize={fs}
        filter={textFilter}
      >
        {label}
      </text>
    </g>
  )
}

// เนื้อขององค์ประกอบหนึ่งชิ้น (ยังไม่รวม transform หมุน — พาเรนต์เป็นคนครอบ <g rotate>)
// พลิก (flip) ครอบเฉพาะเนื้อ ไม่โดนกรอบเลือก/ก้านหมุน
function decoInner(e: Deco): ReactNode {
  const w = elW(e)
  const h = elH(e)
  if (e.type === 'image') {
    const a = imageDrawAttrs(e)
    // สไตล์รูป: สตริงชุดเดียวกับไฟล์ SVG วางรอบ <image> — ตัวรูปเป็น JSX แยก ไม่งั้นเบราว์เซอร์ถอดรหัสใหม่ทุกครั้งที่เลื่อนแถบ
    const defs = imageDefsSVG(e)
    const under = imageUnderSVG(e)
    const border = imageBorderSVG(e)
    const img = (
      <image
        href={e.src}
        x={a.x}
        y={a.y}
        width={a.w}
        height={a.h}
        preserveAspectRatio={a.par}
        clipPath={hasImageMask(e) ? `url(#${maskId(e.id)})` : undefined}
        filter={imageFilterUrl(e)}
      />
    )
    return (
      <>
        <g key="defs" dangerouslySetInnerHTML={{ __html: defs }} />
        <g key="under" dangerouslySetInnerHTML={{ __html: under }} />
        {img}
        <g key="border" dangerouslySetInnerHTML={{ __html: border }} />
      </>
    )
  }
  if (e.type === 'shape') {
    const dashProps = dashArray(e.dash, e.strokeW) ? { strokeDasharray: dashArray(e.dash, e.strokeW), ...(e.dash === 'dot' ? { strokeLinecap: 'round' as const } : {}) } : {}
    const strokeProps =
      e.stroke !== 'none' && e.strokeW > 0
        ? { stroke: e.stroke, strokeWidth: e.strokeW, ...dashProps }
        : {}
    // เงา/เรืองแสง + ขอบนอกแบบสติกเกอร์: สตริงเดียวกับไฟล์ SVG (shapeUnderSVG) วางใต้ตัวชิ้น
    const fxLayer = e.fx || e.outline ? shapeUnderSVG(e) : ''
    const fxEl = fxLayer ? <g dangerouslySetInnerHTML={{ __html: fxLayer }} /> : null
    if (e.shape === 'line') {
      const cy = e.y + e.h / 2
      return fxEl ? <>{fxEl}{decoInner({ ...e, fx: undefined, outline: undefined })}</> : (
        <line
          x1={e.x}
          y1={cy}
          x2={e.x + e.w}
          y2={cy}
          stroke={e.stroke}
          strokeWidth={e.strokeW}
          strokeLinecap="round"
          {...dashProps}
        />
      )
    }
    // ลายพื้น: สตริงเดียวกับไฟล์ SVG (สีพื้น → ลาย → เส้นขอบ)
    if (hasPattern(e)) return <>{fxEl}<g dangerouslySetInnerHTML={{ __html: shapeSVG({ ...e, fx: undefined, outline: undefined }, '') }} /></>
    const gid = gradientId(e.id)
    const fill = e.grad ? `url(#${gid})` : e.fill
    // ไล่สี: ฝัง <defs> จากสตริงเดียวกับ export (กัน logic ต่างกัน) ผ่าน dangerouslySetInnerHTML บน <g>
    const defs = e.grad ? (
      <g dangerouslySetInnerHTML={{ __html: `<defs>${gradientSVGString(e)}</defs>` }} />
    ) : null
    const cx = e.x + w / 2
    const cy = e.y + h / 2
    const body = hasEdge(e) ? (
      <path d={edgedShapeD({ ...e, w, h }, cx, cy)} fill={fill} strokeLinejoin="round" {...strokeProps} />
    ) : isRounded(e) ? (
      <path d={roundedShapeD({ ...e, w, h }, cx, cy)} fill={fill} strokeLinejoin="round" {...strokeProps} />
    ) : isPolyShape(e.shape) ? (
      <polygon
        points={shapeVertices(e.shape, w, h, e.sides, e.flat)
          .map((p) => `${cx + p.x},${cy + p.y}`)
          .join(' ')}
        fill={fill}
        strokeLinejoin="round"
        {...strokeProps}
      />
    ) : e.shape === 'ellipse' ? (
      <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} fill={fill} {...strokeProps} />
    ) : (
      <rect x={e.x} y={e.y} width={w} height={h} fill={fill} {...strokeProps} />
    )
    return (
      <>
        {fxEl}
        {defs}
        {body}
      </>
    )
  }
  if (e.type === 'nutrition') {
    return <g dangerouslySetInnerHTML={{ __html: nutritionInnerSVG(e) }} />
  }
  if (e.type === 'path') {
    return <g dangerouslySetInnerHTML={{ __html: pathSVG(e, '') }} />
  }
  // ข้อความ + เอฟเฟกต์: สตริงเดียวกับไฟล์ SVG ส่งออก (textInnerSVG) → หน้าจอกับไฟล์ตรงกัน
  return <g style={{ userSelect: 'none' }} dangerouslySetInnerHTML={{ __html: textInnerSVG(e) }} />
}

function DecoBody({ e }: { e: Deco }) {
  const ft = flipTransform(e).trim()
  const inner = decoInner(e)
  const flipped = ft ? <g transform={ft}>{inner}</g> : inner
  const body = <FinishLook e={e}>{flipped}</FinishLook>
  return e.opacity !== undefined && e.opacity < 1 ? <g opacity={e.opacity}>{body}</g> : body
}

// พื้นที่คลิกของรูปทรงที่ไม่มีพื้น — เส้นใสหนา sw (มม.) ทับขอบ + พื้นใสด้านใน (คลิกกลางรูปก็เลือกได้แบบ Canva —
// ผู้ใช้ขอ 8 ธ.ค. 2026) เรขาคณิตเดียวกับ decoInner
function ShapeOutlineHit({ e, sw, look }: { e: Deco; sw: number; look?: React.SVGProps<SVGElement> }) {
  if (e.type !== 'shape' || e.shape === 'line') return null
  const w = elW(e)
  const h = elH(e)
  const cx = e.x + w / 2
  const cy = e.y + h / 2
  const hit = { className: 'line-hit', fill: 'transparent', stroke: 'transparent', strokeWidth: sw, strokeLinejoin: 'round' as const, ...(look as object) }
  const body = hasEdge(e) ? (
    <path d={edgedShapeD({ ...e, w, h }, cx, cy)} {...hit} />
  ) : isRounded(e) ? (
    <path d={roundedShapeD({ ...e, w, h }, cx, cy)} {...hit} />
  ) : isPolyShape(e.shape) ? (
    <polygon points={shapeVertices(e.shape, w, h, e.sides, e.flat).map((p) => `${cx + p.x},${cy + p.y}`).join(' ')} {...hit} />
  ) : e.shape === 'ellipse' ? (
    <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} {...hit} />
  ) : (
    <rect x={e.x} y={e.y} width={w} height={h} {...hit} />
  )
  const ft = flipTransform(e).trim()
  return ft ? <g transform={ft}>{body}</g> : body
}

// ตัวชิ้นของรูเจาะบน blueprint: ไม่มีหมึก — เจาะได้ = พื้นที่คลิกใส, เจาะไม่ได้ (คร่อมพับ/ชิดขอบ/เล็ก) = เส้นประแดงให้รู้ว่ายังไม่ถูกตัด
function CutoutBody({ e, ok, sw }: { e: Deco; ok: boolean; sw: number }) {
  const look = ok ? undefined : { stroke: '#d64545', strokeWidth: 1.4, strokeDasharray: '4 3', vectorEffect: 'non-scaling-stroke' as const }
  if (e.type === 'path') {
    return (
      <path className="line-hit" d={pathDataString(e, pathAbsMap(e))} transform={flipTransform(e).trim() || undefined} fill="transparent"
        fillRule={e.subpaths?.length ? 'evenodd' : undefined} stroke="transparent" strokeWidth={sw} strokeLinejoin="round" {...look} />
    )
  }
  return (
    <>
      <ShapeOutlineHit e={e} sw={sw} />
      {look && <ShapeOutlineHit e={e} sw={0} look={{ ...look, fill: 'none', className: undefined }} />}
    </>
  )
}

// หน้าตางานพิมพ์พิเศษบน blueprint (พรีวิวเท่านั้น — ไฟล์ส่งออกใช้เพลต spot แยก):
// ฟอยล์ = รูปทรงชิ้นเติมไล่แสงโลหะ (ไม่มีหมึกเดิมให้เห็น), Spot UV = ลายเดิม + แถบเงาสะท้อน,
// ปั๊มนูน = ลายเดิม + ขอบไฮไลต์/เงาจาก alpha ที่เบลอแล้วเลื่อน (สว่างซ้ายบน ลาดทั้งในและนอกขอบ),
// ปั๊มจม = เงาใน (inner shadow): ผนังแอ่งซ้ายบนเป็นเงา ขวาล่างรับแสง — อยู่ในเส้นรอบรูปเท่านั้น ไม่ล้นออกนอกตัว
function FinishLook({ e, children }: { e: Deco; children: React.ReactNode }) {
  const def = finishDef(e.finish)
  if (!def) return <>{children}</>
  const w = elW(e)
  const h = elH(e)
  // พื้นที่ mask/สีเผื่อส่วนที่ยื่นเลยกรอบ (เงา/เส้นขอบ/ข้อความโค้ง)
  const m = Math.max(w, h) * 0.6 + 6
  const area = { x: e.x - m, y: e.y - m, width: w + 2 * m, height: h + 2 * m }
  const mid = `fin-m-${e.id}`
  const gid = `fin-g-${e.id}`
  const mask = (
    <mask id={mid} maskUnits="userSpaceOnUse" {...area} style={{ maskType: 'alpha' }}>
      {children}
    </mask>
  )
  if (def.foil) {
    const f = def.foil
    return (
      <>
        <defs>
          {mask}
          <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={e.x} y1={e.y} x2={e.x + w} y2={e.y + h}>
            <stop offset="0" stopColor={f.dark} />
            <stop offset="0.3" stopColor={f.light} />
            <stop offset="0.5" stopColor={f.base} />
            <stop offset="0.72" stopColor={f.dark} />
            <stop offset="0.9" stopColor={f.light} />
            <stop offset="1" stopColor={f.base} />
          </linearGradient>
        </defs>
        {/* ตัวชิ้นจริงแบบโปร่งใส = พื้นที่คลิก (mask ไม่ตัดพื้นที่รับคลิก จึงให้สี่เหลี่ยมสีไม่รับคลิก) */}
        <g opacity={0}>{children}</g>
        <rect {...area} fill={`url(#${gid})`} mask={`url(#${mid})`} pointerEvents="none" />
      </>
    )
  }
  if (def.id === 'spot-uv') {
    return (
      <>
        {children}
        <defs>
          {mask}
          <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={e.x} y1={e.y} x2={e.x + w} y2={e.y + h}>
            <stop offset="0.2" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="0.42" stopColor="#ffffff" stopOpacity="0.75" />
            <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.2" />
            <stop offset="0.6" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="0.8" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect {...area} fill={`url(#${gid})`} mask={`url(#${mid})`} pointerEvents="none" />
      </>
    )
  }
  // ปั๊มนูน/จม: เงา/ไฮไลต์เป็นเส้นบางชิดขอบ "ด้านใน" เส้นรอบรูป (bevel ใน) ไม่ลอยห่างจากตัวเป็นเงาตกกระทบ
  // แสงจากซ้ายบน: alpha ที่เลื่อนไปขวาล่างไม่คลุมขอบซ้ายบนด้านใน (`tl`), เลื่อนกลับด้าน → ขอบขวาล่างด้านใน (`br`)
  //  นูน: ขอบซ้ายบนรับแสง (สว่าง) ขวาล่างเป็นเงา + เงาแคบชิดขอบนอกขวาล่าง (ตัวยกจากกระดาษ)
  //  จม: ผนังแอ่งซ้ายบนเป็นเงา ขวาล่างรับแสง + พื้นแอ่งเนียนกว่ากระดาษ (กระดาษถูกอัด) = เงาสะท้อนจาง ๆ
  // ผนังแม่พิมพ์จริงชันและแคบ → ความกว้างเส้นจำกัดเป็นมม. ไม่ขยายตามขนาดชิ้น
  const emboss = def.relief > 0
  const wall = emboss ? Math.max(0.2, Math.min(0.45, Math.min(w, h) * 0.015)) : Math.max(0.18, Math.min(0.35, Math.min(w, h) * 0.012))
  const wo = wall * 0.7
  return (
    <>
      <defs>
        <filter id={gid} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur in="SourceAlpha" stdDeviation={wall * 0.25} result="b" />
          <feOffset in="b" dx={wo} dy={wo} result="dn" />
          <feOffset in="b" dx={-wo} dy={-wo} result="up" />
          <feComposite in="SourceAlpha" in2="dn" operator="out" result="tl" />
          <feComposite in="SourceAlpha" in2="up" operator="out" result="br" />
          <feFlood floodColor="#ffffff" floodOpacity={emboss ? 0.95 : 1} />
          <feComposite in2={emboss ? 'tl' : 'br'} operator="in" result="hi" />
          <feFlood floodColor="#000000" floodOpacity={emboss ? 0.55 : 0.7} />
          <feComposite in2={emboss ? 'br' : 'tl'} operator="in" result="lo" />
          {emboss && (
            <>
              <feComposite in="dn" in2="SourceAlpha" operator="out" result="castA" />
              <feFlood floodColor="#000000" floodOpacity="0.22" />
              <feComposite in2="castA" operator="in" result="cast" />
            </>
          )}
          <feMerge>
            {emboss && <feMergeNode in="cast" />}
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="lo" />
            <feMergeNode in="hi" />
          </feMerge>
        </filter>
        {!emboss && (
          <>
            {mask}
            <linearGradient id={`${gid}-floor`} gradientUnits="userSpaceOnUse" x1={e.x} y1={e.y} x2={e.x + w} y2={e.y + h}>
              <stop offset="0.15" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.1" />
              <stop offset="0.75" stopColor="#ffffff" stopOpacity="0.03" />
            </linearGradient>
          </>
        )}
      </defs>
      <g filter={`url(#${gid})`}>{children}</g>
      {!emboss && <rect {...area} fill={`url(#${gid}-floor)`} mask={`url(#${mid})`} pointerEvents="none" />}
    </>
  )
}

// เนื้อกระดาษของงานพิมพ์แบน (นามบัตร/สติกเกอร์) ใต้แผง — สีกระดาษจริง + ลายผิวจาง ๆ (พรีวิวเท่านั้น ไม่ไปไฟล์ส่งออก)
// ใช้ pattern ขนาดเล็กแทนฟิลเตอร์ noise เพราะ blueprint วาดใหม่ตอนลากชิ้น — pattern ถูก raster ครั้งเดียวราคาถูก
// จุด/เส้นใยในแผ่นกระเบื้องสุ่มแบบคงที่ (LCG) ให้ลายเดิมทุกครั้ง
// เส้นรอบแผง + รูเจาะ (หน้าต่าง/ช่องระบาย/รูเจาะจากรูปทรง) เป็น subpath — วาดด้วย evenodd ให้สีพื้น/กระดาษเว้นรูจริง
const panelD = (p: Dieline['panels'][number]): string =>
  [p.outline, ...(p.holes ?? [])]
    .filter((r) => r.length >= 3)
    .map((r) => `M${r.map((q) => `${q.x},${q.y}`).join('L')}Z`)
    .join('')

const HINT_OUT_MS = 320 // = ระยะแอนิเมชัน bp-hint-out ใน editor-v2.css

function StockUnderlay({ dieline, color, surface }: { dieline: Dieline; color: string; surface?: PaperSurface }) {
  let seed = 7
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
  const polys = dieline.panels.map(panelD)
  const box = panelsBBox(dieline)
  let pattern: React.ReactNode = null
  if (surface === 'felt') {
    // กระเบื้องใหญ่ + จุดละเอียดจาง ๆ จำนวนมาก — มองไม่ออกว่าซ้ำเป็นลาย
    const T = 12
    pattern = (
      <pattern id="bp-stock" width={T} height={T} patternUnits="userSpaceOnUse">
        {Array.from({ length: 520 }, (_, i) => (
          <circle key={i} cx={rnd() * T} cy={rnd() * T} r={0.05 + rnd() * 0.16} fill={rnd() > 0.5 ? '#000000' : '#ffffff'} opacity={0.025 + rnd() * 0.05} />
        ))}
      </pattern>
    )
  } else if (surface === 'linen') {
    const p = 0.6
    pattern = (
      <pattern id="bp-stock" width={p} height={p} patternUnits="userSpaceOnUse">
        <path d={`M 0 ${p / 2} H ${p} M ${p / 2} 0 V ${p}`} stroke="#000000" strokeOpacity={0.07} strokeWidth={0.12} />
        <path d={`M 0 0.1 H ${p} M 0.1 0 V ${p}`} stroke="#ffffff" strokeOpacity={0.35} strokeWidth={0.08} />
      </pattern>
    )
  } else if (surface === 'kraft') {
    const T = 8
    pattern = (
      <pattern id="bp-stock" width={T} height={T} patternUnits="userSpaceOnUse">
        {Array.from({ length: 45 }, (_, i) => {
          const x = rnd() * T
          const y = rnd() * T
          const l = 0.8 + rnd() * 2.4
          return <path key={i} d={`M ${x} ${y} l ${l} ${(rnd() - 0.5) * 0.3}`} stroke={rnd() > 0.4 ? '#5a3a1a' : '#e8cfa8'} strokeOpacity={0.12 + rnd() * 0.12} strokeWidth={0.06 + rnd() * 0.1} strokeLinecap="round" />
        })}
      </pattern>
    )
  } else if (surface === 'holo' || surface === 'pearl') {
    pattern = (
      <linearGradient id="bp-stock" gradientUnits="userSpaceOnUse" x1={box.x0} y1={box.y0} x2={box.x1} y2={box.y1}>
        {Array.from({ length: 25 }, (_, i) => (
          <stop key={i} offset={i / 24} stopColor={holoColor(i / 24)} />
        ))}
      </linearGradient>
    )
  }
  return (
    <g className="stock" pointerEvents="none">
      {pattern && <defs>{pattern}</defs>}
      {polys.map((pts, i) => (
        <path key={i} d={pts} fillRule="evenodd" fill={color} />
      ))}
      {pattern && polys.map((pts, i) => <path key={`p${i}`} d={pts} fillRule="evenodd" fill="url(#bp-stock)" opacity={surface === 'holo' ? 0.85 : surface === 'pearl' ? 0.16 : 1} />)}
    </g>
  )
}

type Corner = 'nw' | 'ne' | 'sw' | 'se'
// มือจับกลางขอบ — ปรับแกนเดียว (n/s = สูง, e/w = กว้าง) ขอบตรงข้ามตรึง
type Edge = 'n' | 's' | 'e' | 'w'
type ResizeHandle = Corner | Edge
// เครื่องหมายทิศของแต่ละมือจับเทียบจุดกึ่งกลาง (sx, sy) — 0 = กึ่งกลางแกนนั้น
const CORNER_SIGN: Record<ResizeHandle, [number, number]> = {
  nw: [-1, -1],
  ne: [1, -1],
  sw: [-1, 1],
  se: [1, 1],
  n: [0, -1],
  s: [0, 1],
  e: [1, 0],
  w: [-1, 0],
}
const OPPOSITE: Record<ResizeHandle, ResizeHandle> = { nw: 'se', ne: 'sw', sw: 'ne', se: 'nw', n: 's', s: 'n', e: 'w', w: 'e' }
const EDGE_AXIS: Record<Edge, 'x' | 'y'> = { n: 'y', s: 'y', e: 'x', w: 'x' }
const isEdge = (h: ResizeHandle): h is Edge => h.length === 1

type Grab =
  | { mode: 'move'; id: string; dx: number; dy: number }
  | { mode: 'rotate'; id: string }
  | { mode: 'lineEnd'; id: string; end: 0 | 1; fx: number; fy: number } // ลากจุดปลายเส้นตรง: f = ปลายอีกข้างที่ตรึง
  | {
      mode: 'resize'
      id: string
      cos: number
      sin: number
      asx: number // เครื่องหมายของ "มุมตรึง" (anchor) เทียบกึ่งกลาง
      asy: number
      anchor: { x: number; y: number } // ตำแหน่งจอของมุมตรึง (คงที่ตลอดการลาก)
      aspect: number // สัดส่วนตอนเริ่ม (w/h) สำหรับล็อกด้วย Shift
      axis: 'both' | 'x' | 'y' // มือจับกลางขอบปรับแกนเดียว อีกแกนคงขนาดเดิม
      w0: number
      h0: number
    }
  | { mode: 'anchor'; id: string; idx: number } // ลากจุด anchor ของ path
  | { mode: 'handle'; id: string; idx: number; which: 'o' | 'i'; alt: boolean } // ลากแขน bezier
  | { mode: 'crop'; id: string; sx: number; sy: number; cx0: number; cy0: number; cz0: number; ovx: number; ovy: number; rot: number } // เลื่อนรูปในกรอบครอป
  | { mode: 'gscale'; ax: number; ay: number; gx: number; gy: number } // ย่อขยายทั้งชุดที่เลือก: มุมตรึง a, มุมที่จับตอนเริ่ม g
  | { mode: 'grot'; cx: number; cy: number; a0: number } // หมุนทั้งชุดรอบจุดกลางกรอบรวม (a0 = มุมเมาส์ตอนเริ่ม)

// ป้ายเตือนรูปความละเอียดต่ำ (มุมซ้ายบนของรูป ในพิกัดแผ่นคลี่ มม.) — ไม่รับคลิก ไม่ไปถึงไฟล์ส่งออก
// fs = ขนาดตัวอักษรเป็น มม. ที่คำนวณจากซูมปัจจุบัน ให้ป้ายสูงคงที่บนจอ (ไม่เล็กจนอ่านไม่ออกตอนดูทั้งแผ่น)
function LowResBadge({ x, y, fs, text }: { x: number; y: number; fs: number; text: string }) {
  const pad = fs * 0.35
  const tw = text.length * fs * 0.56 + pad * 2
  return (
    <g className="lowres-badge" pointerEvents="none">
      <rect x={x + pad} y={y + pad} width={tw} height={fs + pad * 2} rx={fs * 0.35} fill="#c62828" opacity={0.92} />
      <text x={x + pad * 2} y={y + pad * 2 + fs * 0.82} fontSize={fs} fontWeight={700} fill="#fff" stroke="none">
        {text}
      </text>
    </g>
  )
}

// ขอบกันของการจัดพอดีจอ (px) จากตัวแปร CSS --bp-fit-t/r/b/l บน .dieline-svg (ค่า px ล้วน ไม่ใช้ calc — ตัวแปร CSS
// อ่านได้เป็นข้อความ) นับจากกรอบ .bp-canvas; svg ที่ถูกดึงออกนอกกรอบด้วย margin ลบ (V2 ขึ้นไปชน header) บวกส่วนนั้นให้ — ไม่ตั้ง = 0
function fitInsets(cs: CSSStyleDeclaration) {
  const v = (n: string) => Math.max(0, parseFloat(cs.getPropertyValue(n)) || 0)
  const out = (m: string) => Math.max(0, -(parseFloat(m) || 0))
  return {
    t: v('--bp-fit-t') + out(cs.marginTop),
    r: v('--bp-fit-r') + out(cs.marginRight),
    b: v('--bp-fit-b') + out(cs.marginBottom),
    l: v('--bp-fit-l') + out(cs.marginLeft),
  }
}

/** กด Shift ระหว่างหมุนชิ้นงาน = ล็อกองศาทีละเท่านี้ (ผู้ใช้ขอ 23 ธ.ค. 2026: 45 / 90 / 180) */
const ROTATE_SNAP = 45

/** แปลงจุดบนจอ (clientX/Y) → พิกัดแผ่นคลี่ มม. (ถอดซูม/เลื่อน/หมุนมุมมองแล้ว) */
export type SheetPointFn = (clientX: number, clientY: number) => { x: number; y: number } | null
/** มุมมองของ blueprint ที่ App ใช้วางชิ้นใหม่ — `visible` = ส่วนของแผ่นที่เห็นบนจอ ไม่รวมช่องใต้แถบเครื่องมือ (null = ยังไม่ได้วัดจอ) */
/** `editText` = เปิดช่องพิมพ์ของข้อความชิ้นนั้นทันที (ข้อความที่เพิ่งเพิ่ม) */
export type SheetView = { toSheet: SheetPointFn; visible: () => SheetRect | null; editText: (id: string) => void }

export const DielineSVG = memo(function DielineSVG({
  dieline,
  showDims,
  decos = [],
  guides,
  fillColor,
  fillGrad,
  fillImage,
  selectedIds = [],
  onSelect,
  onSelectOnly,
  onPress,
  onSelectMany,
  onGroupTransform,
  multiSelect = false,
  multiSelectOn,
  onMultiSelectToggle,
  guideKey,
  sheetViewRef,
  darkMarks = false,
  onMove,
  onRotate,
  onLineEnds,
  cutouts,
  onResize,
  resizeAspect,
  onRemove,
  onText,
  penMode,
  onAddPath,
  onExtendPath,
  onPenExit,
  onEditPath,
  onCrop,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  lengthUnit = 'mm',
  toolsExtra,
  lowResDpi,
  fillLowDpi,
  clearFilm = false,
  stock,
  watermark = null,
  studio = false,
  previewControls = false,
}: {
  studio?: boolean
  previewControls?: boolean
  dieline: Dieline
  showDims: boolean
  lengthUnit?: LengthUnit
  decos?: Deco[]
  guides?: Guides | null
  fillColor?: string | null
  fillImage?: FillImage | null
  // ไล่สีพื้นแพ็กเกจ คลุมกรอบทุกแผง (panelsBBox) แบบเดียวกับรูปพื้น — ไฟล์ส่งออกใช้ fillSVGLayer สูตรเดียวกัน
  fillGrad?: GradientDef | null
  selectedIds?: string[]
  onSelect?: (id: string | null, additive?: boolean) => void
  onPress?: (id: string, additive: boolean) => void // กดลงบนชิ้นทุกครั้ง แม้ชิ้นที่เลือกอยู่แล้ว (onSelect ไม่ยิง)
  onSelectOnly?: (id: string) => void // เลือกชิ้นเดียวโดยไม่ขยายเป็นทั้งกลุ่ม (ดับเบิลคลิกเข้าไปในกลุ่ม)
  onSelectMany?: (ids: string[], additive: boolean) => void // ลากเมาส์คลุมพื้นที่ว่าง = เลือกทุกชิ้นที่กรอบแตะ
  // ย่อขยาย/หมุนทั้งชุดที่เลือก (≥ 2 ชิ้น) — ค่าเทียบกับตอนเริ่มลากเสมอ; null = ปล่อยมือ
  onGroupTransform?: (op: SelectionTransform | null) => void
  sheetViewRef?: Ref<SheetView> // ให้ App แปลงจุดบนจอ → พิกัดแผ่นคลี่ (วางไฟล์รูปที่ลากมา) และรู้ส่วนที่เห็นบนจอ (วางชิ้นที่เพิ่งเพิ่ม)
  guideKey?: string // จำเส้นไกด์ที่ลากเองในเบราว์เซอร์ต่อชิ้นงาน (id งาน) — ไม่ใส่ = ไม่จำ
  // โหมดมืด (V2): พื้น canvas เข้ม → เส้น/ตัวเลขของแบบ (ไม่ใช่ลาย) กลับความสว่างเป็นตรงข้าม คงเฉดสีเดิม
  darkMarks?: boolean
  multiSelect?: boolean // โหมดเลือกหลายรายการขั้นเลือก: แตะ/คลิกชิ้น = เพิ่ม/เอาออก, ที่ว่างไม่ยกเลิกการเลือก, ขยับ/ย่อ/หมุนไม่ได้ (ไม่มีมือจับ)
  // ปุ่มสลับโหมดเลือกหลายรายการในแท่งเครื่องมือมุมมอง V2 — ทุกอุปกรณ์ (คอม/มือถือ/iPad; ผู้ใช้ขอ 4 ธ.ค. 2026)
  onMultiSelectToggle?: () => void
  multiSelectOn?: boolean // อยู่ในโหมดเลือกหลายรายการ (ขั้นเลือกหรือขั้นจัดการ) — สถานะกดของปุ่ม (ไม่ส่ง = ตาม multiSelect)
  onMove?: (id: string, x: number, y: number) => void
  onRotate?: (id: string, deg: number) => void
  // เส้นตรง (shape line): ลากจุดปลาย → ตั้ง x/y/ความยาว/มุมพร้อมกัน (จุดปลายอีกข้างตรึง)
  onLineEnds?: (id: string, x: number, y: number, w: number, rot: number) => void
  /** ผลตรวจรูปทรงที่ตั้งเป็นรูเจาะ (App: applyCutouts) — 'ok' = เจาะแล้ว (แผ่นคลี่มีเส้นตัด+Panel.holes), อื่น = เส้นประแดงเตือน */
  cutouts?: ReadonlyMap<string, CutoutStatus>
  // anchor = มุมที่ตรึงไว้ (เครื่องหมายจากกึ่งกลาง) ให้ผู้รับวางชิ้นใหม่ได้เมื่อขนาดจริงไม่เท่ากรอบที่ขอ
  onResize?: (id: string, x: number, y: number, w: number, h: number, anchor: ResizeAnchor) => void
  resizeAspect?: number | null // ล็อกสัดส่วนตอนย่อ-ขยาย (รูป/ข้อความ); null = อิสระ
  onRemove?: (id: string) => void
  onText?: (id: string, text: string) => void
  penMode?: boolean // โหมดปากกา (Pen) — คลิกวางจุด/ลากสร้างโค้ง
  onAddPath?: (raw: RawAnchor[], closed: boolean) => void
  // ปากกาวาดต่อจากปลายเส้นเปิดเดิม → แทนเรขาคณิตของชิ้นเดิม (คงสี/สไตล์) ด้วยจุดชุดใหม่ (พิกัดแผ่น ไม่หมุน/ไม่พลิก)
  onExtendPath?: (id: string, raw: RawAnchor[], closed: boolean) => void
  onPenExit?: () => void // วาดเสร็จ/ยกเลิก → ออกจากโหมดปากกา
  onEditPath?: (id: string, anchors: PathAnchor[]) => void // แก้จุดทีละจุด
  onCrop?: (id: string, cropX: number, cropY: number, cropZoom: number) => void // เลื่อน/ซูมรูปในกรอบครอป
  onUndo?: () => void
  onRedo?: () => void
  canUndo?: boolean
  canRedo?: boolean
  toolsExtra?: React.ReactNode // ปุ่มเพิ่มจากภายนอก ต่อท้ายแถบเครื่องมือซ้ายบน (เลื่อนลงตามแถบเมื่อเลือกชิ้น)
  lowResDpi?: Map<string, number> // id รูปที่ความละเอียดต่ำ → dpi (ป้ายเตือนบนรูป; ไม่ติดไปไฟล์ส่งออก)
  fillLowDpi?: number | null // รูปพื้นความละเอียดต่ำ → dpi
  clearFilm?: boolean // วัสดุฟิล์มใส: ลายตารางหมากรุกใต้แผง = ส่วนที่ไม่มีลายจะใส (พรีวิวเท่านั้น)
  stock?: { color: string; surface?: PaperSurface } // กระดาษนามบัตร/สติกเกอร์: สีและผิวกระดาษใต้แผง (พรีวิวเท่านั้น)
  // ลายน้ำพรีวิว (Freemium): ข้อความซ้ำเฉียงทับหลังสุดใน rotor — ไม่ใช่ Deco จึงไม่เข้า snap/เลือก/ลาก
  // และไม่ไปถึงไฟล์ส่งออก (ไฟล์ใช้ dielineSVGString คนละทาง)
  watermark?: string | null
}) {
  const [showRuler, setShowRuler] = useState(false)
  const t = useT()
  const svgRef = useRef<SVGSVGElement>(null)
  // ขนาด SVG บนจอ (px) — ใช้แปลงพิกเซลเป็น มม. ของ viewBox ปัจจุบันให้มือจับคงขนาดทุกระดับซูม
  // it/ir/ib/il = ขอบกันที่ "พอดีจอ" (px) จากตัวแปร CSS --bp-fit-* — V2 ให้ภาพเต็มพื้นที่ใต้แถบเครื่องมือที่ลอยทับ
  // (ผู้ใช้ขอ 7 ธ.ค. 2026) แต่ซูมพอดีจอยังวางแผ่นในช่องที่ไม่โดนแถบบัง
  const [svgPx, setSvgPx] = useState({ w: 0, h: 0, it: 0, ir: 0, ib: 0, il: 0 })
  useLayoutEffect(() => {
    const el = svgRef.current
    if (!el) return
    // วัดเฉพาะกล่องเนื้อหา — viewBox วางในพื้นที่ใน padding/border;
    // วัดรวม padding ได้ px/มม. สูงเกิน → ตัวอักษร/มือจับ "14px" ออกมาเล็กกว่าจริง (~12px)
    const measure = () => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const px = (v: string) => parseFloat(v) || 0
      const w = r.width - px(cs.paddingLeft) - px(cs.paddingRight) - px(cs.borderLeftWidth) - px(cs.borderRightWidth)
      const h = r.height - px(cs.paddingTop) - px(cs.paddingBottom) - px(cs.borderTopWidth) - px(cs.borderBottomWidth)
      const ins = fitInsets(cs)
      setSvgPx((cur) => (cur.w === w && cur.h === h && cur.it === ins.t && cur.ir === ins.r && cur.ib === ins.b && cur.il === ins.l
        ? cur : { w, h, it: ins.t, ir: ins.r, ib: ins.b, il: ins.l }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const grab = useRef<Grab | null>(null)
  const snapT = useRef<SnapTargets | null>(null)
  const [active, setActive] = useState(false)
  // ป้ายองศาข้างเมาส์ระหว่างลากหมุน (px เทียบ .bp-canvas) — แสดงเฉพาะตอน active
  const [rotTip, setRotTip] = useState<{ left: number; top: number; text: string } | null>(null)
  const showRotTip = (e: React.PointerEvent, deg: number, signed = false) => {
    const host = svgRef.current?.parentElement?.getBoundingClientRect()
    if (host) setRotTip({ ...rotateTipPos(e.clientX - host.left, e.clientY - host.top, host.width, host.height, e.pointerType === 'touch'), text: rotateTipText(deg, signed) })
  }
  // แก้ข้อความในที่ (คลิกข้อความที่เลือกอยู่อีกที / ดับเบิลคลิก → พิมพ์แก้บน blueprint ได้เลย)
  const [editing, setEditing] = useState<string | null>(null)
  // การ์ดคำแนะนำโหมดเลือกหลายรายการ: ออกจากโหมดแล้วค้างไว้ช่วงแอนิเมชันหาย (เลื่อนลง + จางแบบ dissolve) ก่อนถอดออก
  const [hintLeaving, setHintLeaving] = useState(false)
  const [hintOn, setHintOn] = useState(multiSelect)
  useEffect(() => {
    if (multiSelect) { setHintOn(true); setHintLeaving(false); return }
    if (!hintOn) return
    setHintLeaving(true)
    const id = window.setTimeout(() => { setHintOn(false); setHintLeaving(false) }, HINT_OUT_MS)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiSelect])
  const editCandidate = useRef<string | null>(null) // ข้อความที่ "เลือกอยู่แล้ว" ตอนกด — ถ้าไม่ลากคือจะแก้
  const dragMoved = useRef(false)
  // คลิกซ้ำที่ชิ้นโปร่ง = เลือกชิ้นด้านล่าง: ชิ้นที่จะเลือกเมื่อปล่อยโดยไม่ลาก / ชิ้นที่ได้มาจากการคลิกซ้ำ (ลากต่อได้แม้มีชิ้นโปร่งทับ)
  const layerNext = useRef<string | null>(null)
  const layerPicked = useRef<string | null>(null)
  // กดมือจับแล้วปล่อยโดยไม่ลาก = คลิกชิ้นที่อยู่ใต้มือจับ (U16 — ชิ้นเล็ก/ชิ้นชิดกันโดนมือจับบัง)
  const handlePress = useRef<{ x: number; y: number } | null>(null)
  // ลากย้ายชิ้น: ขยับ <g> ของชิ้นตรง ๆ ใน DOM ทุกเฟรม แล้วส่งตำแหน่งสุดท้ายให้ App ครั้งเดียวตอนปล่อย
  // (เดิมเรียก onMove ทุก pointermove → App ทั้งก้อน + แผงข้าง + 3D re-render ทุกเฟรม ชิ้นงานตามเมาส์ไม่ทัน)
  const dragPreview = useRef<{ id: string; x: number; y: number; els: { el: SVGGElement; orig: string }[] } | null>(null)
  // เส้นไกด์ที่กำลังดูดติด (ค่า x ของเส้นตั้ง / y ของเส้นนอน) — null = ไม่มี
  const [snap, setSnap] = useState<{ vx: number | null; vy: number | null }>({ vx: null, vy: null })
  // ซูม/แพน blueprint ผ่าน viewBox — zoom=1 คือพอดีจอ, center=null คือกึ่งกลาง
  const [zoom, setZoom] = useState(1)
  const [center, setCenter] = useState<{ x: number; y: number } | null>(null)
  const [showGrid, setShowGrid] = useState(false)
  const [rot, setRot] = useState(0) // หมุนมุมมอง blueprint (0/90/180/270) — เฉพาะการแสดงผล
  const [showFaces, setShowFaces] = useState(false) // ป้ายกำกับด้าน (หน้า/ข้าง/หลัง) จาง ๆ
  // ป้ายที่มากับแผ่นคลี่เอง (captions เช่น รอยต่อ/กลางหน้า/สันพับ ของหลอด, หน้า/หลัง ของนามบัตร) โชว์เป็นค่าเริ่มต้น
  // แผ่นที่มี captions ปุ่ม 🏷 จะเปิด-ปิดชุดนี้แทนป้ายกลางแผง (ไม่ให้ หน้า/หลัง ซ้ำสองชุด)
  const [showCaptions, setShowCaptions] = useState(true)
  const hasCaptions = !!dieline.captions?.length
  const labelsOn = hasCaptions ? showCaptions : showFaces
  // ป้ายด้าน: generator กำหนดช่วงเอง (faces) หรือเดาจาก id แผง (กึ่งกลางกรอบแผง) — ขนาดตามความกว้างช่วง
  const faceMarks = useMemo(() => {
    // ช่วงแคบ (ลิ้นกาว/จีบ/ครีบ) ตัวอักษรนอนล้นช่วง → ตั้งป้ายตามแนวยาวของแถบแทน
    const fsFor = (w: number) =>
      w < NARROW_FACE_MM ? { fs: Math.max(3, Math.min(6, w * 0.55)), vertical: true } : { fs: Math.max(4, Math.min(11, w * 0.16)), vertical: false }
    if (dieline.faces) return dieline.faces.map((f) => ({ ...f, ...fsFor(f.w) }))
    const out: { x: number; y: number; fs: number; vertical: boolean; th: string; en: string }[] = []
    for (const p of dieline.panels) {
      const label = faceLabel(p.id)
      if (!label || !p.outline.length) continue
      const xs = p.outline.map((q) => q.x)
      const ys = p.outline.map((q) => q.y)
      const x0 = Math.min(...xs)
      const x1 = Math.max(...xs)
      const y0 = Math.min(...ys)
      const y1 = Math.max(...ys)
      const f = fsFor(x1 - x0)
      // แผงเตี้ย (แผงแขวน/ลิ้น) — ไม่ให้ตัวอักษรสูงเกินแผง
      if (!f.vertical) f.fs = Math.max(3, Math.min(f.fs, (y1 - y0) * 0.3))
      out.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, ...f, ...label })
    }
    return out
  }, [dieline])
  // ซ่อนป้ายของแผ่นที่มี captions = ดูลายโล่ง ๆ: ซ่อนเส้นประ (รอยพับ/เขตห้ามพิมพ์ + เส้นอ้างอิงประ) และเส้นบอกขนาดไปด้วย
  // (เฉพาะพรีวิว; แผ่นกล่องที่ไม่มี captions ไม่กระทบ — ปุ่มนั้นคุมป้ายกลางแผงอย่างเดียว)
  const sheetMarks = !hasCaptions || showCaptions
  const dimsShown = showDims && sheetMarks
  const [cropId, setCropId] = useState<string | null>(null) // รูปที่กำลังอยู่โหมดครอป (ลากเลื่อนในกรอบ)
  // โหมดแก้จุดของเส้นวาด/รูปร่างแบบเส้น (แบบ Figma): เลือกชิ้น = มือจับย่อขยาย/หมุนอย่างเดียว, ดับเบิลคลิก = เข้าโหมดแก้จุด
  // (มือจับจุด+แขนแทนมือจับย่อขยาย — เดิมโชว์พร้อมกันจนจุดที่มุมทับมือจับย่อขยาย ผู้ใช้แจ้ง 9 ธ.ค. 2026); Esc/Enter/คลิกที่อื่น = ออก
  const [pointEdit, setPointEdit] = useState<string | null>(null)
  const lastDown = useRef<{ id: string; t: number; x: number; y: number } | null>(null)
  const cropZoomRef = useRef(1) // ซูมครอปปัจจุบัน (กัน stale ตอนสกอลล์/พินช์รัว ๆ ก่อน re-render)
  // เส้นไกด์ที่ผู้ใช้ลากวางเอง — axis 'x' = เส้นตั้ง (คงค่า x), 'y' = เส้นนอน (คงค่า y) ในพิกัดแผ่น
  // จำในเบราว์เซอร์ต่อชิ้นงาน (`guideKey`) — รีเฟรชแล้วไม่หาย (ผู้ใช้ขอ 2 ธ.ค. 2026); ไม่ใช่ข้อมูลงาน จึงไม่ไปไฟล์/cloud
  const guideStoreKey = guideKey ? `packit-guides:${guideKey}` : null
  const [guideLines, setGuideLines] = useState<GuideLine[]>(() => loadGuides(guideStoreKey).lines)
  // สวิตช์ซ่อน/แสดงเส้นไกด์ที่ลากเอง (แถบเครื่องมือมุมมอง V2) — ซ่อนแล้วไม่ดูดเข้าเส้นด้วย
  const [guidesVisible, setGuidesVisible] = useState(() => loadGuides(guideStoreKey).visible)
  // แท่งเครื่องมือมุมมอง V2 เปิด/ปิด
  const [viewToolsOpen, setViewToolsOpen] = useState(false)
  const viewToolsId = `v2-view-tools-${useId().replace(/:/g, '')}`
  const shownGuides = guidesVisible ? guideLines : []
  const guideDrag = useRef<{ id: string; axis: 'x' | 'y'; moved: boolean } | null>(null)
  // ถังขยะระหว่างลากเส้นไกด์ (px เทียบ .bp-canvas) อยู่นอก dieline ฝั่งที่เส้นอยู่ใกล้; hot = เส้นพ้นแผ่นแล้ว ปล่อย = ลบ
  const [guideBin, setGuideBin] = useState<{ x: number; y: number; hot: boolean } | null>(null)
  const sheetBoxRef = useRef<SVGRectElement>(null) // กรอบแผ่นในชั้นที่หมุนตามมุมมอง → กรอบบนจอจริงหลังหมุน
  // บันทึกก่อนโหลด (ลำดับ effect): สลับงานแล้ว effect บันทึกรอบแรกยังเห็นเส้นของงานเก่า → ข้ามเพราะยังไม่ได้โหลดของงานใหม่
  const guidesLoadedFor = useRef(guideStoreKey)
  useEffect(() => {
    if (!guideStoreKey || guidesLoadedFor.current !== guideStoreKey || guideDrag.current) return
    saveGuides(guideStoreKey, guideLines, guidesVisible)
  }, [guideLines, guidesVisible, guideStoreKey])
  useEffect(() => {
    if (guidesLoadedFor.current === guideStoreKey) return
    const g = loadGuides(guideStoreKey)
    guidesLoadedFor.current = guideStoreKey
    setGuideLines(g.lines)
    setGuidesVisible(g.visible)
  }, [guideStoreKey])
  // เส้นไกด์แนวตั้งบนจอไหม (เก็บเป็นแกนของแผ่น — หมุนมุมมอง 90/270 แล้วแกน x แสดงเป็นเส้นนอน)
  const guideVerticalOnScreen = (axis: 'x' | 'y') => (axis === 'x') !== (rot % 180 !== 0)
  // เขตลบ: เส้นพ้นขอบแผ่น (พิกัดแผ่น — ใช้ได้ทุกมุมหมุน)
  const guideIsOut = (g: { axis: 'x' | 'y'; pos: number }) => {
    const lim = g.axis === 'x' ? dieline.width : dieline.height
    return g.pos < -2 || g.pos > lim + 2
  }
  // ถังขยะระหว่างลาก: นอกกรอบแผ่น "บนจอ" (หลังหมุน) ฝั่งที่เส้นอยู่ใกล้ — เส้นตั้งบนจอ: ซ้าย/ขวาของแผ่น ตามแนวเมาส์,
  // เส้นนอนบนจอ: บน/ล่างของแผ่น; ชิดขอบ canvas แล้วถอยเข้าในจอ
  // ซูมจนขอบแผ่นด้านนั้นพ้นจอ → ถังขยะอยู่ที่ขอบพื้นที่ภาพแทน และ "ลากไปชนถังขยะ" ก็ลบได้ (ลากพ้นแผ่นไม่ได้แล้ว);
  // ลากออกนอกพื้นที่ภาพ (แผงข้าง/แถบเครื่องมือ) ก็ลบ — ตัดสินที่นี่ทุกครั้งที่ขยับ แล้ว endDrag ใช้ผลล่าสุด (`guideHot`)
  const guideHot = useRef(false)
  const placeGuideBin = (axis: 'x' | 'y', clientX: number, clientY: number, outOfSheet: boolean) => {
    const svg = svgRef.current
    const host = svg?.parentElement
    const sheet = sheetBoxRef.current
    if (!svg || !host || !sheet) return
    const hr = host.getBoundingClientRect()
    const sr = sheet.getBoundingClientRect()
    const vr = svg.getBoundingClientRect()
    // ถังอยู่ในกล่องเนื้อหาของ SVG ส่วนที่ไม่โดนแถบเครื่องมือลอยบัง (--bp-fit-*) — เทียบ .bp-canvas
    const cs = getComputedStyle(svg)
    const ins = fitInsets(cs)
    const box = {
      l: vr.left + (parseFloat(cs.paddingLeft) || 0) + ins.l - hr.left + 22,
      r: vr.right - (parseFloat(cs.paddingRight) || 0) - ins.r - hr.left - 22,
      t: vr.top + (parseFloat(cs.paddingTop) || 0) + ins.t - hr.top + 22,
      b: vr.bottom - (parseFloat(cs.paddingBottom) || 0) - ins.b - hr.top - 22,
    }
    const GAP = 60 // กึ่งกลางถังห่างขอบแผ่น (เดิม 30 ทับป้ายบอกขนาด — ผู้ใช้ขอให้ห่างอีก 2 ธ.ค. 2026)
    const cx = (v: number) => Math.min(box.r, Math.max(box.l, v))
    const cy = (v: number) => Math.min(box.b, Math.max(box.t, v))
    let bin: { x: number; y: number }
    if (guideVerticalOnScreen(axis)) {
      const right = clientX > (sr.left + sr.right) / 2
      const x = right ? sr.right + GAP : sr.left - GAP
      bin = { x: cx(x - hr.left), y: cy(Math.min(sr.bottom, Math.max(sr.top, clientY)) - hr.top) }
    } else {
      const below = clientY > (sr.top + sr.bottom) / 2
      const y = below ? sr.bottom + GAP : sr.top - GAP
      bin = { x: cx(Math.min(sr.right, Math.max(sr.left, clientX)) - hr.left), y: cy(y - hr.top) }
    }
    const onBin = Math.hypot(clientX - hr.left - bin.x, clientY - hr.top - bin.y) < 34
    const offCanvas = clientX < vr.left || clientX > vr.right || clientY < vr.top || clientY > vr.bottom
    const hot = outOfSheet || onBin || offCanvas
    guideHot.current = hot
    setGuideBin({ ...bin, hot })
  }
  const pan = useRef<{ sx: number; sy: number; cx: number; cy: number; moved: boolean; over: boolean } | null>(null)
  // ลากเมาส์คลุมพื้นที่ว่างเพื่อเลือกหลายชิ้น (พิกัดแผ่นคลี่) — ทัชยังเป็นการเลื่อนหน้าจอ
  const marq = useRef<{ x0: number; y0: number; x1: number; y1: number; cx: number; cy: number; additive: boolean; moved: boolean } | null>(null)
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  // กด space ค้าง = โหมดจับลากเลื่อน blueprint ได้ทุกระดับซูม (รวม 100% พอดีจอ) แบบ overscroll
  const [spacePan, setSpacePan] = useState(false)
  // พินช์สองนิ้ว (ทัช/iPad) → ซูมเข้า-ออกที่จุดกึ่งกลางสองนิ้ว (เดสก์ท็อปใช้ Ctrl+ล้อ)
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinch = useRef<{ dist: number } | null>(null)
  const editable = !!(onMove && onRotate && onSelect)
  const viewControls = editable || previewControls

  // แปลงพิกัดหน้าจอเป็นพิกัดแผ่นคลี่ (มม.) — viewBox เป็นหน่วย มม. อยู่แล้ว
  const toSheet = (clientX: number, clientY: number) => {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return null
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const p = pt.matrixTransform(ctm.inverse())
    if (!rot) return p
    // มุมมองถูกหมุนด้วย <g> ชั้นนอก → ถอดหมุนกลับรอบจุดกึ่งกลางแผ่น ให้ได้พิกัดแผ่นคลี่จริง
    const r = (-rot * Math.PI) / 180
    const cx = dieline.width / 2
    const cy = dieline.height / 2
    const dx = p.x - cx
    const dy = p.y - cy
    return { x: cx + Math.cos(r) * dx - Math.sin(r) * dy, y: cy + Math.sin(r) * dx + Math.cos(r) * dy }
  }

  // ขอบสติกเกอร์/เงาของรูปเดินตามพิกเซลจริง → ถอดรหัสรูปก่อน แล้ววาดใหม่เมื่อพร้อม
  const [, bumpImages] = useState(0)
  const silhouetteKey = decos.filter(needsSilhouette).map((d) => `${d.src.length}:${d.src.slice(-48)}`).join('|')
  useEffect(() => {
    if (!silhouetteKey) return
    let dead = false
    void loadImageStyles(decos).then(() => { if (!dead) bumpImages((n) => n + 1) })
    return () => { dead = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [silhouetteKey])

  useImperativeHandle(sheetViewRef, () => ({ toSheet, visible: () => (svgPx.w > 0 && svgPx.h > 0 ? visRect : null), editText: setEditing }))

  const capture = (e: React.PointerEvent) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* pointer อาจถูกปล่อยไปก่อน — ลากยังทำงานจาก pointermove */
    }
  }

  // ออกจากโหมดแก้จุดเมื่อชิ้นไม่ได้ถูกเลือกเดี่ยวแล้ว + Esc/Enter
  useEffect(() => {
    if (pointEdit && !(selectedIds.length === 1 && selectedIds[0] === pointEdit)) setPointEdit(null)
  }, [pointEdit, selectedIds])
  // จุดที่เลือกในโหมดแก้จุด (คลิกจุด) — Delete/Backspace ลบจุดนี้ (ผู้ใช้ขอ 18 ธ.ค. 2026)
  const [selAnchor, setSelAnchor] = useState<number | null>(null)
  useEffect(() => setSelAnchor(null), [pointEdit])
  useEffect(() => {
    if (!pointEdit) return
    const onKey = (ev: KeyboardEvent) => {
      const tg = ev.target as HTMLElement | null
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return
      if (ev.key === 'Escape' || ev.key === 'Enter') { ev.stopPropagation(); setPointEdit(null) }
      else if (ev.key === 'Delete' || ev.key === 'Backspace') {
        // ในโหมดแก้จุด คีย์ลบไม่ลบทั้งชิ้น — ลบเฉพาะจุดที่เลือก (เหลือขั้นต่ำ 2 จุดเส้นเปิด / 3 จุดรูปปิด)
        ev.preventDefault()
        ev.stopPropagation()
        const d = decos.find((x) => x.id === pointEdit)
        if (selAnchor == null || !d || d.type !== 'path' || d.locked) return
        if (d.anchors.length > (d.closed ? 3 : 2)) {
          onEditPath?.(d.id, d.anchors.filter((_, i) => i !== selAnchor))
          setSelAnchor(null)
        }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointEdit, selAnchor, decos])

  // Esc/Enter = ออกจากโหมดครอป
  useEffect(() => {
    if (!cropId) return
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' || ev.key === 'Enter') setCropId(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [cropId])

  // ชิ้นใต้จุดบนจอ บน → ล่าง (ไม่นับมือจับที่บังอยู่)
  const decosAt = (x: number, y: number): Deco[] => {
    const ids = new Set<string>()
    for (const el of document.elementsFromPoint(x, y)) {
      const g = el.closest<SVGGElement>('g.deco')
      if (g?.dataset.id && svgRef.current?.contains(g)) ids.add(g.dataset.id)
    }
    return [...ids].flatMap((id) => decos.find((d) => d.id === id) ?? [])
  }
  const holdHandle = (e: React.PointerEvent) => { handlePress.current = { x: e.clientX, y: e.clientY } }

  const startMove = (e: React.PointerEvent, hit: Deco) => {
    let d = hit
    if (penMode) return penDown(e) // โหมดปากกา: คลิกทับชิ้นอื่น = วางจุดแทนการเลือก
    if (!editable) return
    // กัน pointerdown ลอยไปโดน handler พื้นหลังของ svg (ยกเลิกการเลือก) — ต้องทำก่อน return กรณีล็อก
    e.stopPropagation()
    // เลือกชิ้นใต้กรอบโปร่งไว้แล้ว (คลิกซ้ำ) → กดครั้งต่อไปยังเป็นของชิ้นนั้น ไม่ใช่กรอบที่ทับอยู่
    const plain = !e.shiftKey && !e.ctrlKey && !e.metaKey && !multiSelect
    const layers = plain && isSeeThrough(hit) ? clickLayers(decosAt(e.clientX, e.clientY)) : []
    const picked = selectedIds.includes(layerPicked.current ?? '') ? layers.find((x) => x.id === layerPicked.current) : undefined
    if (picked) d = picked
    else layerPicked.current = null
    // กลุ่ม/ข้อความไม่วนต่อ: คลิกซ้ำที่ข้อความ = พิมพ์แก้, ดับเบิลคลิกในกลุ่ม = เลือกชิ้นเดียว
    layerNext.current =
      selectedIds.length === 1 && selectedIds[0] === d.id && !d.groupId && d.type !== 'text' ? nextLayer(layers, d.id)?.id ?? null : null
    // ดับเบิลคลิกเส้นวาด (กดซ้ำชิ้นเดิมภายใน 400 มส. ไม่ขยับ): ครั้งแรก = เข้าโหมดแก้จุด, ในโหมดแล้ว = เพิ่มจุดบนเส้น
    const now = performance.now()
    const prev = lastDown.current
    lastDown.current = { id: hit.id, t: now, x: e.clientX, y: e.clientY }
    const twice = !!prev && prev.id === hit.id && now - prev.t < 400 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 6
    // ดับเบิลคลิกชิ้นในกลุ่มที่เลือกอยู่ = เข้าไปเลือกชิ้นนั้นชิ้นเดียว (ตาราง: แก้ข้อความในช่อง) — ข้อความเข้าโหมดพิมพ์เลย
    if (twice && d.groupId && !multiSelect && selectedIds.length > 1 && selectedIds.includes(d.id) && onSelectOnly) {
      lastDown.current = null
      e.preventDefault()
      layerNext.current = null
      onSelectOnly(d.id)
      if (d.type === 'text' && !d.locked) setEditing(d.id)
      return
    }
    if (hit.type === 'path' && twice && !hit.locked && !multiSelect && pathPointEditable(hit)) {
      d = hit
      layerNext.current = null
      layerPicked.current = null
      lastDown.current = null
      e.preventDefault()
      if (pointEdit !== d.id) {
        onSelect?.(d.id, false)
        setPointEdit(d.id)
      } else {
        const sp = toSheet(e.clientX, e.clientY)
        if (sp) addPointOnPath(d, sp.x, sp.y)
      }
      return
    }
    // โหมดครอป: กดค้างแล้วลากรูปนี้ = เลื่อนรูปในกรอบ (ไม่ใช่ย้ายกรอบ)
    if (cropId === d.id && d.type === 'image' && onCrop && !d.locked) {
      const p = toSheet(e.clientX, e.clientY)
      if (!p) return
      const r = imageCoverRect(d)
      grab.current = { mode: 'crop', id: d.id, sx: p.x, sy: p.y, cx0: d.cropX ?? 0, cy0: d.cropY ?? 0, cz0: d.cropZoom ?? 1, ovx: r.ovw, ovy: r.ovh, rot: d.rot }
      setActive(true)
      capture(e)
      return
    }
    if (cropId && cropId !== d.id) setCropId(null) // คลิกชิ้นอื่น = ออกจากโหมดครอป
    // ถ้ากดข้อความที่ "เลือกอยู่ชิ้นเดียว" อยู่แล้ว และไม่ลาก → เข้าโหมดพิมพ์แก้ (จำไว้ ตัดสินตอนปล่อย)
    dragMoved.current = false
    editCandidate.current =
      !multiSelect && d.type === 'text' && selectedIds.length === 1 && selectedIds[0] === d.id ? d.id : null
    if (editing && editing !== d.id) setEditing(null)
    const additive = e.shiftKey || e.ctrlKey || e.metaKey || multiSelect
    onPress?.(d.id, additive)
    if (additive) {
      onSelect?.(d.id, true) // Shift/Ctrl คลิก = สลับเข้า/ออกชุดเลือก (ไม่เริ่มลาก)
      e.preventDefault()
      return
    }
    // คลิกชิ้นที่ยังไม่ได้เลือก = เลือกชิ้นนั้น; ถ้าเลือกอยู่แล้ว (อาจเป็นชุดหลายชิ้น) คงชุดไว้เพื่อลากทั้งชุด
    if (!selectedIds.includes(d.id)) onSelect?.(d.id, false)
    if (d.locked) {
      e.preventDefault()
      return // ล็อกไว้ — เลือกได้แต่ลากไม่ได้ (กันเผลอ)
    }
    const p = toSheet(e.clientX, e.clientY)
    if (!p) return
    grab.current = { mode: 'move', id: d.id, dx: p.x - d.x, dy: p.y - d.y }
    // เส้นเป้าหมายคงที่ตลอดการลาก (แผงนิ่ง, ชิ้นอื่นนิ่ง) — คิดครั้งเดียวตอนเริ่ม + รวมเส้นไกด์ที่ผู้ใช้วาง
    const t = snapTargets(dieline.panels, decos, d.id, dieline.width, dieline.height)
    for (const gu of shownGuides) (gu.axis === 'x' ? t.xs : t.ys).push(gu.pos)
    snapT.current = t
    setActive(true)
    capture(e)
    e.preventDefault()
  }

  const startRotate = (e: React.PointerEvent, d: Deco) => {
    if (!editable) return
    holdHandle(e)
    grab.current = { mode: 'rotate', id: d.id }
    setActive(true)
    capture(e)
    e.stopPropagation()
    e.preventDefault()
  }

  // เส้นตรงมีมือจับแค่จุดปลายสองจุด (ผู้ใช้ขอ 8 ธ.ค. 2026) — end 0 = ปลายซ้าย (x), 1 = ปลายขวา (x + w) ในแกนของเส้น
  const startLineEnd = (e: React.PointerEvent, d: Deco, end: 0 | 1) => {
    if (!editable || d.locked) return
    const c = elCenter(d)
    const rad = (d.rot * Math.PI) / 180
    const k = (end === 0 ? 1 : -1) * (d.w / 2) // ปลายที่ตรึง = ฝั่งตรงข้าม
    grab.current = { mode: 'lineEnd', id: d.id, end, fx: c.x + Math.cos(rad) * k, fy: c.y + Math.sin(rad) * k }
    setActive(true)
    capture(e)
    e.stopPropagation()
    e.preventDefault()
  }

  // กรอบรวมของชุดที่เลือก (รวมการหมุน) — มือจับย่อขยาย/หมุนทั้งชุด; ซ่อนเมื่อมีชิ้นล็อกในชุด
  const groupBox =
    editable && onGroupTransform && !multiSelect && selectedIds.length > 1 && !cropId && !decos.some((d) => selectedIds.includes(d.id) && d.locked)
      ? rotatedSelectionBounds(decos.filter((d) => !d.hidden), selectedIds)
      : null
  // โหมดเลือกหลายรายการขั้นเลือก: กรอบรวมครอบทุกชิ้นที่เลือก (ดูอย่างเดียว ไม่มีมือจับ — ขั้นนี้ขยับ/ย่อ/หมุนไม่ได้; ผู้ใช้ขอ 8 ธ.ค. 2026)
  const pickBox =
    multiSelect && selectedIds.length > 1 && !cropId ? rotatedSelectionBounds(decos.filter((d) => !d.hidden), selectedIds) : null
  const startGroupScale = (e: React.PointerEvent, corner: 'nw' | 'ne' | 'sw' | 'se') => {
    if (!groupBox) return
    const b = groupBox
    const gx = corner === 'nw' || corner === 'sw' ? b.x0 : b.x1
    const gy = corner === 'nw' || corner === 'ne' ? b.y0 : b.y1
    holdHandle(e)
    grab.current = { mode: 'gscale', ax: b.x0 + b.x1 - gx, ay: b.y0 + b.y1 - gy, gx, gy }
    setActive(true)
    capture(e)
    e.stopPropagation()
    e.preventDefault()
  }
  const startGroupRotate = (e: React.PointerEvent) => {
    if (!groupBox) return
    const p = toSheet(e.clientX, e.clientY)
    if (!p) return
    const cx = (groupBox.x0 + groupBox.x1) / 2
    const cy = (groupBox.y0 + groupBox.y1) / 2
    holdHandle(e)
    grab.current = { mode: 'grot', cx, cy, a0: Math.atan2(p.y - cy, p.x - cx) }
    setActive(true)
    capture(e)
    e.stopPropagation()
    e.preventDefault()
  }

  // เริ่มย่อ-ขยายจากมุมกรอบ — มุมตรงข้ามเป็นจุดตรึง (คงตำแหน่งจอไว้ รองรับการหมุน)
  const startResize = (e: React.PointerEvent, d: Deco, corner: ResizeHandle) => {
    if (!editable || d.locked) return
    const f = frameRect(d)
    const w0 = f.w
    const h0 = f.h
    const cx = f.x + w0 / 2
    const cy = f.y + h0 / 2
    const rad = (d.rot * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    const [asx, asy] = CORNER_SIGN[OPPOSITE[corner]] // มุมตรึง = มุมตรงข้าม
    const lx = (asx * w0) / 2
    const ly = (asy * h0) / 2
    // ตำแหน่งจอของมุมตรึง = กึ่งกลาง + หมุน(offset)
    const anchor = { x: cx + (cos * lx - sin * ly), y: cy + (sin * lx + cos * ly) }
    const axis = isEdge(corner) ? EDGE_AXIS[corner] : 'both'
    holdHandle(e)
    grab.current = { mode: 'resize', id: d.id, cos, sin, asx, asy, anchor, aspect: h0 > 0 ? w0 / h0 : 1, axis, w0, h0 }
    setActive(true)
    capture(e)
    e.stopPropagation()
    e.preventDefault()
  }

  // --- Pen tool: วาดเส้น/รูปเวกเตอร์ ---
  const [pen, setPen] = useState<RawAnchor[] | null>(null)
  // close = คลิกตรงนี้จะปิดรูป, join = คลิกตรงนี้จะวาดต่อจากปลายเส้นเดิม — บอกให้เห็นก่อนคลิก (U2/U10 รายงานกระปุกโลหะ 25 ธ.ค. 2026)
  const [penHover, setPenHover] = useState<{ x: number; y: number; close?: boolean; join?: { id: string; first: boolean } } | null>(null)
  // dx/dy = ระยะที่จุดถูกดูดออกจากเมาส์ตอนกด: แขนโค้งวัดจากระยะที่ลากจริง ไม่เอียงตามระยะดูด (T5 รายงานถุงมัทฉะ)
  const penDrag = useRef<{ idx: number; ax: number; ay: number; dx: number; dy: number; moved: boolean } | null>(null)
  const penClosing = useRef(false) // กำลังปิดวง (ลากได้เพื่อทำโค้งที่จุดปิด)
  const penLastDown = useRef<{ t: number; x: number; y: number } | null>(null) // ตรวจดับเบิลคลิกเอง (pointer capture กิน dblclick)
  const penExtend = useRef<string | null>(null) // id เส้นเปิดที่กำลังวาดต่อจากปลาย (null = เส้นใหม่)
  // ย้อน/ทำซ้ำระหว่างวาด (T1 รายงานกระปุกโลหะ 25 ธ.ค. 2026): Ctrl+Z ถอยทีละก้าวของเส้นที่วาดอยู่ ไม่ไปย้อนงานส่วนอื่น
  type PenStep = { pts: RawAnchor[] | null; ext: string | null }
  const penPast = useRef<PenStep[]>([])
  const penFuture = useRef<PenStep[]>([])
  const penMark = () => {
    penPast.current.push({ pts: pen, ext: penExtend.current })
    penFuture.current = []
  }
  const penForget = () => {
    penPast.current = []
    penFuture.current = []
  }
  // true = ปากกาจัดการแล้ว; false = ไม่มีเส้นที่วาดค้าง ให้เป็นการย้อนงานตามปกติ
  const penStep = (dir: 'undo' | 'redo'): boolean => {
    if (!penMode) return false
    if (penDrag.current) return true
    const from = dir === 'undo' ? penPast : penFuture
    const to = dir === 'undo' ? penFuture : penPast
    const st = from.current.pop()
    if (!st) {
      if (pen) return true
      penForget() // งานกำลังถูกย้อน — ก้าวของเส้นเก่าใช้ต่อไม่ได้แล้ว
      return false
    }
    to.current.push({ pts: pen, ext: penExtend.current })
    penExtend.current = st.ext
    penLastDown.current = null
    setPen(st.pts)
    return true
  }
  // จุดของ path เป็นพิกัดแผ่น (พลิกก่อนแล้วหมุนรอบกึ่งกลาง — ลำดับเดียวกับ transform ตอนวาด)
  const pathToRaw = (d: PathEl): RawAnchor[] => {
    const cx = d.x + d.w / 2
    const cy = d.y + d.h / 2
    const r = (d.rot * Math.PI) / 180
    const co = Math.cos(r)
    const si = Math.sin(r)
    const at = (nx: number, ny: number) => {
      let x = d.x + nx * d.w
      let y = d.y + ny * d.h
      if (d.flipX) x = 2 * cx - x
      if (d.flipY) y = 2 * cy - y
      const dx = x - cx
      const dy = y - cy
      return { x: cx + co * dx - si * dy, y: cy + si * dx + co * dy }
    }
    return d.anchors.map((a) => {
      const pt = at(a.nx, a.ny)
      const o = a.ox != null && a.oy != null ? at(a.ox, a.oy) : null
      const i = a.ix != null && a.iy != null ? at(a.ix, a.iy) : null
      return { x: pt.x, y: pt.y, ...(o ? { ox: o.x, oy: o.y } : {}), ...(i ? { ix: i.x, iy: i.y } : {}) }
    })
  }
  // เส้นเปิดที่วาดต่อได้ (ปากกาคลิกที่ปลาย) — ไม่ล็อก/ไม่ซ่อน/ไม่ใช่ผลรวมรูปร่างหลายวง
  const penEnds = useMemo(() => {
    if (!penMode || !onExtendPath) return []
    const out: { id: string; first: boolean; x: number; y: number }[] = []
    for (const d of decos) {
      if (d.type !== 'path' || d.closed || d.locked || d.hidden || d.subpaths?.length || d.anchors.length < 2) continue
      const raw = pathToRaw(d)
      out.push({ id: d.id, first: true, ...raw[0] }, { id: d.id, first: false, ...raw[raw.length - 1] })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [penMode, decos, onExtendPath])
  // ปลายเส้นเดิมที่คลิกตรงนี้แล้วจะวาดต่อ — กด Alt = เริ่มเส้นใหม่แม้อยู่ชิดปลายเดิม
  const penEndAt = (p: { x: number; y: number }, alt: boolean) => {
    let hit: (typeof penEnds)[number] | null = null
    let best = alt || pen?.length ? -1 : pxToMm(PEN_CLOSE_PX)
    for (const en of penEnds) {
      const dd = Math.hypot(p.x - en.x, p.y - en.y)
      if (dd <= best) { best = dd; hit = en }
    }
    return hit
  }
  // เป้าดูดของปากกา: กึ่งกลางแผ่น/ขอบ-กึ่งกลางแผง + เส้นไกด์ + ชิ้นที่อยู่ด้านเดียวกับเมาส์เท่านั้น — จุดที่วาดอยู่บวกตอนใช้
  // (U8 รายงานถุงมัทฉะ: วาดด้านหน้าแล้วจุดถูกดึงไปตรงกับชิ้นด้านหลัง)
  const penSnapT = useMemo(() => {
    if (!penMode) return null
    return sideSnapTargets(dieline, decos.filter((d) => !d.hidden), shownGuides)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [penMode, dieline, decos, shownGuides])
  // กากบาทลบจะทับชิ้นเล็กข้าง ๆ พอดี = ไม่แสดง (ที่อยู่ของกากบาทไม่เปลี่ยน; ลบด้วยถังขยะ/Delete แทน)
  const delHidden = (d: Deco, fx: number, fy: number, w: number, h: number) => {
    const p = delHandlePos(fx, fy, w, h, d.rot + rot, hpx(DEL_GAP_PX))
    const c = elCenter(d)
    const a = (d.rot * Math.PI) / 180
    const at = { x: c.x + (p.x - c.x) * Math.cos(a) - (p.y - c.y) * Math.sin(a), y: c.y + (p.x - c.x) * Math.sin(a) + (p.y - c.y) * Math.cos(a) }
    return delCoversItem(at, hpx(HANDLE_HIT_PX + 1), decos.flatMap((o) => (o.id === d.id || o.hidden || o.locked ? [] : rotatedSelectionBounds([o], [o.id]) ?? [])))
  }
  const setSnapLines = (vx: number | null, vy: number | null) => {
    if (vx !== snap.vx || vy !== snap.vy) setSnap({ vx, vy })
  }
  // ดูดจุดเข้าแนว (x/y แยกกัน) ในระยะ SNAP_PX บนจอ; Alt = ไม่ดูด
  const snapPt = (raw: { x: number; y: number }, t: SnapTargets | null, alt: boolean) => {
    if (alt || !t) return { x: raw.x, y: raw.y, vx: null, vy: null }
    const m = svgRef.current?.getScreenCTM()
    const scale = (m && Math.hypot(m.a, m.b)) || 1
    return applySnap(raw.x, raw.y, 0, 0, t, SNAP_PX / scale)
  }
  // ตำแหน่งจุดปากกา: Shift = ล็อก 45° จากจุดก่อนหน้า, ไม่งั้นดูดเข้าแนว (รวมแนวของจุดที่วาดไปแล้ว)
  const penPoint = (e: { shiftKey: boolean; altKey: boolean }, raw: { x: number; y: number }) => {
    const pts = pen ?? []
    if (e.shiftKey && pts.length) {
      setSnapLines(null, null)
      return snap45(pts[pts.length - 1], raw)
    }
    const near = penAlignPoints(pts, raw, pxToMm(1))
    const side = penSnapT?.(raw)
    const t = side ? { xs: [...side.xs, ...near.map((a) => a.x)], ys: [...side.ys, ...near.map((a) => a.y)] } : null
    let s = snapPt(raw, t, e.altKey)
    if (penSnapCollapses(pts, s, pxToMm(1))) s = { x: raw.x, y: raw.y, vx: null, vy: null }
    setSnapLines(s.vx, s.vy)
    return { x: s.x, y: s.y }
  }
  // Shift = ล็อกแนวทุก 45° (แนวนอน/ตั้ง/ทแยง) จากจุดอ้างอิง — ใช้ทั้งวางจุดใหม่ (เทียบจุดก่อนหน้า) และลากแขนโค้ง (เทียบจุดของแขน)
  // (ผู้ใช้ขอ 18 ธ.ค. 2026) มุมคิดบนพิกัดแผ่น ถูกต้องเมื่อหมุนมุมมองเป็นทวีคูณ 90°
  const snap45 = (from: { x: number; y: number }, p: { x: number; y: number }) => {
    const dx = p.x - from.x, dy = p.y - from.y
    const len = Math.hypot(dx, dy)
    if (len < 1e-9) return p
    const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
    // ฉายลงแนวที่ล็อก (ไม่ใช่คงความยาว) — ปลายตามเมาส์ในแนวนั้น แบบ Illustrator/Figma
    const proj = dx * Math.cos(a) + dy * Math.sin(a)
    return { x: from.x + Math.cos(a) * proj, y: from.y + Math.sin(a) * proj }
  }
  // hypot: หมุนมุมมอง 90° แล้ว a = 0
  const pxToMm = (px: number) => {
    const m = svgRef.current?.getScreenCTM()
    return px / ((m && Math.hypot(m.a, m.b)) || 1)
  }
  // ขนาดป้ายเตือนรูปความละเอียดต่ำ ≈ 11px บนจอ (hypot กันกรณีหมุนมุมมอง 90° ที่ a = 0)
  // อ่าน getScreenCTM (บังคับ layout) เฉพาะตอนมีป้ายให้วาด — ไม่ทำทุกครั้งที่ลากชิ้นงาน
  const badgeFs = (() => {
    if (!lowResDpi?.size && fillLowDpi == null) return 4
    const m = svgRef.current?.getScreenCTM()
    const pxPerMm = m ? Math.hypot(m.a, m.b) : 0
    return pxPerMm > 0 ? 11 / pxPerMm : 4
  })()

  const penCommit = (closed: boolean) => {
    const pts = pen
    setPen(null)
    setPenHover(null)
    penDrag.current = null
    penClosing.current = false
    penForget()
    const ext = penExtend.current
    penExtend.current = null
    setSnap({ vx: null, vy: null })
    if (pts && pts.length >= 2) {
      if (ext && onExtendPath) onExtendPath(ext, pts, closed)
      else onAddPath?.(pts, closed)
    }
    onPenExit?.()
  }

  const penDown = (e: React.PointerEvent) => {
    const raw = toSheet(e.clientX, e.clientY)
    if (!raw) return
    e.stopPropagation()
    e.preventDefault()
    capture(e)
    const pts = pen ?? []
    // ดับเบิลคลิก = จบเป็นเส้นเปิด — คลิกแรกวางจุดไปแล้ว จึงไม่วางจุดซ้ำ; จุดล่าสุดมีแขนโค้ง คลิกแรกหลังลาก = ตัดแขน
    // แม้คลิกเร็ว (T5 รายงานกระปุกโลหะ 25 ธ.ค. 2026) — คลิกซ้ำอีกครั้งจึงจบเส้น
    const touch = e.pointerType === 'touch'
    const hitKind = penHit(pts, raw, pxToMm(1), touch)
    const down = { t: performance.now(), x: e.clientX, y: e.clientY }
    const twice = isPenDoubleClick(penLastDown.current, down, touch)
    penLastDown.current = down
    if (twice && hitKind !== 'cut' && pts.length) {
      if (pts.length < 2) return
      penLastDown.current = null
      penCommit(false)
      return
    }
    // คลิกที่ปลายเส้นเปิดเดิม (ยังไม่ได้วาด) = วาดต่อจากปลายนั้น — ปลายแรกกลับทิศให้ปลายที่คลิกเป็นจุดล่าสุด
    if (!pts.length && penEnds.length) {
      const hit = penEndAt(raw, e.altKey)
      const src = hit && decos.find((d) => d.id === hit!.id)
      if (hit && src && src.type === 'path') {
        let rawPts = pathToRaw(src)
        if (hit.first) rawPts = rawPts.reverse().map((a) => ({ x: a.x, y: a.y, ...(a.ix != null ? { ox: a.ix, oy: a.iy } : {}), ...(a.ox != null ? { ix: a.ox, iy: a.oy } : {}) }))
        penMark()
        penExtend.current = src.id
        setPen(rawPts)
        const last = rawPts[rawPts.length - 1]
        penDrag.current = { idx: rawPts.length - 1, ax: last.x, ay: last.y, dx: last.x - raw.x, dy: last.y - raw.y, moved: false }
        penClosing.current = false
        return
      }
    }
    // คลิกใกล้จุดแรก = ปิดรูป — ลากต่อได้เพื่อทำโค้งที่จุดปิด (จบตอนปล่อย); สองจุดก็ปิดได้ในคลิกเดียว (T20 รายงาน ai-pilot รอบ 3)
    if (hitKind === 'close') {
      const f = pts[0]
      penClosing.current = true
      penDrag.current = { idx: 0, ax: f.x, ay: f.y, dx: f.x - raw.x, dy: f.y - raw.y, moved: false }
      return
    }
    // คลิกจุดล่าสุดซ้ำ = ตัดแขนออกของจุดนั้น (ช่วงถัดไปเริ่มเป็นเส้นตรง/มุม แบบ Illustrator) — ไม่วางจุดซ้อน
    if (hitKind === 'cut') {
      const { ox: _ox, oy: _oy, ...rest } = pts[pts.length - 1]
      penMark()
      setPen([...pts.slice(0, -1), rest])
      return
    }
    if (hitKind === 'same') return
    const p = penPoint(e, raw)
    const idx = pts.length
    penMark()
    setPen([...pts, { x: p.x, y: p.y }])
    penDrag.current = { idx, ax: p.x, ay: p.y, dx: p.x - raw.x, dy: p.y - raw.y, moved: false }
    penClosing.current = false
  }

  const penMove = (e: React.PointerEvent) => {
    const raw = toSheet(e.clientX, e.clientY)
    if (!raw) return
    const pd = penDrag.current
    if (pd) {
      const at = { x: raw.x + pd.dx, y: raw.y + pd.dy }
      const p = e.shiftKey ? snap45({ x: pd.ax, y: pd.ay }, at) : at
      const moved = Math.hypot(p.x - pd.ax, p.y - pd.ay) >= pxToMm(3)
      if (!moved && !pd.moved) return
      pd.moved = true
      const closing = penClosing.current
      setPen((cur) => {
        if (!cur) return cur
        const n = [...cur]
        const a = n[pd.idx]
        const mx = 2 * pd.ax - p.x
        const my = 2 * pd.ay - p.y
        // แขนออก = ตำแหน่งเมาส์, แขนเข้า = สะท้อน (โค้งเรียบ symmetric); Alt = แยกแขน ลากแค่ข้างที่ใช้ อีกข้างคงเดิม
        // (ทำมุมหักต่อจากโค้ง — ผู้ใช้ขอ 18 ธ.ค. 2026); จุดปิดวง แขนที่มีผลคือแขนเข้า
        if (e.altKey) n[pd.idx] = closing ? { ...a, ix: mx, iy: my } : { ...a, ox: p.x, oy: p.y }
        else n[pd.idx] = { ...a, ox: p.x, oy: p.y, ix: mx, iy: my }
        return n
      })
    } else {
      const p = penPoint(e, raw)
      const join = penEndAt(raw, e.altKey)
      const close = penHit(pen ?? [], raw, pxToMm(1), e.pointerType === 'touch') === 'close'
      setPenHover({ x: p.x, y: p.y, ...(close ? { close } : {}), ...(join ? { join: { id: join.id, first: join.first } } : {}) })
    }
  }

  const penUp = (e: React.PointerEvent) => {
    penDrag.current = null
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    // ปล่อยหลังปิดวง → จบเป็นรูปปิด (เก็บโค้งจุดปิดที่เพิ่งลาก)
    if (penClosing.current) {
      penClosing.current = false
      // สองจุดเส้นตรงล้วน ปิดแล้วไม่มีพื้นที่ (มองไม่เห็น) → จบเป็นเส้นเปิด
      const flat = pen?.length === 2 && pen.every((a) => a.ox == null && a.ix == null)
      penCommit(!flat)
    }
  }

  // ปุ่มย้อน/ทำซ้ำบนจอ: กติกาเดียวกับ Ctrl+Z ระหว่างวาด
  const undoClick = () => { if (!penStep('undo')) onUndo?.() }
  const redoClick = () => { if (!penStep('redo')) onRedo?.() }

  // ออกจากโหมดปากกาจากภายนอก (คีย์ลัด P/V ใน App) ระหว่างวาด = เก็บที่วาดไว้เป็นเส้นเปิด (แบบ Figma)
  // ไม่งั้นจุดค้างใน state แล้วโผล่กลับตอนเข้าโหมดครั้งถัดไป — Esc ยังเป็นการทิ้ง
  useEffect(() => {
    if (!penMode) setSnap({ vx: null, vy: null })
    if (penMode || !pen) return
    const pts = pen
    const ext = penExtend.current
    penExtend.current = null
    penForget()
    setPen(null)
    setPenHover(null)
    penDrag.current = null
    penClosing.current = false
    if (pts.length >= 2) {
      if (ext && onExtendPath) onExtendPath(ext, pts, false)
      else onAddPath?.(pts, false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [penMode])

  // คีย์ลัดระหว่างวาด: Enter = จบเส้นเปิด (ดับเบิลคลิกตรวจใน penDown), Backspace/Delete = ลบจุดล่าสุด, Esc = ยกเลิก
  useEffect(() => {
    if (!penMode) return
    const onKey = (ev: KeyboardEvent) => {
      const tg = ev.target as HTMLElement | null
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && (isLetterKey(ev, 'z') || isLetterKey(ev, 'y'))) {
        // กดค้างจนจุดหมด = หยุด ไม่ไหลต่อไปย้อนงาน (กดใหม่อีกครั้งจึงย้อนงานตามปกติ)
        const handled = penStep(isLetterKey(ev, 'z') && !ev.shiftKey ? 'undo' : 'redo')
        if (handled || ev.repeat) {
          ev.preventDefault()
          ev.stopImmediatePropagation()
        }
      } else if (ev.key === 'Enter') {
        ev.preventDefault()
        penCommit(false)
      } else if (ev.key === 'Backspace' || ev.key === 'Delete') {
        // ลบจุดล่าสุดทีละจุด (ผู้ใช้ขอ 18 ธ.ค. 2026) — ไม่เหลือจุดก็อยู่ในโหมดปากกาต่อ; ไม่ให้ไปลบชิ้นงานที่เลือก
        ev.preventDefault()
        ev.stopImmediatePropagation()
        if (!pen || penDrag.current) return
        penMark()
        setPen(pen.length > 1 ? pen.slice(0, -1) : null)
        if (pen.length <= 1) penExtend.current = null
        penLastDown.current = null
      } else if (ev.key === 'Escape') {
        ev.preventDefault()
        penForget()
        setPen(null)
        setPenHover(null)
        penDrag.current = null
        penClosing.current = false
        penExtend.current = null
        setSnap({ vx: null, vy: null })
        onPenExit?.()
      }
    }
    // capture: ก่อนคีย์ลัด Delete/Backspace ของ App (ลบชิ้นที่เลือก)
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [penMode, pen])

  // กด space ค้าง = เข้าโหมดจับลากเลื่อนมุมมอง (เหมือนโปรแกรมออกแบบ) — ใช้ได้ทุกระดับซูม
  // เว้นเมื่อกำลังพิมพ์ในช่อง/ปุ่มโฟกัสอยู่ หรือกำลังแก้ข้อความบน blueprint (space ต้องพิมพ์เว้นวรรคได้)
  useEffect(() => {
    if (!editable || penMode) return
    // เว้นเฉพาะช่องกรอกข้อความจริง — ปุ่ม/แท็บที่โฟกัสอยู่ไม่กัน (preventDefault กันปุ่มถูกกดซ้ำเอง)
    const typing = () => {
      const el = document.activeElement as HTMLElement | null
      return (
        !!el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable)
      )
    }
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return
      if (editing || typing()) return
      e.preventDefault() // กันหน้าเลื่อน/ปุ่มโฟกัสถูกกด
      if (!e.repeat) setSpacePan(true)
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') setSpacePan(false)
    }
    const reset = () => setSpacePan(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', reset)
      setSpacePan(false)
    }
  }, [editable, penMode, editing])

  // --- แก้จุด path ทีละจุด (เฟส 2) ---
  const rotPt = (px: number, py: number, cx: number, cy: number, deg: number) => {
    const r = (deg * Math.PI) / 180
    const c = Math.cos(r)
    const s = Math.sin(r)
    const dx = px - cx
    const dy = py - cy
    return { x: cx + c * dx - s * dy, y: cy + s * dx + c * dy }
  }
  // พิกัดท้องถิ่น (ก่อนหมุน) ของ nx,ny — เรนเดอร์ในกลุ่มที่หมุนแล้ว จึงไม่ต้องหมุนเอง
  // (พลิกอยู่ = สะท้อนให้ตรงกับเส้นที่เห็น ไม่งั้นมือจับไปอยู่อีกฝั่ง)
  const nAbsLocal = (e: PathEl, nx: number, ny: number) => ({ x: e.x + (e.flipX ? 1 - nx : nx) * e.w, y: e.y + (e.flipY ? 1 - ny : ny) * e.h })
  // แปลงพิกัดจอ → normalized (ถอดการหมุนรอบกึ่งกลาง, กรอบ x/y/w/h คงที่)
  const sheetToNorm = (e: PathEl, sx: number, sy: number) => {
    const cx = e.x + e.w / 2
    const cy = e.y + e.h / 2
    const l = rotPt(sx, sy, cx, cy, -e.rot)
    const nx = (l.x - e.x) / e.w
    const ny = (l.y - e.y) / e.h
    return { nx: e.flipX ? 1 - nx : nx, ny: e.flipY ? 1 - ny : ny }
  }

  const startAnchorDrag = (ev: React.PointerEvent, d: PathEl, idx: number) => {
    if (!editable || d.locked) return
    ev.stopPropagation()
    ev.preventDefault()
    // Alt-คลิก = ลบจุด
    if (ev.altKey) {
      const min = d.closed ? 3 : 2
      if (d.anchors.length > min) onEditPath?.(d.id, d.anchors.filter((_, i) => i !== idx))
      setSelAnchor(null)
      return
    }
    setSelAnchor(idx)
    // ดับเบิลคลิกจุด = สลับจุดมุม ↔ จุดโค้ง (ตรวจเอง — pointer capture กิน dblclick)
    const now = performance.now()
    const prev = anchorLastDown.current
    anchorLastDown.current = { id: d.id, idx, t: now, x: ev.clientX, y: ev.clientY }
    if (prev && prev.id === d.id && prev.idx === idx && now - prev.t < 400 && Math.hypot(ev.clientX - prev.x, ev.clientY - prev.y) < 6) {
      anchorLastDown.current = null
      onEditPath?.(d.id, toggleSmooth(d, idx))
      return
    }
    grab.current = { mode: 'anchor', id: d.id, idx }
    // ดูดจุดเข้าแนว: เป้าเดียวกับลากชิ้น + เส้นไกด์ + จุดอื่นของเส้นเดียวกัน (Alt = ไม่ดูด)
    const t = snapTargets(dieline.panels, decos, d.id, dieline.width, dieline.height)
    for (const gu of shownGuides) (gu.axis === 'x' ? t.xs : t.ys).push(gu.pos)
    pathToRaw(d).forEach((a, i) => {
      if (i === idx) return
      t.xs.push(a.x)
      t.ys.push(a.y)
    })
    snapT.current = t
    setActive(true)
    capture(ev)
  }
  const anchorLastDown = useRef<{ id: string; idx: number; t: number; x: number; y: number } | null>(null)
  // จุดมุม (ไม่มีแขน) → จุดโค้งเรียบ: แขนขนานแนวจุดก่อนหน้า→จุดถัดไป ยาว ⅓ ของระยะถึงจุดข้างเคียง (คิดเป็นมม. ไม่บิดตามสัดส่วนกรอบ);
  // จุดโค้ง → จุดมุม (ตัดแขนทั้งสองข้าง); ปลายเส้นเปิดมีแขนข้างเดียว
  const toggleSmooth = (d: PathEl, idx: number): PathAnchor[] => {
    const as = d.anchors
    const a = as[idx]
    if (a.ox != null || a.ix != null) return as.map((x, i) => (i === idx ? { nx: x.nx, ny: x.ny } : x))
    const n = as.length
    const prev = idx > 0 ? as[idx - 1] : d.closed ? as[n - 1] : null
    const next = idx < n - 1 ? as[idx + 1] : d.closed ? as[0] : null
    const mm = (q: PathAnchor) => ({ x: q.nx * d.w, y: q.ny * d.h })
    const P = mm(a)
    const A = prev ? mm(prev) : P
    const B = next ? mm(next) : P
    let dx = B.x - A.x
    let dy = B.y - A.y
    const len = Math.hypot(dx, dy)
    if (len < 1e-9) return as
    dx /= len
    dy /= len
    const lo = next ? Math.hypot(B.x - P.x, B.y - P.y) / 3 : 0
    const li = prev ? Math.hypot(P.x - A.x, P.y - A.y) / 3 : 0
    const na: PathAnchor = { nx: a.nx, ny: a.ny }
    if (lo > 0) {
      na.ox = (P.x + dx * lo) / d.w
      na.oy = (P.y + dy * lo) / d.h
    }
    if (li > 0) {
      na.ix = (P.x - dx * li) / d.w
      na.iy = (P.y - dy * li) / d.h
    }
    return as.map((x, i) => (i === idx ? na : x))
  }

  const startHandleDrag = (ev: React.PointerEvent, d: PathEl, idx: number, which: 'o' | 'i') => {
    if (!editable || d.locked) return
    ev.stopPropagation()
    ev.preventDefault()
    grab.current = { mode: 'handle', id: d.id, idx, which, alt: ev.altKey }
    setActive(true)
    capture(ev)
  }

  // เพิ่มจุดบนเส้น (ดับเบิลคลิก) — รูปคงเดิม ช่วงโค้งได้จุดโค้ง (T3 รายงานกระปุกโลหะ 25 ธ.ค. 2026)
  const addPointOnPath = (d: PathEl, sx: number, sy: number) => {
    const { nx, ny } = sheetToNorm(d, sx, sy)
    const r = insertPathAnchor(d.anchors, d.closed, d.w, d.h, nx, ny)
    if (!r) return
    onEditPath?.(d.id, r.anchors)
    setSelAnchor(r.index)
  }

  const onMoveEvt = (e: React.PointerEvent) => {
    if (penMode) return penMove(e)
    if (pinch.current) return // กำลังพินช์สองนิ้ว — ไม่ลาก/แพนนิ้วเดียว
    if (guideDrag.current) {
      const p = toSheet(e.clientX, e.clientY)
      if (!p) return
      const gd = guideDrag.current
      gd.moved = true
      const pos = gd.axis === 'x' ? p.x : p.y
      placeGuideBin(gd.axis, e.clientX, e.clientY, guideIsOut({ axis: gd.axis, pos }))
      setGuideLines((gs) => gs.map((g) => (g.id === gd.id ? { ...g, pos } : g)))
      return
    }
    if (marq.current) {
      const m = marq.current
      const p = toSheet(e.clientX, e.clientY)
      if (!p) return
      if (Math.abs(e.clientX - m.cx) + Math.abs(e.clientY - m.cy) > 3) m.moved = true
      m.x1 = p.x
      m.y1 = p.y
      if (m.moved) setMarquee({ x0: Math.min(m.x0, p.x), y0: Math.min(m.y0, p.y), x1: Math.max(m.x0, p.x), y1: Math.max(m.y0, p.y) })
      return
    }
    if (pan.current) {
      const dxS = e.clientX - pan.current.sx
      const dyS = e.clientY - pan.current.sy
      if (Math.abs(dxS) + Math.abs(dyS) > 3) pan.current.moved = true
      // ซูมเข้า → เลื่อนได้ในกรอบเนื้อหา; กด space → เลื่อนได้อิสระ (overscroll) แม้พอดีจอ
      if (pan.current.over || zoom > 1) {
        const scale = svgRef.current?.getScreenCTM()?.a || 1
        const nx = pan.current.cx - dxS / scale
        const ny = pan.current.cy - dyS / scale
        setCenter(pan.current.over ? clampPan(nx, ny) : clampCenter(nx, ny))
      }
      return
    }
    const g = grab.current
    if (!g) return
    if (handlePress.current) {
      if (Math.hypot(e.clientX - handlePress.current.x, e.clientY - handlePress.current.y) < HANDLE_SLOP_PX) return
      handlePress.current = null // ลากจริงแล้ว — ปล่อยแล้วไม่นับเป็นคลิก
    }
    const p = toSheet(e.clientX, e.clientY)
    if (!p) return
    if (g.mode === 'gscale') {
      // ตัวคูณเดียวทั้งชุด = ระยะเมาส์จากมุมตรึง ฉายลงแนวทแยงเดิม (ลากเลยมุมตรึง = ไม่กลับด้าน)
      const vx = g.gx - g.ax
      const vy = g.gy - g.ay
      const k = Math.max(0.1, ((p.x - g.ax) * vx + (p.y - g.ay) * vy) / (vx * vx + vy * vy || 1))
      onGroupTransform?.({ kind: 'scale', k, ax: g.ax, ay: g.ay })
      return
    }
    if (g.mode === 'grot') {
      let deg = ((Math.atan2(p.y - g.cy, p.x - g.cx) - g.a0) * 180) / Math.PI
      if (e.shiftKey) deg = Math.round(deg / ROTATE_SNAP) * ROTATE_SNAP // Shift = ล็อกทีละ 45°
      deg = angle180(Math.round(deg))
      onGroupTransform?.({ kind: 'rotate', deg, cx: g.cx, cy: g.cy })
      showRotTip(e, deg, true)
      return
    }
    const d = decos.find((x) => x.id === g.id)
    if (!d) return
    if (g.mode === 'crop') {
      // เลื่อนรูปในกรอบ: แปลง delta พิกัดแผ่น → local (ถอดหมุนรูป) → cropX/cropY (−1..1)
      const dx = p.x - g.sx
      const dy = p.y - g.sy
      const rr = (-g.rot * Math.PI) / 180
      const ldx = Math.cos(rr) * dx - Math.sin(rr) * dy
      const ldy = Math.sin(rr) * dx + Math.cos(rr) * dy
      const ncx = g.ovx > 0 ? Math.max(-1, Math.min(1, g.cx0 + (2 * ldx) / g.ovx)) : 0
      const ncy = g.ovy > 0 ? Math.max(-1, Math.min(1, g.cy0 + (2 * ldy) / g.ovy)) : 0
      dragMoved.current = true
      onCrop?.(g.id, ncx, ncy, g.cz0)
      return
    }
    if (g.mode === 'anchor' || g.mode === 'handle') {
      if (d.type !== 'path') return
      let sp = p
      if (g.mode === 'anchor') {
        const s2 = snapPt(p, snapT.current, e.altKey)
        sp = { x: s2.x, y: s2.y }
        setSnapLines(s2.vx, s2.vy)
      }
      const { nx, ny } = sheetToNorm(d, sp.x, sp.y)
      const a = { ...d.anchors[g.idx] }
      if (g.mode === 'anchor') {
        const dnx = nx - a.nx
        const dny = ny - a.ny
        a.nx = nx
        a.ny = ny
        if (a.ox != null) {
          a.ox += dnx
          a.oy = (a.oy as number) + dny
        }
        if (a.ix != null) {
          a.ix += dnx
          a.iy = (a.iy as number) + dny
        }
      } else if (g.which === 'o') {
        a.ox = nx
        a.oy = ny
        if (!g.alt) {
          a.ix = 2 * a.nx - nx
          a.iy = 2 * a.ny - ny
        }
      } else {
        a.ix = nx
        a.iy = ny
        if (!g.alt) {
          a.ox = 2 * a.nx - nx
          a.oy = 2 * a.ny - ny
        }
      }
      onEditPath?.(d.id, d.anchors.map((x, i) => (i === g.idx ? a : x)))
      return
    }
    if (g.mode === 'lineEnd') {
      // ทิศของเส้นคงเดิม (ปลายซ้าย → ปลายขวา) จึงไม่พลิกเมื่อลากข้ามปลายที่ตรึง; Shift = มุมทีละ 15°
      let vx = g.end === 1 ? p.x - g.fx : g.fx - p.x
      let vy = g.end === 1 ? p.y - g.fy : g.fy - p.y
      let len = Math.max(MIN_SIZE, Math.hypot(vx, vy))
      let a = Math.atan2(vy, vx)
      if (e.shiftKey) a = (Math.round((a * 180) / Math.PI / 15) * 15 * Math.PI) / 180
      vx = Math.cos(a) * len
      vy = Math.sin(a) * len
      len = Math.round(len * 100) / 100
      const sgn = g.end === 1 ? 1 : -1
      const cx = g.fx + (sgn * vx) / 2
      const cy = g.fy + (sgn * vy) / 2
      const deg = angle180(Math.round(((a * 180) / Math.PI) * 10) / 10)
      onLineEnds?.(g.id, cx - len / 2, cy - elH(d) / 2, len, deg)
      showRotTip(e, deg)
      return
    }
    if (g.mode === 'resize') {
      // เวกเตอร์จากมุมตรึงไปเมาส์ แล้วฉายลงแกนของชิ้น (u=กว้าง, v=สูง)
      const vx = p.x - g.anchor.x
      const vy = p.y - g.anchor.y
      // มือจับกลางขอบ: วัดเฉพาะแกนที่ลาก (ระยะจากขอบตรึงถึงเมาส์) อีกแกนคงเดิม
      let w = g.axis === 'y' ? g.w0 : Math.abs(vx * g.cos + vy * g.sin)
      let h = g.axis === 'x' ? g.h0 : Math.abs(-vx * g.sin + vy * g.cos)
      // ล็อกสัดส่วน: รูป/ข้อความ (resizeAspect) เสมอ, ชิ้นอื่นเมื่อกด Shift (มือจับมุมเท่านั้น)
      const lock = g.axis === 'both' ? resizeAspect ?? (e.shiftKey ? g.aspect : null) : null
      if (lock && lock > 0) {
        if (w / lock >= h) h = w / lock
        else w = h * lock
      }
      w = Math.max(MIN_SIZE, w)
      h = Math.max(MIN_SIZE, h)
      // หา x,y ใหม่โดยให้มุมตรึงอยู่ตำแหน่งจอเดิม
      const lx = (g.asx * w) / 2
      const ly = (g.asy * h) / 2
      const ncx = g.anchor.x - (g.cos * lx - g.sin * ly)
      const ncy = g.anchor.y - (g.sin * lx + g.cos * ly)
      onResize?.(g.id, ncx - w / 2, ncy - h / 2, w, h, { sx: g.asx, sy: g.asy })
      return
    }
    if (g.mode === 'move') {
      dragMoved.current = true // มีการลากจริง → ไม่เข้าโหมดแก้ข้อความตอนปล่อย
      const w = elW(d)
      const h = elH(d)
      let rx = p.x - g.dx
      let ry = p.y - g.dy
      // ดูดเข้าแนว เว้นแต่กด Alt ค้าง (ลากอิสระ) — threshold แปลงจากพิกเซลเป็น มม. ตามซูมปัจจุบัน
      if (!e.altKey && snapT.current) {
        const scale = svgRef.current?.getScreenCTM()?.a || 1
        const f = frameRect(d) // ดูดขอบ/กึ่งกลางของกรอบที่เห็น
        const s = applySnap(rx + f.x - d.x, ry + f.y - d.y, f.w, f.h, snapT.current, SNAP_PX / scale)
        rx = s.x - (f.x - d.x)
        ry = s.y - (f.y - d.y)
        // อัปเดต state เฉพาะเมื่อเส้นดูดเปลี่ยน — ไม่ re-render blueprint ทุกเฟรมโดยไม่จำเป็น
        if (s.vx !== snap.vx || s.vy !== snap.vy) setSnap({ vx: s.vx, vy: s.vy })
      } else if (snap.vx !== null || snap.vy !== null) {
        setSnap({ vx: null, vy: null })
      }
      // กันลากหลุดจนหาไม่เจอ แต่ยังให้เลยขอบได้ (งานจริงมักออกแบบให้ลายตกขอบ)
      const x = Math.min(Math.max(rx, -w / 2), dieline.width - w / 2)
      const y = Math.min(Math.max(ry, -h / 2), dieline.height - h / 2)
      // ชิ้นที่ขยับตามกัน = ทั้งชุดที่เลือก (ถ้าเลือกหลายชิ้นและลากชิ้นในชุด) — ตรงกับ moveDeco ของ App
      let pv = dragPreview.current
      if (!pv || pv.id !== d.id) {
        const ids = selectedIds.length > 1 && selectedIds.includes(d.id) ? selectedIds : [d.id]
        const els: { el: SVGGElement; orig: string }[] = []
        for (const id of ids) {
          const el = svgRef.current?.querySelector<SVGGElement>(`g.deco[data-id="${CSS.escape(id)}"]`)
          if (el) els.push({ el, orig: el.getAttribute('transform') ?? '' })
          // กรอบเลือก/มือจับอยู่ชั้นบนสุดแยกจากตัวชิ้น — เลื่อนตามไปด้วย
          const hd = svgRef.current?.querySelector<SVGGElement>(`g.deco-handles[data-id="${CSS.escape(id)}"]`)
          if (hd) els.push({ el: hd, orig: hd.getAttribute('transform') ?? '' })
        }
        // กรอบรวมของชุดที่เลือกเลื่อนตามไปพร้อมกัน (ไม่งั้นค้างที่เดิมจนปล่อยเมาส์ เพราะคำนวณจาก decos ที่ยังไม่ commit)
        if (ids.length > 1) {
          const gb = svgRef.current?.querySelector<SVGGElement>('g.group-box')
          if (gb) els.push({ el: gb, orig: gb.getAttribute('transform') ?? '' })
        }
        pv = dragPreview.current = { id: d.id, x, y, els }
      }
      pv.x = x
      pv.y = y
      // decos ยังเป็นค่าตอนเริ่มลาก (ยังไม่ commit) จึงเลื่อนด้วยระยะจากตำแหน่งเดิม
      const tdx = x - d.x
      const tdy = y - d.y
      for (const { el, orig } of pv.els) el.setAttribute('transform', `translate(${tdx} ${tdy}) ${orig}`)
    } else {
      const c = elCenter(d)
      // handle อยู่เหนือกล่อง → ชี้ขึ้น = 0 องศา จึงบวก 90
      let deg = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90
      if (e.shiftKey) deg = Math.round(deg / ROTATE_SNAP) * ROTATE_SNAP // Shift = ล็อกที่ 0/45/90/135/180…
      deg = angle180(Math.round(deg))
      onRotate?.(d.id, deg)
      showRotTip(e, deg)
    }
  }

  const endDrag = (e: React.PointerEvent) => {
    if (penMode) return penUp(e)
    if (guideDrag.current) {
      // ลากเส้นไกด์ออกนอกแผ่น / ไปชนถังขยะ / ออกนอกพื้นที่ภาพ = ลบทิ้ง
      const gd = guideDrag.current
      guideDrag.current = null
      setGuideBin(null)
      const del = gd.moved && guideHot.current // พ้นแผ่น / ชนถังขยะ / ออกนอกพื้นที่ภาพ (ตัดสินตอนขยับล่าสุด)
      guideHot.current = false
      setGuideLines((gs) => gs.filter((g) => g.id !== gd.id || !del))
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
      return
    }
    if (marq.current) {
      const m = marq.current
      marq.current = null
      setMarquee(null)
      if (m.moved) {
        const r = { x0: Math.min(m.x0, m.x1), y0: Math.min(m.y0, m.y1), x1: Math.max(m.x0, m.x1), y1: Math.max(m.y0, m.y1) }
        onSelectMany?.(decosInRect(decos, r), m.additive)
      } else if (!m.additive) onSelect?.(null) // คลิกที่ว่างเฉย ๆ = ยกเลิกการเลือก
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
      return
    }
    if (pan.current) {
      // ลากพื้นที่ว่างแบบไม่ขยับ = คลิกที่ว่าง → ยกเลิกการเลือก (โหมดเลือกหลายรายการ: คงชุดเดิมไว้ กันแตะพลาด)
      if (!pan.current.moved && !multiSelect) onSelect?.(null)
      pan.current = null
    }
    if (grab.current?.mode === 'gscale' || grab.current?.mode === 'grot') onGroupTransform?.(null)
    // ส่งตำแหน่งสุดท้ายของการลากย้ายให้ App ครั้งเดียว (คืน transform เดิมก่อน — App re-render ทันทีใน
    // event เดียวกันก่อนวาดจอ จึงไม่กะพริบกลับ)
    const pv = dragPreview.current
    if (pv) {
      dragPreview.current = null
      for (const { el, orig } of pv.els) el.setAttribute('transform', orig)
      onMove?.(pv.id, pv.x, pv.y)
    }
    grab.current = null
    snapT.current = null
    setActive(false)
    setRotTip(null)
    setSnap({ vx: null, vy: null })
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    // คลิกข้อความที่เลือกอยู่แล้วโดยไม่ลาก → เข้าโหมดพิมพ์แก้บน blueprint
    if (editCandidate.current && !dragMoved.current) setEditing(editCandidate.current)
    editCandidate.current = null
    if (e.type === 'pointercancel') { layerNext.current = null; handlePress.current = null } // นิ้วถูกเบราว์เซอร์แย่งไป ไม่ใช่คลิก
    if (layerNext.current && !dragMoved.current) {
      layerPicked.current = layerNext.current
      onSelect?.(layerNext.current, false)
    }
    layerNext.current = null
    if (handlePress.current) {
      handlePress.current = null
      const under = clickLayers(decosAt(e.clientX, e.clientY))
      const mine = under.find((x) => selectedIds.includes(x.id))
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        // Shift+คลิกชิ้นที่อยู่ใต้มือจับ = เพิ่มเข้าชุด ไม่แทนที่ (T2 รายงานถุงมัทฉะ); กดโดนชิ้นที่เลือกอยู่ = คงชุดเดิม
        if (under.length && !selectedIds.includes(under[0].id)) {
          onPress?.(under[0].id, true)
          onSelect?.(under[0].id, true)
        }
      } else if (mine) {
        if (selectedIds.length === 1 && mine.type === 'text' && !mine.locked) setEditing(mine.id)
      } else if (under.length) {
        onPress?.(under[0].id, false)
        onSelect?.(under[0].id, false)
      }
    }
  }

  // กดพื้นที่ว่าง = เริ่มลาก pan (ตอนซูม) หรือถ้าไม่ขยับก็ยกเลิกการเลือกตอนปล่อย
  const onBgDown = (e: React.PointerEvent) => {
    if (penMode) return penDown(e)
    if (!viewControls || grab.current || pinch.current) return
    if (editing) setEditing(null) // คลิกพื้นที่ว่าง = ออกจากโหมดแก้ข้อความ
    if (cropId) setCropId(null) // คลิกพื้นที่ว่าง = ออกจากโหมดครอป
    if (pointEdit) setPointEdit(null) // คลิกพื้นที่ว่าง = ออกจากโหมดแก้จุด
    // เมาส์ปุ่มซ้าย = ลากคลุมเลือกหลายชิ้น (เลื่อนหน้าจอด้วย Space+ลาก / ปุ่มกลาง / ล้อเลื่อน); ทัช/ปากกา = เลื่อนหน้าจอเหมือนเดิม
    if (e.pointerType === 'mouse' && e.button === 0 && editable && onSelectMany && !spacePan) {
      const p = toSheet(e.clientX, e.clientY)
      if (p) {
        marq.current = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, cx: e.clientX, cy: e.clientY, additive: e.shiftKey || e.ctrlKey || e.metaKey || multiSelect, moved: false }
        capture(e)
        return
      }
    }
    pan.current = { sx: e.clientX, sy: e.clientY, cx: viewCx, cy: viewCy, moved: false, over: spacePan }
    capture(e)
  }

  // กด space ค้างแล้วลาก = จับเลื่อนมุมมองได้จากทุกที่ (แม้บนลาย) — ดัก capture phase เพื่อกันไม่ให้ไปลากลาย
  const onDownCapture = (e: React.PointerEvent) => {
    // ปุ่มกลางเมาส์ = จับเลื่อนมุมมองจากทุกที่ (แทนการลากซ้ายที่ตอนนี้เป็นลากคลุมเลือก)
    if (e.pointerType === 'mouse' && e.button === 1 && viewControls && !penMode && !grab.current) {
      e.stopPropagation()
      e.preventDefault()
      pan.current = { sx: e.clientX, sy: e.clientY, cx: viewCx, cy: viewCy, moved: true, over: true }
      capture(e)
      return
    }
    if (spacePan && editable && !penMode && !pinch.current && !grab.current) {
      e.stopPropagation()
      if (editing) setEditing(null)
      pan.current = { sx: e.clientX, sy: e.clientY, cx: viewCx, cy: viewCy, moved: false, over: true }
      capture(e)
      return
    }
    pinchDown(e)
  }

  // เพิ่มเส้นไกด์ตรงกลางมุมมองปัจจุบัน — `screen` 'x' = เส้นตั้งบนจอ; หมุนมุมมอง 90/270 แล้วเป็นแกน y ของแผ่น
  const addGuide = (screen: 'x' | 'y') => {
    const axis: 'x' | 'y' = rot % 180 !== 0 ? (screen === 'x' ? 'y' : 'x') : screen
    setGuidesVisible(true)
    setGuideLines((gs) => [...gs, { id: `gd${guideSeq++}`, axis, pos: Math.round(axis === 'x' ? viewCx : viewCy) }])
  }

  const startGuideDrag = (e: React.PointerEvent, g: { id: string; axis: 'x' | 'y' }) => {
    guideDrag.current = { id: g.id, axis: g.axis, moved: false }
    placeGuideBin(g.axis, e.clientX, e.clientY, false) // จับเส้นแล้วถังขยะโผล่นอกแผ่นทันที
    capture(e)
    e.stopPropagation()
    e.preventDefault()
  }

  // --- viewBox ตามซูม/แพน ---
  const MAXZOOM = 8
  // หมุน 90/270 → สลับกว้าง/สูงของกรอบมองให้พอดีเนื้อหาที่หมุนแล้ว (หมุนรอบจุดกึ่งกลางแผ่น)
  const rotSwap = rot % 180 !== 0
  const sheetW = rotSwap ? dieline.height : dieline.width
  const sheetH = rotSwap ? dieline.width : dieline.height
  // ขอบรอบแผ่น (มม.) แยกต่อด้าน เผื่อที่ให้เส้นบอกขนาด + ตัวเลขฝั่งนอก + ไม้บรรทัด **เสมอ** ไม่ว่าจะเปิดอยู่หรือไม่ —
  // เปิด-ปิดป้ายขนาด/ไม้บรรทัดแล้วแผ่นไม่ย่อ-ขยายเหมือนถูกซูม (ผู้ใช้แจ้ง 2 ธ.ค. 2026); แต่ละด้านเว้นเท่าที่ใช้จริง:
  // ไม้บรรทัดอยู่ซ้าย/ล่างของแผ่นเท่านั้น บน/ขวาเว้นแค่ป้ายขนาด (เดิมเว้นเท่ากันทุกด้าน แผ่นดูเล็กเกิน)
  // ตัวอักษรคงที่เป็นพิกเซล (16px) จึงยาวเป็นมม. ต่างกันตามขนาดแผ่น/จอ; คิดที่ซูมพอดีจอ (zoom 1) ไม่ให้ขอบเปลี่ยนตอนซูม;
  // ด้านของแผ่นหมุนตามมุมมอง → แปลงเป็นด้านบนจอ; pad กับ px/มม. ขึ้นต่อกัน → วนหาค่าคงที่ 4 รอบ
  // px/มม. ตอนพอดีจอ: แผ่น + ขอบ (มม.) ต้องพอดีช่องที่ไม่โดนแถบบัง (svg หัก --bp-fit-*)
  const safeW = Math.max(1, svgPx.w - svgPx.il - svgPx.ir)
  const safeH = Math.max(1, svgPx.h - svgPx.it - svgPx.ib)
  const fitPpm = (s: { t: number; r: number; b: number; l: number }) => Math.min(safeW / (sheetW + s.l + s.r), safeH / (sheetH + s.t + s.b))
  const padSides = (() => {
    const fallback = { t: 26, r: 26, b: 26, l: 26 }
    if (!(svgPx.w > 0 && svgPx.h > 0)) return fallback
    const k = (((rot / 90) % 4) + 4) % 4
    let scr = { t: 12, r: 12, b: 12, l: 12 }
    for (let iter = 0; iter < 4; iter++) {
      const ppm = fitPpm(scr)
      const em = 16 / ppm // ป้ายขนาด/ไม้บรรทัด 16px เป็นมม.
      const px = (n: number) => n / ppm
      // เส้นบอกขนาดหลังจัดชั้น (ตำแหน่งที่วาดจริง) ยื่นพ้นแผ่นแต่ละด้าน (มม.) — ลำดับตามเข็ม [บน, ขวา, ล่าง, ซ้าย] ของแผ่น
      const laid = layoutDims(dieline.dims, dieline.width, dieline.height, ppm).map((l) => l.dim)
      const out = [0, 0, 0, 0]
      const has = [false, false, false, false]
      for (const d of laid) {
        const mx = (d.a.x + d.b.x) / 2
        const my = (d.a.y + d.b.y) / 2
        const o = [-my, mx - dieline.width, my - dieline.height, -mx]
        o.forEach((v, i) => {
          if (v > 0) {
            out[i] = Math.max(out[i], v)
            has[i] = true
          }
        })
      }
      // ป้ายที่ยาวกว่าเส้นของตัวเอง (เช่น "ซีลบน 5" บนเส้น 5 มม.) ล้นพ้นแผ่นตามแนวเส้น — กันที่ด้านนั้นด้วย
      const along = [0, 0, 0, 0]
      for (const d of laid) {
        const half = (d.label.length * 0.6 * em) / 2
        const mx = (d.a.x + d.b.x) / 2
        const my = (d.a.y + d.b.y) / 2
        if (Math.abs(d.a.x - d.b.x) < 0.001) {
          along[0] = Math.max(along[0], half - my)
          along[2] = Math.max(along[2], my + half - dieline.height)
        } else {
          along[3] = Math.max(along[3], half - mx)
          along[1] = Math.max(along[1], mx + half - dieline.width)
        }
      }
      const need = out.map((v, i) => {
        let n = has[i] ? v + 1.5 * em : 0 // เส้นบอกขนาด + ตัวเลขฝั่งนอก
        n = Math.max(n, along[i])
        if (i === 2) n += px(RULER_GAP_PX) + 1.2 * em // แถวตัวเลขไม้บรรทัดล่าง
        if (i === 3) n += px(RULER_GAP_PX) + 1.9 * em // คอลัมน์ตัวเลขซ้าย (กว้างถึง 3 หลัก)
        return Math.max(6, n + px(12)) // ระยะหายใจ 12px
      })
      // ด้านบนจอ i (บน/ขวา/ล่าง/ซ้าย) = ด้านแผ่น (i − k) เมื่อหมุนตามเข็ม k×90°
      const at = (i: number) => need[(i - k + 4) % 4]
      scr = { t: at(0), r: at(1), b: at(2), l: at(3) }
    }
    return scr
  })()
  const pad = Math.max(padSides.t, padSides.r, padSides.b, padSides.l) // ขอบเขตแพน/เส้นไกด์ (ใช้ด้านกว้างสุด)
  // ขอบสำหรับจัดพอดีจอ = ขอบป้ายขนาด/ไม้บรรทัด + ช่องที่แถบเครื่องมือลอยทับ (px → มม. ที่ซูมพอดีจอ)
  const fitSides = (() => {
    if (!(svgPx.w > 0 && svgPx.h > 0)) return padSides
    const ppm = fitPpm(padSides)
    return { t: padSides.t + svgPx.it / ppm, r: padSides.r + svgPx.ir / ppm, b: padSides.b + svgPx.ib / ppm, l: padSides.l + svgPx.il / ppm }
  })()
  const baseW = sheetW + fitSides.l + fitSides.r
  const baseH = sheetH + fitSides.t + fitSides.b
  const vw = baseW / zoom
  const vh = baseH / zoom
  // พิกเซลบนจอ → มม. ของ viewBox (preserveAspectRatio meet = ด้านที่แคบกว่าเป็นตัวกำหนด)
  const pxPerMm = svgPx.w > 0 && svgPx.h > 0 ? Math.min(svgPx.w / vw, svgPx.h / vh) : 0
  const hpx = (n: number) => (pxPerMm > 0 ? n / pxPerMm : n * 0.6)
  // เส้นบอกขนาดที่วาดบนจอ: เส้นนอกแผ่นจัดเป็นชั้นห่างคงที่เป็นพิกเซล ไม่ชิดแผ่น/ไม่ทับกัน (`layoutDims`) — ไฟล์ส่งออกใช้ `layoutFileDims`
  const shownDims = layoutDims(dieline.dims, dieline.width, dieline.height, pxPerMm > 0 ? pxPerMm : 1 / 0.6)
  // กึ่งกลางมุมมองพอดีจอ: เลื่อนตามขอบที่ไม่เท่ากัน (ซ้าย/ล่างเว้นที่ไม้บรรทัดมากกว่า)
  const viewCx = center?.x ?? dieline.width / 2 + (fitSides.r - fitSides.l) / 2
  const viewCy = center?.y ?? dieline.height / 2 + (fitSides.b - fitSides.t) / 2
  // ส่วนของแผ่นที่เห็นบนจอจริง (พิกัดแผ่น มม.) — meet ทำให้ด้านที่เหลือกว้างกว่า viewBox; หมุนมุมมองแล้วแปลงกลับรอบกึ่งกลางแผ่น
  const visRect = (() => {
    // ช่องที่ไม่โดนแถบเครื่องมือลอยบัง (เทียบกึ่งกลาง svg = กึ่งกลาง viewBox)
    const k = pxPerMm > 0 ? 1 / pxPerMm : 0
    const hw = (pxPerMm > 0 ? svgPx.w / pxPerMm : vw) / 2
    const hh = (pxPerMm > 0 ? svgPx.h / pxPerMm : vh) / 2
    const x0 = -hw + svgPx.il * k, x1 = hw - svgPx.ir * k
    const y0 = -hh + svgPx.it * k, y1 = hh - svgPx.ib * k
    const cx = dieline.width / 2
    const cy = dieline.height / 2
    const a = (-rot * Math.PI) / 180
    const cos = Math.round(Math.cos(a))
    const sin = Math.round(Math.sin(a))
    const xs: number[] = []
    const ys: number[] = []
    for (const [dx, dy] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
      const ox = viewCx + dx - cx
      const oy = viewCy + dy - cy
      xs.push(cx + ox * cos - oy * sin)
      ys.push(cy + ox * sin + oy * cos)
    }
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
  })()
  // ตัวเลขระยะของเส้นไกด์: ขนาดคงที่บนจอเมื่อซูมเข้า และดันเข้าขอบจอให้เห็นเสมอ (ปกติอยู่แถวไม้บรรทัด)
  // 18px บนจอทุกระดับซูม (ผู้ใช้ขอ +2px 2 ธ.ค. 2026) — เดิม min(6 มม., 16px) แผ่นใหญ่ตอนพอดีจอเหลือ ~7px
  const guideFs = hpx(18)
  // ป้ายเส้นบอกขนาดบน blueprint = 16px บนจอทุกระดับซูม + เงาเขียวบาง ๆ รอบตัวอักษร (ผู้ใช้ขอ 1 ธ.ค. 2026)
  // (ไฟล์ SVG/PDF ยังใช้ dimTextSize ตามขนาดแผ่น ไม่มีเงา)
  const DIM_TEXT_PX = 16
  const dimFs = pxPerMm > 0 ? hpx(DIM_TEXT_PX) : dimTextSize(dieline.width, dieline.height)
  const dimGlowId = `dim-glow-${useId().replace(/:/g, '')}`
  const fillGradId = `fill-grad-${useId().replace(/:/g, '')}`
  const guideGlowId = `${dimGlowId}-guide` // เงาสว่าง GUIDE_GLOW รอบตัวเลขเส้นไกด์
  // โหมดมืด: ทุกชั้น "เส้นของแบบ" (เส้นตัด/พับ เผื่อตัด/ปลอดภัย กริด ป้ายขนาด ไม้บรรทัด ป้ายด้าน เส้นไกด์ ภาพอ้างอิง) ผ่าน filter
  // กลับความสว่างคงเฉดสี (= invert(1) แล้ว hue-rotate(180°) รวมเป็น matrix เดียว) — ลาย/สีพื้นแพ็กเกจไม่ผ่าน (ต้องเห็นสีพิมพ์จริง)
  const marksInvertId = `${dimGlowId}-dark`
  const markFilter = darkMarks ? `url(#${marksInvertId})` : undefined
  const holeId = `${marksInvertId}-hole`
  // รูที่เจาะได้จริงเท่านั้น (ตามผลตรวจของ App) — คำนวณจากชิ้นตอนนี้ ลากชิ้นแล้วลายรูตามทันที (dragPreview เลื่อนแค่ตัวชิ้น)
  const cutoutHoles = useMemo(
    () =>
      cutouts && cutouts.size
        ? decos
            .filter((d) => !d.hidden && isCutout(d) && cutouts.get(d.id) === 'ok')
            .flatMap((d) => cutoutRings(d as Parameters<typeof cutoutRings>[0]))
            .map((r) => `M${r.map((q) => `${q.x},${q.y}`).join('L')}Z`)
            .join('')
        : '',
    [decos, cutouts],
  )
  const sheetCenter = useMemo(() => ({ x: dieline.width / 2, y: dieline.height / 2 }), [dieline.width, dieline.height])
  // ไม้บรรทัด: ตัวเลข 16px สีฟ้า + เงาเขียวเดียวกับป้ายขนาด; มีเส้นบอกขนาด → อยู่นอกเส้นบอกขนาด (ขอบ pad); ไม่มี → ชิดแผ่น
  const RULER_TEXT_PX = 16
  const rulerFs = pxPerMm > 0 ? hpx(RULER_TEXT_PX) : 6
  // ตัวเลขไม้บรรทัดอยู่ถัดออกไปจากป้ายบอกขนาดที่อยู่ฝั่งล่าง/ซ้าย (ป้ายอยู่นอกเส้นบอกขนาดแล้ว) — ไม่มีเส้นบอกขนาด = ชิดแผ่น
  const dimGap = dimFs / 3
  let dimBottom = dieline.height
  let dimLeft = 0
  let dimTop = 0 // ขอบนอกของป้ายฝั่งบน/ขวา — ไม่มีไม้บรรทัด แต่กริดยื่นออกไประยะเดียวกับฝั่งที่มี
  let dimRight = dieline.width
  if (dimsShown) {
    for (const { dim: d } of shownDims) {
      const vert = Math.abs(d.a.x - d.b.x) < 0.001
      const mx = (d.a.x + d.b.x) / 2
      const my = (d.a.y + d.b.y) / 2
      if (vert && mx < sheetCenter.x) dimLeft = Math.min(dimLeft, mx - dimGap - dimFs * 1.1)
      if (!vert && my > sheetCenter.y) dimBottom = Math.max(dimBottom, my + dimGap + dimFs * 1.15)
      if (vert && mx > sheetCenter.x) dimRight = Math.max(dimRight, mx + dimGap + dimFs * 1.1)
      if (!vert && my < sheetCenter.y) dimTop = Math.min(dimTop, my - dimGap - dimFs * 1.15)
    }
  }
  // ช่องว่างระหว่างแผ่น/ป้ายบอกขนาดกับตัวเลขไม้บรรทัด (px บนจอ) — เดิม 5–6px ชิด dieline เกินไป (ผู้ใช้แจ้ง 1 ธ.ค. 2026)
  const rulerY = dimBottom + hpx(RULER_GAP_PX) + rulerFs * 0.8 // ระดับตัวเลขแถวล่าง (ป้ายเส้นไกด์ใช้ร่วม)
  const rulerBottom = dimBottom + hpx(RULER_GAP_PX) // ขอบในของแถวล่าง
  const rulerLeft = dimLeft - hpx(RULER_GAP_PX) // ขอบในของแถวซ้าย
  // กริดยื่นออกด้านบน/ขวาเท่ากับด้านล่าง/ซ้าย (เลยป้ายฝั่งนั้นออกไปอีก RULER_GAP_PX) ให้สมมาตรทั้ง 4 ด้าน
  const gridTop = dimTop - hpx(RULER_GAP_PX)
  const gridRight = dimRight + hpx(RULER_GAP_PX)
  // ตัวเลขไม้บรรทัดตั้งตรงบนจอเสมอ (ถอดการหมุนมุมมองต่อตัว) — จุดกึ่งกลางตัวเลขห่างขอบในครึ่งหนึ่งของขนาดตัวเลข
  // "ตามแนวที่ชี้ออกจากแผ่นบนจอ": หมุน 90/270 แถวล่างกลายเป็นคอลัมน์ข้างแผ่น → ใช้ครึ่งความกว้างแทนครึ่งความสูง
  const rulerMarks = (() => {
    const out: { key: string; x: number; y: number; text: string }[] = []
    const half = (text: string, outwardX: boolean) => {
      const w = text.length * rulerFs * 0.6
      return outwardX !== rotSwap ? w / 2 : rulerFs / 2
    }
    out.push({ key: 'r0', x: rulerLeft - half('0', true), y: rulerBottom + half('0', false), text: '0' })
    for (const x of gridTicks(dieline.width)) {
      if (x % 50 !== 0 || x <= 0) continue
      out.push({ key: `rx${x}`, x, y: rulerBottom + half(String(x), false), text: String(x) })
    }
    for (const v of gridTicks(dieline.height)) {
      if (v % 50 !== 0 || v <= 0) continue
      out.push({ key: `ry${v}`, x: rulerLeft - half(String(v), true), y: dieline.height - v, text: String(v) })
    }
    return out
  })()
  // เลื่อนมุมมองด้วยล้อเมาส์ (ฟังก์ชันล่าสุดผ่าน ref ให้ตัวดักล้อที่ผูกครั้งเดียวเห็นซูม/กึ่งกลางปัจจุบัน) — คืน true เมื่อเลื่อนจริง
  const wheelPan = useRef<(dx: number, dy: number) => boolean>(() => false)
  wheelPan.current = (dx, dy) => {
    if (zoom <= 1) return false
    const scale = svgRef.current?.getScreenCTM()?.a || 1
    setCenter((c) => clampCenter((c?.x ?? viewCx) + dx / scale, (c?.y ?? viewCy) + dy / scale))
    return true
  }
  const clampCenter = (x: number, y: number) => ({
    x: Math.min(Math.max(x, -pad), dieline.width + pad),
    y: Math.min(Math.max(y, -pad), dieline.height + pad),
  })
  // ขอบเขตแบบ overscroll (โหมด space) — เลื่อนแผ่นออกได้อิสระ แต่คงเนื้อหาไว้ในจออย่างน้อย ~25%
  const clampPan = (x: number, y: number) => {
    const keepX = Math.min(dieline.width, vw) * 0.25
    const keepY = Math.min(dieline.height, vh) * 0.25
    return {
      x: Math.min(Math.max(x, keepX - vw / 2), dieline.width - keepX + vw / 2),
      y: Math.min(Math.max(y, keepY - vh / 2), dieline.height - keepY + vh / 2),
    }
  }
  // ซูมโดยตรึงจุดโฟกัส (fx,fy บนแผ่น) ให้อยู่ที่เดิม
  const zoomAt = (factor: number, fx: number, fy: number) => {
    const nz = Math.min(MAXZOOM, Math.max(1, zoom * factor))
    if (nz <= 1) {
      setZoom(1)
      setCenter(null)
      return
    }
    setZoom(nz)
    setCenter(clampCenter(fx - (fx - viewCx) * (zoom / nz), fy - (fy - viewCy) * (zoom / nz)))
  }
  const fit = () => {
    setZoom(1)
    setCenter(null)
  }

  // --- พินช์สองนิ้ว (ทัช/iPad) --- ติดตาม pointer ที่ capture phase เพื่อให้จับได้แม้นิ้วแรกลงบน artwork
  const pinchDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      // เข้าโหมดพินช์ → ยกเลิกการลาก/แพน/ลากไกด์นิ้วเดียวที่อาจเริ่มไปแล้ว
      grab.current = null
      pan.current = null
      guideDrag.current = null
      snapT.current = null
      setActive(false)
      setRotTip(null)
      setSnap({ vx: null, vy: null })
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 }
    }
  }
  const pinchMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (!pinch.current || pointers.current.size < 2) return
    e.preventDefault()
    const [a, b] = [...pointers.current.values()]
    const dist = Math.hypot(a.x - b.x, a.y - b.y)
    const factor = dist / pinch.current.dist
    // โหมดครอป: พินช์ = ซูมรูปในกรอบ (ไม่ใช่ซูม blueprint)
    if (cropId) {
      const d = decos.find((x) => x.id === cropId)
      if (d && d.type === 'image' && dist > 0) {
        const nz = Math.max(1, Math.min(6, cropZoomRef.current * factor))
        cropZoomRef.current = nz
        onCrop?.(cropId, d.cropX ?? 0, d.cropY ?? 0, nz)
      }
    } else {
      const mid = toSheet((a.x + b.x) / 2, (a.y + b.y) / 2)
      if (mid && dist > 0) zoomAt(factor, mid.x, mid.y)
    }
    if (dist > 0) pinch.current.dist = dist
  }
  const pinchUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }

  // เปลี่ยนขนาดแผ่น (เปลี่ยน template/ขนาด) → กลับไปพอดีจอ
  useEffect(() => {
    setZoom(1)
    setCenter(null)
  }, [dieline.width, dieline.height])

  // ล้อเมาส์ซูมที่ตำแหน่งเคอร์เซอร์ — เฉพาะเมื่อกด Ctrl/⌘ (กันเผลอซูมตอนสกอลล์ธรรมดา)
  // (non-passive เพื่อ preventDefault กันเบราว์เซอร์ซูมทั้งหน้า)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg || !viewControls) return
    const onWheel = (e: WheelEvent) => {
      // โหมดครอป: สกอลล์ = ซูมรูปในกรอบ (ไม่ต้องกด Ctrl)
      if (cropId) {
        const d = decos.find((x) => x.id === cropId)
        if (d && d.type === 'image') {
          e.preventDefault()
          const nz = Math.max(1, Math.min(6, cropZoomRef.current * (e.deltaY < 0 ? 1.12 : 1 / 1.12)))
          cropZoomRef.current = nz
          onCrop?.(cropId, d.cropX ?? 0, d.cropY ?? 0, nz)
          return
        }
      }
      if (!e.ctrlKey && !e.metaKey) {
        // สกอลล์เฉย ๆ = เลื่อนมุมมองตอนซูมเข้า (Shift = แนวนอน); พอดีจอไม่มีอะไรให้เลื่อน
        const horiz = e.shiftKey && !e.deltaX
        if (wheelPan.current(horiz ? e.deltaY : e.deltaX, horiz ? 0 : e.deltaY)) e.preventDefault()
        return
      }
      e.preventDefault()
      const f = toSheet(e.clientX, e.clientY)
      if (f) zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, f.x, f.y)
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, center, pad, dieline.width, dieline.height, cropId, decos, onCrop, viewControls])

  const guideTitle = t('ลากเพื่อย้าย — ลากออกนอกแผ่นหรือไปที่ถังขยะเพื่อลบ', 'Drag to move — drag off the sheet or onto the bin to delete')
  const guideCursor = (axis: 'x' | 'y') => (guideVerticalOnScreen(axis) ? 'ew-resize' : 'ns-resize')
  // เส้นไกด์ #154049 เส้นบาง (ผู้ใช้กำหนด 2 ธ.ค. 2026); ลากเข้าเขตลบ = แดง
  const guideStroke = (id: string, x1: number, y1: number, x2: number, y2: number) => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={guideBin?.hot && guideDrag.current?.id === id ? DEL_COLOR : GUIDE_LINE}
      strokeWidth={0.7} vectorEffect="non-scaling-stroke" />
  )
  const guideHandlers = (g: { id: string; axis: 'x' | 'y' }) => ({
    onPointerDown: (e: React.PointerEvent) => startGuideDrag(e, g),
  })
  // รูปที่กำลังครอป (สำหรับแถบควบคุมซูมบนจอ — ใช้ได้ทุกอุปกรณ์ ไม่ต้องมีล้อเมาส์)
  const cropDeco = cropId ? (decos.find((d) => d.id === cropId && d.type === 'image') as ImageEl | undefined) : undefined
  const setCropZoom = (nz: number) => {
    if (!cropDeco) return
    const z = Math.max(1, Math.min(6, nz))
    cropZoomRef.current = z
    onCrop?.(cropDeco.id, cropDeco.cropX ?? 0, cropDeco.cropY ?? 0, z)
  }

  // กล่องพิมพ์แก้ข้อความในที่ — วางทับตำแหน่งข้อความบน blueprint (พิกัดจอเทียบ .bp-canvas)
  const editSrc = editing != null ? decos.find((d) => d.id === editing) : undefined
  const editText = editSrc && editSrc.type === 'text' ? editSrc : undefined
  const editBox = (() => {
    const svg = svgRef.current
    if (!editText || !svg) return null
    const host = svg.parentElement
    const ctm = svg.getScreenCTM()
    if (!host || !ctm) return null
    const toScr = (x: number, y: number) => {
      const p = svg.createSVGPoint()
      p.x = x
      p.y = y
      return p.matrixTransform(ctm)
    }
    const a = toScr(editText.x, editText.y)
    const b = toScr(editText.x + elW(editText), editText.y + elH(editText))
    const hr = host.getBoundingClientRect()
    // ฟอนต์ในกล่องมีขั้นต่ำ 11px (ซูมออกแล้วยังอ่านออก) → ขนาดกล่องคิดจากฟอนต์ที่แสดงจริง
    // ไม่ใช่กรอบบน blueprint ไม่งั้นกล่องแคบกว่าข้อความ ตัวท้ายตกบรรทัดแล้วกล่องเลื่อนไปโชว์แค่บรรทัดนั้น
    const fontSize = Math.max(11, editText.size * ctm.a)
    const k = fontSize / editText.size
    // เผื่อที่ให้ caret + ความต่างเล็กน้อยระหว่าง measureText (canvas) กับการวาดใน textarea
    // กล่องกว้างคงที่: textarea กว้างเท่ากล่อง (ตัดบรรทัดตรงกับ blueprint โดยประมาณ) + เผื่อ caret เล็กน้อย
    const width = editText.boxW ? editText.boxW * k + fontSize * 0.15 : Math.max(80, editText.w * k + fontSize * 0.5)
    // ยึดตามการจัดชิด: ซ้าย = ขอบซ้ายนิ่ง, กลาง = กึ่งกลางนิ่ง, ขวา = ขอบขวานิ่ง → ตัวอักษรทับที่เดิม
    const align = editText.align ?? 'left'
    const x0 = Math.min(a.x, b.x)
    const x1 = Math.max(a.x, b.x)
    const left = align === 'left' ? x0 : align === 'right' ? x1 - width : (x0 + x1 - width) / 2
    return {
      left: left - hr.left,
      top: Math.min(a.y, b.y) - hr.top,
      width,
      height: elH(editText) * k,
      fontSize,
    }
  })()

  const canvasTools = <>
        <button
          type="button"
          className="bp-tool"
          title={showRuler ? t('ซ่อนไม้บรรทัด','Hide ruler') : t('แสดงไม้บรรทัด','Show ruler')}
          aria-label={t('เปิด-ปิดไม้บรรทัด','Toggle ruler')}
          aria-pressed={showRuler}
          onClick={() => setShowRuler((r) => !r)}
        >
          📏
        </button>
        <button
          type="button"
          className="bp-tool"
          title={t('หมุนมุมมอง 90°','Rotate view 90°')}
          aria-label={t('หมุนมุมมองบลูพรินต์ 90 องศา','Rotate blueprint 90 degrees')}
          onClick={() => setRot((r) => (r + 90) % 360)}
        >
          ⟳
        </button>
        <button
          type="button"
          className="bp-tool"
          title={labelsOn ? t('ซ่อนป้ายด้าน','Hide face labels') : t('แสดงป้ายด้าน (หน้า/ข้าง/หลัง)','Show face labels (front/side/back)')}
          aria-label={t('เปิด-ปิดป้ายกำกับด้าน','Toggle face labels')}
          aria-pressed={labelsOn}
          onClick={() => (hasCaptions ? setShowCaptions((s) => !s) : setShowFaces((s) => !s))}
        >
          🏷
        </button>
        {editable && <>
        <button type="button" className="bp-tool" title={t('เพิ่มเส้นไกด์ตั้ง','Add vertical guide')} aria-label={t('เพิ่มเส้นไกด์ตั้ง','Add vertical guide')} onClick={() => addGuide('x')}>
          ￨＋
        </button>
        <button type="button" className="bp-tool" title={t('เพิ่มเส้นไกด์นอน','Add horizontal guide')} aria-label={t('เพิ่มเส้นไกด์นอน','Add horizontal guide')} onClick={() => addGuide('y')}>
          －＋
        </button>
        </>}
  </>

  return (
    <div className="bp-canvas">
    {viewControls && !studio && (
      <div className={`bp-tools${selectedIds.length > 0 ? ' below-topbar' : ''}`}>
        {canvasTools}
        {(onUndo || onRedo) && <span className="bp-tools-sep" />}
        {onUndo && (
          <button type="button" className="bp-tool" title={t('เลิกทำ (Ctrl+Z)','Undo (Ctrl+Z)')} aria-label={t('เลิกทำ','Undo')} aria-disabled={!canUndo && !pen} onClick={undoClick}>
            ↶
          </button>
        )}
        {onRedo && (
          <button type="button" className="bp-tool" title={t('ทำซ้ำ (Ctrl+Shift+Z)','Redo (Ctrl+Shift+Z)')} aria-label={t('ทำซ้ำ','Redo')} aria-disabled={!canRedo && !penFuture.current.length} onClick={redoClick}>
            ↷
          </button>
        )}
        {toolsExtra && <span className="bp-tools-sep" />}
        {toolsExtra}
      </div>
    )}
    {!viewControls && toolsExtra && <div className="bp-tools">{toolsExtra}</div>}
    {viewControls && studio && <>
      <div className="v2-canvas-actions">
        {editable && <div className="v2-history-actions">
          <button type="button" title={t('เลิกทำ', 'Undo')} aria-label={t('เลิกทำ', 'Undo')} disabled={!canUndo && !pen} onClick={undoClick}><img src={studioAssets.imgIconButton17} alt="" /></button>
          <button type="button" title={t('ทำซ้ำ', 'Redo')} aria-label={t('ทำซ้ำ', 'Redo')} disabled={!canRedo && !penFuture.current.length} onClick={redoClick}><img src={studioAssets.imgIconButton18} alt="" /></button>
        </div>}{toolsExtra}
      </div>
      {/* แท่งเครื่องมือมุมมอง — state เอง (ไม่ใช่ <details>) เพื่อให้รายการค่อย ๆ จาง/เลื่อนตอนปิดได้ และโชว์เงารายการตอนชี้ปุ่ม */}
      <div className={`v2-view-tools${viewToolsOpen ? ' open' : ''}`}
        onKeyDown={(e) => { if (e.key === 'Escape' && viewToolsOpen) { e.stopPropagation(); setViewToolsOpen(false) } }}>
        <button type="button" className="v2-view-tools-toggle" aria-expanded={viewToolsOpen} aria-controls={viewToolsId}
          title={t('เครื่องมือมุมมอง', 'View tools')} aria-label={t('เครื่องมือมุมมอง', 'View tools')}
          onClick={() => setViewToolsOpen((v) => !v)}>
          <img src={studioAssets.imgIconButton} alt="" />
        </button>
        <div className="v2-view-tools-list" id={viewToolsId} inert={!viewToolsOpen}>
          <button type="button" aria-pressed={labelsOn} title={labelsOn ? t('ซ่อนป้ายด้าน','Hide face labels') : t('แสดงป้ายด้าน (หน้า/ข้าง/หลัง)','Show face labels (front/side/back)')}
            aria-label={t('เปิด-ปิดป้ายกำกับด้าน','Toggle face labels')} onClick={() => (hasCaptions ? setShowCaptions((v) => !v) : setShowFaces((v) => !v))}>
            <Captions aria-hidden />
          </button>
          <button type="button" title={t('หมุนมุมมอง 90°','Rotate view 90°')} aria-label={t('หมุนมุมมองบลูพรินต์ 90 องศา','Rotate blueprint 90 degrees')}
            onClick={() => setRot((r) => (r + 90) % 360)}>
            <RotateCcwSquare aria-hidden />
          </button>
          {editable && onMultiSelectToggle && <>
            <span className="v2-view-tools-sep" />
            <button type="button" className="v2-view-tools-multi" aria-pressed={multiSelectOn ?? multiSelect} title={t('เลือกหลายรายการ', 'Multiple selection')}
              aria-label={t('โหมดเลือกหลายรายการ', 'Multiple selection mode')} onClick={onMultiSelectToggle}>
              <SquareDashed aria-hidden />
            </button>
          </>}
          <span className="v2-view-tools-sep" />
          <button type="button" aria-pressed={showGrid} title={t('กริด','Grid')} aria-label={t('เปิด-ปิดกริด', 'Toggle grid')} onClick={() => setShowGrid((g) => !g)}>
            <Grid3x3 aria-hidden />
          </button>
          <button type="button" aria-pressed={showRuler} title={showRuler ? t('ซ่อนไม้บรรทัด','Hide ruler') : t('แสดงไม้บรรทัด','Show ruler')}
            aria-label={t('เปิด-ปิดไม้บรรทัด','Toggle ruler')} onClick={() => setShowRuler((r) => !r)}>
            <Ruler aria-hidden />
          </button>
          {editable && <>
            <span className="v2-view-tools-sep" />
            <button type="button" title={t('เพิ่มเส้นไกด์ตั้ง','Add vertical guide')} aria-label={t('เพิ่มเส้นไกด์ตั้ง','Add vertical guide')} onClick={() => addGuide('x')}>
              <PanelLeftDashed aria-hidden />
            </button>
            <button type="button" title={t('เพิ่มเส้นไกด์นอน','Add horizontal guide')} aria-label={t('เพิ่มเส้นไกด์นอน','Add horizontal guide')} onClick={() => addGuide('y')}>
              <PanelBottomDashed aria-hidden />
            </button>
            <button type="button" role="switch" className="v2-view-tools-switch" aria-checked={guidesVisible}
              title={guidesVisible ? t('ซ่อนเส้นไกด์','Hide guides') : t('แสดงเส้นไกด์','Show guides')}
              aria-label={t('แสดงเส้นไกด์','Show guides')} onClick={() => setGuidesVisible((v) => !v)}>
              <span aria-hidden />
            </button>
          </>}
        </div>
      </div>
    </>}
    <svg
      ref={svgRef}
      className={`dieline-svg${zoom > 1 ? ' zoomed' : ''}${spacePan ? ' grabbable' : ''}${penMode ? ' pen' : ''}`}
      viewBox={`${viewCx - vw / 2} ${viewCy - vh / 2} ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      onPointerMove={onMoveEvt}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      // กดพื้นที่ว่าง = เริ่ม pan / คลิกเปล่า = ยกเลิกการเลือก
      onPointerDown={onBgDown}
      // พินช์สองนิ้ว: ติดตามที่ capture phase (ทำงานก่อน handler ของ artwork ที่ stopPropagation)
      onPointerDownCapture={onDownCapture}
      onPointerMoveCapture={pinchMove}
      onPointerUpCapture={pinchUp}
      onPointerCancelCapture={pinchUp}
    >
      {/* rotor: หมุนเนื้อหาทั้งหมดรอบจุดกึ่งกลางแผ่น (พิกัดแผ่นคลี่ไม่เปลี่ยน — toSheet ถอดหมุนให้) */}
      <g transform={rot ? `rotate(${rot} ${dieline.width / 2} ${dieline.height / 2})` : undefined}>
      <rect ref={sheetBoxRef} x={0} y={0} width={dieline.width} height={dieline.height} fill="none" stroke="none" pointerEvents="none" />
      {stock && !clearFilm && <StockUnderlay dieline={dieline} color={stock.color} surface={stock.surface} />}
      {clearFilm && (
        <g className="clear-film" pointerEvents="none">
          <defs>
            <pattern id="bp-clear" width={4} height={4} patternUnits="userSpaceOnUse">
              <rect width={4} height={4} fill="#ffffff" />
              <rect width={2} height={2} fill="#dfe6ea" />
              <rect x={2} y={2} width={2} height={2} fill="#dfe6ea" />
            </pattern>
          </defs>
          {dieline.panels.map((p, i) => (
            <path key={i} d={panelD(p)} fillRule="evenodd" clipRule="evenodd" fill="url(#bp-clear)" />
          ))}
        </g>
      )}
      {fillImage ? (
        <g className="fill" pointerEvents="none" opacity={fillImage.opacity ?? 1}>
          <defs>
            <clipPath id="bp-fillclip" clipPathUnits="userSpaceOnUse">
              {dieline.panels.map((p, i) => (
                <path key={i} d={panelD(p)} fillRule="evenodd" clipRule="evenodd" />
              ))}
            </clipPath>
          </defs>
          {(() => {
            const box = panelsBBox(dieline)
            const r = fillImageRect(box, fillImage)
            const cx = (box.x0 + box.x1) / 2
            const cy = (box.y0 + box.y1) / 2
            return (
              // clip บน <g> ชั้นนอก (ไม่หมุน) แล้วหมุนเฉพาะ <image> ข้างใน
              <g clipPath="url(#bp-fillclip)">
                <image
                  href={fillImage.src}
                  x={r.x}
                  y={r.y}
                  width={r.w}
                  height={r.h}
                  preserveAspectRatio="none"
                  transform={fillImage.rot ? `rotate(${fillImage.rot} ${cx} ${cy})` : undefined}
                />
              </g>
            )
          })()}
        </g>
      ) : (
        (fillColor || fillGrad) && (
          <g className="fill" pointerEvents="none">
            {fillGrad && <defs dangerouslySetInnerHTML={{ __html: fillGradSVGDef(fillGrad, fillGradId, panelsBBox(dieline)) }} />}
            {dieline.panels.map((p, i) => (
              <path key={i} d={panelD(p)} fillRule="evenodd" clipRule="evenodd" fill={fillGrad ? `url(#${fillGradId})` : fillColor ?? undefined} />
            ))}
          </g>
        )
      )}
      {showGrid && (
        <g className="grid" filter={markFilter} pointerEvents="none">
          {/* เส้นกริดทุก 10 มม. เน้นทุก 50 มม. นับจากมุมซ้ายล่างของแผ่น (ตรงกับไม้บรรทัด);
              เปิดไม้บรรทัด = เส้นตั้งยาวลงถึงแถวตัวเลขล่าง เส้นนอนยาวไปถึงคอลัมน์ตัวเลขซ้าย (หยุดที่ขอบในของตัวเลข ไม่ทับตัวเลข)
              และยื่นด้านบน/ขวาระยะเดียวกัน */}
          {gridTicks(dieline.width).map((x) => (
            <line
              key={`gx${x}`}
              x1={x}
              y1={showRuler ? gridTop : 0}
              x2={x}
              y2={showRuler ? rulerBottom : dieline.height}
              stroke={x % 50 === 0 ? '#c0b9a4' : '#e4dfd1'}
              strokeWidth={x % 50 === 0 ? 0.7 : 0.4}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {gridTicks(dieline.height).map((v) => (
            <line
              key={`gy${v}`}
              x1={showRuler ? rulerLeft : 0}
              y1={dieline.height - v}
              x2={showRuler ? gridRight : dieline.width}
              y2={dieline.height - v}
              stroke={v % 50 === 0 ? '#c0b9a4' : '#e4dfd1'}
              strokeWidth={v % 50 === 0 ? 0.7 : 0.4}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      )}
      <g filter={markFilter}>
      {dieline.segments.map((s, i) => (sheetMarks || s.kind !== 'crease') && (
        <path
          key={i}
          d={s.d}
          fill="none"
          stroke={s.kind === 'cut' ? '#43403a' : '#12876a'}
          strokeWidth={s.kind === 'cut' ? 1.2 : 1}
          strokeDasharray={s.kind === 'crease' ? '3.5 2.5' : undefined}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      </g>

      {decos.filter((d) => !d.hidden).map((d) => {
        const w = elW(d)
        const h = elH(d)
        const c = elCenter(d)
        const sel = selectedIds.includes(d.id)
        return (
          <g
            key={d.id}
            data-id={d.id}
            className={`deco${sel ? ' selected' : ''}${active && sel ? ' dragging' : ''}${d.locked ? ' locked' : ''}`}
            transform={`rotate(${d.rot} ${c.x} ${c.y})`}
            onPointerDown={(e) => startMove(e, d)}
            onDoubleClick={(e) => {
              if (d.type === 'text' && editable && !d.locked) {
                e.stopPropagation()
                onSelect?.(d.id, false)
                setEditing(d.id)
              } else if (d.type === 'image' && editable && !d.locked && onCrop) {
                // ดับเบิลคลิกรูป = เข้าโหมดครอป (ลากเลื่อน/สกอลล์ซูมรูปในกรอบ)
                e.stopPropagation()
                onSelect?.(d.id, false)
                cropZoomRef.current = (d as ImageEl).cropZoom ?? 1
                setCropId(d.id)
              }
              // เส้นวาด: ดับเบิลคลิกตรวจเองใน startMove — pointerdown จับ pointer ไว้ลาก เบราว์เซอร์จึงไม่ส่ง click/dblclick
            }}
          >
            {cropId === d.id && d.type === 'image' ? (
              // โหมดครอป: โชว์รูปเต็ม (ส่วนล้น) จาง ๆ + รูปในกรอบชัด + ขอบกรอบ; ลากเพื่อเลื่อนรูป
              (() => {
                const cover = imageCoverRect(d as ImageEl)
                return (
                  <>
                    <image href={d.src} x={cover.x} y={cover.y} width={cover.w} height={cover.h} preserveAspectRatio="none" opacity={0.3} />
                    <DecoBody e={d} />
                    <rect x={d.x} y={d.y} width={w} height={h} fill="transparent" stroke={SEL_COLOR} strokeWidth={1.3} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />
                    <text x={d.x + w / 2} y={d.y - 2.5} textAnchor="middle" fontSize={5} fontWeight={600} fill={SEL_COLOR} stroke="none" pointerEvents="none">
                      {t('ลากเลื่อน · สกอลล์ซูม','Drag to move · scroll to zoom')}
                    </text>
                  </>
                )
              })()
            ) : isCutout(d) ? (
              // รูเจาะ: ไม่พิมพ์หมึก — เจาะได้ = พื้นที่คลิกใส (เส้นตัด+ลายรูอยู่ชั้น cutout-holes), เจาะไม่ได้ = เส้นประแดง
              <CutoutBody e={d} ok={cutouts?.get(d.id) === 'ok'} sw={hpx(LINE_HIT_PX)} />
            ) : (
              <DecoBody e={d} />
            )}
            {/* รูปที่ถูกครอป/ใส่กรอบจะคลิกได้เฉพาะพื้นที่ที่เห็น — เพิ่มพื้นที่จับใส (โปร่งใสแต่รับคลิก)
                คลุมทั้งกรอบ เพื่อให้เลือก/ลาก/ย่อได้จากทั้งกล่องเหมือนรูปปกติ */}
            {d.type === 'image' && cropId !== d.id && <rect x={d.x} y={d.y} width={w} height={h} fill="transparent" />}
            {/* เส้นตรง/เส้นปากกา/รูปทรงที่ไม่มีพื้น: เส้นใสหนา LINE_HIT_PX บนจอทับตัวเส้น ให้คลิกเลือก/ลากได้ง่าย (ไม่ไปถึงไฟล์ส่งออก) */}
            {d.type === 'shape' && d.shape === 'line' && (
              <line className="line-hit" x1={d.x} y1={c.y} x2={d.x + w} y2={c.y} stroke="transparent" strokeWidth={Math.max(d.strokeW, hpx(LINE_HIT_PX))} strokeLinecap="round" />
            )}
            {d.type === 'path' && !isCutout(d) && !(d.closed && (d.fill !== 'none' || d.grad)) && (
              <path className="line-hit" d={pathDataString(d, pathAbsMap(d))} transform={flipTransform(d).trim() || undefined} fill={d.closed ? 'transparent' : 'none'} fillRule={d.subpaths?.length ? 'evenodd' : undefined} stroke="transparent" strokeWidth={Math.max(d.strokeW, hpx(LINE_HIT_PX))} strokeLinecap="round" strokeLinejoin="round" />
            )}
            {d.type === 'shape' && d.shape !== 'line' && !isCutout(d) && d.fill === 'none' && !d.grad && (
              <ShapeOutlineHit e={d} sw={Math.max(d.strokeW, hpx(LINE_HIT_PX))} />
            )}
            {/* ตารางโภชนาการที่ปิดพื้นขาว: รับคลิกทั้งกรอบ ไม่ใช่แค่เส้น/ตัวอักษร (T7 รายงานกระปุกโลหะ 25 ธ.ค. 2026) */}
            {d.type === 'nutrition' && d.paper === false && <rect x={d.x} y={d.y} width={w} height={h} fill="transparent" />}
            {/* ข้อความรับคลิกทั้งกรอบ (ไม่ใช่แค่เส้นอักษร) — จำเป็นกับเอฟเฟกต์กลวง/ซ้อนเหลื่อมที่ตัวอักษรไม่มีพื้น */}
            {d.type === 'text' && (() => {
              const f = localFrame(d)
              return <rect x={c.x + f.x} y={c.y + f.y} width={f.w} height={f.h} fill="transparent" />
            })()}
            {d.type === 'image' && cropId !== d.id && lowResDpi?.has(d.id) && (
              <LowResBadge x={d.x} y={d.y} fs={badgeFs} text={`⚠ ${lowResDpi.get(d.id)} dpi`} />
            )}
          </g>
        )
      })}
      {/* รูเจาะจากรูปทรง: วัสดุตรงนั้นหายไป → ลายเส้นทแยงทับลายทุกชั้นใต้รู + เส้นตัดซ้ำ (ลายของชิ้นอื่นบังเส้นตัดของแผ่นไว้) */}
      {cutoutHoles.length > 0 && (
        <g className="cutout-holes" filter={markFilter} pointerEvents="none">
          <defs>
            <pattern id={holeId} width={2.4} height={2.4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={2.4} height={2.4} fill="#eef1f2" />
              <line x1={0} y1={0} x2={0} y2={2.4} stroke="#b9c6c9" strokeWidth={0.5} />
            </pattern>
          </defs>
          <path d={cutoutHoles} fill={`url(#${holeId})`} fillRule="evenodd" stroke="#43403a" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
        </g>
      )}
      {/* กรอบเลือก + มือจับ (หมุน/ย่อขยาย/ลบ/จุดเส้น) เป็นชั้นบนสุดแยกจากตัวชิ้น — ไม่งั้นชิ้นที่อยู่เลเยอร์บนกว่าบังมือจับ
          (ผู้ใช้แจ้ง 5 ธ.ค. 2026); transform เดียวกับชิ้น และลากย้ายเลื่อนตามผ่าน dragPreview (g.deco-handles[data-id]) */}
      {decos.filter((d) => !d.hidden && selectedIds.includes(d.id) && cropId !== d.id).map((d) => {
        // กรอบตามรูปจริง (เส้นวาดรวมส่วนโค้ง / อักษรโค้งรวมตัวอักษร) — กลุ่มนี้หมุนรอบกึ่งกลางชิ้นเหมือนตัวชิ้น
        const { w, h, ...lf } = localFrame(d)
        const c = elCenter(d)
        const fx = c.x + lf.x
        const fy = c.y + lf.y
        // ก้านหมุน/กากบาทลบ โชว์เฉพาะตอนเลือกชิ้นเดียว — โหมดเลือกหลายรายการ (ขั้นเลือก) ขยับ/ย่อ/หมุนไม่ได้ จึงไม่มีมือจับ
        const single = selectedIds.length === 1 && !multiSelect
        const handleY = fy - hpx(ROT_GAP_PX) // ก้านหมุนเหนือกล่อง (ระยะคงที่บนจอ)
        // พื้นที่กดของมุมหดลงเมื่อกล่องเล็กบนจอ (≥ ขนาดที่เห็น) — เหลือที่ให้มือจับกลางขอบของข้อความบรรทัดเดียว
        // มือจับกินเข้าในตัวชิ้นได้ไม่เกิน ¼ ของด้านสั้น — ชิ้นเล็กมือจับเล็กลงและขยับออกนอกกรอบ เหลือตัวชิ้นให้เห็น/กดได้ (U16)
        const inward = (sideMm: number) => Math.min(HANDLE_HIT_PX, (sideMm * (pxPerMm || 1)) / 4)
        const cornerIn = inward(Math.min(w, h))
        const cornerVis = Math.min(HANDLE_PX, Math.max(HANDLE_MIN_PX, cornerIn))
        const cornerOut = Math.max(0, cornerVis - cornerIn)
        const cornerHitPx = Math.min(HANDLE_HIT_PX, Math.max(HANDLE_PX + 1, (Math.min(w, h) * (pxPerMm || 1)) / 4))
        if (d.type === 'shape' && d.shape === 'line') {
          // เส้นตรง: ไม่มีกรอบ/ก้านหมุน/มุมย่อขยาย — มีแค่จุดปลายสองจุด (ลากเปลี่ยนความยาว+มุมในครั้งเดียว)
          const ends = [d.x, d.x + w] as const
          return (
            <g key={d.id} data-id={d.id} className="deco-handles line-ends" transform={`rotate(${d.rot} ${c.x} ${c.y})`}>
              {ends.map((hx, i) =>
                editable && single && onLineEnds && !d.locked ? (
                  <g key={i} style={{ cursor: 'move' }} onPointerDown={(e) => startLineEnd(e, d, i as 0 | 1)}>
                    <circle cx={hx} cy={c.y} r={hpx(HANDLE_HIT_PX)} fill="transparent" />
                    <circle className="line-end" cx={hx} cy={c.y} r={hpx(HANDLE_PX + 1)} fill={HANDLE_FILL} stroke={SEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                  </g>
                ) : (
                  // เลือกหลายชิ้น/ล็อก: จุดปลายให้เห็นว่าเลือกอยู่ แต่ลากไม่ได้
                  <circle key={i} cx={hx} cy={c.y} r={hpx(HANDLE_PX)} fill={HANDLE_FILL} stroke={SEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                ),
              )}
            </g>
          )
        }
        return (
          <g key={d.id} data-id={d.id} className="deco-handles" transform={`rotate(${d.rot} ${c.x} ${c.y})`}>
              <>
                <rect
                  x={fx}
                  y={fy}
                  width={w}
                  height={h}
                  fill="none"
                  stroke={SEL_COLOR}
                  strokeWidth={1}
                  strokeDasharray="4 3"
                  vectorEffect="non-scaling-stroke"
                pointerEvents="none"
                  />
                {editable && single && pointEdit !== d.id && !d.locked && (
                  <g className="rot-handle" onPointerDown={(e) => startRotate(e, d)}>
                    <line
                      x1={fx + w / 2}
                      y1={fy}
                      x2={fx + w / 2}
                      y2={handleY}
                      stroke={SEL_COLOR}
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle cx={fx + w / 2} cy={handleY} r={hpx(HANDLE_HIT_PX)} fill="transparent" />
                    <circle cx={fx + w / 2} cy={handleY} r={hpx(ROT_R_PX)} fill={HANDLE_FILL} stroke={SEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                  </g>
                )}
                {/* มือจับ 4 มุม — ลากย่อ-ขยาย (มุมตรงข้ามตรึง) */}
                {editable && single && pointEdit !== d.id && onResize && !d.locked &&
                  (
                    [
                      ['nw', fx, fy],
                      ['ne', fx + w, fy],
                      ['sw', fx, fy + h],
                      ['se', fx + w, fy + h],
                    ] as const
                  ).map(([corner, hx, hy]) => {
                    const sx = corner === 'nw' || corner === 'sw' ? -1 : 1
                    const sy = corner === 'nw' || corner === 'ne' ? -1 : 1
                    const vx = hx + sx * hpx(cornerOut)
                    const vy = hy + sy * hpx(cornerOut)
                    return (
                    <g key={corner} style={{ cursor: corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize' }} onPointerDown={(e) => startResize(e, d, corner)}>
                      <rect x={hx - hpx(sx < 0 ? HANDLE_HIT_PX : cornerIn)} y={hy - hpx(sy < 0 ? HANDLE_HIT_PX : cornerIn)} width={hpx(HANDLE_HIT_PX + cornerIn)} height={hpx(HANDLE_HIT_PX + cornerIn)} fill="transparent" />
                      <rect
                        className="resize-handle"
                        x={vx - hpx(cornerVis)}
                        y={vy - hpx(cornerVis)}
                        width={hpx(cornerVis * 2)}
                        height={hpx(cornerVis * 2)}
                        fill={HANDLE_FILL}
                        stroke={SEL_COLOR}
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                      />
                    </g>
                    )
                  })}
                {/* มือจับกลางขอบ — ปรับกว้าง/สูงแกนเดียวอิสระ (รูปทรง/เส้นวาด/รูปที่ไม่ล็อกสัดส่วน);
                    ซ่อนเมื่อด้านนั้นสั้นบนจอจนมือจับจะชนมุม */}
                {editable && single && pointEdit !== d.id && onResize && !d.locked
                  && ((d.type === 'text' && !isCurvedText(d)) || (resizeAspect == null && ((d.type === 'shape' && d.shape !== 'line') || d.type === 'path' || d.type === 'image'))) &&
                  (
                    [
                      ['n', fx + w / 2, fy],
                      ['s', fx + w / 2, fy + h],
                      ['w', fx, fy + h / 2],
                      ['e', fx + w, fy + h / 2],
                    ] as const
                  )
                    // ข้อความ: ซ้าย-ขวา = ความกว้างกล่อง (ตัดบรรทัดเอง) — ไม่มีบน-ล่าง ความสูงตามจำนวนบรรทัด
                    .filter(([edge]) => d.type !== 'text' || EDGE_AXIS[edge] === 'x')
                    .map(([edge, hx, hy]) => {
                      const along = EDGE_AXIS[edge] === 'y' // n/s = แถบแนวนอน
                      // ที่ว่างตามแนวขอบจากกึ่งกลางถึงพื้นที่กดของมุม — แถบหดสั้นลงตามที่ว่าง (ข้อความเตี้ย ๆ ก็ยังมี)
                      // และพื้นที่กดไม่เกินเข้าไปในพื้นที่ของมุม
                      const room = (along ? w : h) / 2 - hpx(cornerHitPx)
                      if (room < hpx(EDGE_MIN_GAP_PX)) return null
                      const long = Math.max(hpx(EDGE_MIN_VISIBLE_PX), Math.min(hpx(EDGE_LONG_PX), room))
                      const hw = along ? long : hpx(EDGE_SHORT_PX)
                      const hh = along ? hpx(EDGE_SHORT_PX) : long
                      // แกนตั้งฉากกับขอบ: เข้าในตัวชิ้นไม่เกิน ¼ เช่นเดียวกับมุม
                      const edgeIn = inward(along ? h : w)
                      const out = edge === 'n' || edge === 'w' ? -1 : 1
                      const shift = out * hpx(Math.max(0, EDGE_SHORT_PX - edgeIn))
                      const ex = along ? hx : hx + shift
                      const ey = along ? hy + shift : hy
                      const hitA = hpx(out < 0 ? HANDLE_HIT_PX : edgeIn) // จากขอบไปทางซ้าย/บน
                      const hitLen = hpx(HANDLE_HIT_PX + edgeIn)
                      return (
                        <g key={edge} style={{ cursor: along ? 'ns-resize' : 'ew-resize' }} onPointerDown={(e) => startResize(e, d, edge)}>
                          <rect x={along ? hx - room : hx - hitA} y={along ? hy - hitA : hy - room} width={along ? room * 2 : hitLen} height={along ? hitLen : room * 2} fill="transparent" />
                          <rect
                            className="resize-edge"
                            x={ex - hw}
                            y={ey - hh}
                            width={hw * 2}
                            height={hh * 2}
                            rx={hpx(EDGE_SHORT_PX)}
                            fill={HANDLE_FILL}
                            stroke={SEL_COLOR}
                            strokeWidth={1}
                            vectorEffect="non-scaling-stroke"
                          />
                        </g>
                      )
                    })}
                {editable && single && pointEdit !== d.id && onRemove && !d.locked && !delHidden(d, fx, fy, w, h) && (
                  // กากบาทลบ — เยื้องออกนอกมุมขวาบนเล็กน้อยให้พ้นมือจับปรับขนาด
                  <g
                    className="del-handle"
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      e.preventDefault()
                      onRemove(d.id)
                    }}
                  >
                    {(() => {
                      // อยู่มุมขวาบน "บนจอ" เสมอ ไม่หมุนตามชิ้น/มุมมอง (ผู้ใช้ขอ 21 ธ.ค. 2026): มุมขวาบนของกรอบตั้งตรงที่ครอบกล่องหลังหมุน
                      // แล้วแปลงกลับเป็นพิกัดในกลุ่มที่หมุนอยู่ — กากบาทหมุนกลับให้ตั้งตรง
                      const { x: dx, y: dy } = delHandlePos(fx, fy, w, h, d.rot + rot, hpx(DEL_GAP_PX))
                      const r = hpx(DEL_R_PX)
                      const k = r * 0.5
                      return (
                        <>
                          <circle cx={dx} cy={dy} r={hpx(HANDLE_HIT_PX + 1)} fill="transparent" />
                          <circle cx={dx} cy={dy} r={r} fill={HANDLE_FILL} stroke={DEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                          <g transform={d.rot + rot ? `rotate(${-(d.rot + rot)} ${dx} ${dy})` : undefined}>
                            <line x1={dx - k} y1={dy - k} x2={dx + k} y2={dy + k} stroke={DEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                            <line x1={dx - k} y1={dy + k} x2={dx + k} y2={dy - k} stroke={DEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                          </g>
                        </>
                      )
                    })()}
                  </g>
                )}
                {pointEdit === d.id && (
                  <text x={fx + w / 2} y={fy - hpx(10)} textAnchor="middle" fontSize={hpx(11)} fontWeight={600} fill={SEL_COLOR} stroke="none" pointerEvents="none">
                    {t('แก้จุด · ดับเบิลคลิกเส้นเพิ่มจุด · ดับเบิลคลิกจุดสลับมุม/โค้ง · Delete ลบจุด · Esc ออก', 'Edit points · double-click line to add · double-click point for corner/curve · Delete removes · Esc exits')}
                  </text>
                )}
                {/* แก้จุด path ทีละจุด — จุด anchor (เหลี่ยม) + แขน bezier (กลม) */}
                {d.type === 'path' && pointEdit === d.id && editable && single && !d.locked && !penMode && pathPointEditable(d) &&
                  d.anchors.map((a, i) => {
                    const ap = nAbsLocal(d, a.nx, a.ny)
                    return (
                      <g key={`ae${i}`} className="anchor-edit">
                        {a.ox != null && a.oy != null && (
                          <>
                            <line x1={ap.x} y1={ap.y} x2={nAbsLocal(d, a.ox, a.oy).x} y2={nAbsLocal(d, a.ox, a.oy).y} stroke={SEL_COLOR} strokeWidth={0.8} vectorEffect="non-scaling-stroke" opacity={0.6} />
                            <circle cx={nAbsLocal(d, a.ox, a.oy).x} cy={nAbsLocal(d, a.ox, a.oy).y} r={hpx(ANCHOR_PX)} fill={HANDLE_FILL} stroke={SEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" style={{ cursor: 'move' }} onPointerDown={(e) => startHandleDrag(e, d, i, 'o')} />
                          </>
                        )}
                        {a.ix != null && a.iy != null && (
                          <>
                            <line x1={ap.x} y1={ap.y} x2={nAbsLocal(d, a.ix, a.iy).x} y2={nAbsLocal(d, a.ix, a.iy).y} stroke={SEL_COLOR} strokeWidth={0.8} vectorEffect="non-scaling-stroke" opacity={0.6} />
                            <circle cx={nAbsLocal(d, a.ix, a.iy).x} cy={nAbsLocal(d, a.ix, a.iy).y} r={hpx(ANCHOR_PX)} fill={HANDLE_FILL} stroke={SEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" style={{ cursor: 'move' }} onPointerDown={(e) => startHandleDrag(e, d, i, 'i')} />
                          </>
                        )}
                        {selAnchor === i && (
                          <rect className="anchor-selected" x={ap.x - hpx(ANCHOR_PX * 1.9)} y={ap.y - hpx(ANCHOR_PX * 1.9)} width={hpx(ANCHOR_PX * 3.8)} height={hpx(ANCHOR_PX * 3.8)} fill="none" stroke={SEL_COLOR} strokeWidth={1.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                        )}
                        <rect x={ap.x - hpx(ANCHOR_PX)} y={ap.y - hpx(ANCHOR_PX)} width={hpx(ANCHOR_PX * 2)} height={hpx(ANCHOR_PX * 2)} fill={i === 0 ? HANDLE_FILL : SEL_COLOR} stroke={SEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" style={{ cursor: 'move' }} onPointerDown={(e) => startAnchorDrag(e, d, i)} />
                      </g>
                    )
                  })}
              </>
          </g>
        )
      })}
      {fillLowDpi != null && (() => {
        const b = panelsBBox(dieline)
        return <LowResBadge x={b.x0} y={b.y0} fs={badgeFs} text={`⚠ ${t('รูปพื้น', 'Background')} ${fillLowDpi} dpi`} />
      })()}

      {penMode && penHover && (
        // เครื่องหมายเล็ง (กากบาท) ตามเมาส์ — เห็นชัดว่ากำลังอยู่โหมดปากกา
        <g className="pen-cursor" pointerEvents="none">
          <line x1={penHover.x - 4} y1={penHover.y} x2={penHover.x + 4} y2={penHover.y} stroke="#555" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <line x1={penHover.x} y1={penHover.y - 4} x2={penHover.x} y2={penHover.y + 4} stroke="#555" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <circle cx={penHover.x} cy={penHover.y} r={1.6} fill="none" stroke="#555" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        </g>
      )}

      {penMode && !pen && penEnds.length > 0 && (
        // ปลายเส้นเปิดที่วาดต่อได้ — คลิกที่วงนี้เพื่อวาดต่อ
        <g className="pen-ends" pointerEvents="none">
          {penEnds.map((en) => (
            <circle key={`${en.id}-${en.first ? 0 : 1}`} cx={en.x} cy={en.y} r={hpx(4)} fill={HANDLE_FILL} stroke={SEL_COLOR} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
          ))}
          {(() => {
            const j = penHover?.join
            const en = j && penEnds.find((o) => o.id === j.id && o.first === j.first)
            if (!en) return null
            // ชี้อยู่ในระยะวาดต่อ: วงทึบ + คำบอก (ตั้งตรงบนจอเสมอแม้หมุนมุมมอง)
            return <g className="pen-join">
              <circle cx={en.x} cy={en.y} r={hpx(PEN_CLOSE_PX)} fill={SEL_COLOR} fillOpacity={0.15} stroke={SEL_COLOR} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
              <circle cx={en.x} cy={en.y} r={hpx(5)} fill={SEL_COLOR} stroke={HANDLE_FILL} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
              <g transform={rot ? `rotate(${-rot} ${en.x} ${en.y})` : undefined}>
                <text x={en.x} y={en.y - hpx(18)} textAnchor="middle" fontSize={hpx(12)} fontWeight={600} fill={SEL_COLOR} stroke="#ffffff" strokeWidth={hpx(3)} strokeLinejoin="round" paintOrder="stroke">
                  {t('วาดต่อจากเส้นเดิม · กด Alt เพื่อเริ่มเส้นใหม่', 'Continue this line · hold Alt to start a new one')}
                </text>
              </g>
            </g>
          })()}
        </g>
      )}

      {penMode && pen && pen.length > 0 && (() => {
        let d = `M ${pen[0].x} ${pen[0].y}`
        for (let i = 1; i < pen.length; i++) {
          const pv = pen[i - 1]
          const cu = pen[i]
          const o = pv.ox != null ? [pv.ox, pv.oy!] : null
          const n = cu.ix != null ? [cu.ix, cu.iy!] : null
          if (o || n) {
            const [ox, oy] = o ?? [pv.x, pv.y]
            const [ix, iy] = n ?? [cu.x, cu.y]
            d += ` C ${ox} ${oy} ${ix} ${iy} ${cu.x} ${cu.y}`
          } else d += ` L ${cu.x} ${cu.y}`
        }
        const last = pen[pen.length - 1]
        return (
          <g className="pen-preview" pointerEvents="none">
            <path d={d} fill="none" stroke={SEL_COLOR} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
            {penHover?.close && (() => {
              // คลิกตรงนี้ = ปิดรูป: แสดงช่วงปิดจริง (รวมแขนโค้งของจุดแรก) + พื้นรูปจาง ๆ ก่อนคลิก
              const f = pen[0]
              const seg = `C ${last.ox ?? last.x} ${last.oy ?? last.y} ${f.ix ?? f.x} ${f.iy ?? f.y} ${f.x} ${f.y}`
              return <g className="pen-close">
                <path d={`${d} ${seg} Z`} fill={SEL_COLOR} fillOpacity={0.12} stroke="none" />
                <path d={`M ${last.x} ${last.y} ${seg}`} fill="none" stroke={SEL_COLOR} strokeWidth={1.4} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
                <circle cx={f.x} cy={f.y} r={hpx(7)} fill="none" stroke={SEL_COLOR} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
              </g>
            })()}
            {penHover && !penHover.close && (
              <path
                d={
                  last.ox != null
                    ? `M ${last.x} ${last.y} C ${last.ox} ${last.oy} ${penHover.x} ${penHover.y} ${penHover.x} ${penHover.y}`
                    : `M ${last.x} ${last.y} L ${penHover.x} ${penHover.y}`
                }
                fill="none"
                stroke={SEL_COLOR}
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.6}
                vectorEffect="non-scaling-stroke"
              />
            )}
            {pen.map((a, i) =>
              a.ox != null ? (
                <g key={`h${i}`} opacity={0.55}>
                  <line x1={a.x} y1={a.y} x2={a.ox} y2={a.oy} stroke={SEL_COLOR} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
                  <line x1={a.x} y1={a.y} x2={a.ix} y2={a.iy} stroke={SEL_COLOR} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
                  <circle cx={a.ox} cy={a.oy} r={1.6} fill={SEL_COLOR} vectorEffect="non-scaling-stroke" />
                  <circle cx={a.ix} cy={a.iy} r={1.6} fill={SEL_COLOR} vectorEffect="non-scaling-stroke" />
                </g>
              ) : null,
            )}
            {pen.map((a, i) => (
              <circle
                key={`p${i}`}
                cx={a.x}
                cy={a.y}
                r={2.4}
                fill={i === 0 ? HANDLE_FILL : SEL_COLOR}
                stroke={SEL_COLOR}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
        )
      })()}

      {pickBox && (
        <rect className="pick-box" x={pickBox.x0} y={pickBox.y0} width={pickBox.x1 - pickBox.x0} height={pickBox.y1 - pickBox.y0}
          fill="none" stroke={SEL_COLOR} strokeWidth={1.2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
      )}
      {groupBox && (
        <g className="group-box">
          <rect x={groupBox.x0} y={groupBox.y0} width={groupBox.x1 - groupBox.x0} height={groupBox.y1 - groupBox.y0} fill="none" stroke={SEL_COLOR} strokeWidth={1.2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          <g className="rot-handle" onPointerDown={startGroupRotate}>
            <line x1={(groupBox.x0 + groupBox.x1) / 2} y1={groupBox.y0} x2={(groupBox.x0 + groupBox.x1) / 2} y2={groupBox.y0 - hpx(ROT_GAP_PX)} stroke={SEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <circle cx={(groupBox.x0 + groupBox.x1) / 2} cy={groupBox.y0 - hpx(ROT_GAP_PX)} r={hpx(HANDLE_HIT_PX)} fill="transparent" />
            <circle cx={(groupBox.x0 + groupBox.x1) / 2} cy={groupBox.y0 - hpx(ROT_GAP_PX)} r={hpx(ROT_R_PX)} fill={HANDLE_FILL} stroke={SEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          </g>
          {(
            [
              ['nw', groupBox.x0, groupBox.y0],
              ['ne', groupBox.x1, groupBox.y0],
              ['sw', groupBox.x0, groupBox.y1],
              ['se', groupBox.x1, groupBox.y1],
            ] as const
          ).map(([corner, hx, hy]) => (
            <g key={corner} className="group-handle" style={{ cursor: corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize' }} onPointerDown={(e) => startGroupScale(e, corner)}>
              <rect x={hx - hpx(HANDLE_HIT_PX)} y={hy - hpx(HANDLE_HIT_PX)} width={hpx(HANDLE_HIT_PX * 2)} height={hpx(HANDLE_HIT_PX * 2)} fill="transparent" />
              <rect className="resize-handle" x={hx - hpx(HANDLE_PX)} y={hy - hpx(HANDLE_PX)} width={hpx(HANDLE_PX * 2)} height={hpx(HANDLE_PX * 2)} fill={HANDLE_FILL} stroke={SEL_COLOR} strokeWidth={1} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </g>
      )}
      {marquee && (
        <rect className="marquee" x={marquee.x0} y={marquee.y0} width={marquee.x1 - marquee.x0} height={marquee.y1 - marquee.y0} fill="rgba(31, 135, 120, 0.08)" stroke={SEL_COLOR} strokeWidth={1} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" pointerEvents="none" />
      )}
      {(active || penMode) && (snap.vx !== null || snap.vy !== null) && (
        <g className="snap-lines" pointerEvents="none">
          {snap.vx !== null && (
            <line
              x1={snap.vx}
              y1={-pad}
              x2={snap.vx}
              y2={dieline.height + pad}
              stroke={SNAP_COLOR}
              strokeWidth={0.8}
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {snap.vy !== null && (
            <line
              x1={-pad}
              y1={snap.vy}
              x2={dieline.width + pad}
              y2={snap.vy}
              stroke={SNAP_COLOR}
              strokeWidth={0.8}
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </g>
      )}

      {/* ช่วงที่อีกชั้นพับทับเมื่อขึ้นรูป (ครีบซีลหลังกลาง) — ลายทแยงจาง ๆ; มีเนื้อหาล้ำเข้าไป = สีส้ม + จำนวนชิ้น (พรีวิวเท่านั้น) */}
      {guides && dieline.covered?.map((z, i) => {
        const n = coveredItems(dieline, z, decos).length
        const ink = n ? '#b45309' : '#5f7a80'
        const cx = z.x + z.w / 2
        const cy = z.y + z.h / 2
        const fs = Math.max(2.5, Math.min(5, z.w * 0.5))
        return (
          <g key={`cov${i}`} className={`covered-zone${n ? ' is-hit' : ''}`} filter={markFilter} pointerEvents="none">
            <defs>
              <pattern id={`${holeId}-cov${i}`} width={3} height={3} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} y1={0} x2={0} y2={3} stroke={ink} strokeWidth={0.5} />
              </pattern>
            </defs>
            <rect x={z.x} y={z.y} width={z.w} height={z.h} fill={`url(#${holeId}-cov${i})`} opacity={n ? 0.6 : 0.3} />
            <line x1={z.x + z.w} y1={z.y} x2={z.x + z.w} y2={z.y + z.h} stroke={ink} strokeWidth={1} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
            <text x={cx} y={cy} transform={`rotate(-90 ${cx} ${cy})`} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight={700}
              fill={ink} stroke="#ffffff" strokeWidth={fs * 0.25} strokeLinejoin="round" paintOrder="stroke">
              {t(z.th, z.en)}{n > 0 && t(` · บังอยู่ ${n} ชิ้น`, ` · hides ${n} item${n > 1 ? 's' : ''}`)}
            </text>
          </g>
        )
      })}
      {guides && (
        <g className="guides" filter={markFilter} pointerEvents="none">
          {guides.safe.map((poly, i) => (
            <polygon
              key={`s${i}`}
              points={poly.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={SAFE_COLOR}
              strokeWidth={0.8}
              strokeDasharray="2 2"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {guides.bleed.map((line, i) => (
            <polyline
              key={`b${i}`}
              points={line.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={BLEED_COLOR}
              strokeWidth={0.8}
              strokeDasharray="3 2"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      )}

      {/* ไม้บรรทัด: ตัวเลข มม. ตามขอบล่าง/ซ้าย (ในพิกัดแผ่น จึงซูม/แพนตาม) — 0 อยู่มุมซ้ายล่างของแผ่น:
          แนวนอนนับจากซ้ายไปขวาใต้แผ่น แนวตั้งนับจากล่างขึ้นบน ใช้ 0 ตัวเดียวที่มุม;
          เปิดเส้นบอกขนาด = ตัวเลขอยู่นอกเส้นบอกขนาด (~10 มม. จากแผ่น) ไม่ทับกัน; ปิด = ชิดแผ่น */}
      {showRuler && (
        <g className="ruler" filter={markFilter} pointerEvents="none">
          {rulerMarks.map((m) => (
            <text
              key={m.key}
              x={m.x}
              y={m.y}
              transform={rot ? `rotate(${-rot} ${m.x} ${m.y})` : undefined}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={rulerFs}
              fill={DIM_COLOR}
              stroke="none"
              filter={`url(#${dimGlowId})`}
            >
              {m.text}
            </text>
          ))}
        </g>
      )}

      {/* เส้นไกด์ลากเอง (สีฟ้า) — ชี้/ลากแล้วถังขยะจะโผล่ที่ขอบ (ขวา=เส้นตั้ง, ล่าง=เส้นนอน) */}
      <g filter={markFilter}>
      {shownGuides.map((g) =>
        g.axis === 'x' ? (
          <g key={g.id} className="guide" {...guideHandlers(g)}>
            <title>{guideTitle}</title>
            {guideStroke(g.id, g.pos, -pad, g.pos, dieline.height + pad)}
            <line x1={g.pos} y1={-pad} x2={g.pos} y2={dieline.height + pad} stroke="transparent" strokeWidth={10} vectorEffect="non-scaling-stroke" style={{ cursor: guideCursor(g.axis) }} />
            {guideDrag.current?.id === g.id && (
              <text
                x={g.pos + hpx(4)}
                y={Math.max(visRect.y0 + guideFs, Math.min(rulerY, visRect.y1 - hpx(44)))}
                transform={rot ? `rotate(${-rot} ${g.pos + hpx(4)} ${Math.max(visRect.y0 + guideFs, Math.min(rulerY, visRect.y1 - hpx(44)))})` : undefined}
                fontSize={guideFs}
                fill={GUIDE_COLOR}
                stroke="none"
                filter={`url(#${guideGlowId})`}
              >
                {Math.round(g.pos)}
              </text>
            )}
          </g>
        ) : (
          <g key={g.id} className="guide" {...guideHandlers(g)}>
            <title>{guideTitle}</title>
            {guideStroke(g.id, -pad, g.pos, dieline.width + pad, g.pos)}
            <line x1={-pad} y1={g.pos} x2={dieline.width + pad} y2={g.pos} stroke="transparent" strokeWidth={10} vectorEffect="non-scaling-stroke" style={{ cursor: guideCursor(g.axis) }} />
            {guideDrag.current?.id === g.id && (
              <text
                x={Math.min(Math.max(-pad + 3, visRect.x0 + hpx(6)), visRect.x1 - guideFs * 2.5)}
                y={g.pos - hpx(4)}
                transform={rot ? `rotate(${-rot} ${Math.min(Math.max(-pad + 3, visRect.x0 + hpx(6)), visRect.x1 - guideFs * 2.5)} ${g.pos - hpx(4)})` : undefined}
                fontSize={guideFs}
                fill={GUIDE_COLOR}
                stroke="none"
                filter={`url(#${guideGlowId})`}
              >
                {Math.round(dieline.height - g.pos)}
              </text>
            )}
          </g>
        ),
      )}
      </g>

      {/* เงาเขียวรอบตัวเลขบอกระยะ/ไม้บรรทัด: ขยายรูปตัวอักษร 0.6px แล้วเบลอ 1px (หน่วย viewBox แปลงจากพิกเซลจอ) */}
      <defs>
        <filter id={dimGlowId} x="-10%" y="-30%" width="120%" height="160%" colorInterpolationFilters="sRGB">
          <feMorphology in="SourceAlpha" operator="dilate" radius={hpx(0.6)} result="grow" />
          <feGaussianBlur in="grow" stdDeviation={hpx(1)} result="soft" />
          <feFlood floodColor={DIM_GLOW_COLOR} floodOpacity={0.55} />
          <feComposite in2="soft" operator="in" result="glow" />
          <feMerge>
            <feMergeNode in="glow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={guideGlowId} x="-10%" y="-30%" width="120%" height="160%" colorInterpolationFilters="sRGB">
          <feMorphology in="SourceAlpha" operator="dilate" radius={hpx(0.6)} result="grow" />
          <feGaussianBlur in="grow" stdDeviation={hpx(1)} result="soft" />
          <feFlood floodColor={GUIDE_GLOW} floodOpacity={0.9} />
          <feComposite in2="soft" operator="in" result="glow" />
          <feMerge>
            <feMergeNode in="glow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {/* กลับความสว่างคงเฉดสี: c' = 1 − H·c (H = hue-rotate 180°) — ขาว↔ดำ, น้ำเงินเข้ม → ฟ้าอ่อน */}
        <filter id={marksInvertId} filterUnits="userSpaceOnUse" x={-100000} y={-100000} width={200000} height={200000} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="0.574 -1.43 -0.144 0 1  -0.426 -0.43 -0.144 0 1  -0.426 -1.43 0.856 0 1  0 0 0 1 0" />
        </filter>
      </defs>
      <g filter={markFilter}>
      {showDims && sheetMarks &&
        shownDims.map(({ dim: d, side, edge }, i) => (
          <g key={i}>
            {/* เส้นต่อจากขอบแผ่นถึงปลายเส้นบอกขนาดที่ย้ายออกมา (บอกว่าวัดจากตรงไหน) */}
            {side !== undefined && edge !== undefined && (
              <g stroke={DIM_COLOR} strokeWidth={0.5} opacity={0.45} pointerEvents="none">
                {side === 1 || side === 3 ? (
                  <>
                    <line x1={edge + (side === 1 ? hpx(3) : -hpx(3))} y1={d.a.y} x2={d.a.x + (side === 1 ? hpx(4) : -hpx(4))} y2={d.a.y} vectorEffect="non-scaling-stroke" />
                    <line x1={edge + (side === 1 ? hpx(3) : -hpx(3))} y1={d.b.y} x2={d.b.x + (side === 1 ? hpx(4) : -hpx(4))} y2={d.b.y} vectorEffect="non-scaling-stroke" />
                  </>
                ) : (
                  <>
                    <line x1={d.a.x} y1={edge + (side === 2 ? hpx(3) : -hpx(3))} x2={d.a.x} y2={d.a.y + (side === 2 ? hpx(4) : -hpx(4))} vectorEffect="non-scaling-stroke" />
                    <line x1={d.b.x} y1={edge + (side === 2 ? hpx(3) : -hpx(3))} x2={d.b.x} y2={d.b.y + (side === 2 ? hpx(4) : -hpx(4))} vectorEffect="non-scaling-stroke" />
                  </>
                )}
              </g>
            )}
            <Dim d={d} lengthUnit={lengthUnit} fs={dimFs} textFilter={`url(#${dimGlowId})`} center={sheetCenter} rot={rot} />
          </g>
        ))}

      </g>

      {/* ภาพอ้างอิง (เช่น ฝา/ไหล่หลอด ลอนซีล) — พรีวิวเท่านั้น ไม่รับคลิก ไม่เข้าไฟล์ผลิต */}
      {dieline.refs && (
        <g className="bp-refs" filter={markFilter} pointerEvents="none" fill="none" stroke="#9aa6a8" strokeWidth={0.8} vectorEffect="non-scaling-stroke">
          {dieline.refs.map((r, i) => (sheetMarks || !r.dash) && (
            <path key={`ref${i}`} d={r.d} stroke={r.stroke} strokeDasharray={r.dash ? '4 3' : undefined} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
      )}
      <g filter={markFilter}>
      {/* ป้ายกำกับหน้า (เช่น หน้า/หลัง ของนามบัตร, เส้นกลางหลอด) — พรีวิวเท่านั้น ปิดได้ด้วยปุ่ม 🏷 ไม่เข้าไฟล์ผลิต */}
      {showCaptions && dieline.captions?.map((c, i) => (
        <text
          key={`cap${i}`}
          x={c.x}
          y={c.y}
          textAnchor="middle"
          fontSize={6}
          fontWeight={600}
          fill="#8a8474"
          stroke="none"
          pointerEvents="none"
        >
          {c.text}
        </text>
      ))}

      {/* ป้ายกำกับด้าน (หน้า/ข้าง/หลัง/ฝา ...) จาง ๆ เปิด-ปิดได้ — ช่วยผู้ใช้อ่านแผ่นคลี่ ไม่เข้าไฟล์ผลิต */}
      {showFaces &&
        !hasCaptions &&
        faceMarks.map((f, i) => (
          <text
            key={`face-${i}`}
            x={f.x}
            y={f.y}
            // ตั้งข้อความให้ตรงเสมอแม้หมุนมุมมอง (ถอดการหมุนของ rotor เฉพาะป้าย); แถบแคบตั้งตามแนวแถบ
            transform={f.vertical ? `rotate(-90 ${f.x} ${f.y})` : rot ? `rotate(${-rot} ${f.x} ${f.y})` : undefined}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={f.fs}
            fontWeight={700}
            // ตัวเข้ม + ขอบขาว (วาดขอบก่อนด้วย paint-order) — อ่านออกทั้งบนสีพื้นอ่อนและเข้ม
            // (เดิมสี accent จาง ๆ ไม่มีขอบ หายไปเมื่อสีพื้นแพ็กเกจเป็นฟ้า/น้ำเงินเข้ม)
            fill="#1f3d44"
            stroke="#ffffff"
            strokeWidth={f.fs * 0.22}
            strokeLinejoin="round"
            paintOrder="stroke"
            opacity={0.62}
            pointerEvents="none"
          >
            {t(f.th, f.en)}
          </text>
        ))}
      </g>
      {/* ลายน้ำพรีวิว (Freemium) — ชั้นบนสุดของ rotor, ไม่รับ pointer จึงไม่กวนลาก/เลือก/snap */}
      {watermark && (
        <g className="watermark" pointerEvents="none" aria-hidden="true">
          {watermarkTiles(dieline.width, dieline.height).map((tile, i) => (
            <text
              key={i}
              x={tile.x}
              y={tile.y}
              transform={`rotate(${tile.angle} ${tile.x} ${tile.y})`}
              fontSize={tile.size}
              fontWeight={700}
              fill="#111"
              stroke="#fff"
              strokeWidth={tile.size * 0.04}
              strokeLinejoin="round"
              paintOrder="stroke"
              opacity={WATERMARK_ALPHA}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {watermark}
            </text>
          ))}
        </g>
      )}
      </g>
    </svg>
    {/* ถังขยะระหว่างลากเส้นไกด์ — นอก dieline ฝั่งที่เส้นอยู่ใกล้; เส้นพ้นแผ่นแล้วเป็นสีแดง (ปล่อย = ลบ); ไม่รับคลิก (pointer ถูกจับโดยเส้น) */}
    {editable && guideBin && (
      <div className={`guide-del${guideBin.hot ? ' hot' : ''}`} style={{ left: guideBin.x, top: guideBin.y }} aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v5M14 11v5" />
        </svg>
      </div>
    )}
    {active && rotTip && <div className="rot-tip" style={{ left: rotTip.left, top: rotTip.top }} aria-hidden="true">{rotTip.text}</div>}
    {/* โหมดเลือกหลายรายการขั้นเลือก: การ์ดคำแนะนำกึ่งกลางล่างพื้นที่วางแบบ (พิกัดจอ ไม่ซูม/เลื่อนตามแผ่น — ผู้ใช้ขอ 8 ธ.ค. 2026) */}
    {hintOn && (
      <div className={`bp-multi-hint${hintLeaving ? ' leaving' : ''}${svgPx.w > 0 && svgPx.w < 640 ? ' narrow' : ''}`} role="status">{t('กดยืนยันเพื่อขยับชิ้นส่วน', 'Confirm to move the pieces')}</div>
    )}
    {viewControls && (
      <div className="zoom-toolbar">
        {!studio && <button
          type="button"
          className="grid-toggle"
          title={showGrid ? t('ซ่อนกริด','Hide grid') : t('แสดงกริด','Show grid')}
          aria-label={t('เปิด-ปิดกริด','Toggle grid')}
          aria-pressed={showGrid}
          onClick={() => setShowGrid((g) => !g)}
        >
          ▦
        </button>
        }
        {!studio && <span className="zoom-sep" />}
        <button type="button" title={t('ซูมออก','Zoom out')} aria-label={t('ซูมออก','Zoom out')} disabled={zoom <= 1} onClick={() => zoomAt(1 / 1.3, viewCx, viewCy)}>
          {studio ? <img src={studioAssets.imgSectionDefaultIconMinusStateNormal} alt="" /> : '−'}
        </button>
        <button type="button" title={t('พอดีจอ (ซูม: Ctrl/⌘ + ล้อเมาส์)','Fit to screen (zoom: Ctrl/⌘ + wheel)')} aria-label={t('พอดีจอ','Fit to screen')} onClick={fit}>
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" title={t('ซูมเข้า','Zoom in')} aria-label={t('ซูมเข้า','Zoom in')} disabled={zoom >= MAXZOOM} onClick={() => zoomAt(1.3, viewCx, viewCy)}>
          {studio ? <img src={studioAssets.imgSectionDefaultIconPlusStateNormal} alt="" /> : '＋'}
        </button>
      </div>
    )}
    {editable && cropDeco && (
      // แถบซูมครอปบนจอ — ใช้ได้ทุกอุปกรณ์ (เมาส์ไม่มีล้อ/แท็บเล็ต): ปุ่ม − + และสไลเดอร์
      <div className="crop-bar" onPointerDown={(e) => e.stopPropagation()}>
        <span className="crop-bar-label">{t('ซูมรูป','Zoom')}</span>
        <button type="button" title={t('ซูมออก','Zoom out')} aria-label={t('ซูมรูปออก','Zoom image out')} onClick={() => setCropZoom((cropDeco.cropZoom ?? 1) / 1.15)}>
          −
        </button>
        <input
          type="range"
          min={1}
          max={6}
          step={0.02}
          value={cropDeco.cropZoom ?? 1}
          aria-label={t('ซูมรูปในกรอบ','Zoom image in frame')}
          onChange={(e) => setCropZoom(Number(e.target.value))}
        />
        <button type="button" title={t('ซูมเข้า','Zoom in')} aria-label={t('ซูมรูปเข้า','Zoom image in')} onClick={() => setCropZoom((cropDeco.cropZoom ?? 1) * 1.15)}>
          ＋
        </button>
        <button type="button" className="crop-done" onClick={() => setCropId(null)}>
          {t('เสร็จ','Done')}
        </button>
      </div>
    )}
    {editText && editBox && (
      <textarea
        className="deco-inline-edit"
        autoFocus
        value={editText.text}
        aria-label={t('แก้ข้อความ (Esc = เสร็จ)','Edit text (Esc = done)')}
        onChange={(e) => onText?.(editText.id, e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') e.currentTarget.blur()
        }}
        onBlur={() => setEditing(null)}
        style={{
          left: editBox.left,
          top: editBox.top,
          width: editBox.width,
          height: editBox.height,
          fontFamily: `${fontCss(editText.font)}, sans-serif`,
          fontSize: editBox.fontSize,
          lineHeight: String(editText.lh ?? 1.25),
          letterSpacing: editText.ls ? `${(editText.ls / 100) * editBox.fontSize}px` : undefined,
          color: editText.color,
          // ตัวอักษรสีอ่อน = ช่องพิมพ์พื้นเข้ม ไม่งั้นมองไม่เห็นระหว่างพิมพ์
          ...(/^#[0-9a-f]{6}$/i.test(editText.color) && luminance(editText.color) > 0.4 ? { background: 'rgba(21, 64, 73, 0.94)' } : {}),
          textAlign: editText.align ?? 'left',
          fontWeight: editText.weight ?? 400,
          fontStyle: editText.italic ? 'italic' : undefined,
          textDecoration: editText.underline ? 'underline' : undefined,
        }}
      />
    )}
    </div>
  )
})
