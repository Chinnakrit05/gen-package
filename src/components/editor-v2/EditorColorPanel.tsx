import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Minus, Pipette, Plus, X } from 'lucide-react'
import { GRADIENT_MAX_STOPS, gradColorAt, gradCss, gradKind, gradStops, gradWithKind, gradWithStops, type GradientDef, type GradientStop } from '../../core/artwork'
import { gradKey } from '../../core/designColors'
import { useT } from '../../i18n'
import { imgSectionDefaultIconPlusStateNormal } from './assets'
import './editor-color-panel.css'

export interface EditorColorPanelProps {
  /** ข้อความเมื่อไม่มีชิ้นให้ตั้งสี — แสดงแทนเนื้อหาแผงทั้งหมด */
  empty?: string
  title?: string
  value: string | null
  onChange(hex: string): void
  palette: string[]
  onSave?(hex: string): void
  onClear?(): void
  opacity?: number
  onOpacityChange?(opacity: number): void
  gradient?: GradientDef
  onGradientChange?(gradient: GradientDef | undefined): void
  initialOpen?: boolean
  // จำว่าป๊อปอัปเปิดอยู่ข้ามการเปลี่ยนชิ้น (แผง key ตามชิ้น): กดชิ้นอื่นบนแบบแล้วป๊อปอัปเปิดค้างและเปลี่ยนตามชิ้นใหม่ (U21)
  keepOpen?: { current: boolean }
  disabled?: boolean
  children?: ReactNode
  // ปุ่ม ✕ ที่หัวแผง (เช่น แผงสีพื้นหลัง → กลับแถบตกแต่ง)
  onClose?(): void
  // แถว "สีแนะนำ" ใต้แถวสีที่บันทึกไว้
  suggested?: string[]
  // จำนวนสีที่บันทึกไว้ที่โชว์ในแถวแรก (ค่าเริ่มต้น 2)
  maxSwatches?: number
  // ตัวปรับค่าใต้ความทึบแสง (เช่น ความหนาเส้นขอบ) และหัวข้อเหนือแถวสี — ใช้กับแผงที่มี ✕ (ดีไซน์ผู้ใช้ 3 ธ.ค. 2026)
  controls?: ReactNode
  // แถวบนสุดใต้หัวแผง ก่อนความทึบแสง (สไตล์เส้นขอบ)
  topControls?: ReactNode
  swatchTitle?: string
  // สีที่ใช้อยู่บนแบบทั้งหมด (แผงที่มี ✕) — แสดงต่อจากปุ่มดูดสีแทนสีที่บันทึกไว้ ลำดับตามที่ส่งมา (designPalette sort 'order': สีพื้น แล้วชิ้นตามลำดับที่ใส่) ไม่ยกสีที่เลือกขึ้นหน้า (ผู้ใช้ขอ 4 ธ.ค. 2026)
  // รายการเป็นไล่สีได้ (GradientDef = วงไล่สี กดแล้วใช้ไล่สีชุดนั้น — โชว์เฉพาะแผงที่มี onGradientChange; ผู้ใช้ขอ 4 ธ.ค. 2026)
  colors?: (string | GradientDef)[]
}

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))

// วงสีที่ใช้อยู่บนแบบ: สีทึบไม่ซ้ำ + ไล่สีไม่ซ้ำ (เทียบด้วย gradKey) คงลำดับที่ส่งมา; ไม่มี onGradientChange (เช่น สีเส้นขอบ) = ซ่อนไล่สี
function usedSwatches(colors: (string | GradientDef)[], withGrads: boolean): (string | { key: string; grad: GradientDef })[] {
  const seen = new Set<string>()
  const out: (string | { key: string; grad: GradientDef })[] = []
  for (const c of colors) {
    if (typeof c === 'string') {
      const hex = normalizeHex(c)
      if (hex && !seen.has(hex)) { seen.add(hex); out.push(hex) }
    } else if (withGrads) {
      const key = gradKey(c)
      if (!seen.has(key)) { seen.add(key); out.push({ key, grad: c }) }
    }
  }
  return out
}

const gradTitle = (g: GradientDef) => gradStops(g).map(st => st.color.toUpperCase()).join(' → ')

