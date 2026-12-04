import { startTransition, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine, Bold, FoldVertical, IndentIncrease, Italic, List, SquareRoundCorner, Underline } from 'lucide-react'
import { FONTS, gradCss, hasCorners, type GradientDef, shapeRadiusMax, withTextW, type AlignMode, type Deco, type TextEl } from '../../core/artwork'
import { LETTER_SPACING_RANGE } from '../../core/textFx'
import { useT } from '../../i18n'
import * as assets from './assets'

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

interface Props {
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
  onPatch: (update: (deco: Deco) => Deco) => void
  onDuplicate: () => void
  onLock: () => void
  onDelete: () => void
  onLayers: () => void
  // โหมดเลือกหลายรายการ: แตะชิ้นเพื่อเพิ่ม/เอาออก แล้วสั่งกับทั้งชุด; ยืนยัน/ยกเลิก = ออกจากโหมด (คงการเลือก)
  multiMode: boolean
  onMultiMode: () => void
  onMultiConfirm: () => void
  onMultiCancel: () => void
  onAlign: (mode: AlignMode) => void
  grouped: boolean // ชุดที่เลือกเป็นกลุ่มเดียวครบอยู่แล้ว → ปุ่มกลายเป็น "แยกกลุ่ม" (iPad ไม่มีคีย์ลัด)
  onGroup: () => void
  onUngroup: () => void
}

const ALIGN_MODES: { mode: AlignMode; th: string; en: string }[] = [
  { mode: 'left', th: 'ชิดซ้าย', en: 'Left' },
  { mode: 'hcenter', th: 'กึ่งกลางแนวนอน', en: 'Center' },
  { mode: 'right', th: 'ชิดขวา', en: 'Right' },
  { mode: 'top', th: 'ชิดบน', en: 'Top' },
  { mode: 'vcenter', th: 'กึ่งกลางแนวตั้ง', en: 'Middle' },
  { mode: 'bottom', th: 'ชิดล่าง', en: 'Bottom' },
]

