import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import type { LengthUnit } from '../core/units'
import * as THREE from 'three'
import { useArtTexture } from './useArtTexture'
import { useFinishMaps, finishMaterialProps, type FinishMaps } from './useFinishMaps'
import { usePaperTile, type PaperMaps } from './usePaperTile'
import { flutePitch } from '../core/paperTile'
import { finishDef } from '../core/finish'
import { paintHolo } from '../core/paperSurface'
import { useThree } from '@react-three/fiber'
import { SafeCanvas } from './SafeCanvas'
import { OrbitControls } from '@react-three/drei'
import { safeCanvasEvents } from './safeCanvasEvents'
import { useT } from '../i18n'
import type { Dieline, Material, Panel } from '../core/types'
import {
  drawFill,
  drawFillImage,
  drawImageFit,
  drawShape2D,
  drawText2D,
  drawSilhouette,
  drawNutrition2D,
  drawPath2D,
  elW,
  elH,
  sheetUV,
  isInked,
  type Deco,
  type FillImage,
  type GradientDef,
} from '../core/artwork'
import { computeMatrices, rollBeads } from '../core/fold'
import { foldedCenter, foldTrack, isFoldable, measuredPiece, trackDistance, type FoldPose } from '../core/boxCamera'
import { REFIT_RATIO } from './viewerCamera'
import { assignOuterFaceGroups, dropHingeEdges } from '../core/panelFaces'
import { mitredSlabGeometry, slabInsets } from '../core/panelMitre'
import { DimBadge3D, type Dim3D } from './DimBadge3D'
import { SceneLighting, type LightMode } from './SceneLighting'

// วาดองค์ประกอบ (รูป/ข้อความ) ลง ctx ในพิกัดแผ่นคลี่ (สเกล s) พร้อมหมุนรอบจุดกึ่งกลาง
// ใช้พิกัดชุดเดียวกับ blueprint (y ชี้ลง, มุมหมุนตามเข็ม) เพื่อให้จอสองฝั่งตรงกัน
function drawDeco(
  ctx: CanvasRenderingContext2D,
  e: Deco,
  s: number,
  imgOf: (src: string) => HTMLImageElement | undefined,
) {
  const w = elW(e)
  const h = elH(e)
  ctx.save()
  if (e.opacity !== undefined && e.opacity < 1) ctx.globalAlpha = e.opacity
  ctx.translate((e.x + w / 2) * s, (e.y + h / 2) * s)
  ctx.rotate((e.rot * Math.PI) / 180)
  // วาดปกติ (ไม่มิเรอร์ฐาน) — โมเดลถูกพลิก scale x=-1 ให้กล้องมองฝั่งพิมพ์/ด้านนอก
  // ตำแหน่งซ้าย-ขวาจึงตรงกับ blueprint พอดี; เหลือแค่การพลิกของผู้ใช้ (flipX/flipY)
  if (e.flipX || e.flipY) ctx.scale(e.flipX ? -1 : 1, e.flipY ? -1 : 1)
  if (e.type === 'image') {
    const img = imgOf(e.src)
    if (img) drawImageFit(ctx, img, e, s)
  } else if (e.type === 'shape') {
    drawShape2D(ctx, e, s)
  } else if (e.type === 'path') {
    drawPath2D(ctx, e, s)
  } else if (e.type === 'nutrition') {
    drawNutrition2D(ctx, e, s)
  } else {
    drawText2D(ctx, e, s)
  }
  ctx.restore()
}

// จำลองการพิมพ์บนฟิล์มใส (สติกเกอร์ PP ใส): หมึก CMYK โปร่งแสง ไม่มีหมึกขาว
// → ความทึบของหมึกแปรตามความเข้ม (ขาว ≈ ใส, ดำ ≈ ทึบ) เว้นแต่มีหมึกขาวรองใต้ลาย (underbase = ทึบตามลาย)
// แล้วรองด้วยเนื้อฟิล์มใสอมฟ้าจาง ๆ ทั้งแผ่น (texture มี alpha — material ต้อง transparent)
const FILM = { r: 232, g: 240, b: 244, a: 0.14 }
function inkOnClearFilm(ctx: CanvasRenderingContext2D, underbase: boolean) {
  const { width: w, height: h } = ctx.canvas
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    let a = d[i + 3] / 255
    if (!underbase && a > 0) {
      const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255
      a *= 1 - 0.88 * lum
    }
    const fa = FILM.a * (1 - a)
    const out = a + fa
    if (out <= 0) continue
    d[i] = (d[i] * a + FILM.r * fa) / out
    d[i + 1] = (d[i + 1] * a + FILM.g * fa) / out
    d[i + 2] = (d[i + 2] * a + FILM.b * fa) / out
    d[i + 3] = out * 255
  }
  ctx.putImageData(img, 0, 0)
}

const PAPER_THROUGH_INK = 0.35 // ส่วนของลายเยื่อ/แนวลอนที่ยังเห็นบนหมึกพิมพ์

