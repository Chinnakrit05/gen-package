import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { TABLE_COL_MAX, TABLE_COL_MIN, TABLE_ROW_MAX, TABLE_ROW_MIN, type TableFillTarget, type TableGrid } from '../../core/tableOps'
import { useT } from '../../i18n'
import { ColorDotPicker } from './EditorColorPanel'
import './nutrition-editor.css'

// ตัวแก้ตารางแบบปกติ V2 ในแถบ ••• (ผู้ใช้ขอ 9 ธ.ค. 2026 — แบบเดียวกับตารางโภชนาการ): ช่องกรอกเรียงเป็นตารางเหมือนของจริง
// พิมพ์ข้อความทุกช่องได้ที่เดียว · + แถว / + คอลัมน์ · ✕ หัวคอลัมน์ = ลบคอลัมน์ · ✕ ท้ายแถว = ลบแถว · Enter = ช่องเดียวกันแถวถัดไป
export function TableEditor({ grid, disabled, onText, onAddRow, onAddCol, onRemoveRow, onRemoveCol, onColWidth, onRowHeight, onFill }: {
  grid: TableGrid
  disabled?: boolean
  onText(r: number, c: number, text: string): void
  onAddRow(): void
  onAddCol(): void
  onRemoveRow(r: number): void
  onRemoveCol(c: number): void
  onColWidth(c: number, width: number): void
  onRowHeight(r: number, height: number): void
  onFill(target: TableFillTarget, color: string): void
}) {
  const t = useT()
  const root = useRef<HTMLDivElement>(null)
  // ช่องที่พิมพ์ล่าสุด = ช่องที่จุด "สีช่องนี้" เปลี่ยน (โฟกัสย้ายไปป๊อปอัปสีแล้วยังจำไว้)
  const [last, setLast] = useState<{ r: number; c: number } | null>(null)
  const active = last && last.r < grid.rows && last.c < grid.cols ? last : null
  const fillOf = (r: number, c: number) => {
    const fill = grid.rect(r, c)?.fill
    return fill && fill !== 'none' ? fill : '#ffffff'
  }
  const focusCell = (r: number, c: number) => {
    const input = root.current?.querySelector<HTMLInputElement>(`input[data-tb="${r}-${c}"]`)
    if (!input) return false
    input.focus()
    input.select()
    return true
  }
  const later = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn))
  const onKey = (r: number, c: number) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    if (focusCell(r + 1, c)) return
    onAddRow()
    later(() => focusCell(r + 1, c))
  }
  const cols = [...Array(grid.cols).keys()]
  const rows = [...Array(grid.rows).keys()]
  const colStyle = { gridTemplateColumns: `repeat(${grid.cols}, minmax(84px, 1fr)) 82px 24px` } as CSSProperties

  return (
    <div className="nf-editor tb-editor" ref={root}>
      <section className="nf-card">
        <h4>
          {t(`ตาราง ${grid.cols} คอลัมน์ × ${grid.rows} แถว`, `Table · ${grid.cols} columns × ${grid.rows} rows`)}
          <small>{t('Enter = แถวถัดไป', 'Enter = next row')}</small>
        </h4>
        <div className="tb-actions">
          <button type="button" className="nf-add" disabled={disabled} onClick={() => { onAddRow(); later(() => focusCell(grid.rows, 0)) }}><Plus size={16} />{t('เพิ่มแถว', 'Add row')}</button>
          <button type="button" className="nf-add" disabled={disabled} onClick={() => { onAddCol(); later(() => focusCell(0, grid.cols)) }}><Plus size={16} />{t('เพิ่มคอลัมน์', 'Add column')}</button>
        </div>
        <div className="tb-colors" role="group" aria-label={t('สีพื้นช่อง', 'Cell colours')}>
          <span className="tb-color"><ColorDotPicker label={t('สีแถวหัวตาราง', 'Header row colour')} disabled={disabled} value={fillOf(0, 0)} onChange={(hex) => onFill('head', hex)} />{t('แถวหัว', 'Header')}</span>
          {grid.rows > 1 && <span className="tb-color"><ColorDotPicker label={t('สีช่องเนื้อหาทั้งหมด', 'All body cells colour')} disabled={disabled} value={fillOf(1, 0)} onChange={(hex) => onFill('body', hex)} />{t('ช่องเนื้อหา', 'Body cells')}</span>}
          {active
            ? <span className="tb-color"><ColorDotPicker label={t(`สีช่อง แถว ${active.r + 1} คอลัมน์ ${active.c + 1}`, `Colour of row ${active.r + 1}, column ${active.c + 1}`)} disabled={disabled} value={fillOf(active.r, active.c)} onChange={(hex) => onFill(active, hex)} />{t(`ช่องนี้ (แถว ${active.r + 1} คอลัมน์ ${active.c + 1})`, `This cell (row ${active.r + 1}, col ${active.c + 1})`)}</span>
            : <small>{t('คลิกช่องในตารางเพื่อเปลี่ยนสีเฉพาะช่อง', 'Click a cell to colour just that one')}</small>}
        </div>
        <div className="tb-scroll">
          <div className="tb-grid" role="table" aria-label={t('ข้อความในตาราง', 'Table text')} style={colStyle}>
            {cols.map((c) => (
              <div key={`h${c}`} className="tb-colhead" role="columnheader">
                <div className="tb-colname">
                  <span>{t(`คอลัมน์ ${c + 1}`, `Column ${c + 1}`)}</span>
                  <button type="button" className="nf-icon nf-del" title={t('ลบคอลัมน์', 'Delete column')} aria-label={t(`ลบคอลัมน์ ${c + 1}`, `Delete column ${c + 1}`)}
                    disabled={disabled || grid.cols <= 1} onClick={() => onRemoveCol(c)}><X size={14} /></button>
                </div>
                <SizeInput value={grid.rect(0, c)?.w ?? 0} min={TABLE_COL_MIN} max={TABLE_COL_MAX} disabled={disabled} label={t(`ความกว้างคอลัมน์ ${c + 1} (มม.)`, `Column ${c + 1} width (mm)`)}
                  unit={t('มม.', 'mm')} onCommit={(w) => onColWidth(c, w)} />
              </div>
            ))}
            <div className="tb-colhead tb-rowhead" role="columnheader"><div className="tb-colname"><span>{t('สูงแถว', 'Row height')}</span></div></div>
            <span />
            {rows.map((r) => [
              ...cols.map((c) => {
                const tx = grid.text(r, c)
                return (
                  <input key={`${r}-${c}`} data-tb={`${r}-${c}`} className={`nf-in${r === 0 ? ' tb-head' : ''}${active?.r === r && active.c === c ? ' tb-active' : ''}`} value={tx?.text ?? ''} onFocus={() => setLast({ r, c })}
                    aria-label={t(`แถว ${r + 1} คอลัมน์ ${c + 1}`, `Row ${r + 1}, column ${c + 1}`)} disabled={disabled || !tx}
                    onChange={(event) => onText(r, c, event.target.value)} onKeyDown={onKey(r, c)} />
                )
              }),
              <SizeInput key={`h${r}`} value={grid.rect(r, 0)?.h ?? 0} min={TABLE_ROW_MIN} max={TABLE_ROW_MAX} disabled={disabled}
                label={t(`ความสูงแถว ${r + 1} (มม.)`, `Row ${r + 1} height (mm)`)} unit={t('มม.', 'mm')} onCommit={(h) => onRowHeight(r, h)} />,
              <button key={`d${r}`} type="button" className="nf-icon nf-del" title={t('ลบแถว', 'Delete row')} aria-label={t(`ลบแถว ${r + 1}`, `Delete row ${r + 1}`)}
                disabled={disabled || grid.rows <= 1} onClick={() => onRemoveRow(r)}><X size={16} /></button>,
            ])}
          </div>
        </div>
      </section>
    </div>
  )
}

