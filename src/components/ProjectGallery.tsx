import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, LayoutGrid, Package, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import type { Project } from '../core/project'
import type { ProjectSummary, ProjectThumbnailMeta } from '../../shared/contracts/projects'
import { getMaterial, packKind } from '../core/materials'
import { POUCH_STYLES } from '../core/pouch'
import { TEMPLATES } from '../core/templates'
import { useLang, useT } from '../i18n'
import * as studioAssets from './editor-v2/assets'
import { IconBottle, IconBox, IconCard, IconPouch } from './icons'

type ProjectItem = Project | ProjectSummary

export interface GalleryItem {
  id: string
  name: string
  updatedAt: number
  detail?: Project
  thumbnail?: ProjectThumbnailMeta // cloud: ชนิดงาน/ชื่อชนิดจากภาพย่อ (รายการงานไม่มีเนื้องาน)
}

const PAGE_SIZE = 48

const timestamp = (item: ProjectItem) =>
  typeof item.updatedAt === 'number'
    ? Number.isFinite(item.updatedAt) ? item.updatedAt : 0
    : Date.parse(item.updatedAt) || 0

export function galleryItems(items: readonly ProjectItem[], activeId: string, activeProject?: Project): GalleryItem[] {
  return items.map((item) => ({
    id: item.id,
    name: item.id === activeId && activeProject ? activeProject.name : item.name,
    updatedAt: item.id === activeId && activeProject
      ? Math.max(timestamp(item), activeProject.updatedAt)
      : timestamp(item),
    detail: 'live' in item ? item : item.id === activeId ? activeProject : undefined,
    thumbnail: 'live' in item ? undefined : item.thumbnail ?? undefined,
  })).sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name, 'th'))
}

export function filterGalleryItems(items: readonly GalleryItem[], query: string): GalleryItem[] {
  const needle = query.trim().toLocaleLowerCase('th')
  return needle ? items.filter((item) => item.name.toLocaleLowerCase('th').includes(needle)) : [...items]
}

/** ชื่องานบนแถบบน V2: คลิก = ช่องแก้ชื่อตรงนั้น (Enter/ออกจากช่อง = บันทึก, Esc = คืนชื่อเดิม) — เดิมเปิดหน้าต่าง ดับเบิลคลิกแล้วปิดเองทันที (U40) */
function ProjectNameField({ name, disabled, onRename }: { name: string; disabled: boolean; onRename: (name: string) => void }) {
  const t = useT()
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  const refocus = useRef(false)
  const button = useRef<HTMLButtonElement>(null)
  // จบด้วยคีย์บอร์ด → โฟกัสกลับมาที่ชื่อ (ออกจากช่องด้วยเมาส์ไม่ดึงโฟกัสกลับ)
  useEffect(() => {
    if (draft !== null || !refocus.current) return
    refocus.current = false
    button.current?.focus()
  }, [draft])
  if (draft === null) {
    return <button ref={button} type="button" className="v2-project-name" disabled={disabled} title={t('คลิกเพื่อแก้ชื่องาน', 'Click to rename')}
      aria-label={t(`ชื่องาน ${name} — คลิกเพื่อแก้`, `Project name: ${name} — click to rename`)}
      onClick={() => { cancelled.current = false; setDraft(name) }}>{name}</button>
  }
  return <input className="v2-project-name-input" value={draft} maxLength={60} autoFocus spellCheck={false} disabled={disabled}
    aria-label={t('ชื่องาน', 'Project name')}
    style={{ width: `clamp(120px, ${Math.max(4, draft.length + 2)}ch, 220px)` }}
    onFocus={(event) => event.currentTarget.select()}
    onChange={(event) => setDraft(event.target.value)}
    onKeyDown={(event) => {
      if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return
      event.preventDefault()
      event.stopPropagation()
      cancelled.current = event.key === 'Escape'
      refocus.current = true
      event.currentTarget.blur()
    }}
    onBlur={() => {
      const next = draft.trim()
      if (!cancelled.current && next && next !== name) onRename(next)
      setDraft(null)
    }} />
}