// วาดสีวัสดุ + องค์ประกอบทั้งหมดลงผ้าใบขนาดเท่าแผ่นคลี่ แล้วใช้เป็น texture ผืนเดียวของทุกแผง
// เพราะ UV ของทุกแผงอ้างพิกัดแผ่นคลี่ร่วมกัน (ดู uv ใน FoldedModel) องค์ประกอบจึงพาด
// ข้ามรอยพับได้ถูกต้องเหมือนพิมพ์ลงแผ่นจริงแล้วค่อยพับ
function useSheetTexture(
  dieline: Dieline,
  mat: Material,
  decos: Deco[],
  fillColor: string | null | undefined,
  fillImage: FillImage | null | undefined,
  watermark: string | null | undefined,
  fillGrad?: GradientDef | null,
  paper?: PaperMaps | null,
) {
  return useArtTexture({
    sheetW: dieline.width,
    sheetH: dieline.height,
    decos,
    fillImage,
    // ไม่มีทั้งลาย สีพื้น และรูปพื้น → ใช้สีวัสดุตรง ๆ ไม่ต้องมี texture (แต่มีลายน้ำ = ต้องมีแม้กล่องเปล่า)
    // ฟิล์มโฮโลแกรม/กระดาษมุก: พื้นรุ้งอยู่ใน texture จึงต้องมีแม้ยังไม่มีลาย
    enabled: decos.length > 0 || !!fillColor || !!fillImage || !!watermark || mat.surface === 'holo' || mat.surface === 'pearl',
    watermark,
    deps: [fillColor, fillImage, fillGrad, mat.color, mat.id, dieline, paper],
    draw: (ctx, s, imgOf) => {
      // พื้นสีวัสดุก่อน (ช่องว่าง/ขอบ) แล้วทับด้วยสีพื้นแพ็กเกจเฉพาะพื้นที่แผงจริง
      // ฟิล์มใส: เริ่มจากโปร่งใส — ใส่เนื้อฟิล์มทีหลังใน inkOnClearFilm
      if (mat.clear) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
      else {
        ctx.fillStyle = mat.color
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
        if (mat.surface === 'holo') paintHolo(ctx, ctx.canvas.width, ctx.canvas.height)
        else if (mat.surface === 'pearl') paintHolo(ctx, ctx.canvas.width, ctx.canvas.height, 0.14)
        paper?.paint(ctx, s, 1 - PAPER_THROUGH_INK)
      }
      // กระดาษสีไม่มีหมึกขาว (ดำ/คราฟท์): หมึกทับสีกระดาษแบบ multiply — ขาวไม่ขึ้น สีอ่อนจางลง (ฟอยล์ยังทึบ)
      ctx.globalCompositeOperation = mat.inkMultiply ? 'multiply' : 'source-over'
      // รูปพื้นมาก่อน (ถ้ามี) ไม่งั้นใช้สีพื้นทึบ — แล้วค่อยลายทับ
      const fimg = fillImage ? imgOf(fillImage.src) : undefined
      try {
        if (fillImage && fimg) drawFillImage(ctx, dieline, fimg, fillImage, s)
        else if (fillColor) drawFill(ctx, dieline, fillColor, s, fillGrad)
      } catch (err) {
        console.warn('วาดพื้นแพ็กเกจลง texture ไม่สำเร็จ', err)
      }
      // วาดทีละชิ้นแบบกันพลาด — ชิ้นที่วาดไม่ได้ (เช่นค่ารัศมี/ขนาดผิดปกติทำให้ canvas โยน error)
      // ต้องไม่ทำให้ทั้ง texture หลุด (ไม่งั้น map เป็น null → กล่อง/การ์ดโชว์สีวัสดุล้วนไม่มีลาย)
      for (const e of decos) {
        if (!isInked(e)) continue // ซ่อน/รูเจาะ (เป็นรูใน mesh แล้ว)
        try {
          // ฟอยล์ = รูปทรงสีโลหะ (ไม่มีหมึกใต้) — ความเงาโลหะมาจากแผนที่ผิว (useFinishMaps)
          const foil = finishDef(e.finish)?.foil
          if (foil) {
            ctx.save()
            ctx.globalCompositeOperation = 'source-over'
            drawSilhouette(ctx, e, s, imgOf, foil.base)
            ctx.restore()
          } else drawDeco(ctx, e, s, imgOf)
        } catch (err) {
          console.warn('วาดองค์ประกอบลง texture ไม่สำเร็จ (ข้ามชิ้นนี้)', e.type, err)
        }
      }
      ctx.globalCompositeOperation = 'source-over'
      // เนื้อกระดาษเห็นผ่านหมึกจาง ๆ (กระดาษเปล่ารวมสองรอบ = เต็ม) — ลาย/ตัวอักษรยังอ่านชัด
      paper?.paint(ctx, s, PAPER_THROUGH_INK)
      if (mat.clear) inkOnClearFilm(ctx, !!mat.underbase)
    },
  })
}

