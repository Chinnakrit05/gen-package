import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useT } from '../../i18n'
import { modelTypeAssets } from './modelAssets'
import './model-panel.css'

export type ModelTab = 'type' | 'material' | 'size'
export type ModelFilter = 'box' | 'pouch' | 'vessel' | 'tube' | 'card' | 'sticker'

export interface ModelOption {
  id: string
  title: string
  detail?: string
  searchText?: string
  category: ModelFilter
  selected: boolean
  image?: string
  icon?: ReactNode
  onSelect(): void
}

interface ModelPanelProps {
  tab: ModelTab
  onTab(tab: ModelTab): void
  options: readonly ModelOption[]
  material: ReactNode
  size: ReactNode
  onNext(): void
  disabled?: boolean
}

export function ModelPanel({ tab, onTab, options, material, size, onNext, disabled }: ModelPanelProps) {
  const t = useT()
  const id = useId()
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ModelFilter | 'all'>('all')
  const tabs = [
    { id: 'type', label: t('ประเภท', 'Type') },
    { id: 'material', label: t('วัสดุ', 'Material') },
    { id: 'size', label: t('ขนาด', 'Size') },
  ] as const
  const filters = [
    { id: 'all', label: t('ทั้งหมด', 'All'), image: null },
    { id: 'box', label: t('กล่อง', 'Boxes'), image: modelTypeAssets.box },
    { id: 'pouch', label: t('ถุง', 'Pouches'), image: modelTypeAssets.pouch },
    { id: 'vessel', label: t('ขวดและภาชนะ', 'Bottles and vessels'), image: modelTypeAssets.vessel },
    { id: 'tube', label: t('หลอด', 'Tubes'), image: modelTypeAssets.tube },
    { id: 'card', label: t('นามบัตร', 'Business cards'), image: modelTypeAssets.card },
    { id: 'sticker', label: t('สติกเกอร์', 'Stickers'), image: modelTypeAssets.sticker },
  ] as const
  // แถบหมวดเลื่อนซ้าย-ขวาได้ (เห็นทีละ 4 ช่อง — ผู้ใช้ขอ 4 ธ.ค. 2026): ทัชเลื่อนเอง, เมาส์ลากแถบได้แบบเดียวกับนิ้ว
  // (ลากเกิน 4 px = เลื่อน ไม่นับเป็นคลิกเลือกหมวด), ล้อเมาส์แนวตั้งเลื่อนแนวนอน; แถบบอกตำแหน่งบาง 3 px วาดเอง
  // (ซ่อน scrollbar ของเบราว์เซอร์ — Chrome บน Windows หนา ส่วนมือถือ/iPad ไม่แสดงเลย) หมวดที่เลือกเลื่อนเข้ามาในกรอบ
  const filtersRef = useRef<HTMLDivElement>(null)
  const filtersBarRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const strip = filtersRef.current
    if (!strip) return
    const bar = filtersBarRef.current
    const sync = () => {
      if (!bar) return
      const ratio = strip.scrollWidth > 0 ? strip.clientWidth / strip.scrollWidth : 1
      const max = strip.scrollWidth - strip.clientWidth
      bar.hidden = ratio >= 0.999
      bar.style.setProperty('--thumb-w', `${ratio * 100}%`)
      bar.style.setProperty('--thumb-x', `${max > 0 ? (strip.scrollLeft / max) * (1 - ratio) * 100 / ratio : 0}%`)
    }
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY) || strip.scrollWidth <= strip.clientWidth) return
      event.preventDefault()
      strip.scrollLeft += event.deltaY
    }
    let drag: { id: number; x: number; left: number; moved: boolean } | null = null
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || strip.scrollWidth <= strip.clientWidth) return
      drag = { id: event.pointerId, x: event.clientX, left: strip.scrollLeft, moved: false }
    }
    const onMove = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return
      const dx = event.clientX - drag.x
      if (!drag.moved && Math.abs(dx) < 4) return
      if (!drag.moved) {
        drag.moved = true
        strip.setPointerCapture(event.pointerId)
        strip.classList.add('is-dragging')
      }
      strip.scrollLeft = drag.left - dx
    }
    const onUp = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return
      const moved = drag.moved
      drag = null
      strip.classList.remove('is-dragging')
      if (!moved) return
      // คลิกที่ตามมาหลังลาก (ปล่อยบนปุ่มหมวด) ไม่ใช่การเลือกหมวด
      const swallow = (click: MouseEvent) => { click.stopPropagation(); click.preventDefault() }
      strip.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => strip.removeEventListener('click', swallow, { capture: true }), 0)
    }
    sync()
    const resize = new ResizeObserver(sync)
    resize.observe(strip)
    strip.addEventListener('scroll', sync, { passive: true })
    strip.addEventListener('wheel', onWheel, { passive: false })
    strip.addEventListener('pointerdown', onDown)
    strip.addEventListener('pointermove', onMove)
    strip.addEventListener('pointerup', onUp)
    strip.addEventListener('pointercancel', onUp)
    return () => {
      resize.disconnect()
      strip.removeEventListener('scroll', sync)
      strip.removeEventListener('wheel', onWheel)
      strip.removeEventListener('pointerdown', onDown)
      strip.removeEventListener('pointermove', onMove)
      strip.removeEventListener('pointerup', onUp)
      strip.removeEventListener('pointercancel', onUp)
    }
  }, [tab])
  useEffect(() => {
    filtersRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [filter, tab])

  const search = query.trim().toLocaleLowerCase()
  const visibleOptions = options.filter((option) => {
    const matchesFilter = filter === 'all' || filter === option.category
    const terms = `${option.title} ${option.detail ?? ''} ${option.searchText ?? ''} ${option.id}`.toLocaleLowerCase()
    return matchesFilter && terms.includes(search)
  })

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number
    switch (event.key) {
      case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break
      case 'ArrowRight': next = (index + 1) % tabs.length; break
      case 'Home': next = 0; break
      case 'End': next = tabs.length - 1; break
      default: return
    }
    event.preventDefault()
    onTab(tabs[next].id)
    tabsRef.current[next]?.focus()
  }

  return (
    <div className="v2-model-panel">
      <div className="v2-model-tabs" role="tablist" aria-label={t('ตั้งค่าโมเดล', 'Model settings')}>
        {tabs.map(({ id: key, label }, index) => (
          <button
            key={key}
            ref={(button) => { tabsRef.current[index] = button }}
            type="button"
            role="tab"
            id={`${id}-tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`${id}-panel-${key}`}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => onTab(key)}
            onKeyDown={(event) => moveTab(event, index)}
          >{label}</button>
        ))}
      </div>

      {tabs.map(({ id: key }) => (
        <div
          key={key}
          className="v2-model-tabpanel"
          role="tabpanel"
          id={`${id}-panel-${key}`}
          aria-labelledby={`${id}-tab-${key}`}
          hidden={tab !== key}
        >
          {tab === key && (key === 'type' ? (
            <>
              <div className="v2-model-type-tools">
                <label className="v2-model-search">
                  <input
                    type="search"
                    aria-label={t('ค้นหารูปแบบภาชนะ', 'Search package types')}
                    placeholder={t('ค้นหา', 'Search')}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  <img src={modelTypeAssets.search} alt="" />
                </label>
                <div className="v2-model-filter-strip">
                <div ref={filtersRef} className="v2-model-filters" role="group" aria-label={t('หมวดรูปแบบภาชนะ', 'Package categories')}>
                  {filters.map(({ id: key, label, image }) => (
                    <button
                      key={key}
                      type="button"
                      title={label}
                      data-model-filter={key}
                      aria-label={label}
                      aria-pressed={filter === key}
                      onClick={() => setFilter(key)}
                    >{image ? <img src={image} alt="" /> : 'All'}</button>
                  ))}
                </div>
                <div ref={filtersBarRef} className="v2-model-filters-bar" aria-hidden="true"><span /></div>
                </div>
              </div>
              <div className="v2-model-scroll">
                <h2 className="v2-model-heading">{t('รูปแบบภาชนะ', 'Package styles')}</h2>
                {visibleOptions.length > 0 ? (
                  <div className="v2-model-options">
                    {visibleOptions.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        className="v2-model-option"
                        aria-pressed={option.selected}
                        disabled={disabled}
                        onClick={option.onSelect}
                      >
                        <span className="v2-model-option-picture" aria-hidden="true">
                          {option.image ? <img className="v2-model-option-image" src={option.image} alt="" /> : option.icon}
                        </span>
                        <span className="v2-model-option-copy">
                          <strong>{option.title}</strong>
                          {option.detail && <small>{option.detail}</small>}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : <p className="v2-model-empty">{t('ไม่พบรูปแบบภาชนะ', 'No matching package styles')}</p>}
              </div>
            </>
          ) : (
            <div className="v2-model-scroll v2-model-settings">{key === 'material' ? material : size}</div>
          ))}
        </div>
      ))}

      <button type="button" className="v2-model-next" onClick={onNext} disabled={disabled}>
        {t('ต่อไป', 'Next')}
      </button>
    </div>
  )
}

interface ModelTileProps {
  title: string
  image?: string
  selected: boolean
  onClick(): void
  disabled?: boolean
  // ภาพจาก Figma ที่วาดกลับหัว (ทรงไหล่: คอขวดอยู่ล่าง) — พลิกแนวตั้งตอนแสดง ไม่แก้ไฟล์ asset
  flipImage?: boolean
}

export function ModelTile({ title, image, selected, onClick, disabled, flipImage }: ModelTileProps) {
  return (
    <button type="button" className="v2-model-tile" aria-pressed={selected} onClick={onClick} disabled={disabled}>
      {image && <img src={image} alt="" className={flipImage ? 'v2-model-tile-flip' : undefined} />}
      <span>{title}</span>
    </button>
  )
}
