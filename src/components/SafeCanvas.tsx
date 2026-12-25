import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { useT } from '../i18n'
import { canAutoReload } from '../core/contextLoss'

// <Canvas> ที่กลับมาเองเมื่อ WebGL context หลุด (T6 รายงานกระปุกโลหะ 25 ธ.ค. 2026 — เดิมช่อง 3D ว่างจนกว่าจะโหลดหน้าใหม่)
// เบราว์เซอร์ตัด context ได้เสมอ (ไดรเวอร์จอรีเซ็ต เครื่องพัก หน่วยความจำจอเต็ม) → สร้าง Canvas ใหม่ทั้งชุด
// ไม่รอ webglcontextrestored เพราะ texture แสงสะท้อน/ลายที่วาดลงหน่วยความจำจอหายไปแล้ว ต้องสร้างใหม่อยู่ดี
const RETRY_MS = 300

function ContextGuard({ onLost }: { onLost: () => void }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const el = gl.domElement
    // ถอดตอน unmount ก่อนที่ R3F จะปิด context ของตัวเอง จึงไม่นับการปิดปกติเป็นการหลุด
    const lost = (e: Event) => { e.preventDefault(); onLost() }
    el.addEventListener('webglcontextlost', lost)
    if (gl.getContext().isContextLost()) onLost() // หลุดไปก่อนฉากโหลดเสร็จ
    return () => el.removeEventListener('webglcontextlost', lost)
  }, [gl, onLost])
  return null
}

// สร้าง context ได้จริงไหม (คืนทันที ไม่กินโควตา) — สร้างไม่ได้แล้ว mount Canvas จะได้ช่องว่างเหมือนเดิม
function webglReady(): boolean {
  try {
    const g = document.createElement('canvas').getContext('webgl2')
    g?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!g
  } catch {
    return false
  }
}

export function SafeCanvas({ children, ...props }: ComponentProps<typeof Canvas>) {
  const t = useT()
  const [gen, setGen] = useState(0)
  const [state, setState] = useState<'ok' | 'reloading' | 'failed'>('ok')
  const losses = useRef<number[]>([])
  const onLost = useCallback(() => {
    const now = Date.now()
    const auto = canAutoReload(losses.current, now)
    losses.current.push(now)
    setState(auto ? 'reloading' : 'failed')
  }, [])
  const reload = useCallback(() => {
    if (!webglReady()) return setState('failed')
    setGen((g) => g + 1)
    setState('ok')
  }, [])

  useEffect(() => {
    if (state !== 'reloading') return
    // แท็บซ่อนอยู่ = รอกลับมาก่อน (เบราว์เซอร์ตัด context ของแท็บเบื้องหลังซ้ำได้)
    let timer = 0
    const start = () => {
      clearTimeout(timer)
      if (!document.hidden) timer = window.setTimeout(reload, RETRY_MS)
    }
    start()
    document.addEventListener('visibilitychange', start)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', start) }
  }, [state, reload])

  if (state !== 'ok') {
    return (
      <div className="viewer-lost" role="status">
        <span>{state === 'reloading' ? t('กำลังโหลดภาพ 3D ใหม่…', 'Reloading the 3D view…') : t('ภาพ 3D หยุดทำงาน งานของคุณยังอยู่ครบ', 'The 3D view stopped. Your work is safe.')}</span>
        {state === 'failed' && (
          <button type="button" onClick={() => { losses.current = []; reload() }}>{t('โหลดภาพ 3D ใหม่', 'Reload 3D view')}</button>
        )}
      </div>
    )
  }
  return (
    <Canvas key={gen} {...props}>
      {children}
      <ContextGuard onLost={onLost} />
    </Canvas>
  )
}