// นามบัตรถูก gen เป็นแผ่นคลี่สองหน้า (card + card-back เรียงข้างกันสำหรับ blueprint)
// แต่ใน 3D ต้องเป็นการ์ด "ใบเดียว" หมุนดูหน้า-หลังได้ จึงเรนเดอร์แยกเส้นทาง (CardModel)
function isCardDieline(dieline: Dieline): boolean {
  return (
    dieline.panels.length === 2 &&
    dieline.panels[0].id === 'card' &&
    dieline.panels[1].id === 'card-back'
  )
}

// เลื่อนกล้องให้เห็นแผ่นคลี่เต็มใบเมื่อขนาดแผ่นเปลี่ยนอย่างมีนัย
// (ไม่ refit ทุกติ๊กของ slider เพื่อไม่แย่งมุมกล้องที่ผู้ใช้หมุนไว้)
// ฝั่งที่แผงหน้าหันไป (+1 = +Z, −1 = −Z เมื่อแผงรากคือแผงหน้า) — กล้องเริ่มต้นและเส้นบอกขนาดใช้ร่วมกัน
const viewSide = (dieline: Dieline): 1 | -1 => (dieline.panels[0].id === 'front' && dieline.panels.length > 1 ? -1 : 1)

// ระยะที่เห็นแผ่นคลี่ทั้งใบ (แผ่นแบน/กล่องที่ยังไม่พับ)
function flatDistance(dieline: Dieline, tanV: number, aspect: number): number {
  // ฉากถูกจัดกึ่งกลางที่แผงหน้า (root ของ fold tree) ไม่ใช่กึ่งกลางแผ่น
  // จึงต้องวัดจากส่วนของแผ่นที่ยื่นไกลจากจุดเล็งมากที่สุด
  const front = dieline.panels[0]
  const xs = front.outline.map((p) => p.x)
  const ys = front.outline.map((p) => p.y)
  // นามบัตร: 3D เป็นการ์ดใบเดียวจัดกึ่งกลางที่ origin จึงเล็งจากครึ่งหนึ่งของขนาดหน้าเดียว
  // (ไม่ใช่ทั้งแผ่นสองหน้า ไม่งั้นกล้องถอยไกลเกินไปเพราะแผ่นกว้างเป็นสองเท่า)
  const card = isCardDieline(dieline)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const exX = card ? (Math.max(...xs) - Math.min(...xs)) / 2 : Math.max(cx, dieline.width - cx)
  const exY = card ? (Math.max(...ys) - Math.min(...ys)) / 2 : Math.max(cy, dieline.height - cy)

  // แผ่นแบนแผงเดียว (สติกเกอร์/แบนเนอร์/โปสเตอร์) มองเฉียงทั้งแผ่น มุมใกล้กล้องขยายตามมุมมองภาพ → เผื่อขอบมากกว่ากล่อง
  // (แบนเนอร์/โปสเตอร์ใหญ่กว่าระยะขั้นต่ำ 320 จึงล้นจอถ้าใช้ 1.25 เท่ากล่อง)
  const margin = dieline.panels.length === 1 ? 1.75 : 1.25
  const distV = (exY * margin) / tanV
  const distH = (exX * margin) / (tanV * aspect)
  return Math.max(distV, distH, 320)
}