function normalizeHex(value: string | null): string | null {
  const hex = value?.trim().replace(/^#/, '') ?? ''
  if (/^[0-9a-f]{3}$/i.test(hex)) return `#${[...hex].map(channel => channel + channel).join('').toLowerCase()}`
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null
}

function rgb(hex: string) {
  return [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255)
}

function hexFromRgb(channels: number[]) {
  return `#${channels.map(channel => Math.round(clamp(channel) * 255).toString(16).padStart(2, '0')).join('')}`
}

function hsvFromHex(hex: string) {
  const [red, green, blue] = rgb(hex)
  const high = Math.max(red, green, blue)
  const low = Math.min(red, green, blue)
  const chroma = high - low
  let hue = 0
  if (chroma > 0) {
    if (high === red) hue = ((green - blue) / chroma) % 6
    else if (high === green) hue = (blue - red) / chroma + 2
    else hue = (red - green) / chroma + 4
  }
  return { hue: (hue * 60 + 360) % 360, saturation: high === 0 ? 0 : chroma / high, brightness: high }
}

function hexFromHsv(hue: number, saturation: number, brightness: number) {
  const chroma = brightness * saturation
  const part = hue / 60
  const intermediate = chroma * (1 - Math.abs(part % 2 - 1))
  const segments = [[chroma, intermediate, 0], [intermediate, chroma, 0], [0, chroma, intermediate], [0, intermediate, chroma], [intermediate, 0, chroma], [chroma, 0, intermediate]]
  return hexFromRgb(segments[Math.floor(part) % 6].map(channel => channel + brightness - chroma))
}

function cmykFromHex(hex: string) {
  const channels = rgb(hex)
  const black = 1 - Math.max(...channels)
  // Match the unprofiled CMYK conversion already used by the PDF exporter.
  return [...channels.map(channel => black >= 1 ? 0 : (1 - channel - black) / (1 - black)), black]
}

// ไอคอนดูดสีตามดีไซน์ = lucide Pipette (หลอดหยด: กระเปาะ · คอ · ปลาย) เส้นหนา สี ink (ผู้ใช้ขอ 9 ธ.ค. 2026)
function PipetteIcon({ size = 22 }: { size?: number }) {
  return <Pipette size={size} strokeWidth={2.25} aria-hidden="true" />
}

function NumericField({ label, value, onCommit, disabled, suffix = '%', max = 100 }: { label: string; value: number; onCommit(value: number): void; disabled?: boolean; suffix?: string; max?: number }) {
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  const commit = () => {
    if (!cancelled.current && draft?.trim() && Number.isFinite(Number(draft))) onCommit(clamp(Number(draft), 0, max))
    cancelled.current = false
    setDraft(null)
  }
  return <label className="v2-cp-number"><span>{label}</span><input type="number" min="0" max={max} step="1" value={draft ?? Math.round(value)} disabled={disabled} onChange={event => setDraft(event.target.value)} onBlur={commit} onKeyDown={event => {
    if (event.key === 'Enter') event.currentTarget.blur()
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelled.current = true; event.currentTarget.blur() }
  }} /><span>{suffix}</span></label>
}

// แถวจุดสีของการ์ดไล่สี (ดีไซน์ผู้ใช้ 4 ธ.ค. 2026): สี (กดเปิดตัวเลือกสีของเบราว์เซอร์) · HEX · ความทึบ % · −
function GradientStopRow({ stop, index, selected, canRemove, onSelect, onColor, onAlpha, onRemove }: { stop: GradientStop; index: number; selected: boolean; canRemove: boolean; onSelect(): void; onColor(hex: string): void; onAlpha(alpha: number): void; onRemove(): void }) {
  const t = useT()
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  const label = `${t('จุดสี', 'Color stop')} ${index + 1}`
  const alpha = stop.alpha ?? 1
  return <div className={`v2-cp-stop-row${selected ? ' is-selected' : ''}`} data-stop={index} onFocus={onSelect} onPointerDown={onSelect}>
    <label className="v2-cp-stop-swatch" title={label}><span style={{ backgroundColor: stop.color, opacity: alpha }} /><input type="color" aria-label={label} value={stop.color} onChange={event => onColor(event.target.value)} /></label>
    <input className="v2-cp-stop-hex" aria-label={`${label} HEX`} spellCheck={false} autoComplete="off" maxLength={7} value={draft ?? stop.color.toUpperCase()} onChange={event => setDraft(event.target.value)} onBlur={() => {
      const hex = normalizeHex(draft)
      if (!cancelled.current && hex) onColor(hex)
      cancelled.current = false
      setDraft(null)
    }} onKeyDown={event => {
      if (event.key === 'Enter') event.currentTarget.blur()
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelled.current = true; event.currentTarget.blur() }
    }} />
    <NumericField label="" value={alpha * 100} onCommit={percent => onAlpha(percent / 100)} />
    <button type="button" className="v2-cp-stop-remove" aria-label={`${t('ลบ', 'Remove')} ${label}`} title={t('ลบจุดสี', 'Remove stop')} disabled={!canRemove} onClick={onRemove}><Minus size={16} aria-hidden="true" /></button>
  </div>
}

