import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { rangeFill } from './rangeFill'
import { flushSync } from 'react-dom'
import { EyeOff, LockKeyhole, Ungroup, X } from 'lucide-react'
import {
  decoLabel, layerLabels, drawDecoPreview, frameRect, gradStops, isCurvedText, MIN_ITEM_MM, offSheet, rotatedSelectionBounds, elH, elW, ensureThaiFont, expandGroups, fontCss,
  layerRows, selectionBounds, transformSelection, withTextW,
  type AlignMode, type Deco, type PathEl,
} from '../../core/artwork'
import { colorsTone, pixelsTone, type PreviewTone } from '../../core/previewTone'
import { useLang, useT } from '../../i18n'
import gripIcon from '../../assets/editor-v2/layers/6ec36.svg'
import visibleIcon from '../../assets/editor-v2/layers/6d2bd.svg'
import unlockedIcon from '../../assets/editor-v2/layers/0ff7c.svg'
import alignTopIcon from '../../assets/editor-v2/layers/ab061.svg'
import alignMiddleIcon from '../../assets/editor-v2/layers/e87f4.svg'
import alignBottomIcon from '../../assets/editor-v2/layers/5f4ec.svg'
import alignLeftIcon from '../../assets/editor-v2/layers/80f33.svg'
import alignCenterIcon from '../../assets/editor-v2/layers/a49d3.svg'
import alignRightIcon from '../../assets/editor-v2/layers/c8bc0.svg'
import sendBackIcon from '../../assets/editor-v2/layers/c7937.svg'
import bringForwardIcon from '../../assets/editor-v2/layers/f095c.svg'
import bringFrontIcon from '../../assets/editor-v2/layers/09928.svg'
import sendBehindIcon from '../../assets/editor-v2/layers/08388.svg'
import aspectIcon from '../../assets/editor-v2/layers/48b2c.svg'
import flipHorizontalIcon from '../../assets/editor-v2/layers/531a8.svg'
import flipVerticalIcon from '../../assets/editor-v2/layers/489fb.svg'
import './EditorLayersPanel.css'

export interface EditorLayersPanelProps {
  decos: Deco[]
  sheet?: { width: number; height: number } | null // ขนาดแผ่น — เตือนเมื่อชิ้นที่เลือกหลุดออกนอกแผ่น
  selectedIds: string[]
  disabled: boolean
  lockAspect: boolean
  onLockAspect(value: boolean): void
  onSelect(id: string | null, additive?: boolean): void
  /** แถวสมาชิกกลุ่ม: เลือกเฉพาะชิ้นนั้น (หัวกลุ่มใช้ onSelect = ทั้งกลุ่ม) */
  onSelectOnly(id: string, additive?: boolean): void
  onToggleHidden(id: string): void
  onToggleLocked(id: string): void
  onRename(id: string, name: string): void
  onRenameGroup(groupId: string, name: string): void
  onEdit(update: (decos: Deco[]) => Deco[]): void
  onPatch(update: (deco: Deco) => Deco): void
  onAlign(mode: AlignMode): void
  onRestack(direction: 1 | -1, toEnd?: boolean): void
  onAdvanced?(): void
  /** ✕ บนหัวแผง — กลับแถบตกแต่ง (ดีไซน์ผู้ใช้ 3 ธ.ค. 2026) */
  onClose?(): void
}

const ALIGNMENTS: { mode: AlignMode; th: string; en: string; icon: string }[][] = [
  [
    { mode: 'top', th: 'ชิดบน', en: 'Align top', icon: alignTopIcon },
    { mode: 'vcenter', th: 'กึ่งกลางแนวตั้ง', en: 'Align middle', icon: alignMiddleIcon },
    { mode: 'bottom', th: 'ชิดล่าง', en: 'Align bottom', icon: alignBottomIcon },
  ],
  [
    { mode: 'left', th: 'ชิดซ้าย', en: 'Align left', icon: alignLeftIcon },
    { mode: 'hcenter', th: 'กึ่งกลางแนวนอน', en: 'Align center', icon: alignCenterIcon },
    { mode: 'right', th: 'ชิดขวา', en: 'Align right', icon: alignRightIcon },
  ],
]
const STACK_ACTIONS = [
  { direction: 1 as const, toEnd: true, th: 'ย้ายไปด้านบนสุด', en: 'Bring to front', icon: bringFrontIcon },
  { direction: -1 as const, toEnd: true, th: 'ย้ายไปด้านล่างสุด', en: 'Send to back', icon: sendBehindIcon },
  { direction: 1 as const, toEnd: false, th: 'ขึ้นไปด้านบน', en: 'Bring forward', icon: bringForwardIcon },
  { direction: -1 as const, toEnd: false, th: 'ลงด้านล่าง', en: 'Send backward', icon: sendBackIcon },
]