function FitCamera({ dieline, previewDepth, fold, tilt, spin, depth, dims }: { dieline: Dieline; previewDepth?: number; fold: number; dims: boolean } & FoldPose) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as { target?: THREE.Vector3; update?: () => void } | null
  const size = useThree((s) => s.size)
  const lastDiag = useRef(0)
  const lastPreview = useRef(false)
  const lastSide = useRef(0)
  const lastRadius = useRef(0)
  const lastDieline = useRef<Dieline | null>(null)
  const applied = useRef(0) // ระยะตามจังหวะพับที่ใช้กับกล้องอยู่ (0 = ไม่ตามการพับ)

  const aspect = size.width / Math.max(1, size.height)
  // กล่องพับ: ระยะกล้องตามจังหวะพับ (boxCamera.ts) — คลี่เห็นทั้งแผ่น พับเสร็จกล่องเต็มพื้นที่ (U8 รายงาน ai-pilot รอบ 3)
  const track = useMemo(() => {
    if (!isFoldable(dieline) || !(aspect > 0)) return null
    const tanV = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)
    const side = viewSide(dieline)
    return foldTrack(dieline, { tilt, spin, depth }, { dir: [0.5 * side, 0.42, side], tanV, aspect, flat: flatDistance(dieline, tanV, aspect), dims })
  }, [dieline, tilt, spin, depth, aspect, dims, camera])
  const dist = track ? trackDistance(track, fold) : 0

  useLayoutEffect(() => {
    if (!(size.width > 0 && size.height > 0)) return
    const diag = Math.hypot(dieline.width, dieline.height)
    const preview = previewDepth !== undefined
    // แผงรากพิมพ์หันไปทาง −Z: template ที่รากคือแผงหน้า กล้องต้องอยู่ฝั่งนั้น ไม่งั้นเปิดมาเห็นด้านหลังกล่อง
    // (T10 รายงาน ai-pilot รอบ 3); ชุดไฟหมุนตามกล้อง แสงจึงเหมือนเดิม
    const side = viewSide(dieline)
    const near = (now: number, last: number) => last > 0 && Math.abs(now - last) / last < REFIT_RATIO
    const sameDieline = lastDieline.current === dieline
    lastDieline.current = dieline
    if (lastSide.current === side && lastPreview.current === preview && near(diag, lastDiag.current) && (!track || near(track.radius, lastRadius.current))) {
      // มุมกล้องเดิม: พับ/คลี่ ขยายจอ หรือเปิดเส้นขนาด = ขยับเฉพาะระยะตามสัดส่วน (มุมและการซูมของผู้ใช้คงอยู่); ปรับขนาดกล่องเล็กน้อย = ไม่ขยับ
      if (track && !preview && applied.current && sameDieline && dist !== applied.current) {
        const target = controls?.target ?? new THREE.Vector3()
        camera.position.sub(target).multiplyScalar(dist / applied.current).add(target)
        controls?.update?.()
      }
      if (track && !preview) applied.current = dist
      return
    }
    lastRadius.current = track?.radius ?? 0
    applied.current = track && !preview ? dist : 0
    lastPreview.current = preview
    lastSide.current = side
    lastDiag.current = diag

    const persp = camera as THREE.PerspectiveCamera
    const tanV = Math.tan((persp.fov * Math.PI) / 360)
    if (previewDepth !== undefined) {
      // The root panel prints toward -Z. Fit the folded carton on the Copilot
      // stage, leaving the normal whole-sheet framing for the fold animation.
      const front = dieline.panels[0]
      const xs = front.outline.map((p) => p.x)
      const ys = front.outline.map((p) => p.y)
      const radius = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), previewDepth) / 2
      camera.position.set(-0.46, 0.26, side).normalize().multiplyScalar(radius * 1.32 / Math.sin(Math.atan(tanV * Math.min(1, aspect))))
    } else {
      camera.position.set(0.5 * side, 0.42, side).normalize().multiplyScalar(track ? dist : flatDistance(dieline, tanV, aspect))
    }
    camera.lookAt(0, 0, 0)
    controls?.target?.set(0, 0, 0)
    controls?.update?.()
  }, [dieline, camera, controls, size, aspect, previewDepth, track, dist])

  return null
}

// สันโค้งของรอยพับม้วน 180° — ทรงกระบอกบางตามแนวเส้นพับ อุดร่องสองชั้นให้ดูเป็นสันจริง
// แทนขอบมีดคม (ตำแหน่ง/รัศมีมาจาก rollBeads ซึ่งคุมด้วยเทสต์เชิงตัวเลข)
const UP = new THREE.Vector3(0, 1, 0)
function Bead({ a, b, r, mat }: { a: THREE.Vector3; b: THREE.Vector3; r: number; mat: Material }) {
  const dir = b.clone().sub(a)
  const len = dir.length()
  const mid = a.clone().add(b).multiplyScalar(0.5)
  const quat = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize())
  return (
    <mesh position={mid} quaternion={quat}>
      <cylinderGeometry args={[r, r, len, 14, 1]} />
      <meshStandardMaterial color={mat.color} roughness={mat.roughness ?? 0.8} metalness={0} />
    </mesh>
  )
}

interface PanelMeshProps {
  geometry: THREE.BufferGeometry
  edges: THREE.BufferGeometry
  matrix: THREE.Matrix4
  mat: Material
  tex: THREE.CanvasTexture | null
  maps: FinishMaps
  paper: PaperMaps | null
}