interface ProjectGalleryProps {
  variant?: 'classic' | 'studio'
  items: readonly ProjectItem[]
  activeId: string
  activeProject?: Project
  busy: boolean
  readOnly?: boolean
  createDisabled: boolean
  deleteDisabled: boolean
  onCreate: () => void
  onSwitch: (id: string) => void
  onRename: () => void
  // แก้ชื่องานที่เปิดอยู่ตรงแถบบนได้เลย (V2) — ไม่ส่ง = กดชื่อแล้วเปิดหน้าต่างตั้งชื่อ
  onRenameTo?: (name: string) => void
  onDelete: (id: string) => void
  // cloud: id ของแบบที่ซื้อแล้ว/ได้สิทธิ์ดาวน์โหลด → ป้าย "ซื้อแล้ว" บนการ์ดและปุ่มเลือกงาน
  licensedIds?: ReadonlySet<string>
  // ภาพย่อ 3D ของงาน (object URL) — thumbTick เปลี่ยนเมื่อมีรูปใหม่ (ให้แกลเลอรี render ใหม่); onNeedThumbs ขอโหลดรูปของการ์ดที่แสดงอยู่
  thumbUrl?: (id: string) => string | undefined
  thumbTick?: number
  onNeedThumbs?: (ids: string[]) => void
  // ตั้งไว้ = ปุ่มโฟลเดอร์ไปหน้ารายการงาน (cloud V2: หัวตาม design มีแค่ โฟลเดอร์/ชื่องาน/สร้างงานใหม่ ไม่มีปุ่ม "งานของฉัน" แยก)
  onOpenList?: () => void
}

export function projectKind(project?: Project): 'box' | 'vessel' | 'pouch' | 'card' | 'unknown' {
  if (!project) return 'unknown'
  // แบนเนอร์/โปสเตอร์ = แผ่นพิมพ์แบนกลุ่มเดียวกับนามบัตร (ภาพย่อ/ไอคอนชนิด card)
  if (project.live.template === 'card' || project.live.template === 'banner' || project.live.template === 'poster') return 'card'
  return packKind(getMaterial(project.live.materialId))
}

export function projectTypeLabel(project: Project, lang: 'th' | 'en' = 'th'): string {
  const en = lang === 'en'
  const kind = projectKind(project)
  if (kind === 'card') {
    if (project.live.template === 'banner') return en ? 'Banner' : 'แบนเนอร์'
    if (project.live.template === 'poster') return en ? 'Poster' : 'โปสเตอร์'
    return en ? 'Business card' : 'นามบัตร'
  }
  // ถุงบอกรูปแบบถุง — ชื่อวัสดุบอกแค่เนื้อฟิล์ม (U29)
  if (kind === 'pouch') {
    const style = POUCH_STYLES.find((s) => s.id === (project.pouchStyle ?? 'stand')) ?? POUCH_STYLES[0]
    return en ? style.nameEn : style.nameTh
  }
  if (kind === 'vessel') {
    const mat = getMaterial(project.live.materialId)
    return en ? mat.nameEn : mat.nameTh
  }
  const tp = TEMPLATES.find((template) => template.id === project.live.template)
  return tp ? (en ? tp.nameEn : tp.nameTh) : en ? 'Folding box' : 'กล่องพับ'
}

function ProjectThumb({ project, shot, metaKind }: { project?: Project; shot?: string; metaKind?: ProjectThumbnailMeta['kind'] }) {
  const kind = project ? projectKind(project) : metaKind ?? 'unknown'
  const color = project?.fillColor ?? (project ? getMaterial(project.live.materialId).color : undefined)
  const style = color ? { '--project-thumb-color': color } as CSSProperties : undefined
  const Icon = kind === 'vessel' ? IconBottle : kind === 'pouch' ? IconPouch : kind === 'card' ? IconCard : kind === 'box' ? IconBox : Package
  // ภาพย่อ 3D (บรรจุภัณฑ์ที่พับ/ขึ้นรูปแล้ว) — ยังไม่มี = ไอคอนตามชนิดงานบนสีงาน
  if (shot) {
    return (
      <div className={`project-gallery-thumb shot ${kind}`}>
        <img src={shot} alt="" draggable={false} />
      </div>
    )
  }
  return (
    <div className={`project-gallery-thumb ${kind}`} style={style}>
      {project?.fillImage?.src && <img src={project.fillImage.src} alt="" loading="lazy" />}
      <span className="project-gallery-thumb-icon"><Icon size={48} /></span>
    </div>
  )
}

