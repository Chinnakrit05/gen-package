import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine, Bold, FoldVertical, Group, IndentIncrease, Italic, List, SquareRoundCorner, Underline, Ungroup } from 'lucide-react'
import { FONTS, gradCss, hasCorners, type GradientDef, paintsStroke, shapeRadiusMax, withTextW, type AlignMode, type Deco, type TextEl } from '../../core/artwork'
import { LETTER_SPACING_RANGE } from '../../core/textFx'
import { useT } from '../../i18n'
import * as assets from './assets'
import { useSmoothSlider } from './useSmoothSlider'

// เมาส์ (คอม) — query เดียวกับ CSS ที่ซ่อนปุ่มเลือกหลายรายการบนทัช; ฟังการเปลี่ยน (จอทัชที่ต่อเมาส์)
const FINE_POINTER = '(hover: hover) and (pointer: fine)'
function useFinePointer(): boolean {
  const [fine, setFine] = useState(() => typeof matchMedia === 'function' && matchMedia(FINE_POINTER).matches)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia(FINE_POINTER)
    const on = () => setFine(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return fine
}

// สีที่ปุ่มสีแสดง (T15 รายงาน ai-pilot รอบ 3): สีจริง/ไล่สีจริง, ไม่มีสี = วงขาวขีดแดง, หลายสีในชุดที่เลือก = แบ่งช่องตามสี, ชิ้นที่ไม่มีช่องสีนี้ (รูป) = เทา
const NO_COLOR = 'linear-gradient(to top right, transparent calc(50% - 1.2px), #e5484d calc(50% - 1.2px), #e5484d calc(50% + 1.2px), transparent calc(50% + 1.2px)), #ffffff'
const NOT_APPLICABLE = '#dfe5e7'
const isNone = (c: string | null | undefined) => !c || c === 'none'
const fillPaint = (d: Deco, multi: boolean): string | null => {
  if (d.type !== 'text' && d.type !== 'shape' && d.type !== 'path') return null
  const line = paintsStroke(d, multi)
  if (d.grad && !line) return gradCss(d.grad)
  const c = d.type === 'text' ? d.color : line ? d.stroke : d.fill
  return isNone(c) ? NO_COLOR : c
}
export function swatchPaint(items: Deco[]): string {
  const paints = [...new Set(items.map((d) => fillPaint(d, items.length > 1)).filter((p): p is string => !!p))]
  if (paints.length <= 1) return paints[0] ?? NOT_APPLICABLE
  // ช่องของวงแบ่งต้องเป็นสีเดียว: ไล่สี/ไม่มีสีแทนด้วยสีแรกของไล่สี/ขาว
  const solid = [...new Set(items.flatMap((d) => {
    const p = fillPaint(d, items.length > 1)
    return p === null ? [] : p === NO_COLOR ? ['#ffffff'] : 'grad' in d && d.grad ? [d.grad.from] : [p]
  }))].slice(0, 6)
  const step = 100 / solid.length
  return `conic-gradient(${solid.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ')})`
}

interface Props {
  /** ชิ้นที่เลือกทั้งหมด — ปุ่มสีแสดงสีจริงแม้เลือกหลายชิ้น */
  selection: Deco[]
  selected: Deco | undefined
  backgroundColor: string | null
  backgroundGrad?: GradientDef | null
  onColor(target: 'background' | 'fill' | 'stroke'): void
  count: number
  disabled: boolean
  advanced: boolean
  onAdvanced: () => void
  /** ปุ่ม "สไตล์" → แผงสไตล์ตัวอักษร/การพิมพ์ในแถบซ้าย (ไม่ส่ง = เปิดแถบปรับแต่งเดิม) */
  onStyle?: () => void
  /** เปลี่ยนฟอนต์ของข้อความทุกชิ้นในชุดที่เลือก */
  onFont: (font: string) => void
  onPatch: (update: (deco: Deco) => Deco) => void
  onDuplicate: () => void
  onLock: () => void
  onDelete: () => void
  onLayers: () => void
  // โหมดเลือกหลายรายการ (flow ผู้ใช้ 5 ธ.ค. 2026): 'pick' = เลือกชิ้น (แสดงจำนวน ขยับไม่ได้) → ยืนยัน →
  // 'edit' = ย้าย/ย่อ/หมุน/จัดกลุ่มทั้งชุด → เสร็จสิ้น = กลับโหมดปกติและยกเลิกการเลือกทั้งหมด
  multiMode: false | 'pick' | 'edit'
  onMultiMode: () => void
  onMultiConfirm: () => void
  onMultiDone: () => void
  onAlign: (mode: AlignMode) => void
  grouped: boolean // ชุดที่เลือกเป็นกลุ่มเดียวครบอยู่แล้ว → ปุ่มกลายเป็น "แยกกลุ่ม" (iPad ไม่มีคีย์ลัด)
  onGroup: () => void
  onUngroup: () => void
}

export function EditorToolbar({ selection, selected, backgroundColor, backgroundGrad, onColor, count, disabled, advanced, onAdvanced, onStyle, onFont, onPatch, onDuplicate, onLock, onDelete, onLayers, multiMode, onMultiMode, onMultiConfirm, onMultiDone, onAlign, grouped, onGroup, onUngroup }: Props) {
  const t = useT()
  const cornered = selected?.type === 'shape' && hasCorners(selected.shape)
  const [popover, setPopover] = useState<Pop | null>(null)
  const root = useRef<HTMLDivElement>(null)
  // การ์ดที่ดรอปลงจากปุ่ม (ความทึบแสง/ขอบมน/ตัวหนา-เอียง-ขีดเส้นใต้/ระยะห่าง/จัดชิด) วางให้กึ่งกลางการ์ดตรงกึ่งกลางปุ่มที่กดเปิด:
  // จำกึ่งกลางปุ่ม (พิกัดเทียบแถบเครื่องมือ) แล้ววัดความกว้างการ์ดจริงหลัง render — ไม่ให้ล้นจอ (ปุ่มชิดขอบหน้าต่างมาก ๆ)
  const [anchorX, setAnchorX] = useState(0)
  const card = useRef<HTMLDivElement>(null)
  const togglePop = (kind: Pop, button: HTMLElement) => {
    if (popover === kind) { setPopover(null); return }
    const bar = root.current?.getBoundingClientRect()
    const b = button.getBoundingClientRect()
    if (bar) setAnchorX(b.left + b.width / 2 - bar.left)
    setPopover(kind)
  }
  useLayoutEffect(() => {
    const el = card.current
    const bar = root.current?.getBoundingClientRect()
    if (!el || !bar) return
    const w = el.offsetWidth
    el.style.left = `${Math.min(Math.max(anchorX - w / 2, 8 - bar.left), window.innerWidth - 8 - w - bar.left)}px`
  }, [popover, anchorX])
  useEffect(() => {
    if (!popover) return
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setPopover(null) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setPopover(null) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape) }
  }, [popover])
  useEffect(() => { setPopover(null) }, [selected?.id, selected?.locked, disabled, multiMode])
  const finePointer = useFinePointer()
  // การ์ดใต้แถบเครื่องมือของโหมดเลือกหลายรายการ: ขั้นเลือก = "เลือกหลายรายการ N ชิ้น · ยืนยัน",
  // ขั้นจัดการ = "N องค์ประกอบ · จัดกลุ่ม/แยกกลุ่ม · เสร็จสิ้น" (ดีไซน์ผู้ใช้ 5 ธ.ค. 2026)
  const multiCard = multiMode && (
    <div className="v2-multi-card" role="group" aria-label={t('เลือกหลายรายการ', 'Multi-select')}
      title={multiMode === 'pick' ? (finePointer ? t('คลิกชิ้นเพื่อเพิ่ม/เอาออก', 'Click items to add or remove') : t('แตะชิ้นเพื่อเพิ่ม/เอาออก', 'Tap items to add or remove')) : undefined}>
      {multiMode === 'pick' ? <>
        <span className="v2-multi-count">{t('เลือกหลายรายการ', 'Multi-select')} {t(`${count} ชิ้น`, `${count} items`)}</span>
        <span className="v2-multi-divider" aria-hidden="true" />
        <button type="button" className="v2-multi-confirm" disabled={disabled} onClick={onMultiConfirm}>{t('ยืนยัน', 'Confirm')}</button>
      </> : <>
        <span className="v2-multi-count">{t(`${count} องค์ประกอบ`, `${count} elements`)}</span>
        <span className="v2-multi-divider" aria-hidden="true" />
        {grouped
          ? <button type="button" className="v2-multi-group" aria-pressed="true" aria-label={t('แยกกลุ่ม', 'Ungroup')} title={t('แยกกลุ่ม', 'Ungroup')} disabled={disabled} onClick={onUngroup}><Ungroup size={20} strokeWidth={1.8} aria-hidden="true" /></button>
          : <button type="button" className="v2-multi-group" aria-label={t('จัดกลุ่ม', 'Group')} title={t('จัดกลุ่ม', 'Group')} disabled={disabled || count < 2} onClick={onGroup}><Group size={20} strokeWidth={1.8} aria-hidden="true" /></button>}
        <button type="button" className="v2-multi-confirm" onClick={onMultiDone}>{t('เสร็จสิ้น', 'Done')}</button>
      </>}
    </div>
  )
  // ยังไม่ได้เลือกชิ้นในขั้นเลือก = มีแต่การ์ด (มุมขวาบนแบบปุ่มเลเยอร์)
  if (multiMode && !count) return <div className="v2-selection-tools v2-multi-solo">{multiCard}</div>
  if (!count) return (
    <div className="v2-selection-tools">
      <button type="button" className="v2-layers-start" onClick={onLayers}>{t('เลเยอร์', 'Layers')}</button>
      <button type="button" className="v2-multi-start" disabled={disabled} onClick={onMultiMode}
        aria-label={t('เลือกหลายรายการ', 'Multi-select')} title={t('เลือกหลายรายการ', 'Multi-select')}>
        <span aria-hidden="true">⊞</span>
      </button>
    </div>
  )
  const text = selected?.type === 'text' ? selected : null
  const blocked = disabled || !selected || !!selected.locked
  const color = selected?.type === 'text' ? selected.color : selected?.type === 'shape' && selected.shape === 'line' ? selected.stroke : selected?.type === 'shape' || selected?.type === 'path' ? selected.fill : undefined
  const stroke = selected?.type === 'text' ? selected.strokeColor : selected?.type === 'shape' || selected?.type === 'path' ? selected.stroke : undefined
  // เลือกหลายชิ้น: ปุ่มสีและฟอนต์ใช้ได้ทั้งชุด (ข้ามชิ้นที่ล็อก) — ปุ่มอื่นยังเป็นรายชิ้น (U1 รายงาน ai-pilot รอบ 3)
  const open = selection.filter((d) => !d.locked)
  const texts = count > 1 ? open.filter((d): d is TextEl => d.type === 'text') : []
  const fonts = new Set(texts.map((d) => d.font ?? 'noto'))
  const canPaint = count > 1 ? !disabled && open.some((d) => d.type === 'text' || d.type === 'shape' || d.type === 'path') : !blocked && color !== undefined
  const patchText = (patch: Partial<TextEl>) => !blocked && onPatch(d => d.type === 'text' ? withTextW({ ...d, ...patch }) : d)
  const changeSize = (size: number) => { if (Number.isFinite(size)) patchText({ size: Math.max(1, Math.min(400, size)) }) }
  return (
    <div ref={root} className={`v2-toolbar${!text ? ' v2-shape-toolbar' : ' v2-text-toolbar'}${advanced ? ' expanded' : ''}`} role="toolbar" aria-label={t('ปรับแต่งองค์ประกอบ', 'Element formatting')}>
      {text && <>
        <select aria-label={t('ฟอนต์', 'Font')} value={text?.font ?? 'noto'} disabled={blocked} onChange={e => patchText({ font: e.target.value })}>
          {!text ? <option value="noto">Font.</option> : FONTS.map(f => <option key={f.id} value={f.id}>{f.nameTh}</option>)}
        </select>
        <div className="v2-font-size">
          <button type="button" aria-label={t('ลดขนาดตัวอักษร', 'Decrease font size')} disabled={blocked} onClick={() => changeSize((text?.size ?? 6) - .5)}><img src={assets.imgSectionDefaultIconMinusStateNormal} alt="" /></button>
          <FontSizeInput key={selected?.id ?? 'none'} label={t('ขนาดตัวอักษร (มม.)', 'Font size (mm)')} disabled={blocked} value={text?.size ?? 6} onCommit={changeSize} />
          <button type="button" aria-label={t('เพิ่มขนาดตัวอักษร', 'Increase font size')} disabled={blocked} onClick={() => changeSize((text?.size ?? 6) + .5)}><img src={assets.imgSectionDefaultIconPlusStateNormal} alt="" /></button>
        </div><span className="v2-toolbar-divider" />
      </>}
      {texts.length > 0 && <>
        <select aria-label={t('ฟอนต์', 'Font')} title={t(`ฟอนต์ของข้อความ ${texts.length} ชิ้น`, `Font for ${texts.length} text items`)} value={fonts.size === 1 ? [...fonts][0] : ''} disabled={disabled} onChange={e => onFont(e.target.value)}>
          {fonts.size > 1 && <option value="" disabled>{t('หลายฟอนต์', 'Mixed fonts')}</option>}
          {FONTS.map(f => <option key={f.id} value={f.id}>{f.nameTh}</option>)}
        </select><span className="v2-toolbar-divider" />
      </>}
      {count > 1 && !multiMode && <span className="v2-selection-count">{t(`${count} ชิ้น`, `${count} items`)}</span>}
      {text && <>
        <button type="button" className="v2-text-color" title={t('สีตัวอักษร', 'Text color')} aria-label={t('สีตัวอักษร', 'Text color')} disabled={blocked}
          onClick={() => onColor('fill')}><TextColorIcon color={text.grad ? text.grad.from : text.color} /></button>
        <button type="button" title={t('ตัวหนา ตัวเอียง ขีดเส้นใต้', 'Bold, italic, underline')} aria-label={t('ตัวหนา ตัวเอียง ขีดเส้นใต้', 'Bold, italic, underline')} aria-expanded={popover === 'textStyle'} disabled={blocked} onClick={(e) => togglePop('textStyle', e.currentTarget)}><img src={assets.imgSectionToolbarIconBoldStateNormal} alt="" /></button>
        <button type="button" title={t('ปรับแต่งตัวอักษรเพิ่มเติม', 'More text options')} aria-label={t('ปรับแต่งตัวอักษรเพิ่มเติม', 'More text options')} aria-expanded={advanced} disabled={blocked} onClick={onAdvanced}><img src={assets.imgSectionToolbarIconALargeSmallStateNormal} alt="" /></button>
        <button type="button" title={t('จัดชิดข้อความ', 'Text alignment')} aria-label={t('จัดชิดข้อความ', 'Text alignment')} aria-expanded={popover === 'align'} disabled={blocked} onClick={(e) => togglePop('align', e.currentTarget)}><img src={assets.imgSectionToolbarIconLeftAlignStateNormal} alt="" /></button>
        <button type="button" className="v2-spacing-btn" title={t('ระยะห่างและตำแหน่งข้อความ', 'Spacing & position')} aria-label={t('ระยะห่างและตำแหน่งข้อความ', 'Spacing & position')} aria-expanded={popover === 'spacing'} disabled={blocked} onClick={(e) => togglePop('spacing', e.currentTarget)}><SpacingIcon /></button>
      </>}
      {!text && <><button type="button" className={`v2-color v2-package-color${cornered ? ' is-square' : ''}`} title={t('สีพื้นบรรจุภัณฑ์', 'Package base color')}
        aria-label={t('สีพื้นบรรจุภัณฑ์', 'Package base color')} disabled={disabled}
        style={{ background: backgroundGrad ? gradCss(backgroundGrad) : isNone(backgroundColor) ? NO_COLOR : backgroundColor! }} onClick={() => onColor('background')} />
      {/* เส้นกั้น: สีพื้นแพ็กเกจ | สีชิ้น/เส้นขอบ/ความทึบ/เลเยอร์/สไตล์ | ทำสำเนา/ล็อก/ลบ (ดีไซน์ผู้ใช้ 4 ธ.ค. 2026) */}
      <span className="v2-toolbar-divider" />
      <button type="button" className="v2-color" title={t('สีองค์ประกอบ', 'Element color')}
        aria-label={t('สีองค์ประกอบ', 'Element color')} disabled={!canPaint}
        style={{ background: swatchPaint(selection) }} onClick={() => onColor('fill')} /></>}
      {!text && (selected?.type === 'shape' || selected?.type === 'path') && (
        <button type="button" className="v2-color v2-stroke-color" title={t('สีเส้นขอบ', 'Stroke color')}
          aria-label={t('สีเส้นขอบ', 'Stroke color')} disabled={blocked}
          style={isNone(stroke) || selected.strokeW <= 0 ? { borderColor: '#b9c6c9', background: NO_COLOR } : { borderColor: stroke }} onClick={() => onColor('stroke')} />
      )}
      <button type="button" className="v2-opacity" title={t('ความทึบ', 'Opacity')} aria-label={t('ความทึบ', 'Opacity')} aria-expanded={popover === 'opacity'} disabled={blocked} onClick={(e) => togglePop('opacity', e.currentTarget)} />
      {/* รูปทรงที่มีมุม (สี่เหลี่ยม/สามเหลี่ยม/หลายเหลี่ยม/ดาว) ปรับขอบมนได้ — วงรี/เส้นไม่มีปุ่มนี้ (ดีไซน์ผู้ใช้ 3 ธ.ค. 2026) */}
      {cornered && <button type="button" className="v2-radius-btn" title={t('ขอบมน', 'Corner radius')} aria-label={t('ขอบมน', 'Corner radius')} aria-expanded={popover === 'radius'} disabled={blocked} onClick={(e) => togglePop('radius', e.currentTarget)}><SquareRoundCorner size={20} strokeWidth={1.8} aria-hidden="true" /></button>}
      {!text && !multiMode && <button type="button" className="v2-toolbar-label v2-multi-enter" title={t('เลือกหลายรายการ — แตะชิ้นเพื่อเพิ่ม/เอาออก', 'Multi-select — tap items to add or remove')} disabled={disabled} onClick={onMultiMode}>{t('เลือกหลายรายการ', 'Multi-select')}</button>}
      <button type="button" className="v2-toolbar-secondary v2-toolbar-label v2-tb-layers" onClick={onLayers}>{t('เลเยอร์', 'Layers')}</button>
      <button type="button" className="v2-toolbar-secondary v2-toolbar-label v2-tb-style" disabled={!count} onClick={onStyle ?? onAdvanced}>{t('สไตล์', 'Style')}</button>
      <span className="v2-toolbar-divider v2-toolbar-secondary" />
      <button type="button" className="v2-toolbar-secondary" aria-label={t('ทำสำเนา', 'Duplicate')} title={t('ทำสำเนา', 'Duplicate')} disabled={disabled || !count} onClick={onDuplicate}><img src={assets.imgSectionToolbarIconCopyStateNormal} alt="" /></button>
      <button type="button" className="v2-toolbar-secondary" aria-label={t('ล็อก/ปลดล็อก', 'Lock / unlock')} title={t('ล็อก/ปลดล็อก', 'Lock / unlock')} aria-pressed={!!selected?.locked} disabled={disabled || !count} onClick={onLock}><img src={assets.imgSectionToolbarIconUnlockStateNormal} alt="" /></button>
      <button type="button" className="v2-toolbar-secondary" aria-label={t('ลบที่เลือก', 'Delete selection')} title={t('ลบที่เลือก', 'Delete selection')} disabled={blocked && count < 2 || disabled || !count} onClick={onDelete}><img src={assets.imgSectionToolbarIconTrashStateNormal} alt="" /></button>
      <button type="button" className="v2-toolbar-more" aria-label={t('เครื่องมือเพิ่มเติม', 'More tools')} title={t('เครื่องมือเพิ่มเติม', 'More tools')} aria-expanded={advanced} onClick={onAdvanced}>•••</button>
      {multiCard}
      {popover === 'radius' && cornered && selected?.type === 'shape' && (() => {
        // ค่า 0–100 = สัดส่วนของรัศมีสูงสุด (ครึ่งด้านสั้น) — โชว์ตัวเลขไม่มี % (ผู้ใช้ขอ 7 ธ.ค. 2026); เก็บจริงเป็นมม.
        const rMax = shapeRadiusMax(selected.w, selected.h)
        const pct = rMax > 0 ? Math.round((Math.min(selected.radius ?? 0, rMax) / rMax) * 100) : 0
        return <div ref={card} className="v2-toolbar-popover v2-slider-pop"><SmoothRange label={t('ขอบมน', 'Corner radius')} min={0} max={100} step={1} value={pct} disabled={rMax <= 0} format={(v) => String(Math.round(v))}
          onChange={(v) => onPatch(d => { if (d.type !== 'shape') return d; const radius = Math.round(shapeRadiusMax(d.w, d.h) * v / 10) / 10; return { ...d, radius: radius > 0 ? radius : undefined } })} /></div>
      })()}
      {popover === 'opacity' && <div ref={card} className="v2-toolbar-popover v2-slider-pop"><SmoothRange label={t('ความทึบแสง', 'Opacity')} min={0} max={100} step={1} value={Math.round((selected?.opacity ?? 1) * 100)} format={(v) => `${Math.round(v)} %`} onChange={(v) => onPatch(d => ({ ...d, opacity: v / 100 }))} /></div>}
      {popover === 'textStyle' && text && <div ref={card} className="v2-toolbar-popover v2-icon-pop" role="group" aria-label={t('รูปแบบตัวอักษร', 'Text style')}>
        <button type="button" title={t('ตัวหนา', 'Bold')} aria-label={t('ตัวหนา', 'Bold')} aria-pressed={text.weight === 700} disabled={blocked} onClick={() => patchText({ weight: text.weight === 700 ? 400 : 700 })}><Bold size={22} strokeWidth={2} aria-hidden="true" /></button>
        <button type="button" title={t('ตัวเอียง', 'Italic')} aria-label={t('ตัวเอียง', 'Italic')} aria-pressed={!!text.italic} disabled={blocked} onClick={() => patchText({ italic: !text.italic || undefined })}><Italic size={22} strokeWidth={2} aria-hidden="true" /></button>
        <button type="button" title={t('ขีดเส้นใต้', 'Underline')} aria-label={t('ขีดเส้นใต้', 'Underline')} aria-pressed={!!text.underline} disabled={blocked} onClick={() => patchText({ underline: !text.underline || undefined })}><Underline size={22} strokeWidth={2} aria-hidden="true" /></button>
      </div>}
      {popover === 'align' && text && <div ref={card} className="v2-toolbar-popover v2-icon-pop" role="group" aria-label={t('จัดชิดข้อความ', 'Text alignment')}>
        {([['left', AlignLeft, t('ชิดซ้าย', 'Left')], ['center', AlignCenter, t('กึ่งกลาง', 'Center')], ['right', AlignRight, t('ชิดขวา', 'Right')]] as const).map(([align, Icon, label]) => (
          <button key={align} type="button" title={label} aria-label={label} aria-pressed={(text.align ?? 'left') === align} disabled={blocked} onClick={() => patchText({ align })}><Icon size={22} strokeWidth={2} aria-hidden="true" /></button>
        ))}
        <span className="v2-icon-pop-divider" />
        <button type="button" title={t('ย่อหน้า', 'Indent')} aria-label={t('ย่อหน้า', 'Indent')} aria-pressed={allLinesStart(text, INDENT)} disabled={blocked} onClick={() => patchText({ text: toggleLinePrefix(text, INDENT) })}><IndentIncrease size={22} strokeWidth={2} aria-hidden="true" /></button>
        <button type="button" title={t('รายการสัญลักษณ์', 'Bulleted list')} aria-label={t('รายการสัญลักษณ์', 'Bulleted list')} aria-pressed={allLinesStart(text, BULLET)} disabled={blocked} onClick={() => patchText({ text: toggleLinePrefix(text, BULLET) })}><List size={22} strokeWidth={2} aria-hidden="true" /></button>
      </div>}
      {popover === 'spacing' && text && <div ref={card} className="v2-toolbar-popover v2-spacing-pop">
        <SmoothRange label={t('ระยะห่างระหว่างตัวอักษร', 'Letter spacing')} min={LETTER_SPACING_RANGE[0]} max={LETTER_SPACING_RANGE[1]} step={1} value={text.ls ?? 0} disabled={blocked}
          box={{ min: LETTER_SPACING_RANGE[0], max: LETTER_SPACING_RANGE[1] }} format={(v) => String(Math.round(v))}
          onChange={(v) => onPatch(d => d.type === 'text' ? withTextW({ ...d, ls: Math.round(v) || undefined }) : d)} />
        {/* ระยะบรรทัดแสดงเป็นส่วนเพิ่มจากค่าเริ่มต้น 1.25 (0 = ปกติ, หน่วย % ขนาดตัวอักษร) — แถบลากติดลบได้ถึง 0.8 เท่า (−45; ผู้ใช้ขอ 7 ธ.ค. 2026) */}
        <SmoothRange label={t('ระยะห่างระหว่างบรรทัด', 'Line spacing')} min={LINE_EXTRA_MIN} max={LINE_EXTRA_MAX} step={1} value={Math.round((text.lh ?? 1.25) * 100 - 125)} disabled={blocked}
          box={{ min: LINE_EXTRA_MIN, max: LINE_EXTRA_MAX }} format={(v) => String(Math.round(v))}
          onChange={(v) => onPatch(d => { if (d.type !== 'text') return d; const lh = Math.round(125 + v) / 100; return { ...d, lh: lh === 1.25 ? undefined : lh } })} />
        <h4>{t('ตำแหน่งของกล่องข้อความ', 'Text box position')}</h4>
        <div className="v2-spacing-pos">
          <button type="button" title={t('ชิดล่างของด้าน', 'Bottom of the face')} aria-label={t('ชิดล่างของด้าน', 'Bottom of the face')} disabled={blocked} onClick={() => onAlign('bottom')}><ArrowDownToLine size={22} strokeWidth={2} aria-hidden="true" /></button>
          <button type="button" title={t('กึ่งกลางแนวตั้งของด้าน', 'Middle of the face')} aria-label={t('กึ่งกลางแนวตั้งของด้าน', 'Middle of the face')} disabled={blocked} onClick={() => onAlign('vcenter')}><FoldVertical size={22} strokeWidth={2} aria-hidden="true" /></button>
          <button type="button" title={t('ชิดบนของด้าน', 'Top of the face')} aria-label={t('ชิดบนของด้าน', 'Top of the face')} disabled={blocked} onClick={() => onAlign('top')}><ArrowUpToLine size={22} strokeWidth={2} aria-hidden="true" /></button>
        </div>
      </div>}
    </div>
  )
}