function PanelMesh({ geometry, edges, matrix, mat, tex, maps, paper }: PanelMeshProps) {
  const ref = useRef<THREE.Mesh>(null!)
  const matRef = useRef<THREE.MeshStandardMaterial>(null!)
  useLayoutEffect(() => {
    ref.current.matrixAutoUpdate = false
    ref.current.matrix.copy(matrix)
    ref.current.matrixWorldNeedsUpdate = true
  }, [matrix])

  // three คอมไพล์ shader ตาม define ตอนสร้าง — การสลับ map ระหว่าง null กับ texture
  // เปลี่ยน define ต้องสั่ง needsUpdate ให้ recompile เอง ไม่งั้น texture ที่เพิ่งใส่จะไม่ขึ้น
  // เช็คเฉพาะ "มี/ไม่มี" (boolean) ไม่ใช่ตัว texture — ตอนลากรูปเดิมถูกใช้ซ้ำ ไม่ควร recompile
  const hasTex = !!(tex ?? paper)
  const hasOrm = !!maps.orm
  const hasBump = !!(maps.bump ?? paper?.normal)
  useLayoutEffect(() => {
    if (matRef.current) matRef.current.needsUpdate = true
  }, [hasTex, hasOrm, hasBump])

  return (
    <mesh ref={ref} geometry={geometry}>
      {/* material 0 = ฝาด้านนอก มีลายพิมพ์ (จาก texture แผ่นคลี่) */}
      <meshStandardMaterial
        ref={matRef}
        attach="material-0"
        map={tex ?? paper?.color ?? null}
        // texture มีสีวัสดุอยู่ในตัวแล้ว ถ้าคูณสีซ้ำภาพจะมืดลง
        color={tex || paper ? '#ffffff' : mat.color}
        // งานพิมพ์พิเศษ (ฟอยล์/Spot UV/ปั๊ม): แผนที่ผิวพิกัดเดียวกับลาย — ไม่มี = ค่าคงที่ของวัสดุ
        {...finishMaterialProps(maps, mat.roughness ?? 0.8, mat.metalness ?? 0)}
        normalMap={maps.bump ?? paper?.normal ?? null}
        // ฟิล์มใส: ความโปร่งอยู่ใน alpha ของ texture แล้ว (ไม่มี texture = ฟิล์มเปล่า โปร่งทั้งแผ่น)
        transparent={mat.opacity !== undefined || !!mat.clear}
        opacity={mat.clear ? (tex ? 1 : 0.25) : (mat.opacity ?? 1)}
        side={THREE.DoubleSide}
      />
      {/* material 1 = ฝาด้านใน + ผนัง สีวัสดุล้วน (คราฟท์/ลูกฟูก = มีเนื้อกระดาษ) ไม่พิมพ์ลาย
          key: สลับวัสดุที่มี/ไม่มีเนื้อกระดาษ = material ใหม่ (define ของ map เปลี่ยน) */}
      <meshStandardMaterial
        key={paper ? 'paper' : 'plain'}
        attach="material-1"
        map={paper?.color ?? null}
        normalMap={paper?.normal ?? null}
        color={paper ? '#ffffff' : mat.color}
        roughness={mat.roughness ?? 0.8}
        metalness={0}
        transparent={mat.opacity !== undefined || !!mat.clear}
        opacity={mat.clear ? 0.2 : (mat.opacity ?? 1)}
        side={THREE.DoubleSide}
      />
      {/* material 2 = ขอบตัดลูกฟูก เห็นลอนในเนื้อ (มี group นี้เฉพาะวัสดุลูกฟูก) — ต้องคงอยู่เสมอ: ถอดออกตอนสลับวัสดุแล้ว
          mesh.material เหลือช่อง undefined → SceneLighting/three พังทั้งฉาก */}
      <meshStandardMaterial key={paper?.edge ? 'flute' : 'no-flute'} attach="material-2" map={paper?.edge ?? null} color={paper?.edge ? '#ffffff' : mat.color} roughness={1} metalness={0} side={THREE.DoubleSide} />
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#4a4032" transparent opacity={0.3} />
      </lineSegments>
    </mesh>
  )
}

interface ModelProps {
  dieline: Dieline
  mat: Material
  fold: number
  artworkPreview?: boolean
  depth: number
  tilt: number
  // หมุนแผ่นในระนาบก่อนเอียง (rad) — template ที่หมุนผัง dieline เพื่อความเข้าใจ (เช่น FEFCO 0427) หมุนกลับใน 3D
  spin?: number
  decos?: Deco[]
  fillColor?: string | null
  fillImage?: FillImage | null
  fillGrad?: GradientDef | null // ไล่สีพื้นแพ็กเกจ (fillColor = สีต้นทาง)
  dims?: Dim3D[]
  lengthUnit?: LengthUnit
  dimVariant?: 'lines' | 'badge'
  lightMode?: LightMode
  // ลายน้ำพรีวิว (Freemium) ประทับบน texture ทั้งแผ่น — null/ไม่ส่ง = ไม่มี
  watermark?: string | null
  transparentBackground?: boolean
  extra?: ReactNode // ของเสริมใน <Canvas> (เช่นตัวถ่ายภาพย่อแกลเลอรี)
}

// ผนังที่เป็น "ขอบตัด" จริงของแผง (ไม่ใช่รอยพับที่ต่อกับแผงแม่/ลูก) — ใช้ลงภาพลอนลูกฟูก; รอยพับถูกกดจนลอนแบน ไม่เห็นลอน
function cutEdgeTest(p: Panel, all: Panel[], pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, d: number) {
  const hinges = all.filter((q) => (q === p || q.parentId === p.id) && q.hingeA && q.hingeB).map((q) => [q.hingeA!, q.hingeB!])
  const near = (x: number, y: number, [a, b]: { x: number; y: number }[]) => {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    return Math.hypot(x - a.x - dx * t, y - a.y - dy * t) <= d * 1.2
  }
  return (i: number) => !hinges.some((h) => [0, 1, 2].every((k) => near(pos.getX(i + k), -pos.getY(i + k), h)))
}

