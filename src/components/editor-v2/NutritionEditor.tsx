import { useRef, type KeyboardEvent } from 'react'
import { Bold, ChevronDown, ChevronUp, CornerDownRight, Plus, X } from 'lucide-react'
import type { NutriRow, NutritionEl } from '../../core/artwork'
import { useT } from '../../i18n'
import './nutrition-editor.css'

// ตัวกรอกข้อมูลตารางโภชนาการ V2 (ผู้ใช้ขอให้เป็นระเบียบ กรอกง่าย 9 ธ.ค. 2026):
// ข้อมูลต่อหน่วยบริโภค (2×2) · ตารางสารอาหาร (หัวคอลัมน์ + แถวละบรรทัด) · ตารางวิตามิน/แร่ธาตุ · หมายเหตุ;
// Enter = ไปช่องเดียวกันของแถวถัดไป, แถวสุดท้าย = เพิ่มแถวใหม่แล้วโฟกัสชื่อ (เลือกข้อความไว้ พิมพ์ทับได้เลย)
type Key = 'rows' | 'vitamins'
type Col = 'label' | 'value' | 'rdi'

export function NutritionEditor({ el, disabled, onPatch, onRow, onMove, onRemove, onAdd }: {
  el: NutritionEl
  disabled?: boolean
  onPatch(patch: Partial<NutritionEl>): void
  onRow(key: Key, i: number, patch: Partial<NutriRow>): void
  onMove(key: Key, i: number, dir: -1 | 1): void
  onRemove(key: Key, i: number): void
  onAdd(key: Key): void
}) {
  const t = useT()
  const root = useRef<HTMLDivElement>(null)
  const focusCell = (key: Key, i: number, col: Col) => {
    const input = root.current?.querySelector<HTMLInputElement>(`input[data-nf="${key}-${i}-${col}"]`)
    if (!input) return false
    input.focus()
    input.select()
    return true
  }
  const onEnter = (key: Key, i: number, col: Col) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    if (focusCell(key, i + 1, col)) return
    onAdd(key)
    // แถวใหม่เกิดหลัง re-render — รอเฟรมถัดไปแล้วโฟกัสชื่อ
    requestAnimationFrame(() => requestAnimationFrame(() => focusCell(key, i + 1, 'label')))
  }
  const cell = (key: Key, i: number, col: Col, value: string, placeholder: string, label: string, set: (v: string) => void) => (
    <input data-nf={`${key}-${i}-${col}`} className={`nf-in nf-${col}`} value={value} placeholder={placeholder} aria-label={label}
      disabled={disabled} onChange={(event) => set(event.target.value)} onKeyDown={onEnter(key, i, col)} />
  )
  const rdi = (key: Key, i: number, value: string | undefined, name: string) => (
    <label className="nf-pct">
      {cell(key, i, 'rdi', value ?? '', '–', `${name} %RDI`, (v) => onRow(key, i, { rdi: v || undefined }))}
      <span aria-hidden="true">%</span>
    </label>
  )
  const actions = (key: Key, i: number, count: number, name: string) => <>
    <button type="button" className="nf-icon" title={t('เลื่อนขึ้น', 'Move up')} aria-label={`${t('เลื่อนขึ้น', 'Move up')} ${name}`} disabled={disabled || i === 0} onClick={() => onMove(key, i, -1)}><ChevronUp size={16} /></button>
    <button type="button" className="nf-icon" title={t('เลื่อนลง', 'Move down')} aria-label={`${t('เลื่อนลง', 'Move down')} ${name}`} disabled={disabled || i === count - 1} onClick={() => onMove(key, i, 1)}><ChevronDown size={16} /></button>
    <button type="button" className="nf-icon nf-del" title={t('ลบแถว', 'Delete row')} aria-label={`${t('ลบแถว', 'Delete row')} ${name}`} disabled={disabled} onClick={() => onRemove(key, i)}><X size={16} /></button>
  </>
  const field = (label: string, value: string, set: (v: string) => void, unit?: string, placeholder?: string) => (
    <label className="nf-field">
      <span>{label}</span>
      <span className="nf-box">
        <input className="nf-in" value={value} placeholder={placeholder} disabled={disabled} onChange={(event) => set(event.target.value)} />
        {unit && <em>{unit}</em>}
      </span>
    </label>
  )

  return (
    <div className="nf-editor" ref={root}>
      <div className="nf-layout">
      <section className="nf-card nf-serving">
        <h4>{t('ข้อมูลต่อหนึ่งหน่วยบริโภค', 'Per serving')}</h4>
        <div className="nf-grid2">
          {field(t('หนึ่งหน่วยบริโภค', 'Serving size'), el.serving, (v) => onPatch({ serving: v }), undefined, t('1 ซอง (30 ก.)', '1 pack (30 g)'))}
          {field(t('จำนวนหน่วยบริโภคต่อภาชนะ', 'Servings per container'), el.servings, (v) => onPatch({ servings: v }), undefined, '1')}
          {field(t('พลังงานทั้งหมด', 'Energy'), el.energy, (v) => onPatch({ energy: v }), 'kcal', '0')}
          {field(t('พลังงานจากไขมัน', 'Energy from fat'), el.energyFat ?? '', (v) => onPatch({ energyFat: v || undefined }), 'kcal', '–')}
        </div>
        <label className="nf-field nf-note">
          <span>{t('หมายเหตุท้ายตาราง', 'Table footnote')}</span>
          <textarea className="nf-in" rows={3} key={`fn-${el.id}`} defaultValue={el.footnote} disabled={disabled}
            onBlur={(event) => { if (event.target.value !== el.footnote) onPatch({ footnote: event.target.value }) }} />
        </label>
      </section>

      <section className="nf-card nf-nutrients">
        <h4>{t('สารอาหาร', 'Nutrients')}<small>{t('Enter = แถวถัดไป', 'Enter = next row')}</small></h4>
        <div className="nf-table" role="table" aria-label={t('สารอาหาร', 'Nutrients')}>
          <div className="nf-row nf-head" role="row">
            <span role="columnheader" title={t('สารอาหารย่อย (ย่อหน้า)', 'Sub-nutrient (indent)')}>{t('ย่อย', 'Sub')}</span>
            <span role="columnheader">{t('ชื่อสารอาหาร', 'Nutrient')}</span>
            <span role="columnheader">{t('ปริมาณ', 'Amount')}</span>
            <span role="columnheader">%RDI</span>
            <span role="columnheader" title={t('ตัวหนา', 'Bold')}>{t('หนา', 'Bold')}</span>
            <span role="columnheader" className="nf-span3" />
          </div>
          {el.rows.map((r, i) => {
            const name = r.label || t(`แถว ${i + 1}`, `Row ${i + 1}`)
            return (
              <div className={`nf-row${r.indent ? ' is-sub' : ''}`} role="row" key={`r${i}`}>
                <button type="button" className={`nf-icon nf-toggle${r.indent ? ' on' : ''}`} aria-pressed={!!r.indent}
                  title={t('สารอาหารย่อย (ย่อหน้า)', 'Sub-nutrient (indent)')} aria-label={`${t('สารอาหารย่อย', 'Sub-nutrient')} ${name}`}
                  disabled={disabled} onClick={() => onRow('rows', i, { indent: !r.indent || undefined })}><CornerDownRight size={15} /></button>
                {cell('rows', i, 'label', r.label, t('ชื่อสารอาหาร', 'Nutrient name'), t('ชื่อสารอาหาร', 'Nutrient name'), (v) => onRow('rows', i, { label: v }))}
                {cell('rows', i, 'value', r.value, t('0 ก.', '0 g'), `${name} ${t('ปริมาณ', 'amount')}`, (v) => onRow('rows', i, { value: v }))}
                {rdi('rows', i, r.rdi, name)}
                <button type="button" className={`nf-icon nf-toggle${r.bold ? ' on' : ''}`} aria-pressed={!!r.bold} title={t('ตัวหนา', 'Bold')}
                  aria-label={`${t('ตัวหนา', 'Bold')} ${name}`} disabled={disabled} onClick={() => onRow('rows', i, { bold: !r.bold || undefined })}><Bold size={15} /></button>
                {actions('rows', i, el.rows.length, name)}
              </div>
            )
          })}
        </div>
        <button type="button" className="nf-add" disabled={disabled} onClick={() => { onAdd('rows'); requestAnimationFrame(() => requestAnimationFrame(() => focusCell('rows', el.rows.length, 'label'))) }}>
          <Plus size={16} />{t('เพิ่มสารอาหาร', 'Add nutrient')}
        </button>
      </section>

      <section className="nf-card nf-vitamins">
        <h4>{t('วิตามินและแร่ธาตุ', 'Vitamins & minerals')}</h4>
        <div className="nf-table" role="table" aria-label={t('วิตามินและแร่ธาตุ', 'Vitamins & minerals')}>
          <div className="nf-row nf-head" role="row">
            <span role="columnheader">{t('ชื่อ', 'Name')}</span>
            <span role="columnheader">%RDI</span>
            <span role="columnheader" className="nf-span3" />
          </div>
          {el.vitamins.map((v, i) => {
            const name = v.label || t(`แถว ${i + 1}`, `Row ${i + 1}`)
            return (
              <div className="nf-row" role="row" key={`v${i}`}>
                {cell('vitamins', i, 'label', v.label, t('ชื่อวิตามิน/แร่ธาตุ', 'Vitamin / mineral'), t('ชื่อวิตามิน/แร่ธาตุ', 'Vitamin / mineral name'), (x) => onRow('vitamins', i, { label: x }))}
                {rdi('vitamins', i, v.rdi, name)}
                {actions('vitamins', i, el.vitamins.length, name)}
              </div>
            )
          })}
        </div>
        <button type="button" className="nf-add" disabled={disabled} onClick={() => { onAdd('vitamins'); requestAnimationFrame(() => requestAnimationFrame(() => focusCell('vitamins', el.vitamins.length, 'label'))) }}>
          <Plus size={16} />{t('เพิ่มวิตามิน/แร่ธาตุ', 'Add vitamin / mineral')}
        </button>
      </section>
      </div>
    </div>
  )
}
