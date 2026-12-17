import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { LibraryShapeIcon, type LibraryIconKind } from './LibraryShapeIcon'
import { useT } from '../../i18n'
import { gradCss, gradKind, gradWithKind, type GradientDef, type ShapeKind } from '../../core/artwork'
import * as assets from './assets'
import { TABLE_PRESETS, type BubbleKind, type CloudKind, type GeoKind, type RibbonKind } from '../../core/editorElements'

export type EditorTool = 'model' | 'elements' | 'text' | 'images' | 'templates' | 'layers' | 'background' | 'color' | 'account' | 'export' | 'style'
export type FreeShape = 'heart' | 'cross' | 'arrow' | 'ribbon' | BubbleKind | RibbonKind | CloudKind | GeoKind
// ตัวเลือกเพิ่มของรูปทรงเรขาคณิต: หลายเหลี่ยมจำนวนด้าน/ด้านแบนอยู่บน (ผู้ใช้ขอ 9 ธ.ค. 2026)
export type ShapeOpts = { sides?: number; flat?: boolean }

// ไอคอนแถบซ้ายระบายด้วย CSS (mask + currentColor) ไม่ใช่สีในไฟล์ — ไฟล์ Figma ของโมเดลเป็นเขียว/Copilot เป็นเทาอ่อน
// จึงดูเหมือนถูกเลือกตลอด; สีตามสถานะปุ่มแทน: ปกติ = ink, เลือก/เปิดอยู่ = เขียว (ผู้ใช้ขอ 8 ธ.ค. 2026)
function RailIcon({ src, size = 24 }: { src: string; size?: number }) {
  return <span className="v2-rail-ic" aria-hidden="true" style={{ '--ic': `url("${src}")`, width: size, height: size } as CSSProperties} />
}

// แถบซ้าย V2 — ปุ่ม Copilot (เปิด/ปิดแผง AI) ต่อท้ายเครื่องมือ แทนปุ่ม "สั่ง AI" บนแถบบน (ดีไซน์ผู้ใช้ 2 ธ.ค. 2026)
export function EditorRail({ active, onSelect, copilotOpen, onCopilot, copilotTitle, onSwitchVersion }: {
  active: EditorTool; onSelect: (tool: EditorTool) => void
  copilotOpen?: boolean; onCopilot?: () => void; copilotTitle?: string
  /** ปุ่ม ⋯ ล่างสุด = สลับไปหน้าตา V1 ชั่วคราว (ผู้ใช้ขอ 3 ธ.ค. 2026; ส่งออกอยู่ที่ปุ่ม Export บนแถบบนแล้ว) */
  onSwitchVersion?: () => void
}) {
  const t = useT()
  const items = [
    ['model', t('โมเดล', 'Model'), assets.imgIconButton1],
    ['elements', t('ตกแต่ง', 'Elements'), assets.imgRailPalette],
    ['text', t('ตัวอักษร', 'Text'), assets.imgIconButton3],
    ['images', t('เพิ่มรูป', 'Images'), assets.imgIconButton4],
    ['templates', t('เทมเพลต', 'Patterns'), assets.imgIconButton5],
  ] as const
  return (
    <nav className="v2-rail" aria-label={t('เครื่องมือออกแบบ', 'Design tools')}>
      <div className="v2-rail-top">{items.map(([id, label, src]) => (
        <button key={id} type="button" aria-label={label} title={label} aria-pressed={!copilotOpen && active === id} onClick={() => onSelect(id)}>
          <RailIcon src={src} />{!copilotOpen && active === id && <span>{label}</span>}
        </button>
      ))}
        {onCopilot && <button type="button" className="v2-rail-copilot" aria-label="Copilot" title={copilotTitle ?? t('เปิดแผง Copilot', 'Open Copilot')}
          aria-expanded={!!copilotOpen} onClick={onCopilot}>
          <RailIcon src={assets.imgLucideSparkle} />{copilotOpen && <span>Copilot</span>}
        </button>}
      </div>
      <div className="v2-rail-bottom">
        <img className="v2-rail-divider" src={assets.imgLine4} alt="" />
        <button type="button" title={t('พื้นที่ทำงาน', 'Workspace')} aria-label={t('พื้นที่ทำงาน', 'Workspace')} aria-pressed={active === 'account'} onClick={() => onSelect('account')}><img src={assets.imgIconButton6} alt="" /></button>
        {onSwitchVersion
          ? <button type="button" className="v2-rail-version" title={t('สลับเป็นหน้าตา V1', 'Switch to the V1 layout')} aria-label={t('สลับเป็นหน้าตา V1', 'Switch to the V1 layout')} onClick={onSwitchVersion}><img src={assets.imgIconButton7} alt="" /></button>
          : <button type="button" title={t('ส่งออกและไฟล์', 'Export & files')} aria-label={t('ส่งออกและไฟล์', 'Export & files')} aria-pressed={active === 'export'} onClick={() => onSelect('export')}><img src={assets.imgIconButton7} alt="" /></button>}
      </div>
    </nav>
  )
}

