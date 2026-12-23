import { useEffect, useMemo, useReducer, useRef } from 'react'
import type { Deco, FillImage, GradientDef } from '../core/artwork'
import { colorStagesKey, imageColorStages } from '../core/imageStyle'
import { aliasStyledImage, dropStyledAlias } from '../core/imageStyleRender'
import { proofDeco, proofGrad, proofHex, proofImageSrc, proofStyledSrc } from '../core/softProof'

const STYLE_SETTLE_MS = 160 // เลื่อนแถบปรับสี: แปลงทั้งภาพเมื่อหยุดสั้น ๆ ไม่ใช่ทุกขั้น

// สำเนา "ลาย/สีพื้น/รูปพื้น" ที่จำลองสีงานพิมพ์ CMYK สำหรับส่งเข้า blueprint เท่านั้น
// enabled=false → คืนค่าเดิมทุกตัว (ไม่มีค่าใช้จ่าย); รูปภาพแปลงแบบ async ทีละรูปแล้วแคช
// ระหว่างรอใช้รูปเดิมไปก่อน — ค่าที่เก็บในงาน/ไฟล์ส่งออกไม่ถูกแตะเลย
export function useSoftProof(
  enabled: boolean,
  decos: Deco[],
  fillColor: string | null,
  fillImage: FillImage | null,
  fillGrad: GradientDef | null = null,
) {
  const urls = useRef(new Map<string, string>()) // src เดิม → blob URL ที่จำลองแล้ว
  // รูปที่แต่งสี: เก็บผลล่าสุดต่อชิ้น (ระหว่างรอค่าถัดไปใช้ภาพเดิมไปก่อน ไม่กระพริบกลับเป็นสีจอ)
  const styled = useRef(new Map<string, { key: string; url: string }>())
  const [ready, bump] = useReducer((n: number) => n + 1, 0)

  const srcs: string[] = []
  if (enabled) {
    for (const d of decos) if (d.type === 'image' && !d.hidden && !imageColorStages(d).length) srcs.push(d.src)
    if (fillImage) srcs.push(fillImage.src)
  }
  const srcKey = srcs.join('|')

  useEffect(() => {
    let dead = false
    for (const src of srcs) {
      if (urls.current.has(src)) continue
      void proofImageSrc(src).then((url) => {
        urls.current.set(src, url)
        aliasStyledImage(url, src) // เส้นรอบตัวรูป (ขอบสติกเกอร์/เงา) ใช้ของต้นฉบับ
        if (!dead) bump()
      })
    }
    return () => {
      dead = true
    }
    // srcKey ครอบคลุมชุด src แล้ว
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcKey])

  const styledKey = (d: Deco) => {
    const st = d.type === 'image' && !d.hidden ? imageColorStages(d) : []
    return d.type === 'image' && st.length ? `${d.src.length}:${d.src.slice(-48)}|${colorStagesKey(st)}` : null
  }
  const styledKeys = enabled ? decos.map((d) => { const k = styledKey(d); return k ? `${d.id}=${k}` : '' }).join('\n') : ''
  useEffect(() => {
    let dead = false
    const timers: number[] = []
    if (enabled) for (const d of decos) {
      const key = styledKey(d)
      if (!key || d.type !== 'image' || styled.current.get(d.id)?.key === key) continue
      timers.push(window.setTimeout(() => {
        void proofStyledSrc(d.src, imageColorStages(d)).then((url) => {
          if (dead) return void (url.startsWith('blob:') && URL.revokeObjectURL(url))
          const old = styled.current.get(d.id)?.url
          styled.current.set(d.id, { key, url })
          aliasStyledImage(url, d.src)
          bump()
          // คืนภาพเก่าหลังจอเปลี่ยนไปใช้ภาพใหม่แล้ว
          if (old?.startsWith('blob:')) window.setTimeout(() => { dropStyledAlias(old); URL.revokeObjectURL(old) }, 2000)
        })
      }, styled.current.has(d.id) ? STYLE_SETTLE_MS : 0))
    }
    return () => {
      dead = true
      timers.forEach((id) => window.clearTimeout(id))
    }
    // styledKeys ครอบคลุมรูป+ค่าสีทุกชิ้นแล้ว
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styledKeys])

  return useMemo(() => {
    if (!enabled) return { decos, fillColor, fillImage, fillGrad }
    const img = (src: string) => urls.current.get(src) ?? src
    return {
      decos: decos.map((d) => {
        const p = proofDeco(d)
        if (p.type !== 'image') return p
        if (!styledKey(d)) return { ...p, src: img(p.src) }
        const done = styled.current.get(d.id) // สีที่แต่งอยู่ในพิกเซลแล้ว → ไม่ใส่ filter ซ้ำ
        return done ? { ...p, src: done.url, tone: undefined, adjust: undefined } : p
      }),
      fillColor: fillColor ? proofHex(fillColor) : fillColor,
      fillGrad: fillGrad ? proofGrad(fillGrad) : fillGrad,
      fillImage: fillImage ? { ...fillImage, src: img(fillImage.src) } : fillImage,
    }
    // ready = มีรูปแปลงเสร็จเพิ่ม → คำนวณใหม่ให้ได้ URL ล่าสุด
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, decos, fillColor, fillImage, fillGrad, ready])
}