function FoldedModel({ dieline, mat, fold, depth, tilt, spin = 0, decos, fillColor, fillImage, fillGrad, dims, lengthUnit, dimVariant, watermark }: ModelProps) {
  // ผังที่ template หมุนไว้บนแผ่น (spin) → ลอนตามแกนนอนของแผ่น จึงตั้งเหมือนกล่องอื่นเมื่อหมุนกลับใน 3D
  const across = Math.abs(Math.sin(spin)) > 0.5
  const paper = usePaperTile(mat, dieline.width, dieline.height, across)
  const tex = useSheetTexture(dieline, mat, decos ?? [], fillColor, fillImage, watermark, fillGrad, paper)
  const maps = useFinishMaps({
    sheetW: dieline.width,
    sheetH: dieline.height,
    decos: decos ?? [],
    baseRough: mat.roughness ?? 0.8,
    baseMetal: mat.metalness ?? 0,
    grain: mat.surface,
    grainAcross: across,
  })

  const geoms = useMemo(() => {
    const d = Math.max(mat.thickness, 0.25)
    // ขอบที่เป็นรอยพับตัดเฉียง (mitre) ทั้งแผงแม่และแผงลูก — พับแล้วเนื้อไม่ซ้อน ไม่มีผิว/เส้นขอบทับกัน (panelMitre.ts)
    const mitre = slabInsets(dieline.panels, d)
    return dieline.panels.map((p) => {
        const insets = mitre.get(p.id)
        let geo: THREE.BufferGeometry | null = insets ? mitredSlabGeometry(p.outline, p.holes ?? [], d, insets) : null
        if (!geo) {
          const shape = new THREE.Shape(p.outline.map((pt) => new THREE.Vector2(pt.x, -pt.y)))
          for (const ring of p.holes ?? []) {
            shape.holes.push(new THREE.Path(ring.map((pt) => new THREE.Vector2(pt.x, -pt.y))))
          }
          geo = new THREE.ExtrudeGeometry(shape, {
            depth: d,
            bevelEnabled: false,
          })
        }

        // UV ของ ExtrudeGeometry เป็นพิกัดดิบ ไม่ normalize จึงเขียนทับเอง
        // ให้ทุกแผงอ้างระบบพิกัดแผ่นคลี่ร่วมกัน (สูตรอยู่ใน sheetUV ซึ่งมีเทสต์คุมไว้)
        const pos = geo.attributes.position
        const uv = new Float32Array(pos.count * 2)
        const pitch = flutePitch(mat.surface)
        const isEdge = pitch ? cutEdgeTest(p, dieline.panels, pos, d) : undefined
        for (let i = 0; i < pos.count; i++) {
          const [u, v] = sheetUV(pos.getX(i), pos.getY(i), dieline.width, dieline.height)
          uv[i * 2] = u
          uv[i * 2 + 1] = v
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))

        // แยก group เพื่อพิมพ์ลายเฉพาะฝา "ด้านนอก" (สีวัสดุล้วนด้านใน) — ตรรกะเทสต์ใน panelFaces.test.ts
        assignOuterFaceGroups(geo, d, isEdge)
        // ขอบตัดลูกฟูก: u = ระยะขวางลอน ÷ ระยะลอน (ขอบที่ขนานลอนได้ u คงที่ = เห็นเป็นชั้นตรง), v = ความหนา
        if (pitch)
          for (const g of geo.groups) {
            if (g.materialIndex !== 2) continue
            for (let i = g.start; i < g.start + g.count; i++) {
              uv[i * 2] = (across ? pos.getY(i) : pos.getX(i)) / pitch
              uv[i * 2 + 1] = pos.getZ(i) / d
            }
          }

        const edges = new THREE.EdgesGeometry(geo, 25)
        if (p.hingeA && p.hingeB) {
          const kept = dropHingeEdges(edges.attributes.position.array, p.hingeA, p.hingeB)
          edges.setAttribute('position', new THREE.BufferAttribute(kept, 3))
        }
        return { geo, edges }
      })
  }, [dieline, mat.thickness, mat.surface, across])

  useLayoutEffect(
    () => () =>
      geoms.forEach(({ geo, edges }) => {
        geo.dispose()
        edges.dispose()
      }),
    [geoms],
  )

  const matrices = useMemo(() => computeMatrices(dieline.panels, fold), [dieline, fold])
  // สันโค้งของรอยพับม้วน 180° (FEFCO 0427) — คำนวณจาก matrices จึงขยับตามการพับ
  const beads = useMemo(() => rollBeads(dieline.panels, matrices), [dieline, matrices])

  // จัดกึ่งกลางฉากที่แผงหน้า (root ของ fold tree)
  const front = dieline.panels[0]
  const xs = front.outline.map((p) => p.x)
  const ys = front.outline.map((p) => p.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2

  const modelRef = useRef<THREE.Group>(null)
  // กล่องหลายชิ้นที่วางแยกกัน (กล่องลิ้นชัก): เส้นบอกขนาดวัดจากชิ้นซ้ายในภาพชิ้นเดียว ไม่ใช่กรอบรวมสองชิ้น
  const bodyRef = useRef<THREE.Group>(null)
  const bodyIds = useMemo(() => measuredPiece(dieline, { tilt, spin, depth }), [dieline, tilt, spin, depth])
  const center = useMemo(() => foldedCenter(dieline, { tilt, spin, depth }), [dieline, tilt, spin, depth])

  // เอียงโมเดลตามจังหวะพับ (เช่น mailer พับเสร็จแล้วฐานควรอยู่ล่าง)
  // scale x=-1: พลิกให้กล้องมอง "ฝั่งพิมพ์/ด้านนอก" ตำแหน่งลาย ซ้าย-ขวา จึงตรงกับ blueprint
  return (
    <>
      {/* แผ่นแบนไม่มีรอยพับ (สติกเกอร์): ไม่มีการพับพาด้านพิมพ์หันออก — หมุน 180° รอบแกนตั้งให้ด้านพิมพ์หันหากล้อง
          (รวมกับ scale x=-1 ได้ภาพลายอ่านถูกด้าน); เดิมกล้องเห็นด้านหลังเปล่า */}
      <group
        ref={modelRef}
        position={[-center.x * fold, -center.y * fold, -center.z * fold]}
        scale={[-1, 1, 1]}
        rotation={[tilt * fold, dieline.panels.every((p) => !p.hingeA) ? Math.PI : 0, spin * fold]}
      >
        <group position={[-cx, cy, -depth / 2]}>
          {[true, false].map((inBody) => <group key={String(inBody)} ref={inBody ? bodyRef : undefined}>{dieline.panels.map((p, i) => bodyIds.has(p.id) === inBody && (
            <PanelMesh
              key={p.id}
              geometry={geoms[i].geo}
              edges={geoms[i].edges}
              matrix={matrices.get(p.id)!}
              mat={mat}
              tex={tex}
              maps={maps}
              paper={paper}
            />
          ))}</group>)}
          {beads.map((bd) => (
            <Bead key={bd.id} a={bd.a} b={bd.b} r={bd.r} mat={mat} />
          ))}
        </group>
      </group>
      {/* ฟิล์มใส: แผ่นรองสีเข้มด้านหลัง (เหมือนติดบนขวด/กระจก) — บนพื้นขาวของ viewer ลายขาว/ฟิล์มใสจะมองไม่เห็นเลย */}
      {mat.clear && (
        <mesh position={[0, 0, -2]}>
          <planeGeometry args={[dieline.width * 1.35, dieline.height * 1.35]} />
          <meshStandardMaterial color="#3e4a54" roughness={0.55} metalness={0.1} />
        </mesh>
      )}
      {dims && dims.length > 0 && <DimBadge3D targetRef={modelRef} bodyRef={bodyRef} dims={dims} lengthUnit={lengthUnit ?? 'mm'} variant={dimVariant} back={viewSide(dieline) < 0} />}
    </>
  )
}