// หมวดในคลัง: ปกติโชว์ 2 แถวแรก (GROUP_PREVIEW ชิ้น) ลูกศรหัวหมวด = กางดูทั้งหมด/พับกลับ (ผู้ใช้ขอ 9 ธ.ค. 2026);
// หมวดที่มีไม่เกิน 2 แถว ไม่มีลูกศร; ระหว่างค้นหาหรือเลือกหมวดเดียวโชว์ครบ (`showAll`)
const GROUP_PREVIEW = 8
function ElementGroup({ title, count, showAll, children }: { title: string; count: number; showAll?: boolean; children: ReactNode }) {
  const t = useT()
  const [expanded, setExpanded] = useState(false)
  const foldable = count > GROUP_PREVIEW && !showAll
  const open = !foldable || expanded
  return <section className={`v2-element-group${open ? ' expanded' : ''}`}>
    <h4>{title}{foldable && <button type="button" className="v2-element-toggle" aria-expanded={expanded} aria-label={expanded ? t(`ย่อ${title}`, `Collapse ${title}`) : t(`ดู${title}ทั้งหมด`, `Show all ${title}`)}
      title={expanded ? t('ย่อ', 'Collapse') : t('ดูทั้งหมด', 'Show all')} onClick={() => setExpanded((v) => !v)}><img src={assets.imgSectionDefaultIconDropdownStateNormal} alt="" /></button>}</h4>
    <div>{children}</div>
  </section>
}