// ช่อง Style = ภาพตัวอย่างคงที่ตามดีไซน์ผู้ใช้ (4 ธ.ค. 2026: เขียว→ขาว ไม่ใช่สีของงาน) — ทั้ง 4 แบบวาดจริงทุกทาง (GradientDef.kind)
const STYLE_TEAL = '#12c79b'
const GRADIENT_STYLES = [
  { id: 'linear', th: 'เส้นตรง', en: 'Linear', css: `linear-gradient(90deg, ${STYLE_TEAL}, #fff)` },
  { id: 'radial', th: 'วงกลม', en: 'Radial', css: `radial-gradient(circle closest-side, #fff, ${STYLE_TEAL} 100%)` },
  { id: 'angular', th: 'รอบจุด', en: 'Angular', css: `conic-gradient(#fff, ${STYLE_TEAL})` },
  // ไล่จากกลางเป็นข้าวหลามตัด = สี่ส่วนไล่แนวทแยงออกจากจุดกลาง
  { id: 'diamond', th: 'ข้าวหลามตัด', en: 'Diamond', css: (['top left', 'top right', 'bottom left', 'bottom right'] as const).map(to => `linear-gradient(to ${to}, #fff, #b8efe0 30%, ${STYLE_TEAL} 78%) ${to.replace(' ', ' ')} / 50% 50% no-repeat`).join(', ') },
] as const

const SUGGESTED_COLLAPSED = 20 // 4 แถว × 5 สี

// วางป๊อปอัปสีใต้ปุ่มที่เปิด (ไม่ล้นจอ) + ปิดเมื่อคลิกนอก/Esc — ใช้ร่วมแผงสีและปุ่มจุดสีของแผงสไตล์
function usePopoverPlacement(open: boolean, trigger: RefObject<HTMLElement | null>, popup: RefObject<HTMLElement | null>, close: () => void, deps: unknown[] = [], stays?: (target: Element) => boolean) {
  const [position, setPosition] = useState({ left: 0, top: 0 })
  const closeRef = useRef(close)
  closeRef.current = close
  const staysRef = useRef(stays)
  staysRef.current = stays
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const bounds = trigger.current?.getBoundingClientRect()
      if (!bounds) return
      const width = Math.min(316, window.innerWidth - 24)
      const height = popup.current?.offsetHeight ?? 465
      setPosition({ left: clamp(bounds.left, 12, Math.max(12, window.innerWidth - width - 12)), top: clamp(bounds.bottom + 10, 12, Math.max(12, window.innerHeight - height - 12)) })
    }
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Element && staysRef.current?.(event.target)) return
      if (!popup.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) closeRef.current()
    }
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      event.stopPropagation()
      closeRef.current()
      trigger.current?.focus()
    }
    place()
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, ...deps])
  return position
}

async function eyeDropper(): Promise<string | null> {
  if (!window.EyeDropper) return null
  try { return (await new window.EyeDropper().open()).sRGBHex } catch { return null /* Escape = ยกเลิก */ }
}