// ช่องขนาด (มม.) ของคอลัมน์/แถว: พิมพ์แล้วยืนยันเมื่อ Enter/ออกจากช่อง · Esc คืนค่าเดิม · ลูกศร ±0.5 (Shift ±5) ทันที
function SizeInput({ value, min, max, disabled, label, unit, onCommit }: { value: number; min: number; max: number; disabled?: boolean; label: string; unit: string; onCommit(w: number): void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? String(Math.round(value * 10) / 10)
  const commit = () => {
    if (draft === null) return
    const n = Number(draft.replace(',', '.'))
    setDraft(null)
    if (Number.isFinite(n) && n > 0) onCommit(Math.min(max, Math.max(min, n)))
  }
  return (
    <label className="nf-box tb-width" title={label}>
      <input className="nf-in" inputMode="decimal" value={shown} aria-label={label} disabled={disabled}
        onChange={(event) => setDraft(event.target.value)} onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); commit() }
          else if (event.key === 'Escape') { event.preventDefault(); setDraft(null) }
          else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            const step = (event.shiftKey ? 5 : 0.5) * (event.key === 'ArrowUp' ? 1 : -1)
            setDraft(null)
            onCommit(Math.min(max, Math.max(min, Math.round((value + step) * 10) / 10)))
          }
        }} />
      <em>{unit}</em>
    </label>
  )
}