export function EditorLayersPanel(props: EditorLayersPanelProps) {
  const t = useT()
  const lang = useLang()
  const [tab, setTab] = useState<'layers' | 'position' | 'size'>('layers')
  const listRef = useRef<HTMLOListElement>(null)
  const sortRef = useRef<(() => void) | null>(null)
  useEffect(() => () => sortRef.current?.(), [])
  const tabId = useId()
  // เปิดเลเยอร์/เลือกชิ้นบนแผ่น → เลื่อนรายการไปหาแถวของชิ้นที่เลือก ถ้ายังไม่เห็นแถวใดเลย (U3 รายงานถุงมัทฉะ)
  const selectedKey = props.selectedIds.join()
  useEffect(() => {
    const list = listRef.current
    const box = list?.closest<HTMLElement>('.v2-panel')
    if (tab !== 'layers' || !list || !box || !selectedKey || list.classList.contains('is-sorting')) return
    const ids = new Set(selectedKey.split(','))
    const rows = [...list.querySelectorAll<HTMLElement>('[data-layer-id]')].filter((el) => ids.has(el.dataset.layerId!))
    const view = box.getBoundingClientRect()
    const seenRow = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.top >= view.top && r.bottom <= view.bottom }
    if (rows.length && !rows.some(seenRow)) rows[0].scrollIntoView({ block: 'center' })
  }, [tab, selectedKey])
  const selected = props.decos.filter((deco) => props.selectedIds.includes(deco.id))
  const single = selected.length === 1 ? selected[0] : undefined
  const seen = rotatedSelectionBounds(props.decos, props.selectedIds) // กรอบที่ตาเห็นหลังหมุน — ช่อง X/Y (U25)
  // ช่องกว้าง/สูง: ชิ้นเดียว = ขนาดของชิ้นเอง, หลายชิ้น = กรอบรวมที่ตาเห็นหลังหมุน เท่ากรอบเลือกบนแผ่น (T1 รายงานถุงมัทฉะ)
  const bounds = selected.length > 1 ? seen : selectionBounds(props.decos, props.selectedIds)
  const off = props.sheet ? offSheet(props.sheet, props.decos, props.selectedIds) : null
  const labels = layerLabels(props.decos, lang)
  const blocked = props.disabled || !selected.length || selected.some((deco) => deco.locked)
  // แท็บตำแหน่ง/ขนาด: การ์ดเตือนอยู่ใต้ช่องกรอก ช่อง X/Y จึงไม่เลื่อนหนีระหว่างแก้ (U13 รายงานกระปุกโลหะ)
  const offCard = off && <div className="v2-layers-off" role="alert">
      <span>{t('ชิ้นที่เลือกอยู่นอกแผ่น จึงมองไม่เห็นบนแบบ', 'The selection is off the sheet, so it is not visible')}</span>
      <button type="button" disabled={blocked} onClick={() => props.onEdit((decos) => decos.map((deco) => props.selectedIds.includes(deco.id) ? { ...deco, x: deco.x + off.dx, y: deco.y + off.dy } : deco))}>{t('นำกลับเข้าแผ่น', 'Bring back')}</button>
    </div>
  const uniform = selected.length > 1 || single?.type === 'nutrition'
  const linked = uniform || props.lockAspect
  const tabs = [
    { id: 'layers' as const, th: 'เลเยอร์', en: 'Layers' },
    { id: 'position' as const, th: 'ตำแหน่ง', en: 'Position' },
    { id: 'size' as const, th: 'ขนาด', en: 'Size' },
  ]

  const move = (axis: 'x' | 'y', value: number) => {
    if (blocked || !seen) return
    const delta = value - (axis === 'x' ? seen.x0 : seen.y0)
    props.onEdit((decos) => decos.map((deco) => props.selectedIds.includes(deco.id) ? { ...deco, [axis]: deco[axis] + delta } : deco))
  }
  const resize = (axis: 'w' | 'h', value: number) => {
    if (blocked || !bounds || value <= 0) return
    const current = axis === 'w' ? bounds.x1 - bounds.x0 : bounds.y1 - bounds.y0
    if (current <= 0) return
    if (linked || single?.type === 'text' && (axis === 'h' || isCurvedText(single))) {
      props.onEdit((decos) => transformSelection(decos, props.selectedIds, { kind: 'scale', k: value / current, ax: bounds.x0, ay: bounds.y0 }))
      return
    }
    props.onPatch((deco) => deco.type === 'text' ? withTextW({ ...deco, boxW: value, sx: undefined })
      : deco.type === 'nutrition' ? deco
        : deco.type === 'path' ? resizePath(deco, axis, value / current)
        : deco.type === 'shape' && deco.shape === 'line' && axis === 'h' ? { ...deco, h: value, strokeW: value }
          : { ...deco, [axis]: value })
  }
  const rotate = (value: number) => {
    if (blocked || !bounds) return
    if (single) props.onPatch((deco) => ({ ...deco, rot: value }))
    else props.onEdit((decos) => transformSelection(decos, props.selectedIds, {
      kind: 'rotate', deg: value - selected[0].rot, cx: (bounds.x0 + bounds.x1) / 2, cy: (bounds.y0 + bounds.y1) / 2,
    }))
  }
  const flip = (axis: 'flipX' | 'flipY') => {
    if (blocked) return
    if (single) props.onPatch((deco) => ({ ...deco, [axis]: !deco[axis] }))
    else if (bounds) {
      const horizontal = axis === 'flipX'
      const center = horizontal ? bounds.x0 + bounds.x1 : bounds.y0 + bounds.y1
      props.onEdit((decos) => decos.map((deco) => !props.selectedIds.includes(deco.id) ? deco : {
        ...deco, [axis]: !deco[axis], rot: -deco.rot,
        ...(horizontal ? { x: center - deco.x - elW(deco) } : { y: center - deco.y - elH(deco) }),
      }))
    }
  }
  const restack = (direction: 1 | -1, toEnd: boolean) => {
    if (blocked) return
    if (single) { props.onRestack(direction, toEnd); return }
    props.onEdit((decos) => {
      const moving = decos.filter((deco) => props.selectedIds.includes(deco.id))
      const remaining = decos.filter((deco) => !props.selectedIds.includes(deco.id))
      const indices = decos.flatMap((deco, index) => props.selectedIds.includes(deco.id) ? [index] : [])
      const above = Math.max(...indices) + 1
      const below = Math.min(...indices) - 1
      const neighbor = direction > 0 ? decos[above] : decos[below]
      const target = neighbor ? remaining.findIndex((deco) => deco.id === neighbor.id) : direction > 0 ? remaining.length : 0
      const at = toEnd ? direction > 0 ? remaining.length : 0 : Math.max(0, target + (direction > 0 && neighbor ? 1 : 0))
      return [...remaining.slice(0, at), ...moving, ...remaining.slice(at)]
    })
  }
  const reorder = (source: string, target: string, before: boolean) => {
    if (props.disabled || source === target) return
    props.onEdit((decos) => {
      const ids = new Set(expandGroups(decos, [source]))
      if (ids.has(target) || decos.some((deco) => ids.has(deco.id) && deco.locked)) return decos
      const targetIds = new Set(expandGroups(decos, [target]))
      const moving = decos.filter((deco) => ids.has(deco.id))
      const remaining = decos.filter((deco) => !ids.has(deco.id))
      const positions = remaining.flatMap((deco, index) => targetIds.has(deco.id) ? [index] : [])
      if (!positions.length) return decos
      const at = before ? Math.max(...positions) + 1 : Math.min(...positions)
      return [...remaining.slice(0, at), ...moving, ...remaining.slice(at)]
    })
  }

  // ลากจัดลำดับแบบเห็นผลทันที (ผู้ใช้แจ้ง 7 ธ.ค. 2026 — HTML5 drag เห็นแค่ภาพเงา การ์ดไม่ขยับจนปล่อย):
  // การ์ดที่ลากเลื่อนตามเมาส์/นิ้ว การ์ดอื่นเลื่อนหลบเป็น "ก้อน" (กลุ่ม = หัวกลุ่ม+สมาชิกย้ายทั้งก้อน แบบเดียวกับ reorder)
  // จัด transform ตรงที่ DOM ระหว่างลาก (ไม่ re-render ทุก pointermove) แล้วปล่อยค่อยแก้ลำดับจริงด้วย flushSync ก่อนล้าง transform — ไม่กระพริบ
  const startSort = (event: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0 || props.disabled || !listRef.current) return
    const list = listRef.current
    const grip = event.currentTarget
    const blocks: { els: HTMLElement[]; ids: string[]; top: number; bottom: number }[] = []
    for (const el of Array.from(list.children) as HTMLElement[]) {
      const r = el.getBoundingClientRect()
      const startsBlock = !el.classList.contains('in-group') || !blocks.length
      if (startsBlock) blocks.push({ els: [el], ids: [], top: r.top, bottom: r.bottom })
      else { const b = blocks[blocks.length - 1]; b.els.push(el); b.bottom = r.bottom }
      if (el.dataset.layerId) blocks[blocks.length - 1].ids.push(el.dataset.layerId)
    }
    const from = blocks.findIndex((b) => b.ids.includes(id))
    if (from < 0 || blocks.length < 2) return
    event.preventDefault()
    grip.focus({ preventScroll: true }) // preventDefault กันโฟกัสไว้ → ลูกศรขึ้น/ลงหลังคลิกต้องย้ายลำดับ ไม่ใช่เลื่อนชิ้น (T6)
    grip.setPointerCapture(event.pointerId)
    const src = blocks[from]
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0
    const shift = src.bottom - src.top + gap
    const mids = blocks.map((b) => (b.top + b.bottom) / 2)
    let scroller: HTMLElement | null = list.parentElement
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
    const scroll0 = scroller?.scrollTop ?? 0
    const y0 = event.clientY
    let y = y0
    let to = from
    let active = false
    let raf = 0
    const all = blocks.flatMap((b) => b.els)
    const layout = () => {
      const dy = y - y0 + (scroller ? scroller.scrollTop - scroll0 : 0)
      if (!active) {
        if (Math.abs(dy) < 3) return
        active = true
        list.classList.add('is-sorting')
        src.els.forEach((el) => el.classList.add('is-dragging'))
      }
      const center = (src.top + src.bottom) / 2 + dy
      to = from
      for (let i = from - 1; i >= 0 && center < mids[i]; i--) to = i
      for (let i = from + 1; i < blocks.length && center > mids[i]; i++) to = i
      blocks.forEach((b, i) => {
        const off = i === from ? dy : i >= to && i < from ? shift : i <= to && i > from ? -shift : 0
        b.els.forEach((el) => { el.style.transform = off ? `translateY(${off}px)` : '' })
      })
    }
    // เลื่อนแผงเองเมื่อลากเข้าใกล้ขอบบน/ล่างของพื้นที่เลื่อน
    const autoScroll = () => {
      raf = requestAnimationFrame(autoScroll)
      if (!active || !scroller) return
      const r = scroller.getBoundingClientRect()
      const v = y < r.top + 40 ? -Math.ceil((r.top + 40 - y) / 4) : y > r.bottom - 40 ? Math.ceil((y - r.bottom + 40) / 4) : 0
      if (v) { scroller.scrollTop += v; layout() }
    }
    raf = requestAnimationFrame(autoScroll)
    const finish = (commit: boolean) => {
      cancelAnimationFrame(raf)
      grip.removeEventListener('pointermove', onMove)
      grip.removeEventListener('pointerup', onUp)
      grip.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey, true)
      sortRef.current = null
      if (commit && active && to !== from) {
        const target = blocks[to].ids[0]
        flushSync(() => reorder(id, target, to < from))
      }
      list.classList.remove('is-sorting')
      all.forEach((el) => { el.classList.remove('is-dragging'); el.style.transform = '' })
    }
    const onMove = (e: PointerEvent) => { y = e.clientY; layout() }
    const onUp = () => finish(true)
    const onCancel = () => finish(false)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false) } }
    grip.addEventListener('pointermove', onMove)
    grip.addEventListener('pointerup', onUp)
    grip.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey, true)
    sortRef.current = () => finish(false)
  }

  return <section className="v2-layers-panel" aria-label={t('เลเยอร์และการจัดวาง', 'Layers and layout')}>
    {props.onClose && <div className="v2-layers-head">
      <h2>{t('เลเยอร์', 'Layers')}</h2>
      <button type="button" className="v2-layers-close" aria-label={t('ปิด', 'Close')} title={t('ปิด', 'Close')} onClick={props.onClose}><X size={20} aria-hidden="true" /></button>
    </div>}
    <div className="v2-layers-tabs" role="tablist" aria-label={t('ปรับแต่งเลเยอร์', 'Layer properties')}>
      {tabs.map((item, index) => <button key={item.id} type="button" role="tab" id={`${tabId}-${item.id}`}
        aria-controls={`${tabId}-content`} aria-selected={tab === item.id} tabIndex={tab === item.id ? 0 : -1}
        onClick={() => setTab(item.id)} onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          event.stopPropagation()
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
          setTab(tabs[next].id)
          document.getElementById(`${tabId}-${tabs[next].id}`)?.focus()
        }}>{t(item.th, item.en)}</button>)}
    </div>
    {tab === 'layers' && offCard}
    <div className="v2-layers-content" role="tabpanel" id={`${tabId}-content`} aria-labelledby={`${tabId}-${tab}`}>
      {tab === 'layers' ? <>
        {!props.onClose && <h3>{t('เลเยอร์', 'Layers')}</h3>}
        {props.decos.length === 0 && <p className="v2-layers-hint">{t('เพิ่มรูปทรง รูปภาพ หรือข้อความเพื่อเริ่มออกแบบ', 'Add a shape, image or text to start designing')}</p>}
        <ol className="v2-layers-list" ref={listRef}>
          {layerRows(props.decos).map((row) => {
            if (row.kind === 'head') return <li key={`group-${row.groupId}`} className="v2-layer-group">
              <LayerName name={row.name} label={row.name ? `${row.name} (${row.members.length})` : t(`กลุ่ม (${row.members.length} ชิ้น)`, `Group (${row.members.length} items)`)}
                disabled={props.disabled} selected={row.members.every((deco) => props.selectedIds.includes(deco.id))}
                onSelect={(additive) => props.onSelect(row.members[0].id, additive)}
                onRename={(name) => props.onRenameGroup(row.groupId, name)} />
              <button type="button" disabled={props.disabled} aria-label={t('แยกกลุ่มนี้', 'Ungroup this group')}
                title={t('แยกกลุ่ม', 'Ungroup')} onClick={() => props.onEdit((decos) => decos.map((deco) => deco.groupId === row.groupId ? { ...deco, groupId: undefined, groupName: undefined } : deco))}>
                <Ungroup size={16} aria-hidden="true" />
              </button>
            </li>
            const deco = row.d
            const label = labels.get(deco.id) ?? decoLabel(deco, lang)
            const chosen = props.selectedIds.includes(deco.id)
            const groupIds = new Set(expandGroups(props.decos, [deco.id]))
            const groupLocked = props.decos.some((item) => groupIds.has(item.id) && item.locked)
            return <li key={deco.id} data-layer-id={deco.id}
              className={`v2-layer-card${chosen ? ' is-selected' : ''}${deco.hidden ? ' is-hidden' : ''}${row.inGroup ? ' in-group' : ''}`}>
              <LayerName name={deco.name} label={label} disabled={props.disabled} selected={chosen}
                onSelect={(additive) => props.onSelectOnly(deco.id, additive)} onRename={(name) => props.onRename(deco.id, name)} />
              <div className="v2-layer-card-tools">
                <button type="button" className="v2-layer-grip"
                  disabled={props.disabled || groupLocked} aria-label={t(`ย้ายลำดับ ${label}`, `Reorder ${label}`)}
                  title={t('ลากเพื่อจัดลำดับ · ปุ่มลูกศรขึ้น/ลงเพื่อย้าย', 'Drag to reorder · Up/Down to move')}
                  onPointerDown={(event) => startSort(event, deco.id)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                    event.preventDefault()
                    event.stopPropagation()
                    const rows = layerRows(props.decos).filter((item) => item.kind === 'item')
                    const at = rows.findIndex((item) => item.d.id === deco.id)
                    const step = event.key === 'ArrowUp' ? -1 : 1
                    const ownGroup = new Set(expandGroups(props.decos, [deco.id]))
                    const neighbor = rows.slice(0, at).reverse().find((item) => !ownGroup.has(item.d.id))
                    const next = step < 0 ? neighbor : rows.slice(at + 1).find((item) => !ownGroup.has(item.d.id))
                    if (next) reorder(deco.id, next.d.id, step < 0)
                  }}><img src={gripIcon} alt="" /></button>
                <button type="button" className="v2-layer-preview" aria-label={t(`เลือก ${label}`, `Select ${label}`)}
                  aria-pressed={chosen} onClick={(event) => props.onSelectOnly(deco.id, event.shiftKey || event.ctrlKey || event.metaKey)}>
                  {deco.type === 'text' ? <span className="v2-layer-text-preview" data-tone={colorsTone(deco.grad ? gradStops(deco.grad).map((stop) => stop.color) : [deco.color])} style={{ color: deco.color, fontFamily: fontCss(deco.font), fontWeight: deco.weight, fontStyle: deco.italic ? 'italic' : undefined, transform: deco.rot ? `rotate(${deco.rot}deg)` : undefined }}>{deco.text}</span> : <LayerPreview deco={deco} />}
                </button>
                <div className="v2-layer-toggles">
                  <button type="button" disabled={props.disabled} aria-pressed={!deco.hidden}
                    aria-label={t(deco.hidden ? `แสดง ${label}` : `ซ่อน ${label}`, `${deco.hidden ? 'Show' : 'Hide'} ${label}`)}
                    title={t(deco.hidden ? 'แสดง' : 'ซ่อน', deco.hidden ? 'Show' : 'Hide')} onClick={() => props.onToggleHidden(deco.id)}>
                    {deco.hidden ? <EyeOff size={16} aria-hidden="true" /> : <img src={visibleIcon} alt="" />}
                  </button>
                  <button type="button" disabled={props.disabled} aria-pressed={!!deco.locked}
                    aria-label={t(deco.locked ? `ปลดล็อก ${label}` : `ล็อก ${label}`, `${deco.locked ? 'Unlock' : 'Lock'} ${label}`)}
                    title={t(deco.locked ? 'ปลดล็อก' : 'ล็อก', deco.locked ? 'Unlock' : 'Lock')} onClick={() => props.onToggleLocked(deco.id)}>
                    {deco.locked ? <LockKeyhole size={16} aria-hidden="true" /> : <img src={unlockedIcon} alt="" />}
                  </button>
                </div>
              </div>
            </li>
          })}
        </ol>
      </> : <>
        {!selected.length && <p className="v2-layers-hint">{t('เลือกชิ้นงานบนแบบหรือในเลเยอร์', 'Select an item on the canvas or in Layers')}</p>}
        {selected.some((deco) => deco.locked) && <p className="v2-layers-hint">{t('ปลดล็อกเลเยอร์ก่อนปรับแต่ง', 'Unlock the layer to edit it')}</p>}
        {tab === 'position' ? <>
          <h3>{t('จัดตำแหน่งในหน้า', 'Position on page')}</h3>
          <div className="v2-layer-alignment"><span>{t('การจัดแนว', 'Alignment')}</span>
            <div>{ALIGNMENTS.map((line, index) => <div className="v2-layer-segment" role="group" aria-label={t(index === 0 ? 'แนวตั้ง' : 'แนวนอน', index === 0 ? 'Vertical' : 'Horizontal')} key={index}>
              {line.map((item) => <button key={item.mode} type="button" disabled={blocked} title={t(item.th, item.en)}
                aria-label={t(item.th, item.en)} onClick={() => props.onAlign(item.mode)}><img src={item.icon} alt="" /></button>)}
            </div>)}</div>
          </div>
          <h3>{t('ระบุตำแหน่งแบบอิงแกน', 'Coordinates')}</h3>
          <div className="v2-layer-coordinates">
            <label>X<LayerNumber label={t('ตำแหน่ง X (มม.)', 'X position (mm)')} value={seen?.x0 ?? 0} disabled={blocked} onCommit={(value) => move('x', value)} /></label>
            <label>Y<LayerNumber label={t('ตำแหน่ง Y (มม.)', 'Y position (mm)')} value={seen?.y0 ?? 0} disabled={blocked} onCommit={(value) => move('y', value)} /></label>
          </div>
          <h3>{t('จัดวางเลเยอร์', 'Layer order')}</h3>
          <div className="v2-layer-stack">{STACK_ACTIONS.map((item) => <button key={item.en} type="button" disabled={blocked || !selected.some((deco) => props.decos.indexOf(deco) !== (item.direction > 0 ? props.decos.length - 1 : 0))}
            onClick={() => restack(item.direction, item.toEnd)}><img src={item.icon} alt="" /><span>{t(item.th, item.en)}</span></button>)}</div>
        </> : <>
          <div className="v2-layer-size-heading"><h3>{t('ปรับขนาดชิ้นส่วน', 'Element size')}</h3><span>{t(`มม. · ต่ำสุด ${MIN_ITEM_MM}`, `mm · min ${MIN_ITEM_MM}`)}</span></div>
          <div className="v2-layer-dimensions"><div>
            {(['w', 'h'] as const).map((axis) => {
              const value = bounds ? axis === 'w' ? bounds.x1 - bounds.x0 : bounds.y1 - bounds.y0 : 0
              const label = axis === 'w' ? t('ความกว้าง', 'Width') : t('ความสูง', 'Height')
              return <div className="v2-layer-dimension" key={axis}><span>{label}</span>
                <input type="range" min={MIN_ITEM_MM} max={Math.max(500, value * 1.5)} step={0.5} value={value} style={rangeFill(value, 1, Math.max(500, value * 1.5))} disabled={blocked}
                  aria-label={`${label} ${t('(เลื่อน)', '(slider)')}`} onChange={(event) => resize(axis, Number(event.target.value))} />
                <LayerNumber label={`${label} ${t('(มม.)', '(mm)')}`} value={value} min={MIN_ITEM_MM} disabled={blocked} onCommit={(next) => resize(axis, next)} />
              </div>
            })}
          </div><button type="button" className="v2-layer-aspect" aria-pressed={linked} disabled={blocked || uniform}
            aria-label={t('ล็อกสัดส่วน', 'Lock aspect ratio')} title={linked ? t('ล็อกสัดส่วนอยู่ — กว้าง/สูงเปลี่ยนพร้อมกัน', 'Proportions locked — width and height change together') : t('ไม่ได้ล็อกสัดส่วน — กว้าง/สูงแยกกัน', 'Proportions unlocked — width and height are separate')}
            onClick={() => props.onLockAspect(!props.lockAspect)}><img src={aspectIcon} alt="" /></button></div>
          <div className="v2-layer-property"><label htmlFor={`${tabId}-rotation`}>{t('หมุน', 'Rotation')}</label>
            <LayerNumber id={`${tabId}-rotation`} label={t('มุมหมุน (องศา)', 'Rotation (degrees)')} value={selected[0]?.rot ?? 0}
              disabled={blocked} onCommit={rotate} />
          </div>
          <div className="v2-layer-property"><span>{t('พลิกด้าน', 'Flip')}</span><div className="v2-layer-segment">
            <button type="button" disabled={blocked} aria-pressed={!!single?.flipX} aria-label={t('พลิกแนวนอน', 'Flip horizontally')} title={t('พลิกแนวนอน', 'Flip horizontally')} onClick={() => flip('flipX')}><img src={flipHorizontalIcon} alt="" /></button>
            <button type="button" disabled={blocked} aria-pressed={!!single?.flipY} aria-label={t('พลิกแนวตั้ง', 'Flip vertically')} title={t('พลิกแนวตั้ง', 'Flip vertically')} onClick={() => flip('flipY')}><img src={flipVerticalIcon} alt="" /></button>
          </div></div>
        </>}
        {props.onAdvanced && selected.length > 0 && <button type="button" className="v2-layer-advanced" onClick={props.onAdvanced}>{t('ปรับแต่งเพิ่มเติม', 'More properties')}</button>}
        {offCard}
      </>}
    </div>
  </section>
}