// เนื้อหาตัวเลือกสีทึบ: ช่องความอิ่ม/สว่าง · แถบเฉดสี · (ความทึบ) · CMYK · HEX + ดูดสี — ใช้ร่วมแผงสีและปุ่มจุดสี
function SolidColorBody({ hex, onChange, opacity, onOpacityChange, onPick }: { hex: string; onChange(hex: string): void; opacity?: number; onOpacityChange?(value: number): void; onPick(): void }) {
  const t = useT()
  const [hexDraft, setHexDraft] = useState<string | null>(null)
  const [lastHue, setLastHue] = useState(0)
  const cancelledHex = useRef(false)
  const hsv = hsvFromHex(hex)
  const hue = hsv.saturation === 0 || hsv.brightness === 0 ? lastHue : hsv.hue
  const cmyk = cmykFromHex(hex)
  const change = (next: string) => { setHexDraft(null); onChange(next) }
  const changeSaturation = (saturation: number, brightness: number) => {
    setLastHue(hue)
    change(hexFromHsv(hue, clamp(saturation), clamp(brightness)))
  }
  const saturationKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    const amount = event.shiftKey ? .1 : .01
    if (event.key === 'ArrowLeft') changeSaturation(hsv.saturation - amount, hsv.brightness)
    else if (event.key === 'ArrowRight') changeSaturation(hsv.saturation + amount, hsv.brightness)
    else if (event.key === 'ArrowUp') changeSaturation(hsv.saturation, hsv.brightness + amount)
    else if (event.key === 'ArrowDown') changeSaturation(hsv.saturation, hsv.brightness - amount)
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  const commitHex = () => {
    const next = normalizeHex(hexDraft)
    if (!cancelledHex.current && next) change(next)
    cancelledHex.current = false
    setHexDraft(null)
  }
  const changeCmyk = (index: number, percent: number) => {
    const channels = [...cmyk]
    channels[index] = percent / 100
    change(hexFromRgb(channels.slice(0, 3).map(channel => (1 - channel) * (1 - channels[3]))))
  }
  return <>
    <div className="v2-cp-saturation" role="slider" tabIndex={0} aria-label={t('ความอิ่มสีและความสว่าง', 'Saturation and brightness')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hsv.saturation * 100)} aria-valuetext={`${t('ความอิ่มสี', 'Saturation')} ${Math.round(hsv.saturation * 100)}%, ${t('ความสว่าง', 'Brightness')} ${Math.round(hsv.brightness * 100)}%`} style={{ backgroundColor: `hsl(${hue} 100% 50%)` }} onKeyDown={saturationKeyboard} onPointerDown={event => {
      if (event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.focus()
      const bounds = event.currentTarget.getBoundingClientRect()
      changeSaturation((event.clientX - bounds.left) / bounds.width, 1 - (event.clientY - bounds.top) / bounds.height)
    }} onPointerMove={event => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
      const bounds = event.currentTarget.getBoundingClientRect()
      changeSaturation((event.clientX - bounds.left) / bounds.width, 1 - (event.clientY - bounds.top) / bounds.height)
    }}><span style={{ left: `${hsv.saturation * 100}%`, top: `${(1 - hsv.brightness) * 100}%` }} /></div>
    <input className="v2-cp-hue" type="range" min="0" max="359" step="1" aria-label={t('เฉดสี', 'Hue')} value={Math.round(hue)} onChange={event => { const nextHue = Number(event.target.value); setLastHue(nextHue); change(hexFromHsv(nextHue, hsv.saturation, hsv.brightness)) }} />
    {onOpacityChange && <input className="v2-cp-alpha" type="range" min="0" max="100" aria-label={t('ความทึบแสงของสี', 'Color opacity')} value={Math.round(clamp(opacity ?? 1) * 100)} style={{ '--v2-cp-color': hex } as CSSProperties} onChange={event => onOpacityChange(Number(event.target.value) / 100)} />}
    <div className="v2-cp-cmyk">{['C', 'M', 'Y', 'K'].map((label, index) => <NumericField key={label} label={label} value={cmyk[index] * 100} onCommit={percent => changeCmyk(index, percent)} />)}</div>
    <div className="v2-cp-hex"><label><span className="v2-cp-hex-swatch" style={{ backgroundColor: hex }} /><input aria-label={t('รหัสสี HEX', 'HEX color')} spellCheck={false} autoComplete="off" maxLength={7} value={hexDraft ?? hex} onChange={event => setHexDraft(event.target.value)} onBlur={commitHex} onKeyDown={event => {
      if (event.key === 'Enter') event.currentTarget.blur()
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelledHex.current = true; event.currentTarget.blur() }
    }} /></label><button type="button" aria-label={t('ดูดสีจากหน้าจอ', 'Pick a color')} onClick={onPick}><PipetteIcon size={18} /></button></div>
  </>
}

