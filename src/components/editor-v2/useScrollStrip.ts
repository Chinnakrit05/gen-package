import { useEffect, type DependencyList, type RefObject } from 'react'

// แถบเลื่อนแนวนอนของ V2 (แถบหมวดแผงโมเดล / แถบหมวดคลังองค์ประกอบ — ผู้ใช้ขอ 4 และ 17 ธ.ค. 2026):
// ทัชเลื่อนเอง, เมาส์ลากแถบได้แบบนิ้ว (ลากเกิน 4 px = เลื่อน ไม่นับเป็นคลิก), ล้อเมาส์แนวตั้ง = เลื่อนแนวนอน;
// แถบบอกตำแหน่งวาดเอง (ซ่อน scrollbar ของเบราว์เซอร์) — `bar` ได้ตัวแปร --thumb-w / --thumb-x และ hidden เมื่อไม่ต้องเลื่อน
// ระหว่างลากด้วยเมาส์ strip ได้ class `is-dragging` (CSS ปิด snap + pointer-events ของปุ่ม)
export function useScrollStrip(stripRef: RefObject<HTMLElement | null>, barRef: RefObject<HTMLElement | null>, deps: DependencyList = []) {
  useEffect(() => {
    const strip = stripRef.current
    if (!strip) return
    const bar = barRef.current
    const sync = () => {
      if (!bar) return
      const ratio = strip.scrollWidth > 0 ? strip.clientWidth / strip.scrollWidth : 1
      const max = strip.scrollWidth - strip.clientWidth
      bar.hidden = ratio >= 0.999
      bar.style.setProperty('--thumb-w', `${ratio * 100}%`)
      bar.style.setProperty('--thumb-x', `${max > 0 ? (strip.scrollLeft / max) * (1 - ratio) * 100 / ratio : 0}%`)
    }
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY) || strip.scrollWidth <= strip.clientWidth) return
      event.preventDefault()
      strip.scrollLeft += event.deltaY
    }
    let drag: { id: number; x: number; left: number; moved: boolean } | null = null
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || strip.scrollWidth <= strip.clientWidth) return
      drag = { id: event.pointerId, x: event.clientX, left: strip.scrollLeft, moved: false }
    }
    const onMove = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return
      const dx = event.clientX - drag.x
      if (!drag.moved && Math.abs(dx) < 4) return
      if (!drag.moved) {
        drag.moved = true
        strip.setPointerCapture(event.pointerId)
        strip.classList.add('is-dragging')
      }
      strip.scrollLeft = drag.left - dx
    }
    const onUp = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return
      const moved = drag.moved
      drag = null
      strip.classList.remove('is-dragging')
      if (!moved) return
      // คลิกที่ตามมาหลังลาก (ปล่อยบนปุ่ม) ไม่ใช่การเลือก
      const swallow = (click: MouseEvent) => { click.stopPropagation(); click.preventDefault() }
      strip.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => strip.removeEventListener('click', swallow, { capture: true }), 0)
    }
    sync()
    const resize = new ResizeObserver(sync)
    resize.observe(strip)
    strip.addEventListener('scroll', sync, { passive: true })
    strip.addEventListener('wheel', onWheel, { passive: false })
    strip.addEventListener('pointerdown', onDown)
    strip.addEventListener('pointermove', onMove)
    strip.addEventListener('pointerup', onUp)
    strip.addEventListener('pointercancel', onUp)
    return () => {
      resize.disconnect()
      strip.removeEventListener('scroll', sync)
      strip.removeEventListener('wheel', onWheel)
      strip.removeEventListener('pointerdown', onDown)
      strip.removeEventListener('pointermove', onMove)
      strip.removeEventListener('pointerup', onUp)
      strip.removeEventListener('pointercancel', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
