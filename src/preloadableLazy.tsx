import { lazy, useEffect, useState, type ComponentType, type ReactNode } from 'react'

// React.lazy suspend เสมอในการ render ครั้งแรก (แม้ chunk โหลดเสร็จแล้ว) และ React ค้าง fallback ของ Suspense
// ไว้อย่างน้อย ~300 มส. ก่อนเผยเนื้อหา — หน้า cloud จึงเสียเวลาเปล่าทุกครั้งที่ผ่าน lazy boundary
// (วัด 4 ธ.ค. 2026: CloudRoot ~220 มส. + ProjectsPage ~300 มส.). ตัวนี้เริ่มโหลดล่วงหน้าได้ (`preload`):
// โมดูลมาถึงก่อน mount = render ตรง ๆ; กำลังโหลดอยู่ = แสดง `fallback` เองแบบไม่ผ่าน Suspense (ไม่โดน throttle) แล้วสลับเมื่อมาถึง;
// ยังไม่เคยเริ่มโหลด = lazy ตามเดิม (Suspense ของผู้เรียก). เลือก component ครั้งเดียวต่อการ mount — สลับชนิดกลางทางจะ remount
export function preloadableLazy<P extends object>(load: () => Promise<ComponentType<P>>, fallback: ReactNode = null) {
  let loaded: ComponentType<P> | null = null
  let pending: Promise<ComponentType<P>> | null = null
  const preload = () => {
    pending ??= load().then(
      (component) => (loaded = component),
      (error: unknown) => {
        pending = null // ให้ลองใหม่ได้ (เช่นเน็ตหลุดชั่วคราว)
        throw error
      },
    )
    return pending
  }
  const Lazy = lazy(() => preload().then((component) => ({ default: component })))
  function Preloadable(props: P) {
    const [Component, setComponent] = useState<ComponentType<P> | null>(() => loaded ?? (pending ? null : Lazy))
    useEffect(() => {
      if (Component || !pending) return
      let active = true
      // โหลดล้ม → ให้ lazy (Suspense/ErrorBoundary ของผู้เรียก) จัดการตามปกติ
      pending.then((component) => { if (active) setComponent(() => component) }, () => { if (active) setComponent(() => Lazy) })
      return () => { active = false }
    }, [Component])
    return Component ? <Component {...props} /> : <>{fallback}</>
  }
  return { Component: Preloadable, preload }
}
