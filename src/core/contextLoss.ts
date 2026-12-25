// ภาพ 3D หลุดซ้ำถี่ ๆ = เครื่องรับไม่ไหว → หยุดโหลดเอง ให้ผู้ใช้กดเอง (ไม่วนโหลดไม่รู้จบ)
const MAX_AUTO = 3
const WINDOW_MS = 60_000

/** โหลดใหม่เองได้ไหม: ภายใน 1 นาทีก่อนหน้าหลุดมาแล้วไม่ถึง 3 ครั้ง */
export const canAutoReload = (losses: readonly number[], now: number): boolean =>
  losses.filter((t) => now - t < WINDOW_MS).length < MAX_AUTO