// ขนาดตัวอักษรสำเร็จรูปในรายการเลือก (มม.)
const FONT_SIZE_PRESETS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 60, 72]

// ช่องขนาดตัวอักษร: เก็บข้อความที่กำลังพิมพ์แยกจากขนาดจริง — ลบจนว่าง/พิมพ์ "1" ก่อนจะเป็น "14" ได้
// โดยข้อความบนแผ่นไม่หดตามตัวเลขครึ่งทาง; ใช้ค่าเมื่อกด Enter หรือออกจากช่อง, Esc = คืนค่าเดิม
// คลิกช่อง 1 ครั้ง = เปิดรายการขนาด (เคอร์เซอร์อยู่ในช่อง พิมพ์ต่อได้), ดับเบิลคลิก = คลุมตัวเลขทั้งหมด + เปิดรายการ;
// ปุ่ม − / + อยู่นอกคอมโพเนนต์นี้ จึงไม่เปิดรายการ
function FontSizeInput({ label, value, disabled, onCommit }: { label: string; value: number; disabled: boolean; onCommit: (size: number) => void }) {
  const t = useT()
  const [draft, setDraft] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const commit = () => {
    if (draft === null) return
    const n = Number(draft)
    if (draft.trim() !== '' && Number.isFinite(n)) onCommit(n)
    setDraft(null)
  }
  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  useEffect(() => { if (disabled) setOpen(false) }, [disabled])
  // เปิดรายการแล้วเลื่อนให้ขนาดปัจจุบัน (หรือที่ใกล้สุด) อยู่ในมุมมอง
  useEffect(() => {
    if (!open || !list.current) return
    const near = FONT_SIZE_PRESETS.reduce((b, s) => (Math.abs(s - value) < Math.abs(b - value) ? s : b), FONT_SIZE_PRESETS[0])
    const item = list.current.querySelector<HTMLElement>(`[data-size="${near}"]`)
    if (item) list.current.scrollTop = item.offsetTop - (list.current.clientHeight - item.offsetHeight) / 2
  }, [open, value])
  const pick = (size: number) => {
    setDraft(null)
    onCommit(size)
    setOpen(false)
  }
  return (
    <div ref={box} className="v2-font-size-field">
      <input
        type="number"
        min="1"
        max="400"
        step="0.5"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        value={draft ?? value}
        onChange={e => setDraft(e.target.value)}
        onClick={() => setOpen(true)}
        onDoubleClick={e => { e.currentTarget.select(); setOpen(true) }}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') { commit(); setOpen(false) }
          else if (e.key === 'Escape') { setDraft(null); setOpen(false) }
        }}
      />
      {open && (
        <ul ref={list} className="v2-font-size-menu" role="listbox" aria-label={t('ขนาดตัวอักษร', 'Font sizes')}>
          {FONT_SIZE_PRESETS.map(size => (
            <li
              key={size}
              data-size={size}
              role="option"
              aria-selected={size === value}
              // กันช่องเสียโฟกัส (ไม่งั้น blur จะ commit ตัวเลขที่พิมพ์ค้างก่อนค่าที่เลือก)
              onPointerDown={e => e.preventDefault()}
              onClick={() => pick(size)}
            >
              {size}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

type Pop = 'opacity' | 'align' | 'radius' | 'textStyle' | 'spacing'
const LINE_EXTRA_MIN = -45 // ระยะบรรทัด 0.8 เท่า
const LINE_EXTRA_MAX = 175 // ระยะบรรทัด 3 เท่า
// ย่อหน้า/รายการ = ใส่คำนำหน้าทุกบรรทัดที่มีตัวอักษร (em space ไม่ถูกยุบใน SVG เหมือนเว้นวรรคธรรมดา); กดซ้ำเมื่อครบทุกบรรทัด = เอาออก
const INDENT = '\u2003\u2003'
const BULLET = '• '
const allLinesStart = (e: TextEl, prefix: string) => {
  const lines = e.text.split('\n').filter((ln) => ln.trim())
  return lines.length > 0 && lines.every((ln) => ln.replace(INDENT, '').startsWith(prefix) || ln.startsWith(prefix))
}
function toggleLinePrefix(e: TextEl, prefix: string): string {
  const on = allLinesStart(e, prefix)
  return e.text.split('\n').map((ln) => {
    if (!ln.trim()) return ln
    // ย่อหน้าอยู่หน้าสัญลักษณ์รายการเสมอ
    const lead = prefix === BULLET && ln.startsWith(INDENT) ? INDENT : ''
    const rest = ln.slice(lead.length)
    if (on) return lead + (rest.startsWith(prefix) ? rest.slice(prefix.length) : rest)
    return rest.startsWith(prefix) ? ln : lead + prefix + rest
  }).join('\n')
}

// ไอคอนแถบข้อความวาดตามดีไซน์ผู้ใช้ 4 ธ.ค. 2026 (เส้น 2px สี ink ปลายมน กรอบ 24) — B/AA/จัดชิดใช้ไอคอนจาก Figma เดิม
// สีตัวอักษร: A เส้นบาง + ขีดล่างยาวกว่าตัว A เป็นสีตัวอักษรจริง (ไล่สี = สีแรก; ผู้ใช้ขอ 4 ธ.ค. 2026)
function TextColorIcon({ color }: { color: string }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6.5 16 5.5-12 5.5 12M8.6 11.5h6.8" />
    <path className="v2-text-color-bar" d="M4 20.5h16" stroke={color} strokeWidth="3" />
  </svg>
}
// ระยะห่าง: T มีเชิงบน-ล่าง เหนือลูกศรสองหัวที่มีขีดปลาย |<—>| (กว้างกว่าตัว T)
function SpacingIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6.5 5.5V3.5h11v2M12 3.5v10.5M10 14h4" /><path d="M3 17.5v4M21 17.5v4M3.5 19.5h17M6 17.5l-2.5 2 2.5 2M18 17.5l2.5 2-2.5 2" />
  </svg>
}

// แถบเลื่อนของการ์ดในแถบเครื่องมือ — ความลื่น/การส่งค่าอยู่ใน useSmoothSlider (ใช้ร่วมกับ V2Slider)
function SmoothRange({ label, min, max, step, value, disabled, onChange, format, box }: {
  label: string; min: number; max: number; step: number; value: number; disabled?: boolean; onChange: (v: number) => void; format: (v: number) => string
  /** ช่องตัวเลขพิมพ์ค่าได้แทนป้ายค่า (ช่วงกว้างกว่าแถบได้ เช่น ค่าติดลบ) */
  box?: { min: number; max: number }
}) {
  // ช่วงคร่อม 0 (ระยะห่างตัวอักษร −20..100 — ผู้ใช้ขอ 7 ธ.ค. 2026): ขีดบอก 0 ใต้ราง และแถบสีเติมจาก 0 ไปถึงค่า
  const zero = min < 0 && max > 0 ? (0 - min) / (max - min) : null
  const { shown, push, commit, set } = useSmoothSlider(value, onChange)
  const fill = max > min ? ((Math.min(max, Math.max(min, shown)) - min) / (max - min)) * 100 : 0
  const fillStyle = zero === null ? { '--fill': `${fill}%` }
    : { '--fill-a': `${Math.min(fill, zero * 100)}%`, '--fill-b': `${Math.max(fill, zero * 100)}%`, '--zero': zero }
  const range = <input type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, shown))} disabled={disabled} aria-label={label}
      className={zero === null ? undefined : 'v2-range-zero'} style={fillStyle as CSSProperties}
      onChange={(e) => push(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
  return <>
    <div className="v2-slider-head"><span>{label}</span>{box
      ? <NumberBox label={label} value={shown} min={box.min} max={box.max} disabled={disabled} format={format}
          onCommit={set} />
      : <output>{format(shown)}</output>}</div>
    {zero === null ? range : <div className="v2-range-zero-wrap" style={{ '--zero': zero } as CSSProperties}>{range}<i className="v2-range-zero-tick" aria-hidden="true" /></div>}
  </>
}

// ช่องตัวเลขเล็กหัวการ์ดแถบเลื่อน: พิมพ์แล้ว Enter/ออกจากช่อง = ใช้ค่า (ตัดให้อยู่ในช่วง), Esc = ยกเลิก
function NumberBox({ label, value, min, max, disabled, format, onCommit }: {
  label: string; value: number; min: number; max: number; disabled?: boolean; format: (v: number) => string; onCommit: (v: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const n = Number(draft)
    if (draft.trim() !== '' && Number.isFinite(n)) onCommit(Math.min(max, Math.max(min, Math.round(n))))
    setDraft(null)
  }
  return <input className="v2-slider-box" type="text" inputMode="numeric" aria-label={label} disabled={disabled}
    value={draft ?? format(value)} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
    onKeyDown={(e) => { if (e.key === 'Enter') { commit(); (e.target as HTMLInputElement).blur() } else if (e.key === 'Escape') { setDraft(null); e.stopPropagation() } }} />
}
