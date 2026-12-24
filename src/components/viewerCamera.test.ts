import { describe, expect, it } from 'vitest'
import { cameraPosition, DIM_LABEL_REACH, DIM_TOP_RESERVE_PX, dimsZoom, needsRefit, pouchCameraFit, REFIT_RATIO, vesselCameraFit } from './viewerCamera'

// กล้องของภาชนะ/ถุงต้องจัดใหม่เมื่อสลับรูปทรงหรือขนาดต่างมาก ทั้งที่หน้า 3D ไม่ถูกถอด (เดิมค้างระยะของชิ้นก่อน)
describe('viewer camera refit (ภาชนะ/ถุง)', () => {
  const bottle = { H: 205, labelR: 32.5 } // PET 500 มล.
  const tube = { H: 130, labelR: 15, tube: {} } // หลอด 50 มล.

  it('ตำแหน่งแรกเท่ากับที่ Canvas เคยตั้งเอง (ไม่เปลี่ยนภาพตอนเปิดหน้า 3D)', () => {
    const d = Math.max(130, 15 * 4) * 2.5
    expect(cameraPosition(vesselCameraFit(tube))).toEqual([0, d * 0.12, d]) // หน้าตรง (U2 รายงานขวด)
    const p = Math.max(215, 140) * 2.6
    // ถุงตั้ง/ก้น K เปิดหน้าตรง, แบบอื่นมุมเฉียงเห็นจีบข้าง
    expect(cameraPosition(pouchCameraFit({ H: 215, W: 140 }, 'stand'))).toEqual([0, p * 0.12, p])
    expect(cameraPosition(pouchCameraFit({ H: 215, W: 140 }, 'kseal'))).toEqual([0, p * 0.12, p])
    expect(cameraPosition(pouchCameraFit({ H: 215, W: 140 }, 'gusset'))).toEqual([p * 0.35, p * 0.25, p])
  })

  it('สลับขวด → หลอดโดยไม่ถอดหน้า 3D = จัดกล้องใหม่ (กรณีที่หลอดดูเล็ก/เอียงจนชื่อแบรนด์ไปตกขอบโค้ง)', () => {
    expect(needsRefit(vesselCameraFit(bottle), vesselCameraFit(tube))).toBe(true)
    expect(needsRefit(pouchCameraFit({ H: 215, W: 140 }, 'stand'), pouchCameraFit({ H: 215, W: 140 }, 'gusset'))).toBe(true)
  })

  it('ขยับขนาดทีละน้อยไม่รีเซ็ตมุมที่ผู้ใช้หมุนไว้ ครั้งแรกไม่จัดซ้ำ', () => {
    const a = vesselCameraFit(tube)
    const small = vesselCameraFit({ ...tube, H: 130 * (1 + REFIT_RATIO / 2) })
    const big = vesselCameraFit({ ...tube, H: 130 * (1 + REFIT_RATIO * 1.5) })
    expect(needsRefit(a, small)).toBe(false)
    expect(needsRefit(a, big)).toBe(true)
    expect(needsRefit(null, a)).toBe(false)
  })
})

describe('ซูมออกเมื่อเปิดเส้นบอกขนาด (T10 รายงานขวด)', () => {
  it('ป้ายบนสุดพ้นแถบปุ่มทุกความสูงจอ และไม่ขยายเกินเดิม', () => {
    for (const h of [500, 560, 700, 888, 1300]) {
      const z = dimsZoom(h)
      expect(z).toBeLessThanOrEqual(1)
      expect(h / 2 - (h / 2) * DIM_LABEL_REACH * z).toBeGreaterThanOrEqual(DIM_TOP_RESERVE_PX - 1e-6)
    }
    expect(dimsZoom(1300)).toBe(1)
    expect(dimsZoom(100)).toBe(0.5)
    expect(dimsZoom(700, 1.15)).toBeLessThan(dimsZoom(700))
  })
})