// นามบัตรใน 3D = การ์ดใบเดียว (แผ่นบาง) พิมพ์ลายหน้าที่ +Z และลายหลังที่ -Z
// ลายมาจาก texture แผ่นคลี่ผืนเดียวกับ blueprint (หน้าอยู่ช่วง x ซ้าย, หลังอยู่ช่วง x ขวา)
// จึงคำนวณ UV ของแต่ละหน้าให้ชี้ไปช่วง x ของหน้านั้น ๆ — หลังกลับ (หมุนรอบแกน Y) ให้อ่านถูกด้าน
function CardModel({ dieline, mat, decos, fillColor, fillImage, fillGrad, dims, lengthUnit, dimVariant, watermark }: ModelProps) {
  const paper = usePaperTile(mat, dieline.width, dieline.height)
  const tex = useSheetTexture(dieline, mat, decos ?? [], fillColor, fillImage, watermark, fillGrad, paper)
  const maps = useFinishMaps({
    sheetW: dieline.width,
    sheetH: dieline.height,
    decos: decos ?? [],
    baseRough: mat.roughness ?? 0.8,
    baseMetal: mat.metalness ?? 0,
    grain: mat.surface,
  })
  const front = dieline.panels[0]
  const back = dieline.panels[1]
  const fxs = front.outline.map((p) => p.x)
  const ys = front.outline.map((p) => p.y)
  const bxs = back.outline.map((p) => p.x)
  const w = Math.max(...fxs) - Math.min(...fxs)
  const h = Math.max(...ys) - Math.min(...ys)
  const fx0 = Math.min(...fxs)
  const bx0 = Math.min(...bxs)
  const t = Math.max(mat.thickness, 0.3)
  const W = dieline.width
  const H = dieline.height

  // สร้างระนาบสองหน้าพร้อม UV ที่ชี้ไปช่วง x ของหน้านั้นบน texture แผ่นคลี่
  const { frontGeo, backGeo } = useMemo(() => {
    const mk = (x0: number) => {
      const g = new THREE.PlaneGeometry(w, h)
      const pos = g.attributes.position
      const uv = new Float32Array(pos.count * 2)
      for (let i = 0; i < pos.count; i++) {
        const sheetX = x0 + (pos.getX(i) + w / 2) // local x (-w/2..w/2) → x ของหน้าบนแผ่น
        const sheetY = h / 2 - pos.getY(i) // local y → y ของแผ่น (y ชี้ลง)
        uv[i * 2] = sheetX / W
        uv[i * 2 + 1] = 1 - sheetY / H
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      return g
    }
    return { frontGeo: mk(fx0), backGeo: mk(bx0) }
  }, [w, h, fx0, bx0, W, H])

  useLayoutEffect(
    () => () => {
      frontGeo.dispose()
      backGeo.dispose()
    },
    [frontGeo, backGeo],
  )

  const eps = 0.05
  const rough = mat.roughness ?? 0.8
  const metal = mat.metalness ?? 0 // กระดาษมุก: เหลือบมุกทั้งสองหน้า

  // three คอมไพล์ shader ตาม define ตอนสร้าง — ถ้า material ถูกสร้างตอน tex ยังเป็น null
  // (การ์ดขึ้นจอก่อน texture วาดเสร็จ) แล้ว tex มาทีหลัง map จะไม่ขึ้นจนกว่าจะ needsUpdate
  // (เหมือน PanelMesh) — ไม่งั้นการ์ดค้างเป็นสีวัสดุล้วนไม่มีลาย
  const frontMat = useRef<THREE.MeshStandardMaterial>(null!)
  const backMat = useRef<THREE.MeshStandardMaterial>(null!)
  const hasTex = !!(tex ?? paper)
  const hasOrm = !!maps.orm
  const hasBump = !!(maps.bump ?? paper?.normal)
  useLayoutEffect(() => {
    if (frontMat.current) frontMat.current.needsUpdate = true
    if (backMat.current) backMat.current.needsUpdate = true
  }, [hasTex, hasOrm, hasBump])

  const modelRef = useRef<THREE.Group>(null)

  return (
    <>
      <group ref={modelRef}>
        {/* ตัวการ์ด: ความหนา + ขอบกระดาษ สีวัสดุล้วน */}
        <mesh>
          <boxGeometry args={[w, h, t]} />
          <meshStandardMaterial color={mat.color} roughness={rough} metalness={0} />
        </mesh>
        {/* ด้านหน้า (+Z) */}
        <mesh geometry={frontGeo} position={[0, 0, t / 2 + eps]}>
          <meshStandardMaterial ref={frontMat} map={tex ?? paper?.color ?? null} color={tex || paper ? '#ffffff' : mat.color} {...finishMaterialProps(maps, rough, metal)} normalMap={maps.bump ?? paper?.normal ?? null} />
        </mesh>
        {/* ด้านหลัง (-Z) — หมุน 180° รอบแกน Y ให้ลายอ่านถูกด้านเมื่อพลิกการ์ด */}
        <mesh geometry={backGeo} position={[0, 0, -t / 2 - eps]} rotation={[0, Math.PI, 0]}>
          <meshStandardMaterial ref={backMat} map={tex ?? paper?.color ?? null} color={tex || paper ? '#ffffff' : mat.color} {...finishMaterialProps(maps, rough, metal)} normalMap={maps.bump ?? paper?.normal ?? null} />
        </mesh>
      </group>
      {dims && dims.length > 0 && <DimBadge3D targetRef={modelRef} dims={dims} lengthUnit={lengthUnit ?? 'mm'} variant={dimVariant} back={viewSide(dieline) < 0} />}
    </>
  )
}

export function Viewer3D(props: ModelProps) {
  const t = useT()
  const card = isCardDieline(props.dieline)
  return (
    <SafeCanvas
      events={safeCanvasEvents}
      camera={{ position: [280, 220, 340], fov: 36, near: 1, far: 8000 }}
      role="img"
      aria-label={card ? t('มุมมอง 3 มิติของนามบัตร (หมุนดูหน้า-หลังได้)', '3D view of the business card (rotate to see front and back)') : t('มุมมอง 3 มิติของกล่องที่กำลังพับ', '3D view of the box folding')}
    >
      {!props.transparentBackground && <color attach="background" args={['#ffffff']} />}
      <SceneLighting mode={props.lightMode ?? 'soft'} />
      {card ? <CardModel {...props} /> : <FoldedModel {...props} />}
      <OrbitControls makeDefault enableDamping />
      <FitCamera dieline={props.dieline} previewDepth={props.artworkPreview && props.fold === 1 ? props.depth : undefined}
        fold={props.fold} tilt={props.tilt} spin={props.spin} depth={props.depth} dims={!!props.dims?.length} />
      {props.extra}
    </SafeCanvas>
  )
}