export function EditorToolbar({ selected, backgroundColor, backgroundGrad, onColor, count, disabled, advanced, onAdvanced, onStyle, onPatch, onDuplicate, onLock, onDelete, onLayers, multiMode, onMultiMode, onMultiConfirm, onMultiCancel, onAlign, grouped, onGroup, onUngroup }: Props) {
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
  if (multiMode) {
    const few = disabled || count < 2 // เมนูคำสั่งใช้ได้เมื่อเลือกตั้งแต่ 2 ชิ้น
    return (
      <div ref={root} className="v2-toolbar v2-multi-bar" role="toolbar" aria-label={t('เลือกหลายรายการ', 'Multi-select')}>
        <span className="v2-multi-title">{t('เลือกหลายรายการ', 'Multi-select')} · <b>{t(`${count} ชิ้น`, `${count} items`)}</b></span>
        {/* คอมขึ้น "คลิก" ทัชขึ้น "แตะ" (ผู้ใช้ขอ 5 ธ.ค. 2026) */}
        <span className="v2-multi-hint">{finePointer ? t('คลิกชิ้นเพื่อเพิ่ม/เอาออก', 'Click items to add or remove') : t('แตะชิ้นเพื่อเพิ่ม/เอาออก', 'Tap items to add or remove')}</span>
        <span className="v2-toolbar-divider" />
        {grouped ? (
          <button type="button" className="v2-multi-act" aria-label={t('แยกกลุ่ม', 'Ungroup')} title={t('แยกกลุ่ม', 'Ungroup')} disabled={disabled} onClick={onUngroup}><b className="v2-multi-glyph" aria-hidden="true">⊟</b><span>{t('แยกกลุ่ม', 'Ungroup')}</span></button>
        ) : (
          <button type="button" className="v2-multi-act" aria-label={t('จัดกลุ่ม', 'Group')} title={t('จัดกลุ่ม', 'Group')} disabled={few} onClick={onGroup}><b className="v2-multi-glyph" aria-hidden="true">⊞</b><span>{t('จัดกลุ่ม', 'Group')}</span></button>
        )}
        <button type="button" className="v2-multi-act" aria-label={t('ลบที่เลือก', 'Delete selection')} title={t('ลบ', 'Delete')} disabled={few} onClick={onDelete}><img src={assets.imgSectionToolbarIconTrashStateNormal} alt="" /><span>{t('ลบ', 'Delete')}</span></button>
        <button type="button" className="v2-multi-act" aria-label={t('ทำสำเนา', 'Duplicate')} title={t('ทำสำเนา', 'Duplicate')} disabled={few} onClick={onDuplicate}><img src={assets.imgSectionToolbarIconCopyStateNormal} alt="" /><span>{t('ทำสำเนา', 'Duplicate')}</span></button>
        <button type="button" className="v2-multi-act" aria-label={t('จัดแนว', 'Align')} title={t('จัดแนว', 'Align')} aria-expanded={popover === 'multiAlign'} disabled={few} onClick={() => setPopover(popover === 'multiAlign' ? null : 'multiAlign')}><img src={assets.imgSectionToolbarIconLeftAlignStateNormal} alt="" /><span>{t('จัดแนว', 'Align')}</span></button>
        <button type="button" className="v2-multi-act" aria-label={t('ล็อก/ปลดล็อก', 'Lock / unlock')} title={t('ล็อก/ปลดล็อก', 'Lock / unlock')} aria-pressed={!!selected?.locked} disabled={few} onClick={onLock}><img src={assets.imgSectionToolbarIconUnlockStateNormal} alt="" /><span>{t('ล็อก', 'Lock')}</span></button>
        <span className="v2-multi-spacer" />
        <button type="button" className="v2-multi-cancel" onClick={onMultiCancel}>{t('ยกเลิก', 'Cancel')}</button>
        <button type="button" className="v2-multi-confirm" title={t('ออกจากโหมดเลือกหลายรายการ', 'Finish multi-select')} onClick={onMultiConfirm}>{t('ยืนยัน', 'Confirm')}</button>
        {popover === 'multiAlign' && (
          <div className="v2-toolbar-popover v2-multi-align">
            {ALIGN_MODES.map((a) => <button key={a.mode} type="button" onClick={() => { onAlign(a.mode); setPopover(null) }}>{t(a.th, a.en)}</button>)}
          </div>
        )}
      </div>
    )
  }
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
      {count > 1 && <span className="v2-selection-count">{t(`${count} ชิ้น`, `${count} items`)}</span>}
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
        style={{ background: backgroundGrad ? gradCss(backgroundGrad) : backgroundColor ?? '#154049' }} onClick={() => onColor('background')} />
      {/* เส้นกั้น: สีพื้นแพ็กเกจ | สีชิ้น/เส้นขอบ/ความทึบ/เลเยอร์/สไตล์ | ทำสำเนา/ล็อก/ลบ (ดีไซน์ผู้ใช้ 4 ธ.ค. 2026) */}
      <span className="v2-toolbar-divider" />
      <button type="button" className="v2-color" title={t('สีองค์ประกอบ', 'Element color')}
        aria-label={t('สีองค์ประกอบ', 'Element color')} disabled={blocked || color === undefined}
        style={{ background: selected && 'grad' in selected && selected.grad
          ? gradCss(selected.grad)
          : color && color !== 'none' ? color : '#00a896' }} onClick={() => onColor('fill')} /></>}
      {!text && (selected?.type === 'shape' || selected?.type === 'path') && (
        <button type="button" className="v2-color v2-stroke-color" title={t('สีเส้นขอบ', 'Stroke color')}
          aria-label={t('สีเส้นขอบ', 'Stroke color')} disabled={blocked}
          style={{ borderColor: stroke && stroke !== 'none' ? stroke : '#154049' }} onClick={() => onColor('stroke')} />
      )}
      <button type="button" className="v2-opacity" title={t('ความทึบ', 'Opacity')} aria-label={t('ความทึบ', 'Opacity')} aria-expanded={popover === 'opacity'} disabled={blocked} onClick={(e) => togglePop('opacity', e.currentTarget)} />
      {/* รูปทรงที่มีมุม (สี่เหลี่ยม/สามเหลี่ยม/หลายเหลี่ยม/ดาว) ปรับขอบมนได้ — วงรี/เส้นไม่มีปุ่มนี้ (ดีไซน์ผู้ใช้ 3 ธ.ค. 2026) */}
      {cornered && <button type="button" className="v2-radius-btn" title={t('ขอบมน', 'Corner radius')} aria-label={t('ขอบมน', 'Corner radius')} aria-expanded={popover === 'radius'} disabled={blocked} onClick={(e) => togglePop('radius', e.currentTarget)}><SquareRoundCorner size={20} strokeWidth={1.8} aria-hidden="true" /></button>}
      {!text && <button type="button" className="v2-toolbar-label v2-multi-enter" title={t('เลือกหลายรายการ — แตะชิ้นเพื่อเพิ่ม/เอาออก', 'Multi-select — tap items to add or remove')} disabled={disabled} onClick={onMultiMode}>{t('เลือกหลายรายการ', 'Multi-select')}</button>}
      <button type="button" className="v2-toolbar-secondary v2-toolbar-label" onClick={onLayers}>{t('เลเยอร์', 'Layers')}</button>
      <button type="button" className="v2-toolbar-secondary v2-toolbar-label" disabled={!count} onClick={onStyle ?? onAdvanced}>{t('สไตล์', 'Style')}</button>
      <span className="v2-toolbar-divider v2-toolbar-secondary" />
      <button type="button" className="v2-toolbar-secondary" aria-label={t('ทำสำเนา', 'Duplicate')} title={t('ทำสำเนา', 'Duplicate')} disabled={disabled || !count} onClick={onDuplicate}><img src={assets.imgSectionToolbarIconCopyStateNormal} alt="" /></button>
      <button type="button" className="v2-toolbar-secondary" aria-label={t('ล็อก/ปลดล็อก', 'Lock / unlock')} title={t('ล็อก/ปลดล็อก', 'Lock / unlock')} aria-pressed={!!selected?.locked} disabled={disabled || !count} onClick={onLock}><img src={assets.imgSectionToolbarIconUnlockStateNormal} alt="" /></button>
      <button type="button" className="v2-toolbar-secondary" aria-label={t('ลบที่เลือก', 'Delete selection')} title={t('ลบที่เลือก', 'Delete selection')} disabled={blocked && count < 2 || disabled || !count} onClick={onDelete}><img src={assets.imgSectionToolbarIconTrashStateNormal} alt="" /></button>
      <button type="button" className="v2-toolbar-more" aria-label={t('เครื่องมือเพิ่มเติม', 'More tools')} title={t('เครื่องมือเพิ่มเติม', 'More tools')} aria-expanded={advanced} onClick={onAdvanced}>•••</button>
      {popover === 'radius' && cornered && selected?.type === 'shape' && (() => {
        // แสดงเป็น % ของรัศมีสูงสุด (ครึ่งด้านสั้น) ตามดีไซน์ — เก็บจริงเป็นมม.
        const rMax = shapeRadiusMax(selected.w, selected.h)
        const pct = rMax > 0 ? Math.round((Math.min(selected.radius ?? 0, rMax) / rMax) * 100) : 0
        return <div ref={card} className="v2-toolbar-popover v2-slider-pop"><SmoothRange label={t('ขอบมน', 'Corner radius')} min={0} max={100} step={1} value={pct} disabled={rMax <= 0} format={(v) => `${Math.round(v)} %`}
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
        <SmoothRange label={t('ระยะห่างระหว่างตัวอักษร', 'Letter spacing')} min={0} max={LETTER_SPACING_RANGE[1]} step={1} value={text.ls ?? 0} disabled={blocked}
          box={{ min: LETTER_SPACING_RANGE[0], max: LETTER_SPACING_RANGE[1] }} format={(v) => String(Math.round(v))}
          onChange={(v) => onPatch(d => d.type === 'text' ? withTextW({ ...d, ls: Math.round(v) || undefined }) : d)} />
        {/* ระยะบรรทัดแสดงเป็นส่วนเพิ่มจากค่าเริ่มต้น 1.25 (0 = ปกติ, หน่วย % ขนาดตัวอักษร) — แถบเริ่มที่ 0, ช่องตัวเลขพิมพ์ติดลบได้ถึง 0.8 เท่า */}
        <SmoothRange label={t('ระยะห่างระหว่างบรรทัด', 'Line spacing')} min={0} max={LINE_EXTRA_MAX} step={1} value={Math.round((text.lh ?? 1.25) * 100 - 125)} disabled={blocked}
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

type Pop = 'opacity' | 'align' | 'multiAlign' | 'radius' | 'textStyle' | 'spacing'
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

// แถบเลื่อนที่ลื่นแม้งานวาดใหม่หนัก (blueprint + texture 3D ~60 มส./ครั้ง): ปุ่มเลื่อน/ตัวเลขใช้ค่าร่างในคอมโพเนนต์ทันที
// แล้วส่งค่าไปแก้งานไม่เกินเฟรมละครั้ง (requestAnimationFrame) แบบ transition ให้ React เลื่อนงานวาดไว้หลังการลาก;
// ปล่อยเมาส์/คีย์บอร์ด (change) ส่งค่าสุดท้ายทันที
function SmoothRange({ label, min, max, step, value, disabled, onChange, format, box }: {
  label: string; min: number; max: number; step: number; value: number; disabled?: boolean; onChange: (v: number) => void; format: (v: number) => string
  /** ช่องตัวเลขพิมพ์ค่าได้แทนป้ายค่า (ช่วงกว้างกว่าแถบได้ เช่น ค่าติดลบ) */
  box?: { min: number; max: number }
}) {
  const [draft, setDraft] = useState<number | null>(null)
  const pending = useRef<number | null>(null)
  const frame = useRef(0)
  const latest = useRef(onChange)
  latest.current = onChange
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  // ค่าจริงตามทันค่าร่างแล้ว (หลัง transition commit) → เลิกใช้ค่าร่าง ไม่งั้นปุ่มเลื่อนเด้งกลับชั่วขณะ
  useEffect(() => {
    if (draft !== null && pending.current === null && Math.abs(value - draft) < step / 2) setDraft(null)
  }, [value, draft, step])
  const flush = () => {
    frame.current = 0
    const v = pending.current
    pending.current = null
    if (v !== null) startTransition(() => latest.current(v))
  }
  const shown = draft ?? value
  const fill = max > min ? ((shown - min) / (max - min)) * 100 : 0
  return <>
    <div className="v2-slider-head"><span>{label}</span>{box
      ? <NumberBox label={label} value={shown} min={box.min} max={box.max} disabled={disabled} format={format}
          onCommit={(v) => { pending.current = null; cancelAnimationFrame(frame.current); frame.current = 0; setDraft(v); latest.current(v) }} />
      : <output>{format(shown)}</output>}</div>
    <input type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, shown))} disabled={disabled} aria-label={label}
      style={{ '--fill': `${fill}%` } as CSSProperties}
      onChange={(e) => {
        const v = Number(e.target.value)
        setDraft(v)
        pending.current = v
        if (!frame.current) frame.current = requestAnimationFrame(flush)
      }}
      onPointerUp={() => { cancelAnimationFrame(frame.current); flush() }}
      onKeyUp={() => { cancelAnimationFrame(frame.current); flush() }}
      onBlur={() => { if (pending.current === null) setDraft(null) }} />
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