// ปรับกว้าง/สูงของเส้นวาดตามกรอบที่เห็น (รวมส่วนโค้ง) — มุมซ้ายบนของกรอบคงที่
function resizePath(deco: PathEl, axis: 'w' | 'h', k: number): PathEl {
  const next = { ...deco, [axis]: deco[axis] * k }
  const from = frameRect(deco)
  const to = frameRect(next)
  return { ...next, x: next.x + from.x - to.x, y: next.y + from.y - to.y }
}

function LayerNumber({ value, label, disabled, min, id, onCommit }: {
  value: number; label: string; disabled: boolean; min?: number; id?: string; onCommit(value: number): void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (text: string) => {
    setDraft(null)
    if (!text.trim()) return
    const parsed = Number(text)
    if (Number.isFinite(parsed)) onCommit(Math.max(min ?? -Infinity, parsed))
  }
  return <input id={id} type="number" step={0.5} min={min} aria-label={label} disabled={disabled}
    value={draft ?? String(Math.round(value * 100) / 100)} onChange={(event) => setDraft(event.target.value)}
    onBlur={(event) => { if (draft !== null) commit(event.currentTarget.value) }}
    onKeyDown={(event) => {
      if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setDraft(null) }
    }} />
}

// ชื่อชิ้น/ชื่อกลุ่มในเลเยอร์ — คลิก = เลือก, ดับเบิลคลิก = ตั้งชื่อ (ว่าง = กลับไปใช้ป้ายอัตโนมัติ)
function LayerName({ name, label, disabled, selected, onSelect, onRename }: { name?: string; label: string; disabled: boolean; selected: boolean; onSelect(additive: boolean): void; onRename(name: string): void }) {
  const t = useT()
  const [renaming, setRenaming] = useState(false)
  return renaming ? <input className="v2-layer-name-edit" aria-label={t('ชื่อเลเยอร์', 'Layer name')} maxLength={40} disabled={disabled}
    defaultValue={name ?? ''} placeholder={label} autoFocus onFocus={(event) => event.currentTarget.select()}
    onBlur={(event) => { if (renaming && !disabled) { onRename(event.currentTarget.value); setRenaming(false) } }}
    onKeyDown={(event) => {
      if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setRenaming(false) }
    }} /> : <button type="button" className="v2-layer-name" aria-pressed={selected}
    title={`${label} · ${t('ดับเบิลคลิกเพื่อเปลี่ยนชื่อ', 'Double-click to rename')}`}
    onClick={(event) => onSelect(event.shiftKey || event.ctrlKey || event.metaKey)}
    onDoubleClick={() => { if (!disabled) setRenaming(true) }}>{label}</button>
}