/** ปุ่มจุดสี (วงรุ้ง + สีปัจจุบันกลาง) ที่เปิดตัวเลือกสีชุดเดียวกับแผงสี — แผงสไตล์ (สีเงา/ขอบนอก/fx ข้อความ) แทน input color ของเบราว์เซอร์ (ผู้ใช้ขอ 9 ธ.ค. 2026) */
export function ColorDotPicker({ value, label, disabled, onChange }: { value: string; label: string; disabled?: boolean; onChange(hex: string): void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const nativePicker = useRef<HTMLInputElement>(null)
  const id = useId()
  const hex = normalizeHex(value) ?? '#000000'
  const close = () => setOpen(false)
  const position = usePopoverPlacement(open, trigger, popup, close)
  useEffect(() => { if (disabled) setOpen(false) }, [disabled])
  const pick = async () => {
    const picked = await eyeDropper()
    if (picked) onChange(picked)
    else if (!window.EyeDropper) nativePicker.current?.click()
  }
  return <>
    <button ref={trigger} type="button" className={`v2-ts-color${disabled ? ' disabled' : ''}`} title={label} aria-label={label} aria-haspopup="dialog" aria-controls={id} aria-expanded={open} disabled={disabled} onClick={() => setOpen(v => !v)}>
      <span style={{ background: hex }} aria-hidden="true" />
    </button>
    <input ref={nativePicker} type="color" className="v2-cp-native" tabIndex={-1} aria-hidden="true" value={hex} disabled={disabled} onChange={event => onChange(event.target.value)} />
    {open && createPortal(<div ref={popup} id={id} className="v2-color-popover" role="dialog" aria-label={label} style={{ left: position.left, top: position.top }} onKeyDown={event => {
      event.stopPropagation()
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close(); trigger.current?.focus() }
    }}>
      <button type="button" className="v2-cp-close" aria-label={t('ปิดตัวเลือกสี', 'Close color picker')} onClick={() => { close(); trigger.current?.focus() }}><X size={17} aria-hidden="true" /></button>
      <div className="v2-cp-tabs" role="tablist" aria-label={t('ประเภทสี', 'Color type')}>
        <button type="button" role="tab" aria-selected>{t('สี', 'Color')}</button>
      </div>
      <SolidColorBody hex={hex} onChange={onChange} onPick={() => void pick()} />
    </div>, document.body)}
  </>
}

