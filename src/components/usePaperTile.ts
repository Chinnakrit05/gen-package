import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Material } from '../core/types'
import { TILE_MM, TILE_PX, flutePitch, isTiled, paperTile, toneRGBA, type TiledSurface } from '../core/paperTile'
import { heightToNormal } from './useFinishMaps'

// ผิวประจำวัสดุ (คราฟท์/ลูกฟูก) เป็น texture ปูซ้ำบนพิกัดแผ่นคลี่ — ดู core/paperTile.ts
export interface PaperMaps {
  color: THREE.CanvasTexture // สีวัสดุ + ลายเยื่อ (ด้านใน และด้านนอกที่ยังไม่มีลายพิมพ์)
  normal: THREE.CanvasTexture
  edge: THREE.CanvasTexture | null // ขอบตัดลูกฟูก: กระดาษผิวสองชั้น + ลอนกลาง (u = หนึ่งลอน, v = ความหนา)
  // ลายเยื่อทับบนผ้าใบ texture ลาย (s px/มม.) — strength 0..1
  paint: (ctx: CanvasRenderingContext2D, s: number, strength: number) => void
}

function canvasOf(data: Uint8ClampedArray<ArrayBuffer>, n: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = n
  c.getContext('2d')!.putImageData(new ImageData(data, n, n), 0, 0)
  return c
}

// ภาพของแผ่นลายใช้ร่วมทุก viewer (จอหลัก/จอเล็ก/ตัวถ่ายภาพย่อ) — คำนวณครั้งเดียวต่อชนิด
const cache = new Map<string, { tone: HTMLCanvasElement; normal: HTMLCanvasElement }>()
function images(surface: TiledSurface, across: boolean) {
  const key = `${surface}|${across}`
  let c = cache.get(key)
  if (!c) {
    const t = paperTile(surface, across)
    c = {
      tone: canvasOf(toneRGBA(t.tone), t.n),
      normal: canvasOf(heightToNormal(null, t.n, t.n, t.n / TILE_MM, true, t.height, true), t.n),
    }
    cache.set(key, c)
  }
  return c
}

const EDGE_W = 64
function edgeCanvas(color: string, pitch: number, thickness: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = EDGE_W
  c.height = 64
  const g = c.getContext('2d')!
  const H = c.height
  const px = H / thickness // px ต่อมม. แนวความหนา
  const base = new THREE.Color(color)
  const tint = (k: number) => `#${base.clone().multiplyScalar(k).getHexString()}`
  g.fillStyle = tint(0.3) // ช่องว่างในลอน (มืด)
  g.fillRect(0, 0, EDGE_W, H)
  const liner = Math.max(6, 0.32 * px)
  g.strokeStyle = tint(0.8)
  g.lineWidth = Math.max(6, 0.3 * px * Math.min(1, pitch / 4))
  g.beginPath()
  const mid = H / 2
  const amp = mid - liner
  for (let x = -4; x <= EDGE_W + 4; x++) g.lineTo(x, mid - amp * Math.cos((2 * Math.PI * x) / EDGE_W))
  g.stroke()
  g.fillStyle = color
  g.fillRect(0, 0, EDGE_W, liner)
  g.fillRect(0, H - liner, EDGE_W, liner)
  return c
}

export function usePaperTile(mat: Material, sheetW: number, sheetH: number, across = false): PaperMaps | null {
  const surface = isTiled(mat.surface) ? mat.surface : null
  const maps = useMemo<PaperMaps | null>(() => {
    if (!surface) return null
    const { tone, normal } = images(surface, across)
    const onSheet = (c: HTMLCanvasElement, space: THREE.ColorSpace) => {
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = space
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(sheetW / TILE_MM, sheetH / TILE_MM)
      t.offset.set(0, 1 - sheetH / TILE_MM) // แผ่นลายเริ่มมุมซ้ายบนของแผ่นคลี่ ตรงกับที่วาดลงผ้าใบลาย
      t.anisotropy = 8
      return t
    }
    const solid = document.createElement('canvas')
    solid.width = solid.height = TILE_PX
    const g = solid.getContext('2d')!
    g.fillStyle = mat.color
    g.fillRect(0, 0, TILE_PX, TILE_PX)
    g.drawImage(tone, 0, 0)
    const pitch = flutePitch(surface)
    let edge: THREE.CanvasTexture | null = null
    if (pitch) {
      edge = new THREE.CanvasTexture(edgeCanvas(mat.color, pitch, mat.thickness))
      edge.colorSpace = THREE.SRGBColorSpace
      edge.wrapS = THREE.RepeatWrapping
      edge.anisotropy = 8
    }
    return {
      color: onSheet(solid, THREE.SRGBColorSpace),
      normal: onSheet(normal, THREE.NoColorSpace),
      edge,
      paint: (ctx, s, strength) => {
        const p = ctx.createPattern(tone, 'repeat')
        if (!p) return
        const k = (s * TILE_MM) / TILE_PX
        ctx.save()
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = strength
        ctx.scale(k, k)
        ctx.fillStyle = p
        ctx.fillRect(0, 0, ctx.canvas.width / k, ctx.canvas.height / k)
        ctx.restore()
      },
    }
  }, [surface, across, mat.color, mat.thickness, sheetW, sheetH])
  useEffect(
    () => () => {
      maps?.color.dispose()
      maps?.normal.dispose()
      maps?.edge?.dispose()
    },
    [maps],
  )
  return maps
}