function LayerPreview({ deco }: { deco: Deco }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [tone, setTone] = useState<PreviewTone>('mid') // สีอ่อน/เข้มของภาพย่อ → พื้นที่ตัดกัน (U38)
  useEffect(() => {
    let active = true
    const element = canvas.current
    const draw = async () => {
      await ensureThaiFont([deco])
      let image: HTMLImageElement | undefined
      if (deco.type === 'image') {
        image = new Image()
        image.src = deco.src
        await image.decode()
      }
      if (!active || !element) return
      const context = element.getContext('2d', { willReadFrequently: true })
      if (!context) return
      // หมุนตามชิ้นจริง: ย่อให้กรอบรวมหลังหมุนพอดีช่อง (T28)
      const normalized = { ...deco, x: 0, y: 0 }
      const box = rotatedSelectionBounds([normalized], [deco.id]) ?? { x0: 0, x1: 1, y0: 0, y1: 1 }
      const scale = 72 / Math.max(1, box.x1 - box.x0, box.y1 - box.y0)
      context.clearRect(0, 0, 80, 80)
      context.save()
      context.translate(40 - ((box.x0 + box.x1) / 2) * scale, 40 - ((box.y0 + box.y1) / 2) * scale)
      drawDecoPreview(context, normalized, scale, () => image)
      context.restore()
      try {
        setTone(pixelsTone(context.getImageData(0, 0, 80, 80).data))
      } catch {
        setTone('mid') // รูปต่างโดเมนอ่านพิกเซลไม่ได้ — ใช้พื้นเดิม
      }
    }
    void draw().catch(() => { if (active) canvas.current?.getContext('2d')?.clearRect(0, 0, 80, 80) })
    return () => { active = false }
  }, [deco])
  return <canvas ref={canvas} width={80} height={80} data-tone={tone} aria-hidden="true" />
}