export function ElementLibrary({ disabled, onShape, onFreeShape, onNutrition, onTable, onNext, backgroundColor, backgroundGrad, onBackground }: {
  disabled: boolean; onShape: (kind: ShapeKind, opts?: ShapeOpts) => void; onFreeShape: (kind: FreeShape) => void; onNutrition: () => void; onTable?: (cols: number, rows: number) => void; onNext: () => void
  backgroundColor: string | null
  backgroundGrad?: GradientDef | null
  onBackground(): void
}) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  // แถบหมวดเลื่อนแนวนอน: ล้อเมาส์แนวตั้ง = เลื่อนแนวนอน (ต้อง non-passive จึง preventDefault ได้) + เมาส์ลากเลื่อนได้เหมือนนิ้ว
  // (ลากเกิน 4 px ไม่นับเป็นคลิก — แบบเดียวกับแถบหมวดแผงโมเดล)
  const catRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = catRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    let drag: { x: number; left: number; moved: boolean } | null = null
    const onDown = (e: PointerEvent) => { if (e.pointerType === 'mouse' && e.button === 0) drag = { x: e.clientX, left: el.scrollLeft, moved: false } }
    const onMove = (e: PointerEvent) => {
      if (!drag) return
      const dx = e.clientX - drag.x
      if (Math.abs(dx) > 4) drag.moved = true
      if (drag.moved) el.scrollLeft = drag.left - dx
    }
    const onUp = () => { if (drag?.moved) { const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault() }; el.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => el.removeEventListener('click', stop, { capture: true }), 0) } drag = null }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => { el.removeEventListener('wheel', onWheel); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp) }
  }, [])
  const matches = (th: string, en: string) => `${th} ${en}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  const showAll = query.trim() !== '' || category !== 'all'
  const geometry = category === 'all' || category === 'geometry'
  const free = category === 'all' || category === 'free'
  const table = category === 'all' || category === 'table'
  // [key, ชื่อค้นหาไทย, อังกฤษ, ชนิด, จำนวนด้าน, ด้านแบนบน]
  const shapes: [string, string, string, ShapeKind, number?, boolean?][] = [
    ['rect', 'สี่เหลี่ยม', 'Rectangle', 'rect'], ['triangle', 'สามเหลี่ยม', 'Triangle', 'triangle'], ['ellipse', 'วงกลม', 'Circle ellipse', 'ellipse'], ['line', 'เส้น', 'Line', 'line'],
    ['star', 'ดาว', 'Star', 'star'],
    ['pentagon', 'ห้าเหลี่ยม หลายเหลี่ยม', 'Pentagon polygon', 'polygon', 5],
    ['polygon', 'หกเหลี่ยม หลายเหลี่ยม', 'Hexagon polygon', 'polygon', 6],
    ['hexagon-flat', 'หกเหลี่ยมแนวนอน หลายเหลี่ยม', 'Hexagon(flat) polygon', 'polygon', 6, true],
    ['heptagon', 'เจ็ดเหลี่ยม หลายเหลี่ยม', 'Heptagon polygon', 'polygon', 7],
    ['octagon', 'แปดเหลี่ยม หลายเหลี่ยม', 'Octagon polygon', 'polygon', 8, true],
    ['decagon', 'สิบเหลี่ยม หลายเหลี่ยม', 'Decagon polygon', 'polygon', 10, true],
  ]
  // รูปร่างเรขาคณิตแบบเส้น (PathEl ผ่าน onFreeShape) ต่อท้ายตารางเดียวกับรูปทรง (ผู้ใช้ขอ 9 ธ.ค. 2026)
  const geoPaths = ([['geo-plus', 'เครื่องหมายบวก บวก', 'Plus'], ['geo-barrel', 'ป้ายนูน', 'Barrel'], ['geo-ticket', 'ตั๋ว มุมเว้า', 'Ticket'],
    ['geo-para', 'สี่เหลี่ยมด้านขนาน', 'Parallelogram'], ['geo-para-left', 'สี่เหลี่ยมด้านขนานกลับด้าน', 'Parallelogram (left)'],
    ['geo-trapezoid', 'สี่เหลี่ยมคางหมู', 'Trapezoid'], ['geo-trapezoid-down', 'คางหมูกลับหัว', 'Inverted trapezoid'],
    ['geo-u', 'ทรงยู', 'U shape'], ['geo-arch', 'ทรงโค้ง ซุ้ม', 'Arch'], ['geo-right-tri', 'สามเหลี่ยมมุมฉาก', 'Right triangle'],
    ['geo-semicircle', 'ครึ่งวงกลม', 'Semicircle'], ['geo-quarter', 'เสี้ยววงกลม', 'Quarter circle'],
    ['geo-quarter-ring', 'เสี้ยววงแหวน', 'Quarter ring'], ['geo-half-ring', 'ครึ่งวงแหวน', 'Half ring']] as const)
    .filter(([, th, en]) => matches(th, en))
  const freeShapes = [['heart', 'หัวใจ', 'Heart'], ['cross', 'กากบาท', 'Cross'], ['arrow', 'ลูกศร', 'Arrow'],
    // กล่องคำพูด (ผู้ใช้ขอ 9 ธ.ค. 2026) — ค้นหา "คำพูด"/"bubble" เจอทุกแบบ
    ['bubble-square', 'กล่องคำพูดเหลี่ยม คำพูด bubble', 'Square speech bubble'], ['bubble-oval', 'กล่องคำพูดวงรี คำพูด bubble', 'Oval speech bubble'],
    ['bubble-cloud', 'กล่องความคิด คำพูด bubble', 'Thought bubble speech'], ['bubble-round', 'กล่องคำพูดมุมมน คำพูด bubble', 'Rounded speech bubble'],
    ['bubble-soft', 'กล่องคำพูดโค้ง คำพูด bubble', 'Soft speech bubble'],
    // เมฆ (ผู้ใช้ขอ 9 ธ.ค. 2026)
    ['cloud-fluffy', 'เมฆฟู เมฆ cloud', 'Fluffy cloud'], ['cloud-wide', 'เมฆแบน เมฆ cloud', 'Flat cloud'], ['cloud-long', 'เมฆยาว เมฆ cloud', 'Long cloud'],
    ['cloud-puff', 'เมฆสองก้อน เมฆ cloud', 'Two-puff cloud'], ['cloud-round', 'เมฆก้อนใหญ่ เมฆ cloud', 'Big puff cloud']] as const
  // ชื่อปุ่ม: คำแรกของชื่อค้นหา (หกเหลี่ยม/Hexagon, วงกลม/Circle)
  const nameOf = (th: string, en: string) => t(th.split(' ')[0], en.split(' ')[0])
  // รูปร่างอิสระ: ชื่อไทย = คำแรก (ที่เหลือเป็นคำค้น), อังกฤษ = ส่วนก่อนคำว่า speech/bubble ซ้ำ ไม่ตัด
  const freeName = (th: string, en: string) => t(th.split(' ')[0], en)
  const hasGeometry = geometry && (shapes.some(s => matches(s[1], s[2])) || geoPaths.length > 0)
  const hasFree = free && freeShapes.some(s => matches(s[1], s[2]))
  const hasTable = table && matches('ตาราง โภชนาการ', 'Table nutrition grid')
  // ริบบิ้น/ป้ายธง (ผู้ใช้เพิ่ม 6 แบบ 9 ธ.ค. 2026)
  const ribbons = ([['ribbon', 'ริบบิ้น', 'Ribbon'], ['ribbon-banner', 'ริบบิ้นปลายบาก', 'Notched banner'], ['ribbon-point', 'ป้ายธงปลายแหลม', 'Pointed flag'],
    ['ribbon-tail', 'ป้ายธงหางนก', 'Swallowtail flag'], ['ribbon-point-round', 'ป้ายธงปลายแหลมมุมมน', 'Rounded pointed flag'],
    ['ribbon-tail-round', 'ป้ายธงหางนกมุมมน', 'Rounded swallowtail flag'], ['ribbon-tail-wide', 'ป้ายธงหางนกกว้าง', 'Wide swallowtail flag']] as const)
    .filter(([, th, en]) => matches(`ริบบิ้น ธง ${th}`, `Ribbon banner flag bookmark ${en}`))
  const hasRibbon = (category === 'all' || category === 'ribbon') && ribbons.length > 0
  return (
    <div className="v2-library">
      <div className="v2-library-head">
        <button type="button" className="v2-background-trigger" onClick={onBackground} disabled={disabled}>
          {t('สีพื้นบรรจุภัณฑ์', 'Package base color')}
          <span className="v2-background-swatch" style={{ '--swatch-color': backgroundColor ?? '#ffffff', ...(backgroundGrad ? { '--swatch-paint': gradCss(gradKind(backgroundGrad) === 'diamond' ? gradWithKind(backgroundGrad, 'radial') : backgroundGrad) } : {}) } as CSSProperties} />
        </button>
        <label className="v2-search"><input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('ค้นหาองค์ประกอบ', 'Search elements')} aria-label={t('ค้นหาองค์ประกอบ', 'Search elements')} /><img src={assets.imgIconButton12} alt="" /></label>
        <div className="v2-categories" ref={catRef} role="group" aria-label={t('หมวดองค์ประกอบ', 'Element categories')}>
          {[
            ['all', t('ทั้งหมด', 'All'), null], ['geometry', t('รูปร่างเรขาคณิต', 'Geometry'), assets.imgIconButton13],
            ['free', t('รูปร่างอิสระ', 'Free shapes'), assets.imgIconButton14], ['table', t('ตาราง', 'Tables'), assets.imgIconButton15],
            ['ribbon', t('ริบบิ้น', 'Ribbons'), assets.imgCategoryRibbon],
          ].map(([id, label, src]) => <button key={id} type="button" title={label!} aria-label={label!} aria-pressed={category === id} onClick={() => setCategory(id!)}>{src ? <img src={src} alt="" /> : 'All'}</button>)}
        </div>
      </div>
      <div className="v2-library-scroll">
        {hasGeometry && <ElementGroup title={t('รูปร่างเรขาคณิต', 'Geometric shapes')} count={shapes.filter(s => matches(s[1], s[2])).length + geoPaths.length} showAll={showAll}>
          <div className="v2-shape-grid">{shapes.filter(s => matches(s[1], s[2])).map(([id, th, en, kind, sides, flat]) => <button key={id} type="button" className={`v2-shape ${id}`} title={nameOf(th, en)} aria-label={t(`เพิ่ม${nameOf(th, en)}`, `Add ${nameOf(th, en).toLowerCase()}`)} disabled={disabled} onClick={() => onShape(kind, sides ? { sides, flat } : undefined)}><LibraryShapeIcon kind={kind as LibraryIconKind} sides={sides} flat={flat} /></button>)}
            {geoPaths.map(([id, th, en]) => <button key={id} type="button" className={`v2-shape ${id}`} title={t(th.split(' ')[0], en)} aria-label={t(`เพิ่ม${th.split(' ')[0]}`, `Add ${en.toLowerCase()}`)} disabled={disabled} onClick={() => onFreeShape(id)}><LibraryShapeIcon kind={id} /></button>)}</div>
        </ElementGroup>}
        {hasFree && <ElementGroup title={t('รูปร่างอิสระ', 'Free shapes')} count={freeShapes.filter(s => matches(s[1], s[2])).length} showAll={showAll}><div className="v2-shape-grid">{freeShapes.filter(s => matches(s[1], s[2])).map(([id, th, en]) => <button key={id} type="button" className={`v2-shape ${id}`} title={freeName(th, en)} aria-label={t(`เพิ่ม${freeName(th, en)}`, `Add ${freeName(th, en).toLowerCase()}`)} disabled={disabled} onClick={() => onFreeShape(id)}><LibraryShapeIcon kind={id} /></button>)}</div></ElementGroup>}
        {hasTable && <ElementGroup title={t('ตาราง', 'Tables')} count={1 + (onTable ? TABLE_PRESETS.length : 0)}><div className="v2-shape-grid">
          {onTable && TABLE_PRESETS.map(({ cols, rows }) => <button key={`${cols}x${rows}`} type="button" className={`v2-shape table-${cols}x${rows}`} title={t(`ตาราง ${cols}×${rows}`, `Table ${cols}×${rows}`)} aria-label={t(`เพิ่มตาราง ${cols} คอลัมน์ ${rows} แถว`, `Add table, ${cols} columns × ${rows} rows`)} disabled={disabled} onClick={() => onTable(cols, rows)}><LibraryShapeIcon kind="table" grid={{ cols, rows }} /></button>)}
          <button type="button" className="v2-shape" title={t('ตารางโภชนาการ', 'Nutrition facts')} aria-label={t('เพิ่มตารางโภชนาการ', 'Add nutrition facts')} disabled={disabled} onClick={onNutrition}><LibraryShapeIcon kind="table" /></button></div></ElementGroup>}
        {hasRibbon && <ElementGroup title={t('ริบบิ้น', 'Ribbons')} count={ribbons.length} showAll={showAll}><div className="v2-shape-grid">{ribbons.map(([id, th, en]) => <button key={id} type="button" className={`v2-shape ${id}`} title={t(th, en)} aria-label={t(`เพิ่ม${th}`, `Add ${en.toLowerCase()}`)} disabled={disabled} onClick={() => onFreeShape(id)}><LibraryShapeIcon kind={id} /></button>)}</div></ElementGroup>}
        {!hasGeometry && !hasFree && !hasTable && !hasRibbon && <p className="hint">{t('ไม่พบองค์ประกอบ ลองค้นหาคำอื่น', 'No elements found. Try another search.')}</p>}
      </div>
      <button type="button" className="v2-next" onClick={onNext}>{t('ต่อไป', 'Next')}</button>
    </div>
  )
}