export function ProjectGallery({
  variant = 'classic', items, activeId, activeProject, busy, readOnly = false, createDisabled, deleteDisabled,
  onCreate, onSwitch, onRename, onRenameTo, onDelete, licensedIds, thumbUrl, onNeedThumbs, onOpenList,
}: ProjectGalleryProps) {
  const t = useT()
  const lang = useLang()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [panelTop, setPanelTop] = useState(80)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const allItems = useMemo(() => galleryItems(items, activeId, activeProject), [items, activeId, activeProject])
  const current = allItems.find((item) => item.id === activeId)
  const filtered = useMemo(() => filterGalleryItems(allItems, query), [allItems, query])
  // ขอภาพย่อเฉพาะการ์ดที่แสดงอยู่ตอนเปิดแกลเลอรี (เลื่อน/แสดงเพิ่ม/ค้นหา → ขอชุดใหม่)
  const visibleKey = open ? filtered.slice(0, visibleCount).map((item) => item.id).join(',') : ''
  useEffect(() => {
    if (visibleKey) onNeedThumbs?.(visibleKey.split(','))
    // onNeedThumbs เป็นฟังก์ชันจาก App (useCallback) — ผูกกับชุด id ที่แสดง
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleKey])
  const galleryWidth = Math.max(360, Math.min(4, allItems.length) * 264 + 44)
  // ป้ายแบบที่มีสิทธิ์ดาวน์โหลดไฟล์ผลิต (ซื้อรายแบบ หรือโหลดไว้ตอนเป็น Pro)
  const licensedTag = (
    <span
      className="project-gallery-licensed"
      title={t('ซื้อแล้ว — ดาวน์โหลดไฟล์ผลิตได้', 'Purchased — production files can be downloaded')}
    >
      {t('ซื้อแล้ว', 'Purchased')}
    </span>
  )

  const close = () => {
    setOpen(false)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  const position = () => {
    const bottom = triggerRef.current?.closest('header')?.getBoundingClientRect().bottom ?? 72
    setPanelTop(Math.min(bottom + 8, Math.max(90, window.innerHeight * 0.24)))
  }

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    requestAnimationFrame(() => inputRef.current?.focus())
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  const trapFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const focusable = panelRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')
    if (!focusable?.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <nav className={`projects${variant === 'studio' ? ' v2-projects' : ''}`} aria-label={t('งานที่บันทึกไว้', 'Saved projects')}>
      <button
        ref={triggerRef}
        className="project-gallery-trigger"
        aria-label={onOpenList ? t('งานของฉัน', 'My projects') : t(`เลือกงาน ปัจจุบัน ${current?.name ?? 'งาน'} มีทั้งหมด ${allItems.length} งาน`, `Choose a project — current: ${current?.name ?? 'Project'}, ${allItems.length} in total`)}
        aria-haspopup={onOpenList ? undefined : 'dialog'}
        aria-expanded={onOpenList ? undefined : open}
        title={onOpenList ? t('งานของฉัน', 'My projects') : t('เลือกงาน', 'Choose project')}
        disabled={onOpenList ? busy : undefined}
        onClick={() => {
          if (onOpenList) onOpenList()
          else if (open) close()
          else {
            position()
            setQuery('')
            setVisibleCount(PAGE_SIZE)
            setOpen(true)
          }
        }}
      >
        <span className="project-gallery-trigger-icon">{variant === 'studio' ? <img src={studioAssets.imgIconButton8} alt="" /> : <LayoutGrid size={18} aria-hidden="true" />}</span>
        <span className="project-gallery-trigger-copy">
          <strong>{current?.name ?? t('งาน', 'Project')}</strong>
          {current && licensedIds?.has(current.id) && licensedTag}
        </span>
        <span className="project-gallery-count">{t(`${allItems.length} งาน`, `${allItems.length} projects`)}</span>
        <ChevronDown className="project-gallery-chevron" size={17} aria-hidden="true" />
      </button>
      {variant === 'studio' && (readOnly
        ? <span className="v2-project-name">{current?.name ?? t('ชื่อชิ้นงาน', 'Project name')}</span>
        : onRenameTo
          ? <ProjectNameField key={activeId} name={current?.name ?? t('ชื่อชิ้นงาน', 'Project name')} disabled={busy} onRename={onRenameTo} />
          : <button type="button" className="v2-project-name" onClick={onRename} disabled={busy} title={t('ตั้งชื่องาน', 'Rename project')}>{current?.name ?? t('ชื่อชิ้นงาน', 'Project name')}</button>)}
      {!readOnly && <button className="proj-new" disabled={createDisabled} onClick={onCreate} title={t('สร้างงานใหม่', 'New project')}>
        {variant === 'studio' ? <img src={studioAssets.imgIconButton9} alt="" /> : <Plus size={17} aria-hidden="true" />}<span>{variant === 'studio' ? t('สร้างงานใหม่', 'New project') : t('สร้างงาน', 'New')}</span>
      </button>}
      {open && createPortal(
        <div className="project-gallery-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) close()
        }}>
          <div
            ref={panelRef}
            className="project-gallery-panel"
            data-single={allItems.length === 1 || undefined}
            role="dialog"
            aria-modal="true"
            aria-label={t('งานทั้งหมด', 'All projects')}
            style={{ top: panelTop, maxHeight: `calc(100dvh - ${panelTop + 12}px)`, width: `min(${galleryWidth}px, calc(100vw - 24px))` }}
            onKeyDown={trapFocus}
          >
            <div className="project-gallery-toolbar">
              <div className="project-gallery-heading">
                <div><strong>{t('งานทั้งหมด', 'All projects')}</strong><span>{t(`${allItems.length} งาน`, `${allItems.length} projects`)}</span></div>
                <button className="project-gallery-close" title={t('ปิดรายการงาน', 'Close project list')} aria-label={t('ปิดรายการงาน', 'Close project list')} onClick={close}><X size={18} /></button>
              </div>
              <div className="project-gallery-controls">
                <label className="project-gallery-search">
                  <Search size={17} aria-hidden="true" />
                  <input
                    ref={inputRef}
                    type="search"
                    placeholder={t('ค้นหาชื่องาน', 'Search projects')}
                    aria-label={t('ค้นหาชื่องาน', 'Search projects')}
                    value={query}
                    onChange={(event) => { setQuery(event.target.value); setVisibleCount(PAGE_SIZE) }}
                  />
                </label>
                {!readOnly && <button className="project-gallery-create" disabled={createDisabled} onClick={() => { close(); onCreate() }}>
                  <Plus size={16} aria-hidden="true" /> {t('งานใหม่', 'New project')}
                </button>}
              </div>
            </div>
            <div className="project-gallery-results" aria-live="polite">
              <span>{query ? t(`พบ ${filtered.length} งาน`, `${filtered.length} found`) : t('แก้ไขล่าสุด', 'Recently edited')}</span>
            </div>
            {filtered.length ? (
              <div className="project-gallery-grid">
                {filtered.slice(0, visibleCount).map((item) => {
                  const active = item.id === activeId
                  const typeLabel = item.detail ? projectTypeLabel(item.detail, lang) : item.thumbnail?.label
                  return (
                    <article key={item.id} className={`project-gallery-card${active ? ' active' : ''}`}>
                      <button
                        className="project-gallery-open"
                        aria-current={active ? 'true' : undefined}
                        aria-label={active ? t(`งานปัจจุบัน ${item.name}`, `Current project ${item.name}`) : t(`เปิดงาน ${item.name}`, `Open project ${item.name}`)}
                        disabled={busy}
                        onClick={() => { close(); onSwitch(item.id) }}
                      >
                        <ProjectThumb project={item.detail} shot={thumbUrl?.(item.id)} metaKind={item.thumbnail?.kind} />
                        {active && <span className="project-gallery-active-tag" aria-hidden="true">{t('เปิดอยู่', 'Open')}</span>}
                        {licensedIds?.has(item.id) && licensedTag}
                        <span className="project-gallery-card-body">
                          <span className="project-gallery-card-name">{item.name}</span>
                          <span className="project-gallery-card-meta">{typeLabel ?? t('โปรเจกต์', 'Project')}</span>
                        </span>
                      </button>
                      <div className="project-gallery-card-actions">
                        <time dateTime={new Date(item.updatedAt).toISOString()}>{new Date(item.updatedAt).toLocaleDateString(t('th-TH', 'en-GB'), { day: 'numeric', month: 'short', year: 'numeric' })}</time>
                        {!readOnly && active && <button title={t('ตั้งชื่องาน', 'Rename project')} aria-label={t(`ตั้งชื่องาน ${item.name}`, `Rename ${item.name}`)} disabled={busy} onClick={() => { close(); onRename() }}><Pencil size={16} /></button>}
                        {!readOnly && <button title={t('ลบงาน', 'Delete project')} aria-label={t(`ลบงาน ${item.name}`, `Delete ${item.name}`)} disabled={deleteDisabled} onClick={() => { close(); onDelete(item.id) }}><Trash2 size={16} /></button>}
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : <p className="project-gallery-empty">{t('ไม่พบงานที่ตรงกับคำค้นหา', 'No projects match your search')}</p>}
            {filtered.length > visibleCount && (
              <button className="project-gallery-more" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
                {t(`แสดงเพิ่ม (${filtered.length - visibleCount} งาน)`, `Show more (${filtered.length - visibleCount})`)}
              </button>
            )}
          </div>
        </div>, document.body,
      )}
    </nav>
  )
}