export function EditorColorPanel({ title, value, onChange, palette, onSave, onClear, opacity = 1, onOpacityChange, gradient: applied, onGradientChange, initialOpen = false, keepOpen, disabled, children, onClose, suggested, maxSwatches = 2, controls, topControls, swatchTitle, colors, empty }: EditorColorPanelProps) {
  const t = useT()
  const [open, setOpen] = useState(initialOpen || (!disabled && !!keepOpen?.current))
  const focusOnOpen = useRef(initialOpen) // เปิดค้างจากชิ้นก่อน = ไม่แย่งโฟกัส (Delete ยังลบชิ้นที่เพิ่งเลือก)
  useEffect(() => { if (keepOpen) keepOpen.current = open }, [open, keepOpen])
  // สีแนะนำพับเหลือ 4 แถวบน (แถวละ 5) — ลูกศรกางดูทั้งหมด (ดีไซน์ผู้ใช้ 9 ธ.ค. 2026)
  const [suggestedOpen, setSuggestedOpen] = useState(false)
  const suggestedId = useId()
  const [stopIndex, setStopIndex] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const nativePicker = useRef<HTMLInputElement>(null)
  const dirtyColor = useRef<string | null>(null)
  const id = useId()
  // สลับแท็บ สี/ไล่สี = ดูเฉย ๆ ยังไม่เปลี่ยนงาน จนกว่าจะเลือกสี/สไตล์/ขยับจุดสี (U6 รายงาน ai-pilot รอบ 3); ปิดป๊อปอัป = กลับไปตามค่าจริง
  // `gradient` = ไล่สีที่แท็บแสดง: ของจริง หรือร่างจากสีปัจจุบันที่ยังไม่ได้ใช้ (`isDraft`)
  const [tab, setTab] = useState<'solid' | 'gradient' | null>(null)
  const solidHex = normalizeHex(value) ?? '#ffffff'
  const gradient: GradientDef | undefined = !onGradientChange || tab === 'solid' ? undefined
    : applied ?? (tab === 'gradient' ? { from: solidHex, to: solidHex === '#ffffff' ? '#061fa6' : '#ffffff', angle: 0 } : undefined)
  const isDraft = !!gradient && !applied
  const stops = gradient ? gradStops(gradient) : []
  const sel = Math.min(stopIndex, Math.max(0, stops.length - 1))
  const activeHex = normalizeHex(gradient ? stops[sel].color : value) ?? '#ffffff'
  const panelTitle = title ?? t('สีพื้น', 'Fill color')
  const currentGradKey = applied ? gradKey(applied) : null
  const visibleColors: (string | { key: string; grad: GradientDef })[] = colors ? usedSwatches(colors, !!onGradientChange) : [...new Set([...(normalizeHex(value) ? [normalizeHex(value)!] : []), ...palette.map(normalizeHex).filter((color): color is string => color !== null)])].slice(0, maxSwatches)

  const changeColor = (hex: string) => {
    dirtyColor.current = hex
    if (gradient && onGradientChange) setStops(stops.map((st, i) => i === sel ? { ...st, color: hex } : st))
    else onChange(hex)
  }
  // ตั้งจุดสีชุดใหม่ (คืนตำแหน่งของ `track` หลังเรียงใหม่ — ลากจุดข้ามกันแล้วจุดที่เลือกยังเป็นตัวเดิม)
  function setStops(next: GradientStop[], track?: GradientStop) {
    if (!gradient || !onGradientChange) return
    const sorted = [...next].sort((a, b) => a.at - b.at)
    if (track) setStopIndex(Math.max(0, sorted.indexOf(track)))
    onGradientChange(gradWithStops(gradient, sorted))
  }
  const addStop = (at: number) => {
    if (!gradient || stops.length >= GRADIENT_MAX_STOPS) return
    const { color, alpha } = gradColorAt(gradient, at)
    const added: GradientStop = { color, at: Math.round(at * 1000) / 1000, ...(alpha < 1 ? { alpha: Math.round(alpha * 100) / 100 } : {}) }
    setStops([...stops, added], added)
  }
  // ปุ่ม + = จุดใหม่กลางช่วงที่กว้างที่สุด
  const addStopInGap = () => {
    let best = 0
    for (let i = 1; i < stops.length; i++) if (stops[i].at - stops[i - 1].at > stops[best + 1].at - stops[best].at) best = i - 1
    addStop((stops[best].at + stops[best + 1].at) / 2)
  }
  const removeStop = (index: number) => {
    if (stops.length <= 2) return
    setStops(stops.filter((_, i) => i !== index))
    setStopIndex(Math.max(0, index - 1))
  }
  const dragStop = useRef<{ stop: GradientStop; bar: DOMRect } | null>(null)
  const barAt = (clientX: number, bar: DOMRect) => clamp((clientX - bar.left) / bar.width)
  const close = () => {
    if (dirtyColor.current) onSave?.(dirtyColor.current)
    dirtyColor.current = null
    setOpen(false)
    setTab(null)
  }
  const pickFromScreen = async () => {
    if (!window.EyeDropper) { nativePicker.current?.click(); return }
    const picked = await eyeDropper()
    if (!picked) return
    changeColor(picked)
    onSave?.(picked)
  }

  const position = usePopoverPlacement(open, trigger, popup, close, [onSave, !!gradient, !!onOpacityChange], keepOpen && ((target) => {
    if (!target.closest('.dieline-svg')) return false
    if (popup.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    return true
  }))
  // เปลี่ยนชิ้นทั้งที่ป๊อปอัปยังเปิด: เก็บสีที่เพิ่งเลือกเข้าแถวสีเหมือนตอนกดปิด
  const saveRef = useRef(onSave)
  saveRef.current = onSave
  useEffect(() => () => { if (dirtyColor.current) saveRef.current?.(dirtyColor.current) }, [])

  useLayoutEffect(() => {
    if (open && focusOnOpen.current) popup.current?.querySelector<HTMLButtonElement>('[role=tab][aria-selected=true]')?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => { if (disabled) { setOpen(false); setTab(null) } }, [disabled])
  useEffect(() => { if (initialOpen && !disabled) setOpen(true) }, [initialOpen, disabled])

  const head = onClose
    ? <div className="v2-cp-head"><h3>{panelTitle}</h3><button type="button" className="v2-cp-head-close" aria-label={t('ปิด', 'Close')} title={t('ปิด', 'Close')} onClick={onClose}><X size={20} aria-hidden="true" /></button></div>
    : <h3>{panelTitle}</h3>
  // ไม่มีชิ้นให้ตั้งสี = บอกตรง ๆ แทนช่องสีที่กดแล้วไม่มีผล (U7 รายงานถุงมัทฉะ)
  if (empty) return <div className={`v2-color-panel${onClose ? ' has-head' : ''}`}>{head}<p className="hint">{empty}</p></div>
  return <div className={`v2-color-panel${onClose ? ' has-head' : ''}`}>
    {onClose && head}
    {topControls}
    {onOpacityChange && <div className="v2-cp-opacity"><div><strong>{t('ความทึบแสง', 'Opacity')}</strong><span>{Math.round(clamp(opacity) * 100)} %</span></div><input type="range" min="0" max="100" value={Math.round(clamp(opacity) * 100)} disabled={disabled} style={{ '--fill': `${Math.round(clamp(opacity) * 100)}%` } as CSSProperties} aria-label={t('ความทึบแสง', 'Opacity')} onChange={event => onOpacityChange(Number(event.target.value) / 100)} /></div>}
    {controls}
    {onClose ? swatchTitle && <h4 className="v2-cp-section">{swatchTitle}</h4> : head}
    <div className="v2-cp-swatches">
      <button ref={trigger} type="button" className="v2-cp-swatch v2-cp-add" aria-label={t('เลือกสีเพิ่มเติม', 'More colors')} title={t('เลือกสีเพิ่มเติม', 'More colors')} aria-haspopup="dialog" aria-controls={id} aria-expanded={open} disabled={disabled} onClick={() => open ? close() : setOpen(true)}><img src={imgSectionDefaultIconPlusStateNormal} alt="" /></button>
      {onClear && <button type="button" className="v2-cp-swatch v2-cp-clear" aria-label={t('ไม่มีสี', 'No color')} title={t('ไม่มีสี', 'No color')} aria-pressed={!value || value === 'none'} disabled={disabled} onClick={onClear} />}
      <button type="button" className="v2-cp-swatch v2-cp-pipette" aria-label={t('ดูดสีจากหน้าจอ', 'Pick a color')} title={t('ดูดสีจากหน้าจอ', 'Pick a color')} disabled={disabled} onClick={() => void pickFromScreen()}><PipetteIcon /></button>
      {visibleColors.map(color => typeof color !== 'string'
        ? <button key={color.key} type="button" className="v2-cp-swatch v2-cp-grad-swatch" style={{ background: gradCss(color.grad) }} aria-label={t('ใช้ไล่สีนี้', 'Use this gradient')} title={gradTitle(color.grad)} aria-pressed={currentGradKey === color.key} disabled={disabled} onClick={() => onGradientChange?.(color.grad)} />
        : <button key={color} type="button" className="v2-cp-swatch" style={{ backgroundColor: color }} aria-label={`${t('ใช้สี', 'Use color')} ${color}`} title={color} aria-pressed={!applied && normalizeHex(value) === color} disabled={disabled} onClick={() => onChange(color)} />)}
    </div>
    {suggested && suggested.length > 0 && <>
      {suggested.length > SUGGESTED_COLLAPSED ? (
        <button type="button" className="v2-cp-sub v2-cp-sub-toggle" aria-expanded={suggestedOpen} aria-controls={suggestedId} onClick={() => setSuggestedOpen(v => !v)}>
          <span>{t('สีแนะนำ', 'Suggested colors')}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      ) : <h4 className="v2-cp-sub">{t('สีแนะนำ', 'Suggested colors')}</h4>}
      <div id={suggestedId} className="v2-cp-swatches v2-cp-suggested">{(suggestedOpen ? suggested : suggested.slice(0, SUGGESTED_COLLAPSED)).map(color => <button key={color} type="button" className="v2-cp-swatch" style={{ backgroundColor: color }} aria-label={`${t('ใช้สี', 'Use color')} ${color}`} title={color} aria-pressed={!applied && normalizeHex(value) === normalizeHex(color)} disabled={disabled} onClick={() => { onChange(color); onSave?.(color) }} />)}</div>
    </>}
    <input ref={nativePicker} type="color" className="v2-cp-native" tabIndex={-1} aria-label={t('ตัวเลือกสีของเบราว์เซอร์', 'Browser color picker')} value={activeHex} disabled={disabled} onChange={event => changeColor(event.target.value)} />
    {children}
    {open && createPortal(<div ref={popup} id={id} className={`v2-color-popover${gradient ? ' is-gradient' : ''}`} role="dialog" aria-label={panelTitle} style={{ left: position.left, top: position.top }} onKeyDown={event => {
      event.stopPropagation()
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close(); trigger.current?.focus() }
    }}>
      <button type="button" className="v2-cp-close" aria-label={t('ปิดตัวเลือกสี', 'Close color picker')} onClick={() => { close(); trigger.current?.focus() }}><X size={17} aria-hidden="true" /></button>
      <div className="v2-cp-tabs" role="tablist" aria-label={t('ประเภทสี', 'Color type')} onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')]
        const current = tabs.indexOf(document.activeElement as HTMLButtonElement)
        const next = (current + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length
        event.preventDefault()
        event.stopPropagation()
        tabs[next]?.focus()
        tabs[next]?.click()
      }}>
        <button type="button" role="tab" aria-selected={!gradient} onClick={() => setTab('solid')}>{t('สี', 'Color')}</button>
        {onGradientChange && <button type="button" role="tab" aria-selected={!!gradient} onClick={() => setTab('gradient')}>{t('ไล่สี', 'Gradient')}</button>}
      </div>
      {gradient && onGradientChange ? <div className="v2-cp-gradient">
        {isDraft && <p className="v2-cp-draft" role="status">{t('ยังไม่เปลี่ยนสี เลือกสไตล์หรือปรับสีเพื่อใช้ไล่สี', 'Not applied yet. Pick a style or change a color to use this gradient.')}</p>}
        <div className="v2-cp-gradient-bar" title={t('คลิกแถบเพื่อเพิ่มจุดสี', 'Click the bar to add a stop')} onPointerDown={event => {
          if (event.button !== 0 || event.target !== event.currentTarget) return
          addStop(barAt(event.clientX, event.currentTarget.getBoundingClientRect()))
        }}>
          <span className="v2-cp-gradient-fill" style={{ backgroundImage: gradCss(gradWithKind(gradient, 'linear'), 0) }} />
          {stops.map((st, i) => <button key={i} type="button" className="v2-cp-gradient-handle" style={{ left: `${st.at * 100}%`, '--stop': st.color } as CSSProperties} aria-pressed={i === sel}
            aria-label={`${t('จุดสี', 'Color stop')} ${i + 1} ${Math.round(st.at * 100)}%`} title={`${st.color.toUpperCase()} · ${Math.round(st.at * 100)}%`}
            onPointerDown={event => {
              if (event.button !== 0) return
              event.preventDefault()
              event.currentTarget.setPointerCapture(event.pointerId)
              event.currentTarget.focus()
              setStopIndex(i)
              dragStop.current = { stop: st, bar: event.currentTarget.parentElement!.getBoundingClientRect() }
            }}
            onPointerMove={event => {
              const drag = dragStop.current
              if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return
              const moved = { ...drag.stop, at: Math.round(barAt(event.clientX, drag.bar) * 1000) / 1000 }
              const at = stops.indexOf(stops.find(x => x.at === drag.stop.at && x.color === drag.stop.color) ?? stops[sel])
              drag.stop = moved
              setStops(stops.map((x, j) => j === at ? moved : x), moved)
            }}
            onPointerUp={() => { dragStop.current = null }}
            onKeyDown={event => {
              const step = event.shiftKey ? .1 : .01
              const delta = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
              if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeStop(i); return }
              if (!delta) return
              event.preventDefault()
              event.stopPropagation()
              const moved = { ...st, at: Math.round(clamp(st.at + delta) * 1000) / 1000 }
              setStops(stops.map((x, j) => j === i ? moved : x), moved)
            }} />)}
        </div>
        <div className="v2-cp-gradient-head"><h4>{t('ไล่สี', 'Gradient')}</h4><button type="button" aria-label={t('เพิ่มจุดสี', 'Add color stop')} title={t('เพิ่มจุดสี', 'Add color stop')} disabled={stops.length >= GRADIENT_MAX_STOPS} onClick={addStopInGap}><Plus size={18} aria-hidden="true" /></button></div>
        <div className="v2-cp-stop-list">{stops.map((st, i) => <GradientStopRow key={i} stop={st} index={i} selected={i === sel} canRemove={stops.length > 2} onSelect={() => setStopIndex(i)}
          onColor={hex => { dirtyColor.current = hex; setStops(stops.map((x, j) => j === i ? { ...x, color: hex } : x)) }}
          onAlpha={alpha => setStops(stops.map((x, j) => j === i ? { ...x, alpha: clamp(alpha) } : x))}
          onRemove={() => removeStop(i)} />)}</div>
        <h4>{t('รูปแบบ', 'Style')}</h4>
        <div className="v2-cp-gradient-styles">{GRADIENT_STYLES.map(style => <button key={style.id} type="button" className="v2-cp-gradient-style" aria-pressed={!isDraft && gradKind(gradient) === style.id}
          aria-label={t(style.th, style.en)} title={t(style.th, style.en)} onClick={() => onGradientChange(gradWithKind(gradient, style.id))}><span style={{ background: style.css }} /></button>)}</div>
        {(gradKind(gradient) === 'linear' || gradKind(gradient) === 'angular') && <div className="v2-cp-gradient-options"><NumericField label={gradKind(gradient) === 'angular' ? t('มุมเริ่ม', 'Start') : t('มุม', 'Angle')} value={gradient.angle} max={360} suffix="°" onCommit={angle => onGradientChange({ ...gradient, angle })} /></div>}
      </div> : <SolidColorBody hex={activeHex} onChange={changeColor} opacity={opacity} onOpacityChange={onOpacityChange} onPick={() => void pickFromScreen()} />}
    </div>, document.body)}
  </div>
}
