// สไตล์/ฟอนต์ของ Editor โหลดพร้อม chunk นี้ — หน้าเบาใช้ shell.css ใน entry
import './app.css'
import './editorFonts'
import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FileImage, Image as ImageIcon, ImagePlus, Link2, LogOut, Minus, Plus, Share, X } from 'lucide-react'
import { EditorVersionSwitch, EDITOR_VERSION_KEY, loadEditorVersion, type EditorVersion } from './components/editor-v2/EditorVersionSwitch'
import { EditorRail, ElementLibrary, type EditorTool } from './components/editor-v2/EditorSidebar'
import { EditorToolbar } from './components/editor-v2/EditorToolbar'
import { useSmoothSlider } from './components/editor-v2/useSmoothSlider'
import { EditorLayersPanel } from './components/editor-v2/EditorLayersPanel'
import { ShapeBooleanIcon } from './components/editor-v2/ShapeBooleanIcon'
import { ShapeEdgeIcon } from './components/editor-v2/ShapeEdgeIcon'
import { ShapeFxIcon } from './components/editor-v2/ShapeFxIcon'
import { ShapeOutlineIcon } from './components/editor-v2/ShapeOutlineIcon'
import { ShapePatternIcon } from './components/editor-v2/ShapePatternIcon'
import { rangeFill } from './components/editor-v2/rangeFill'
import { NutritionEditor } from './components/editor-v2/NutritionEditor'
import { ExportModal, type ExportFormatOption } from './components/editor-v2/ExportModal'
import { TableEditor } from './components/editor-v2/TableEditor'
import { colorsTone } from './core/previewTone'
import { addTableCol, addTableRow, removeTableCol, removeTableRow, refitTable, selectedTable, setTableColWidth, setTableFill, setTableRowHeight, setTableText, type TableGrid } from './core/tableOps'
import { OUTLINE_WIDTH_RANGE, OUTLINE_WIDTH_STEP, PATTERN_ANGLE_RANGE, PATTERN_DEFAULT_SIZE, PATTERN_SIZE_RANGE, SHAPE_PATTERN_KINDS, patternDefaultAngle, patternDefaultColor, type ShapePattern, type ShapePatternKind, SHAPE_FX_KINDS, SHAPE_FX_RANGE, resolveShapeFx, shapeFxAutoColor, type ShapeFx, type ShapeFxKind, type ShapeOutline } from './core/shapeFx'
import { applyShapeBoolean, canShapeBoolean, SHAPE_BOOLEAN_OPS, type ShapeBooleanOp } from './core/shapeBoolean'
import { DEFAULT_EDGE, EDGE_DEPTH_RANGE, EDGE_N_RANGE, SHAPE_EDGE_KINDS, type ShapeEdge, type ShapeEdgeKind } from './core/shapeEdge'
import { ColorDotPicker, EditorColorPanel } from './components/editor-v2/EditorColorPanel'
import { StrokeStyleRow, type StrokeStyleId } from './components/editor-v2/StrokeStyleRow'
import { DEFAULT_EXPORT_DPI, EXPORT_DPI_KEY, EXPORT_DPI_MAX, EXPORT_DPI_MIN, clampExportDpi, effectiveExportDpi, exportPixels, parseExportDpi } from './core/exportDpi'
import { ModelPanel, ModelTile, type ModelOption, type ModelTab } from './components/editor-v2/ModelPanel'
import { modelMaterialAssets, modelPreviewAssets, modelSizeAssets, modelTypeAssets, modelViewerAssets } from './components/editor-v2/modelAssets'
import * as studioAssets from './components/editor-v2/assets'
import { makeLibraryShape, makeTableGroup } from './core/editorElements'
import './components/editor-v2/editor-v2.css'
import './components/editor-v2/model-workspace.css'

// true เมื่อ DimField อยู่ในแถบปรับแต่งด้านบน (Canva-style) → เปลี่ยนสไลเดอร์เป็นปุ่ม+dropdown อัตโนมัติ
const TopBarCtx = createContext(false)
import { LangCtx, loadLang, LANG_KEY, useT, type Lang } from './i18n'
import { pouchBaseColor, CARD_STOCK_IDS, DEFAULT_CARD_MAT, MATERIALS, getMaterial, isCardMat, isTubeMat, packKind } from './core/materials'
import { TEMPLATES, getTemplate, templateMaxD, templateSizeRange } from './core/templates'
import { BANNER_DPI, BANNER_PRESETS, POSTER_PRESETS, bannerMm, bannerPx, isPrintMedia, matchPreset } from './core/templates/printMedia'
import { TAPERED_LID_BOX_ID, taperedLidWidth } from './core/templates/taperedLidBox'
import type { BoxParams, Dieline, Vec2 } from './core/types'
import { panelBoxes } from './core/aiArtwork'
import { labelSqueezed, MIN_READ_TEXT_MM, smallTexts, textClashes } from './core/sizeWarnings'
import { followPanels, followRegions, type FollowMemory, type FollowRegion } from './core/panelFollow'
import {
  applyLegacyArtworkMatches,
  hexLabelAnchorPanels,
  isLegacyAiArtwork,
  pouchAnchorPanels,
  previewLegacyArtworkMatches,
  refreshArtworkPanelAnchors,
  type LegacyArtworkMatch,
} from './core/artworkResize'
import type { AiBoxSpec, ArtworkRequestInput, ArtworkResponse, CurrentSpec } from './core/ai'
import { dielineDXFString } from './core/dxf'
import { localizeDieline } from './core/dimLabelI18n'
import { dimTextSize } from './core/templates/shared'
import { fileDimGap, fileDimTick, layoutFileDims } from './core/dimLayout'
import { itemsChanged } from './core/undoSteps'
import { dielinePDFBytes, type PdfSpotPlate } from './core/pdf'
import { renderDimTextMasks } from './core/pdfDimText'
import { specSheetPDFBytes } from './core/specSheet'
import { designPalette } from './core/designColors'
import { rotatedSelectionBounds, layerRows, isWholeGroup, transformSelection, type SelectionTransform,
  loadImageFile,
  makeImageEl,
  makeTextEl,
  makeShapeEl,
  decoLabel,
  layerLabels,
  alignToFace,
  fontCss,
  FONTS,
  loadTextFont,
  alignInSelection,
  distribute,
  stepRepeat,
  expandGroups,
  newGroupId,
  type AlignMode,
  recenter,
  paintsStroke,
  reflowText,
  frameRect,
  offSheet,
  isInked,
  MIN_ITEM_MM,
  TEXT_SIZE_RANGE,
  withTextW,
  measureText,
  textInnerSVG,
  makePathEl,
  type RawAnchor,
  type PathAnchor,
  elW,
  elH,
  svgArtworkLayer,
  fillSVGLayer,
  fillImageSVGLayer,
  renderArtworkCanvas,
  renderArtworkAlpha,
  scaleDecos,
  makeNutritionEl,
  FRAMES,
  framePath,
  type Deco,
  type ImageEl,
  resolveImageFx,
  hasImageMask,
  loadImageStyles,
  bakeImageTones,
  type TextEl,
  type FillImage,
  type GradientDef,
  type ShapeKind,
  type NutriRow,
  gradKind,
  gradWithKind,
  isCutout,
  gradStops,
} from './core/artwork'
import { DECO_CLIP_MIME, decodeDecoClip, decoClipText, encodeDecoClip, pasteCopies } from './core/decoClipboard'
import { applyCutouts, CUTOUT_MARGIN, CUTOUT_MIN, type CutoutStatus } from './core/cutouts'
import { CutoutIcon } from './components/editor-v2/CutoutIcon'
import { ImageBorderIcon, ImageToneIcon, type ImageBorderStyleId } from './components/editor-v2/ImageStyleIcons'
import { DUO_DEFAULT, IMAGE_ADJUST_KEYS, IMAGE_ADJUST_RANGE, IMAGE_BORDER_RANGE, IMAGE_BORDER_STEP, IMAGE_TONE_CHOICES, duoPairs, type ImageAdjustKey, type ImageBorder, type ImageTone, type ImageToneKind } from './core/imageStyle'
import { isOpaqueImage } from './core/imageStyleRender'
import { TEXT_FX_KINDS, TEXT_FX_RANGE, LETTER_SPACING_RANGE, MIN_PRINT_LINE_MM, lightenHex, resolveTextFx, textFxAutoColor, textFxReach, type TextFx, type TextFxKind } from './core/textFx'
import { BLEED_MAX, BLEED_MIN, BLEED_MM, clampBleed, computeGuides, guidesSVGLayer, type Guides } from './core/guides'
// สีแนะนำในแผงเติมสีพื้นหลัง V2 (ตามดีไซน์ผู้ใช้ 2 ธ.ค. 2026)
// สีแนะนำในแผงสี V2: ชุดเฉดตามที่ผู้ใช้แนบ 8 ธ.ค. 2026 แทนห้าสีเดิม (แถวละ 5 เข้ม→อ่อน:
// เทา · แดง · ส้ม · เหลือง · เขียว · น้ำเงิน · ม่วง · ชมพู) — แผงแสดงตารางห้าคอลัมน์ แต่ละตระกูลสีจึงอยู่แถวเดียวกัน
const BG_SUGGESTED_COLORS = [
  '#111827', '#4b5563', '#9ca3af', '#d1d5db', '#f3f4f6',
  '#7f1d1d', '#dc2626', '#ef4444', '#fca5a5', '#fee2e2',
  '#7c2d12', '#ea580c', '#f97316', '#fdba74', '#ffedd5',
  '#713f12', '#ca8a04', '#eab308', '#fde047', '#fef9c3',
  '#14532d', '#16a34a', '#22c55e', '#86efac', '#dcfce7',
  '#1e3a8a', '#2563eb', '#3b82f6', '#93c5fd', '#dbeafe',
  '#581c87', '#9333ea', '#a855f7', '#d8b4fe', '#f3e8ff',
  '#831843', '#db2777', '#ec4899', '#f9a8d4', '#fce7f3',
]
import {
  DEFAULT_STICKER_CUT,
  NO_BORDER_INSET,
  STICKER_OFFSET_MAX,
  STICKER_OFFSET_MIN,
  SHEET_GAP_MAX,
  STICKER_RULES,
  sameStickerCut,
  storedStickerCut,
  type AlphaMask,
  type StickerCut,
} from './core/stickerContour'
import { preflightSticker, type PreflightIssue } from './core/stickerPreflight'
import { WHITE_SPOT, traceWhiteInk, whiteInkPath } from './core/whiteInk'
import { FINISHES, finishDef, finishGroups, finishSmallText, printsCmyk, FINISH_MIN_TEXT_MM, type FinishDef, type FinishKind, type FinishPlate } from './core/finish'
import { generateSticker, generateStickerContour, STICKER_BASIC_SHAPES, stickerOutline } from './core/templates/sticker'
import {
  SHEET_GAP,
  SHEET_MARGIN,
  STICKER_SHEETS,
  PER_SHEET_MAX,
  STICKER_MIN_SIZE,
  artClipBox,
  cutBox,
  centerOnSheet,
  layoutStickerSheet,
  planStickerCount,
  placePoint,
  placementSVG,
  sheetDieline,
  sheetsNeeded as stickerSheetsNeeded,
  CUSTOM_SHEET_MAX,
  CUSTOM_SHEET_MIN,
  DEFAULT_CUSTOM_SHEET,
  SHEET_MARGIN_MAX,
  resolveStickerSheet,
  type SheetLayout,
} from './core/stickerSheet'
import { isFreshWork, standardSizeFor, VESSEL_STANDARD, type StdSize } from './core/standardSize'
import { hasDesignWork } from './core/designWork'
import { freshProjectFor, type NewWorkTarget } from './core/newWork'
import { SwitchGuardModal } from './components/SwitchGuardModal'
import { StickerResizeModal } from './components/StickerResizeModal'
import { BgRemoveModal } from './components/BgRemoveModal'
import { FileDropZone } from './components/FileDropZone'
import { isLetterKey } from './core/hotkey'
import { newPathColor, newPathWidth, newTextColor } from './core/newText'
import { avoidHoles, offsetStacked, placeInView } from './core/placeInView'
import { DROP_MAX_FILES, isSvgFile, pickImageFiles, placeDropped } from './core/fileDrop'
import { LegacyArtworkMatchDialog } from './components/LegacyArtworkMatchDialog'
import { BODY_MIN, canRectBottle, defaultRectDepth, RECT_DEPTH_MAX, rectDepthMin, generateVessel, hasNeck, LABEL_STYLES, NECK_MIN, resolveNeckH, resolveShoulderH, SHOULDER_MIN, SHOULDER_STYLES, shoulderMax, LABEL_MIN, LABEL_OVERLAP, CAP_STYLES, defaultCapColor, keepLabelBox, neckDiameter, neckMaxD, TUBE_CAP_COLOR, TUBE_CAP_STYLES, type CapStyle, type LabelBox, type LabelStyle, type ShoulderStyle, type Vessel, type VesselShape } from './core/vessel'
import {
  generatePouch,
  POUCH_STYLES,
  TEAR_GAP,
  ZIP_AT_MAX,
  type PouchStyle,
  type PouchAddons,
  type SpoutCorner,
  type TearStyle,
  notchInTopSeal,
  resolveTear, type Pouch } from './core/pouch'
import { pouchZipArtIssues, pouchZipIssues } from './core/pouchPreflight'
import { boxVolumeMl, pouchVolumeMl, vesselVolumeMl, tubeVolumeMl, formatCapacity } from './core/capacity'
import {
  applyVents,
  DEFAULT_VENTS,
  VENT_DIA_MIN,
  VENT_DIA_MAX,
  VENT_ROWS_MAX,
  VENT_COLS_MAX,
  type VentConfig,
  type VentWalls,
} from './core/vents'
import {
  clamp,
  freshProject,
  parseProject,
  parseSpec,
  parseHistory,
  parseQty,
  clampIdx,
  DEFAULT_QTY,
  QTY_MIN,
  QTY_MAX,
  MAX_HISTORY,
  type DesignVersion,
  type Project,
} from './core/project'
import { serializeProject, parseProjectFile, projectFileName, safeFileBase } from './core/projectFile'
import {
  THUMBNAIL_BATCH_MAX,
  type ProjectSummary,
  type ProjectThumbnailImage,
  type ProjectThumbnailReceipt,
  type PutProjectThumbnailInput,
} from '../shared/contracts/projects'
import type { AiHistoryPage } from '../shared/contracts/aiHistory'
import { isProOnlyExport, type Entitlements, type ExportAuthorization, type ExportFormat, type Order, type OrderKind } from '../shared/contracts/billing'
import type { ProjectSaveState } from './services/projects/durableSaveQueue'
import { ApiClientError } from './services/api/client'
import { PaywallModal } from './components/PaywallModal'
import { PricingPage } from './components/PricingPage'
import { WATERMARK_ALPHA, WATERMARK_TEXT, previewWatermarked, watermarkTiles } from './core/watermark'
import { deleteProjectConfirmText, designLicenseKnowledge, saveAsCopyConfirmText } from './core/designLicense'
import { isStorageQuotaError, storageQuotaDetails, storageQuotaHint } from './core/storageQuota'
import { rasterizeTrustedPreset } from './services/projects/trustedPresetRasterizer'
import { rasterizeArtworkImages } from './services/projects/artworkRasterizer'
import { PRESETS, PRESET_CATS, presetById, presetDataUrl, type Preset } from './core/presets'
import {
  SHEET_PRESETS,
  DEFAULT_OPT,
  computeImposition,
  sheetsNeeded,
  type Layout,
  type Sheet,
} from './core/imposition'
// โหลด viewer 3D แบบ lazy — three + R3F เป็นก้อนใหญ่สุดของ bundle และไม่จำเป็น
// ต่อการเรนเดอร์ครั้งแรก (แถบซ้าย + blueprint เป็น SVG ล้วน) แยกออกไปให้หน้าแรกเบาลง
const Viewer3D = lazy(() => import('./components/Viewer3D').then((m) => ({ default: m.Viewer3D })))
const VesselViewer3D = lazy(() =>
  import('./components/VesselViewer3D').then((m) => ({ default: m.VesselViewer3D })),
)
const PouchViewer3D = lazy(() =>
  import('./components/PouchViewer3D').then((m) => ({ default: m.PouchViewer3D })),
)
import { DielineSVG, type SheetView } from './components/DielineSVG'
import type { Dim3D } from './components/DimBadge3D'
import type { LightMode } from './components/SceneLighting'
import { useSoftProof } from './components/useSoftProof'
import { useImageDpi } from './components/useImageDpi'
import { useStickerContour } from './components/useStickerContour'
import { GOOD_DPI, LOW_DPI, imageDrawMm, isVectorSrc, pixelsNeeded } from './core/imageDpi'
import { CMYK_PROOF_PROFILE } from './core/cmykProofLut'
import { AiTrigger, CopilotDrawer, type AiArtworkResult, type CopilotJob } from './components/CopilotDrawer'
import { CopilotStage, type ArtworkSnapshot } from './components/CopilotStage'
import { ColorField } from './components/ColorField'
import { ProjectGallery, projectKind, projectTypeLabel } from './components/ProjectGallery'
import { ThumbnailCapture, type ThumbnailShot } from './components/ThumbnailCapture'
import { thumbIsFresh, thumbNeedsFetch } from './core/thumbnail'
import { reanchorBox, type ResizeAnchor } from './core/resizeAnchor'
import { LENGTH_UNITS, dimValue, fmtDim, parseLengthUnit, toMm as unitToMm, unitLabel as unitLabelOf, unitStep, type LengthUnit } from './core/units'
import { IndexedDbThumbStore, ThumbnailCache, base64ToBlob, blobToBase64, cloudThumbnailScope } from './services/thumbnails/thumbnailCache'
import {
  IconImage,
  IconText,
  IconRect,
  IconEllipse,
  IconLine,
  IconTriangle,
  IconPolygon,
  IconStar,
  IconAlignLeft,
  IconAlignCenter,
  IconAlignRight,
  IconBox,
  IconBottle,
  IconPouch,
  IconCard,
  IconTube,
  IconSticker,
  IconTrash,
  IconFontSize,
  IconStroke,
  IconNutrition,
  IconPosition,
  IconEffects,
  IconFill,
  IconNoFill,
  IconGradient,
  IconWidth,
  IconHeight,
  IconGradStart,
  IconGradEnd,
  IconRadial,
  IconAngle,
  IconCorner,
  IconDash,
  IconLock,
  IconUnlock,
  IconBgRemove,
  IconPen,
} from './components/icons'

// จานสี (palette) ใช้ร่วมทุกช่องสี — เก็บระดับแอปใน localStorage แยกจากงาน
// ปุ่มปากกา (Pen) โชว์ในแผงเพิ่มองค์ประกอบของ V1 (ผู้ใช้ขอ 18 ธ.ค. 2026; เดิมซ่อนไว้ 8 ธ.ค.) — V2 ยังเข้าด้วยคีย์ลัด P อย่างเดียว
const SHOW_PEN_TOOL = true
const PALETTE_KEY = 'gen-package-palette-v1'
const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s)
function loadPalette(): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(PALETTE_KEY) || '[]')
    if (Array.isArray(a)) return a.filter(isHex).slice(0, 16)
  } catch {
    /* ค่าเริ่มต้นว่าง */
  }
  return []
}

interface DimFieldProps {
  label: string
  value: number
  min: number
  max: number
  disabled?: boolean
  unit?: string
  step?: number
  onChange: (v: number) => void
  onEditBoundary?: () => void
  // pop = แสดงเป็นปุ่มเล็ก คลิกแล้ว dropdown สไลเดอร์ลงมา (แบบ Canva) — ใช้ในแถบบน
  pop?: boolean
  compact?: boolean
  icon?: React.ReactNode // ถ้ามี → ปุ่ม pop โชว์ไอคอนแทนป้ายข้อความ (label ยังอยู่ใน dropdown + tooltip)
  lengthUnit?: LengthUnit // หน่วยที่แสดง/ป้อน (ค่าจริงเก็บเป็น มม. เสมอ)
}


const fmtMm = (v: number) => String(Math.round(v * 10) / 10)
const hexLuminance = (hex: string) => {
  const v = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255
  return hex.length >= 7 ? 0.299 * v(1) + 0.587 * v(3) + 0.114 * v(5) : 0
}

// ช่องจำนวนต่อแผ่น — พิมพ์อิสระ แล้วใช้ค่าเมื่อ Enter/ออกจากช่อง (กันจัดขนาดใหม่ทุกตัวอักษรที่พิมพ์)
function PerSheetField({
  value,
  disabled,
  onCommit,
  label,
  unit,
}: {
  value: number
  disabled?: boolean
  onCommit: (n: number) => boolean // false = ยังไม่ตั้งค่า (รอผู้ใช้ยืนยันการปรับขนาด)
  label: string
  unit: string
}) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = () => {
    const n = Math.round(Number(text))
    if (!Number.isFinite(n) || n < 1) {
      setText(String(value))
      return
    }
    const v = Math.min(PER_SHEET_MAX, n)
    setText(String(v !== value && !onCommit(v) ? value : v))
  }
  return (
    <label className="per-sheet">
      <span>{label}</span>
      <input
        type="number"
        min={1}
        max={PER_SHEET_MAX}
        step={1}
        inputMode="numeric"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault() // หน้าต่างยืนยันรับโฟกัสทันที — ไม่ให้ Enter ตัวเดียวกันกดปุ่มในนั้นต่อ
          commit()
        }}
      />
      <span>{unit}</span>
    </label>
  )
}

// ช่องระยะตัดตกในแผง V2: พิมพ์ได้ (ผู้ใช้ขอ 4 ธ.ค. 2026) — ยืนยันเมื่อ Enter/ออกจากช่อง แล้วปัดเป็นครึ่งมม. ในช่วง BLEED_MIN..BLEED_MAX
// (clampBleed เดียวกับปุ่ม −/+ และตัวอ่านงาน); ค่าแนะนำยังเป็น BLEED_MM; Esc/ค่าที่ไม่ใช่ตัวเลข = คืนค่าเดิม
function BleedInput({ value, onCommit, disabled, label }: { value: number; onCommit(v: number): void; disabled?: boolean; label: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  return (
    <input className="v2-bg-step-input" type="text" inputMode="decimal" aria-label={label} title={`${BLEED_MIN}–${BLEED_MAX}`}
      value={draft ?? String(value)} disabled={disabled}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const n = Number((draft ?? '').replace(',', '.'))
        if (!cancelled.current && draft !== null && draft.trim() && Number.isFinite(n)) onCommit(clampBleed(n))
        cancelled.current = false
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelled.current = true; e.currentTarget.blur() }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          onCommit(clampBleed(value + (e.key === 'ArrowUp' ? 0.5 : -0.5)))
          setDraft(null)
        }
      }} />
  )
}

// ช่องพิมพ์ความละเอียดลาย (dpi) ในแผงส่งออก — ยืนยันเมื่อ Enter/ออกจากช่อง, Esc/ไม่ใช่ตัวเลข = คืนค่าเดิม,
// ลูกศรขึ้น-ลง ±10 (Shift ±100) — หลักเดียวกับ BleedInput
function DpiInput({ value, onCommit, label }: { value: number; onCommit(v: number): void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  return (
    <input className="export-dpi-input" type="text" inputMode="numeric" aria-label={label} title={`${EXPORT_DPI_MIN}–${EXPORT_DPI_MAX}`}
      value={draft ?? String(value)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
      onBlur={() => {
        const n = Number(draft ?? '')
        if (!cancelled.current && draft !== null && draft.trim() && Number.isFinite(n)) onCommit(clampExportDpi(n))
        cancelled.current = false
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelled.current = true; e.currentTarget.blur() }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          const step = e.shiftKey ? 100 : 10
          onCommit(clampExportDpi(value + (e.key === 'ArrowUp' ? step : -step)))
          setDraft(null)
        }
      }} />
  )
}

// พรีวิวแผ่นสติกเกอร์: กรอบแผ่น + ลายแต่ละดวง (ภาพย่อ คลิปกรอบเส้นตัด+เผื่อสี) + เส้นตัดทุกดวง
function StickerSheetPreview({
  layout,
  sheetDieline: sd,
  piece,
  thumb,
  fillColor,
  watermark = null,
}: {
  layout: SheetLayout
  sheetDieline: Dieline
  piece: Dieline
  thumb: string | null
  fillColor: string | null
  // ลายน้ำพรีวิว (Freemium) ทับทั้งแผ่น — พรีวิวเท่านั้น ไม่ไปถึงไฟล์ส่งออก
  watermark?: string | null
}) {
  const c = artClipBox(cutBox(piece))
  const { w, h } = layout.sheet
  return (
    <svg className="sheet-preview" viewBox={`-2 -2 ${w + 4} ${h + 4}`} role="img" aria-label={`${layout.sheet.nameTh} ${layout.count}`}>
      <defs>
        <clipPath id="sheet-pv-clip">
          <rect x={c.x0} y={c.y0} width={c.x1 - c.x0} height={c.y1 - c.y0} />
        </clipPath>
      </defs>
      <rect x={0} y={0} width={w} height={h} fill="#fff" stroke="#9aa5ad" strokeWidth={0.6} />
      {fillColor &&
        sd.panels.map((p) => (
          <polygon key={p.id} points={p.outline.map((q) => `${q.x},${q.y}`).join(' ')} fill={fillColor} />
        ))}
      {thumb &&
        layout.placements.map((pl, i) => (
          <g key={i} transform={placementSVG(pl)}>
            <image href={thumb} x={0} y={0} width={piece.width} height={piece.height} clipPath="url(#sheet-pv-clip)" />
          </g>
        ))}
      {sd.segments.map((sg, i) => (
        <path key={i} d={sg.d} fill="none" stroke="#e30613" strokeWidth={0.45} />
      ))}
      {watermark && (
        <g className="watermark" pointerEvents="none" aria-hidden="true">
          {watermarkTiles(w, h).map((tile, i) => (
            <text
              key={i}
              x={tile.x}
              y={tile.y}
              transform={`rotate(${tile.angle} ${tile.x} ${tile.y})`}
              fontSize={tile.size}
              fontWeight={700}
              fill="#111"
              stroke="#fff"
              strokeWidth={tile.size * 0.04}
              strokeLinejoin="round"
              paintOrder="stroke"
              opacity={WATERMARK_ALPHA}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {watermark}
            </text>
          ))}
        </g>
      )}
    </svg>
  )
}

// ผลตรวจไฟล์สติกเกอร์ — error (ต้องแก้ก่อนส่งผลิต) / warn (ควรแก้) + สรุปกติกาเมื่อผ่านหมด
type IssueItem = Pick<PreflightIssue, 'level' | 'th' | 'en'> & { code: string }

function StickerIssues({ issues, okText, actions }: { issues: IssueItem[]; okText?: [string, string]; actions?: Partial<Record<string, ReactNode>> }) {
  const t = useT()
  if (!issues.length && okText) {
    return (
      <div className="sticker-ok" role="status">
        ✓ {t(okText[0], okText[1])}
      </div>
    )
  }
  if (!issues.length) {
    return (
      <div className="sticker-ok" role="status">
        ✓ {t('ไฟล์ผ่านข้อกำหนดไดคัท', 'Meets die-cut rules')}
        <span>
          {t(
            `เส้นตัดห่างลาย ≥${STICKER_RULES.minBorder} มม. หรือเผื่อสี ≥${STICKER_RULES.minBleed} มม. · ระยะระหว่างเส้นตัด ≥${STICKER_RULES.minGap} มม. · ช่องเจาะ ≥${STICKER_RULES.minHole} มม. · ไม่มีมุมหักศอก`,
            `Cut ≥${STICKER_RULES.minBorder} mm from art or bleed ≥${STICKER_RULES.minBleed} mm · cuts ≥${STICKER_RULES.minGap} mm apart · holes ≥${STICKER_RULES.minHole} mm · no sharp corners`,
          )}
        </span>
      </div>
    )
  }
  const errs = issues.filter((i) => i.level === 'error').length
  return (
    <div className={`sticker-issues${errs ? ' has-err' : ''}`} role="alert">
      <b>
        {errs
          ? t(`⛔ ต้องแก้ก่อนส่งผลิต ${errs} ข้อ`, `⛔ ${errs} issue(s) to fix before production`)
          : t('⚠ ควรตรวจก่อนส่งผลิต', '⚠ Check before production')}
      </b>
      <ul>
        {issues.map((i) => (
          <li key={i.code} className={i.level}>
            {t(i.th, i.en)}
            {actions?.[i.code]}
          </li>
        ))}
      </ul>
    </div>
  )
}

function DimField({ label, value, min, max, disabled, unit: unitProp, step = 0.5, onChange, onEditBoundary, pop: popProp, icon, lengthUnit = 'mm', compact = false }: DimFieldProps) {
  // ค่า state จริงเป็น มม. เสมอ (เรขาคณิตใช้ มม.) — ซม./นิ้วแค่แปลงตอนแสดง/ป้อน
  const tr = useT()
  const unit = unitProp ?? tr('มม.', 'mm')
  const converted = lengthUnit !== 'mm'
  const toDisp = (v: number) => (converted ? dimValue(v, lengthUnit) : v)
  const toMm = (n: number) => (converted ? unitToMm(n, lengthUnit) : n)
  const unitLabel = converted ? tr(unitLabelOf(lengthUnit), unitLabelOf(lengthUnit, 'en')) : unit
  const dMin = toDisp(min)
  const dMax = toDisp(max)
  const dStep = unitStep(lengthUnit, step)
  const commit = (vmm: number) => onChange(clamp(Number.isFinite(vmm) ? vmm : value, min, max))
  const inTopBar = useContext(TopBarCtx) // เรียก hook แบบไม่มีเงื่อนไข
  const pop = popProp || inTopBar // ในแถบบน = โหมด dropdown อัตโนมัติ
  const [open, setOpen] = useState(false)
  // ข้อความในช่องพิมพ์ระหว่างแก้ (ไม่ clamp ทันที กันพิมพ์เลขมั่ว เช่น 100→250) — clamp ตอน blur
  const [text, setText] = useState(String(value))
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    if (!editing) setText(String(toDisp(value)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, editing, lengthUnit])
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null)
  const openMenu = () => {
    const r = btnRef.current?.getBoundingClientRect()
    if (r) setMenuPos({ left: r.left, top: r.bottom + 6 }) // dropdown ใต้ปุ่ม (portal ไป body กันโดน overflow ตัด)
    setOpen((v) => !v)
  }
  // clamp dropdown เข้าจอหลังเรนเดอร์ (ปุ่มชิดขวาแถบ → เมนูล้นขอบ)
  useLayoutEffect(() => {
    if (!pop || !open) return
    const menu = menuRef.current
    const btn = btnRef.current
    if (!menu || !btn) return
    const m = 8
    const w = menu.offsetWidth
    const h = menu.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight
    const br = btn.getBoundingClientRect()
    let left = br.left
    if (left + w > vw - m) left = br.right - w
    left = Math.max(m, Math.min(left, vw - m - w))
    let top = br.bottom + 6
    if (top + h > vh - m) top = br.top - 6 - h
    top = Math.max(m, Math.min(top, vh - m - h))
    setMenuPos({ left, top })
  }, [pop, open])
  useEffect(() => {
    if (!pop || !open) return
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    // pointerdown แบบ capture (ไม่ใช่ mousedown): blueprint กัน default + หยุดเหตุการณ์ไว้ ป๊อปอัปจึงเคยค้างตอนเลือกชิ้นอื่น
    document.addEventListener('pointerdown', onDoc, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDoc, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [pop, open])

  const num = (
    <input
      type="number"
      min={dMin}
      max={dMax}
      step={dStep}
      value={text}
      disabled={disabled}
      aria-label={label}
      onFocus={() => {
        onEditBoundary?.()
        setEditing(true)
      }}
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value)
        // อัปเดตสด (สไลเดอร์/3D ตาม) เฉพาะเมื่อเป็นตัวเลขในช่วง — ไม่ clamp ระหว่างพิมพ์
        if (e.target.value !== '' && Number.isFinite(n) && n >= dMin && n <= dMax) onChange(toMm(n))
      }}
      onBlur={() => {
        setEditing(false)
        // clamp ตอนออกจากช่อง (เป็น มม.); ลบจนว่าง = คืนค่าเดิม ไม่ใช่ค่าต่ำสุด
        if (text.trim() !== '') commit(toMm(Number(text)))
        onEditBoundary?.()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
      }}
    />
  )
  // ค่าที่พิมพ์อยู่นอกช่วง → บอกช่วงที่รับ (ออกจากช่องแล้วปรับเข้าช่วงให้เอง; T18 รายงาน ai-pilot รอบ 3)
  const typed = Number(text)
  const rangeNote = editing && text.trim() !== '' && Number.isFinite(typed) && (typed < dMin || typed > dMax)
    ? <span className="field-range" role="status">{tr(`รับ ${dMin}–${dMax} ${unitLabel}`, `Allowed ${dMin}–${dMax} ${unitLabel}`)}</span>
    : null
  const slider = (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      style={rangeFill(value, min, max)}
      disabled={disabled}
      aria-label={label}
      onChange={(e) => commit(Number(e.target.value))}
      onPointerDown={onEditBoundary}
      onPointerUp={onEditBoundary}
      onPointerCancel={onEditBoundary}
      onLostPointerCapture={onEditBoundary}
      onKeyUp={onEditBoundary}
      onBlur={onEditBoundary}
    />
  )

  if (pop) {
    return (
      <div className="field-pop">
        <button
          ref={btnRef}
          type="button"
          className="field-pop-btn"
          aria-expanded={open}
          aria-haspopup="true"
          disabled={disabled}
          title={label}
          onClick={openMenu}
        >
          {icon ? (
            <span className="field-pop-ic" aria-hidden="true">
              {icon}
            </span>
          ) : (
            <span className="field-pop-label">{label}</span>
          )}
          <b>
            {toDisp(value)}
            {unit === '×' ? '×' : ''}
          </b>
        </button>
        {open &&
          menuPos &&
          createPortal(
            <div
              ref={menuRef}
              className={`field-pop-menu card${btnRef.current?.closest('.editor-v2') ? ' v2-pop' : ''}`}
              style={{ position: 'fixed', left: menuPos.left, top: menuPos.top }}
            >
              <span className="field-head">
                {label}
                <span className="field-num">
                  {num}
                  {unitLabel}
                </span>
              </span>
              {rangeNote}
              {slider}
            </div>,
            document.body,
          )}
      </div>
    )
  }

  if (compact) {
    return <div className="v2-dim-field">
      <span>{label}</span>
      {slider}
      <span className="field-num">{num}</span>
      {rangeNote}
    </div>
  }

  return (
    <div className="field">
      <span className="field-head">
        {label}
        <span className="field-num">
          {num}
          {unitLabel}
        </span>
      </span>
      {rangeNote}
      {slider}
    </div>
  )
}

// ปุ่มไอคอนในแถบเครื่องมือ ที่คลิกแล้วกาง popover (portal ไป body กัน overflow ตัด) — จัดกลุ่มเครื่องมือ
function ToolPopover({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const toggle = () => {
    const r = btnRef.current?.getBoundingClientRect()
    if (r) setPos({ left: r.left, top: r.bottom + 6 })
    setOpen((v) => !v)
  }
  // clamp เข้าจอหลังเมนูเรนเดอร์ (ปุ่มอยู่ชิดขวา เมนูกว้างจะล้นขอบ → ดันซ้าย/ชิดขวาปุ่ม)
  // วัดใหม่เมื่อเนื้อหาเปลี่ยนขนาดด้วย (เช่นเลือกเอฟเฟกต์แล้วมีแถบปรับค่าเพิ่ม) ไม่งั้นเมนูยาวขึ้นแล้วล้นจอ
  useLayoutEffect(() => {
    if (!open) return
    const menu = menuRef.current
    const btn = btnRef.current
    if (!menu || !btn) return
    const place = () => {
      const m = 8
      const w = menu.offsetWidth
      const h = menu.offsetHeight
      const vw = window.innerWidth
      const vh = window.innerHeight
      const br = btn.getBoundingClientRect()
      let left = br.left
      if (left + w > vw - m) left = br.right - w // ชิดขวาปุ่มก่อน
      left = Math.max(m, Math.min(left, vw - m - w)) // แล้ว hard-clamp เข้าจอเสมอ (กันปุ่มที่เลื่อนพ้นขอบ)
      let top = br.bottom + 6
      if (top + h > vh - m) top = br.top - 6 - h // เด้งขึ้นบนถ้าล้นล่าง
      top = Math.max(m, Math.min(top, vh - m - h))
      setPos((p) => (p && p.left === left && p.top === top ? p : { left, top }))
    }
    place()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null
    ro?.observe(menu)
    return () => ro?.disconnect()
  }, [open])
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="tool-pop">
      <button
        ref={btnRef}
        type="button"
        className="tb-ic"
        aria-haspopup="true"
        aria-expanded={open}
        title={title}
        aria-label={title}
        onClick={toggle}
      >
        {icon}
      </button>
      {open &&
        pos &&
        createPortal(
          <div ref={menuRef} className="tool-pop-menu card" style={{ position: 'fixed', left: pos.left, top: pos.top }}>
            {children}
          </div>,
          document.body,
        )}
    </div>
  )
}

// ตัวอย่าง "Ag" ของเอฟเฟกต์ — วาดด้วย textInnerSVG ตัวเดียวกับ blueprint/ไฟล์ จึงตรงกับที่ได้จริง (สี/ฟอนต์ของข้อความที่เลือก)
function TextFxPreview({ base, fx }: { base: TextEl; fx: TextFx | undefined }) {
  const size = 20
  const sample: TextEl = {
    id: `fxprev-${fx?.kind ?? 'none'}`,
    type: 'text',
    text: 'Ag',
    size,
    color: base.color,
    font: base.font,
    weight: base.weight ?? 700,
    w: measureText('Ag', size, base.font, base.weight ?? 700),
    x: 0,
    y: 0,
    rot: 0,
    ...(base.grad ? { grad: base.grad } : {}),
    ...(fx ? { fx } : {}),
  }
  const h = size * 1.25
  const m = textFxReach(sample) + 2
  return (
    <svg
      data-tone={colorsTone(base.grad ? gradStops(base.grad).map((s) => s.color) : [base.color])}
      viewBox={`${-m} ${-m} ${sample.w + 2 * m} ${h + 2 * m}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: textInnerSVG(sample) }}
    />
  )
}

// เลือก/ปรับเอฟเฟกต์ข้อความ (ในป็อปโอเวอร์เอฟเฟกต์ของข้อความ)
function TextFxControls({
  el,
  disabled,
  palette,
  onSave,
  patch,
}: {
  el: TextEl
  disabled: boolean
  palette: string[]
  onSave: (hex: string) => void
  patch: (fn: (d: TextEl) => TextEl) => void
}) {
  const t = useT()
  const fx = resolveTextFx(el)
  const kind = fx?.kind ?? null
  const choose = (k: TextFxKind | null) =>
    patch((d) => {
      const { shadow: _legacy, ...rest } = d
      if (!k) return { ...rest, fx: undefined }
      if (resolveTextFx(d)?.kind === k) return d
      return { ...rest, fx: k === 'splice' ? { kind: k, color: lightenHex(d.color) } : { kind: k } }
    })
  const set = (key: keyof TextFx, v: number | string) =>
    patch((d) => {
      const cur = resolveTextFx(d)
      if (!cur) return d
      const { shadow: _legacy, ...rest } = d
      return { ...rest, fx: { ...(d.fx ?? { kind: cur.kind }), [key]: v } }
    })
  const num = (key: keyof typeof TEXT_FX_RANGE, label: string, unit = '%') =>
    fx && (
      <DimField
        key={key}
        label={label}
        value={Math.round(fx[key])}
        min={TEXT_FX_RANGE[key][0]}
        max={TEXT_FX_RANGE[key][1]}
        step={1}
        unit={unit}
        disabled={disabled}
        onChange={(v) => set(key, v)}
      />
    )
  const col = (key: 'color' | 'color2', label: string) =>
    fx && (
      <div className="deco-color" key={key}>
        <span>{label}</span>
        <ColorField value={fx[key]} onChange={(hex) => set(key, hex)} palette={palette} onSave={onSave} disabled={disabled} label={label} />
      </div>
    )
  // สีที่ตามสีตัวอักษรได้ (เงาซ้อน/เรืองแสง/เงายาว): ยังไม่เลือก = อัตโนมัติ, มีปุ่มกลับไปใช้อัตโนมัติ
  const autoCol = (label: string) =>
    fx && (
      <div className="deco-color" key="color">
        <span>{label}</span>
        <ColorField
          value={fx.color || textFxAutoColor(fx.kind, el)}
          onChange={(hex) => set('color', hex)}
          palette={palette}
          onSave={onSave}
          disabled={disabled}
          label={label}
        />
        {fx.color ? (
          <button type="button" className="fx-auto" disabled={disabled} onClick={() => set('color', '')}>
            {t('ตามตัวอักษร', 'Auto')}
          </button>
        ) : (
          <span className="fx-auto-tag">{t('อัตโนมัติ', 'Auto')}</span>
        )}
      </div>
    )
  const kinds: { id: TextFxKind | null; nameTh: string; nameEn: string }[] = [
    { id: null, nameTh: 'ไม่มี', nameEn: 'None' },
    ...TEXT_FX_KINDS,
  ]
  return (
    <>
      <div className="fx-grid" role="radiogroup" aria-label={t('เอฟเฟกต์ข้อความ', 'Text effect')}>
        {kinds.map((k) => (
          <button
            key={k.id ?? 'none'}
            type="button"
            role="radio"
            aria-checked={kind === k.id}
            className={`fx-tile${kind === k.id ? ' on' : ''}`}
            disabled={disabled}
            onClick={() => choose(k.id)}
          >
            <TextFxPreview
              base={el}
              fx={k.id ? (k.id === 'splice' ? { kind: k.id, color: lightenHex(el.color) } : { kind: k.id }) : undefined}
            />
            <span>{t(k.nameTh, k.nameEn)}</span>
          </button>
        ))}
      </div>
      {fx?.kind === 'drop' && (
        <>
          {col('color', t('สีเงา', 'Shadow colour'))}
          {num('dist', t('ระยะเยื้อง', 'Offset'))}
          {num('angle', t('ทิศทาง', 'Direction'), '°')}
          {num('blur', t('ความฟุ้ง', 'Blur'))}
          {num('alpha', t('ความทึบ', 'Opacity'))}
        </>
      )}
      {fx?.kind === 'background' && (
        <>
          {col('color', t('สีพื้นหลัง', 'Background colour'))}
          {num('pad', t('ระยะขอบ', 'Padding'))}
          {num('round', t('ความมนมุม', 'Roundness'))}
          {num('alpha', t('ความทึบ', 'Opacity'))}
        </>
      )}
      {fx?.kind === 'hollow' && num('width', t('ความหนาเส้น', 'Thickness'))}
      {fx?.kind === 'splice' && (
        <>
          {num('width', t('ความหนาเส้น', 'Thickness'))}
          {col('color', t('สีเงาทึบ', 'Offset colour'))}
          {num('dist', t('ระยะเยื้อง', 'Offset'))}
          {num('angle', t('ทิศทาง', 'Direction'), '°')}
        </>
      )}
      {fx?.kind === 'double' && (
        <>
          {col('color', t('สีขอบใน', 'Inner outline'))}
          {num('width', t('หนาขอบใน', 'Inner thickness'))}
          {col('color2', t('สีขอบนอก', 'Outer outline'))}
          {num('width2', t('หนาขอบนอก', 'Outer thickness'))}
        </>
      )}
      {fx?.kind === 'echo' && (
        <>
          {autoCol(t('สีเงา', 'Echo colour'))}
          {num('dist', t('ระยะเยื้อง', 'Offset'))}
          {num('angle', t('ทิศทาง', 'Direction'), '°')}
        </>
      )}
      {fx?.kind === 'glow' && (
        <>
          {autoCol(t('สีแสง', 'Glow colour'))}
          {num('blur', t('ความฟุ้ง', 'Size'))}
          {num('alpha', t('ความเข้ม', 'Intensity'))}
          <div className="fx-note">
            {t(
              'หมึกพิมพ์เรืองแสงไม่ได้ — บนกระดาษจะเห็นเป็นเงาฟุ้งสี ใช้ “ดูสีแบบพิมพ์” เช็กก่อนส่งผลิต',
              'Ink cannot emit light — on paper this prints as a soft coloured haze. Check it with the print-colour preview.',
            )}
          </div>
        </>
      )}
      {fx?.kind === 'long' && (
        <>
          {autoCol(t('สีเงา', 'Shadow colour'))}
          {num('dist', t('ความยาว', 'Length'))}
          {num('angle', t('ทิศทาง', 'Direction'), '°')}
        </>
      )}
      {fx && (fx.kind === 'hollow' || fx.kind === 'splice' || fx.kind === 'double') && (
        <div className="fx-note">
          {t(
            `ค่าเป็น % ของขนาดตัวอักษร · เส้นบางสุด ${MIN_PRINT_LINE_MM} มม. เพื่อให้พิมพ์ติด`,
            `Values are % of font size · lines never go below ${MIN_PRINT_LINE_MM} mm so they print`,
          )}
        </div>
      )}
    </>
  )
}

// แผง "สไตล์ตัวอักษร / ปรับแต่งการพิมพ์" ในแถบซ้าย V2 (ดีไซน์ผู้ใช้ 3 ธ.ค. 2026) — ✕ กลับแถบตกแต่ง
// แท็บสไตล์ = เอฟเฟกต์ข้อความ (TEXT_FX_KINDS ชุดเดียวกับ V1) + ตัวอักษรโค้ง; แท็บการพิมพ์ = BaseEl.finish (ปั๊มนูน/จม · ฟอยล์ · Spot UV)
// ความสว่างสัมพัทธ์ของสี #rrggbb (0 ดำ – 1 ขาว)
function hexLuma(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return 1
  const n = parseInt(m[1], 16)
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
}

// จุดสีในแผงสไตล์ → ตัวเลือกสีชุดเดียวกับแผงสี (ไม่ใช่ input color ของเบราว์เซอร์ — ผู้ใช้ขอ 9 ธ.ค. 2026)
function V2ColorDot({ value, label, disabled, onChange }: { value: string; label: string; disabled: boolean; onChange: (hex: string) => void }) {
  return <ColorDotPicker value={value} label={label} disabled={disabled} onChange={onChange} />
}

function V2Slider({ label, value, min, max, step = 1, unit = '%', disabled, onChange, compact, zeroMark }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; disabled: boolean
  onChange: (v: number) => void; compact?: boolean
  /** ช่วงที่มีทั้งค่าลบและบวก: ขีดบอกตำแหน่ง 0 ใต้แถบ + ดูดเข้า 0 เมื่อลากผ่านใกล้ ๆ (ตัวอักษรโค้ง — ผู้ใช้ขอ 4 ธ.ค. 2026) */
  zeroMark?: boolean
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  const { shown, push, commit } = useSmoothSlider(value, onChange)
  const release = { onPointerUp: commit, onKeyUp: commit, onBlur: commit }
  // แถบเติมสีบนราง (รางบาง 4 + ปุ่ม 12 แบบแถบความทึบแสง — ผู้ใช้ขอ 9 ธ.ค. 2026): ช่วงคร่อม 0 เติมจาก 0 ถึงค่า ไม่งั้นเติมจากซ้าย
  const pct = (v: number) => `${((Math.min(max, Math.max(min, v)) - min) / (max - min || 1)) * 100}%`
  const from = zeroMark && min < 0 && max > 0 ? Math.min(0, shown) : min
  const to = zeroMark && min < 0 && max > 0 ? Math.max(0, shown) : shown
  const fill = { '--from': pct(from), '--to': pct(to) } as CSSProperties
  if (compact) {
    return (
      <div className="v2-ts-xy">
        <span>{label}</span>
        <input type="range" style={fill} min={min} max={max} step={step} value={shown} disabled={disabled} aria-label={label}
          onChange={(e) => push(Number(e.target.value))} {...release} />
        <input type="number" min={min} max={max} step={step} value={shown} disabled={disabled} aria-label={label}
          onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onChange(clamp(v)) }} />
      </div>
    )
  }
  return (
    <div className="v2-ts-slider">
      <div><b>{label}</b><span>{unit ? `${shown} ${unit}` : shown}</span></div>
      {zeroMark && min < 0 && max > 0 ? (
        <div className="v2-ts-zero-track" style={{ '--zero': (0 - min) / (max - min) } as CSSProperties}>
          <input type="range" style={fill} min={min} max={max} step={step} value={shown} disabled={disabled} aria-label={label}
            onChange={(e) => { const v = Number(e.target.value); push(Math.abs(v) <= (max - min) * 0.02 ? 0 : v) }} {...release} />
          <span className="v2-ts-zero" aria-hidden="true"><i />0</span>
        </div>
      ) : (
        <input type="range" style={fill} min={min} max={max} step={step} value={shown} disabled={disabled} aria-label={label}
          onChange={(e) => push(Number(e.target.value))} {...release} />
      )}
    </div>
  )
}

// ตัวอย่างงานพิมพ์พิเศษเป็นวงกลม: ฟอยล์ = ไล่แสงโลหะ, Spot UV = เงาเคลือบบนพื้นเข้ม, ปั๊มนูน/จม = เงาบน-ล่างกลับกัน
function finishSwatch(f: FinishDef): CSSProperties {
  if (f.foil) return { background: `radial-gradient(circle at 35% 30%, ${f.foil.light} 0%, ${f.foil.base} 45%, ${f.foil.dark} 100%)` }
  if (f.id === 'spot-uv') return { background: 'radial-gradient(circle at 35% 28%, #f4f6f7 0%, #8e9497 30%, #2e3335 75%, #1b1f20 100%)' }
  return { background: '#fff' }
}

// ตัวอย่าง "Ag" ขนาดเท่ากันทุกช่อง (ขอบเผื่อคงที่ ไม่ย่อตามระยะของเอฟเฟกต์แบบ TextFxPreview)
function V2FxPreview({ base, fx }: { base: TextEl; fx: TextFx | undefined }) {
  const size = 20
  const sample: TextEl = { id: `v2fx-${fx?.kind ?? 'none'}`, type: 'text', text: 'Ag', size, color: '#111111', font: base.font,
    weight: 700, w: measureText('Ag', size, base.font, 700), x: 0, y: 0, rot: 0, ...(fx ? { fx } : {}) }
  const m = 4
  return <svg viewBox={`${-m} ${-m} ${sample.w + 2 * m} ${size * 1.25 + 2 * m}`} aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: textInnerSVG(sample) }} />
}

// ป้ายอังกฤษแบบสั้นในช่องสไตล์/การพิมพ์ (กว้างได้ ~66px ที่ 11px) — ชื่อเต็มยาวเกินจนต้องขึ้นสองบรรทัด ช่องไม่เท่าภาษาไทย;
// ชื่อเต็มยังอยู่ใน title/aria-label (ผู้ใช้แจ้ง 7 ธ.ค. 2026)
const V2_TILE_EN: Record<string, string> = { double: 'Double line', long: '3D shadow', 'foil-rose': 'Rose gold' }

const PATTERN_LABELS: Record<ShapePatternKind | 'none', { th: string; en: string }> = {
  none: { th: 'ไม่มี', en: 'None' }, dots: { th: 'จุด', en: 'Dots' }, stripes: { th: 'ริ้ว', en: 'Stripes' }, grid: { th: 'ตาราง', en: 'Grid' }, checker: { th: 'หมากรุก', en: 'Checker' },
}
const EDGE_LABELS: Record<ShapeEdgeKind | 'none', { th: string; en: string }> = {
  none: { th: 'ไม่มี', en: 'None' },
  scallop: { th: 'ลอน', en: 'Scallop' },
  zigzag: { th: 'ฟันเลื่อย', en: 'Zigzag' },
  wave: { th: 'คลื่น', en: 'Wave' },
}
const BOOLEAN_LABELS: Record<ShapeBooleanOp, { th: string; en: string; tipTh: string; tipEn: string }> = {
  union: { th: 'ผนวกรวม', en: 'Union', tipTh: 'ผนวกวัตถุเข้าด้วยกันเป็นชิ้นเดียว', tipEn: 'Merge the shapes into one' },
  difference: { th: 'หักลบ', en: 'Difference', tipTh: 'หักลบชิ้นด้านบนออกจากชิ้นล่างสุด', tipEn: 'Cut the upper shapes out of the bottom one' },
  intersection: { th: 'ส่วนซ้อนทับ', en: 'Intersect', tipTh: 'เก็บไว้เฉพาะส่วนที่วัตถุซ้อนทับกัน', tipEn: 'Keep only where the shapes overlap' },
  exclude: { th: 'ตัดส่วนซ้อน', en: 'Exclude', tipTh: 'ตัดส่วนที่วัตถุซ้อนทับกันออก เก็บส่วนที่ไม่ซ้อน', tipEn: 'Remove where the shapes overlap, keep the rest' },
}

const TONE_LABELS: Record<ImageToneKind | 'none', { th: string; en: string }> = {
  none: { th: 'ต้นฉบับ', en: 'Original' }, mono: { th: 'ขาวดำ', en: 'B&W' }, sepia: { th: 'ซีเปีย', en: 'Sepia' }, vintage: { th: 'วินเทจ', en: 'Vintage' },
  warm: { th: 'อบอุ่น', en: 'Warm' }, duo: { th: 'ดูโอโทน', en: 'Duotone' }, solid: { th: 'สีเดียว', en: 'One color' },
}
const ADJUST_LABELS: Record<ImageAdjustKey, { th: string; en: string }> = {
  bright: { th: 'ความสว่าง', en: 'Brightness' }, contrast: { th: 'คอนทราสต์', en: 'Contrast' }, sat: { th: 'ความอิ่มสี', en: 'Saturation' }, temp: { th: 'อุณหภูมิสี', en: 'Temperature' },
}
const IMAGE_BORDER_LABELS: Record<ImageBorderStyleId, { th: string; en: string }> = {
  none: { th: 'ไม่มี', en: 'None' }, solid: { th: 'ทึบ', en: 'Solid' }, dash: { th: 'ประยาว', en: 'Long dash' }, short: { th: 'ประสั้น', en: 'Short dash' }, dot: { th: 'จุด', en: 'Dotted' },
}

// แท็บสไตล์ของรูปภาพ (ผู้ใช้ขอ 23 ธ.ค. 2026): ลบพื้นหลัง · สีและโทน · ปรับละเอียด · ขอบสติกเกอร์ · เงาและแสง · เส้นขอบกรอบรูป
// ขอบสติกเกอร์/เงาเป็นหัวข้อเดียวกับรูปร่าง (ส่งเข้ามาจาก V2StylePanel)
function V2ImageStyle({ image, disabled, colors, lightPaper, canRemoveBg, onRemoveBg, patch, outline, shadow }: {
  image: ImageEl; disabled: boolean; colors: string[]; lightPaper: boolean; canRemoveBg: boolean; onRemoveBg: () => void
  patch: (fn: (d: Deco) => Deco) => void; outline: React.ReactNode; shadow: React.ReactNode
}) {
  const t = useT()
  const edit = (fn: (d: ImageEl) => ImageEl) => patch((d) => (d.type === 'image' ? fn(d) : d))
  const tone = image.tone
  // รูปทึบเต็มกรอบ (ภาพถ่าย/JPEG): ขอบตามรูปจะได้เป็นทรงกรอบ — บอกให้ลบพื้นหลังก่อน
  const [opaque, setOpaque] = useState(false)
  useEffect(() => {
    let dead = false
    setOpaque(false)
    void isOpaqueImage(image.src).then((v) => { if (!dead) setOpaque(v) })
    return () => { dead = true }
  }, [image.src])
  const pairs = duoPairs(colors)
  const chooseTone = (k: ImageToneKind | null) => edit((d) => {
    if (!k) { const { tone: _t, ...rest } = d; return rest }
    if (d.tone?.kind === k) return d
    const next: ImageTone = k === 'duo' ? { kind: k, color: pairs[0][0], color2: pairs[0][1] } : { kind: k }
    return { ...d, tone: next }
  })
  const setTone = (v: Partial<ImageTone>) => edit((d) => (d.tone ? { ...d, tone: { ...d.tone, ...v } } : d))
  const setAdjust = (k: ImageAdjustKey, v: number) => edit((d) => {
    const { [k]: _old, ...others } = d.adjust ?? {}
    const adjust = v ? { ...others, [k]: v } : others
    const { adjust: _a, ...rest } = d
    return Object.keys(adjust).length ? { ...rest, adjust } : rest
  })
  const borderId: ImageBorderStyleId = !image.border ? 'none' : image.border.dash === true ? 'dash' : image.border.dash || 'solid'
  const chooseBorder = (id: ImageBorderStyleId) => edit((d) => {
    const { border: cur, ...rest } = d
    if (id === 'none') return rest
    const base = { color: cur?.color ?? (lightPaper ? '#154049' : '#ffffff'), w: cur?.w ?? 1 }
    return { ...rest, border: id === 'solid' ? base : { ...base, dash: id === 'dash' ? true : id } }
  })
  const setBorder = (v: Partial<ImageBorder>) => edit((d) => (d.border ? { ...d, border: { ...d.border, ...v } } : d))
  const boxy = opaque && !hasImageMask(image)
  const bgHint = canRemoveBg ? t('กดปุ่มลบพื้นหลังด้านบนก่อน', 'use Remove background above first') : t('ใช้รูป PNG พื้นหลังโปร่งใส', 'use a PNG with a transparent background')
  return <>
    {!image.preset && !isVectorSrc(image.src) && <>
      <h4>{t('พื้นหลัง', 'Background')}</h4>
      <button type="button" className="v2-ts-action" disabled={disabled || !canRemoveBg} onClick={onRemoveBg}
        title={t('ลบพื้นหลัง (I) — คลิกที่สีพื้นเพื่อลบสีที่ใกล้เคียง', 'Remove background (I) — click the background colour to remove similar colours')}>
        <IconBgRemove size={20} /><span>{t('ลบพื้นหลัง', 'Remove background')}</span>
      </button>
    </>}
    <h4>{t('สีและโทน', 'Color & tone')}</h4>
    <div className="v2-ts-grid" role="radiogroup" aria-label={t('สีและโทน', 'Color & tone')}>
      {([null, ...IMAGE_TONE_CHOICES] as (ImageToneKind | null)[]).map((k) => {
        const l = TONE_LABELS[k ?? 'none']
        const sample: ImageTone | null = !k ? null : tone?.kind === k ? tone : k === 'duo' ? { kind: k, color: pairs[0][0], color2: pairs[0][1] } : { kind: k }
        return (
          <button key={k ?? 'none'} type="button" role="radio" aria-checked={(tone?.kind ?? null) === k} disabled={disabled}
            title={t(l.th, l.en)} aria-label={t(l.th, l.en)} onClick={() => chooseTone(k)}>
            <ImageToneIcon tone={sample} />
            <span aria-hidden="true">{t(l.th, l.en)}</span>
          </button>
        )
      })}
    </div>
    {tone?.kind === 'duo' && <>
      <div className="v2-ts-duo" role="group" aria-label={t('คู่สีจากงานนี้', 'Color pairs from this design')}>
        {pairs.map(([a, b]) => (
          <button key={a + b} type="button" disabled={disabled} aria-pressed={tone.color?.toLowerCase() === a && tone.color2?.toLowerCase() === b}
            title={`${a} / ${b}`} aria-label={`${t('คู่สี', 'Color pair')} ${a} ${b}`} style={{ backgroundImage: `linear-gradient(135deg, ${a} 50%, ${b} 50%)` }}
            onClick={() => setTone({ color: a, color2: b })} />
        ))}
      </div>
      <div className="v2-ts-row"><span>{t('สีส่วนมืด', 'Shadows')}</span>
        <V2ColorDot label={t('สีส่วนมืด', 'Shadows')} disabled={disabled} value={tone.color ?? DUO_DEFAULT[0]} onChange={(hex) => setTone({ color: hex })} /></div>
      <div className="v2-ts-row"><span>{t('สีส่วนสว่าง', 'Highlights')}</span>
        <V2ColorDot label={t('สีส่วนสว่าง', 'Highlights')} disabled={disabled} value={tone.color2 ?? DUO_DEFAULT[1]} onChange={(hex) => setTone({ color2: hex })} /></div>
    </>}
    {tone?.kind !== 'solid' && <>
      <h4>{t('ปรับละเอียด', 'Adjust')}</h4>
      {IMAGE_ADJUST_KEYS.map((k) => (
        <V2Slider key={k} label={t(ADJUST_LABELS[k].th, ADJUST_LABELS[k].en)} value={image.adjust?.[k] ?? 0} min={IMAGE_ADJUST_RANGE[0]} max={IMAGE_ADJUST_RANGE[1]}
          unit="" zeroMark disabled={disabled} onChange={(v) => setAdjust(k, Math.round(v))} />
      ))}
      {image.adjust && <button type="button" className="v2-ts-reset" disabled={disabled}
        onClick={() => edit((d) => { const { adjust: _a, ...rest } = d; return rest })}>{t('คืนค่าเดิม', 'Reset')}</button>}
    </>}
    {outline}
    {image.outline && boxy && !image.finish && <p className="hint v2-ts-note v2-ts-warn">{t(`รูปนี้มีพื้นหลังทึบ ขอบจึงเป็นทรงกรอบ — ${bgHint}`, `This image has a solid background, so the outline follows the frame — ${bgHint}`)}</p>}
    {shadow}
    <h4>{t('เส้นขอบกรอบรูป', 'Frame border')}</h4>
    <div className="v2-ts-grid" role="radiogroup" aria-label={t('เส้นขอบกรอบรูป', 'Frame border')}>
      {(['none', 'solid', 'dash', 'short', 'dot'] as const).map((id) => {
        const l = IMAGE_BORDER_LABELS[id]
        return (
          <button key={id} type="button" role="radio" aria-checked={borderId === id} disabled={disabled}
            title={t(l.th, l.en)} aria-label={t(l.th, l.en)} onClick={() => chooseBorder(id)}>
            <ImageBorderIcon kind={id} />
            <span aria-hidden="true">{t(l.th, l.en)}</span>
          </button>
        )
      })}
    </div>
    {image.border && <>
      <div className="v2-ts-row"><span>{t('สีเส้นขอบ', 'Border color')}</span>
        <V2ColorDot label={t('สีเส้นขอบ', 'Border color')} disabled={disabled} value={image.border.color} onChange={(hex) => setBorder({ color: hex })} /></div>
      <V2Slider label={t('ความหนา', 'Width')} value={image.border.w} min={IMAGE_BORDER_RANGE[0]} max={IMAGE_BORDER_RANGE[1]} step={IMAGE_BORDER_STEP} unit={t(' มม.', ' mm')}
        disabled={disabled} onChange={(v) => setBorder({ w: Math.round(v / IMAGE_BORDER_STEP) * IMAGE_BORDER_STEP })} />
      <p className="hint v2-ts-note">{hasImageMask(image)
        ? t('เส้นเดินตามกรอบรูป — เปลี่ยนทรงกรอบได้ที่ปุ่ม ••• บนแถบเครื่องมือ', 'The border follows the image frame — change the frame from ••• on the toolbar')
        : opaque ? t(`รูปมีพื้นหลังทึบ เส้นจึงเป็นสี่เหลี่ยม — ถ้าอยากให้เดินตามรูป ${bgHint}`, `This image has a solid background, so the border is a rectangle — to follow the picture, ${bgHint}`)
        : t('เส้นเดินตามรูปร่างจริงของรูป', 'The border follows the picture’s real shape')}</p>
    </>}
  </>
}

function V2StylePanel({ selected, selection, disabled, onClose, patch, tab, onTab, booleanReady, onBoolean, cutoutAllowed, cutoutStatus, paperColor, usedColors, canRemoveBg, onRemoveBg }: {
  /** สีบนแบบ (คู่สีดูโอโทน) + รูปที่เลือกใช้ไม้กายสิทธิ์ลบพื้นหลังได้ไหม */
  usedColors: string[]
  canRemoveBg: boolean
  onRemoveBg: () => void
  /** สีพื้นแพ็กเกจ — ขอบนอกเริ่มเป็นขาวแบบสติกเกอร์ ยกเว้นพื้นสว่าง/ไม่มีสี (ขาวบนขาวมองไม่เห็น) */
  paperColor: string | null
  /** งานนี้เจาะรูได้ไหม (กล่อง/นามบัตร) + ผลตรวจของชิ้นที่เลือก (ไม่มี = ไม่ได้ตั้งเจาะ) */
  cutoutAllowed: boolean
  cutoutStatus?: CutoutStatus
  selected: Deco | null
  /** ทุกชิ้นที่เลือก (เลือกหลายชิ้น selected = null) — หัวแผง/คำสั่งรวมรูปร่างดูจากชุดนี้ */
  selection: Deco[]
  booleanReady: boolean
  onBoolean: (op: ShapeBooleanOp) => void
  disabled: boolean
  onClose: () => void
  patch: (fn: (d: Deco) => Deco) => void
  tab: 'style' | 'print'
  onTab: (tab: 'style' | 'print') => void
}) {
  const t = useT()
  const text = selected?.type === 'text' ? selected : null
  const fx = text ? resolveTextFx(text) : undefined
  const kind = fx?.kind ?? null
  const [curveOn, setCurveOn] = useState(false)
  const patchText = (fn: (d: TextEl) => TextEl) => patch((d) => (d.type === 'text' ? fn(d) : d))
  const choose = (k: TextFxKind | null) =>
    patchText((d) => {
      const { shadow: _legacy, ...rest } = d
      if (!k) return { ...rest, fx: undefined }
      if (resolveTextFx(d)?.kind === k) return d
      return { ...rest, fx: k === 'splice' ? { kind: k, color: lightenHex(d.color) } : { kind: k } }
    })
  const set = (vals: Partial<TextFx>) =>
    patchText((d) => {
      const cur = resolveTextFx(d)
      if (!cur) return d
      const { shadow: _legacy, ...rest } = d
      return { ...rest, fx: { ...(d.fx ?? { kind: cur.kind }), ...vals } }
    })
  const range = (key: keyof typeof TEXT_FX_RANGE, label: string, unit = '%') =>
    fx && <V2Slider key={key} label={label} value={Math.round(fx[key])} min={TEXT_FX_RANGE[key][0]} max={TEXT_FX_RANGE[key][1]}
      unit={unit} disabled={disabled} onChange={(v) => set({ [key]: v })} />
  const color = (key: 'color' | 'color2', label: string, auto = false) =>
    fx && text && (
      <div className="v2-ts-row" key={key}>
        <span>{label}</span>
        <V2ColorDot label={label} disabled={disabled} value={(key === 'color' && auto ? fx.color || textFxAutoColor(fx.kind, text) : fx[key]) || '#000000'}
          onChange={(hex) => set({ [key]: hex })} />
      </div>
    )
  // ระยะเยื้องเก็บเป็นระยะ+ทิศ (dist/angle) — แผงโชว์เป็น X/Y (% ขนาดฟอนต์) ตามดีไซน์ แล้วแปลงกลับ
  const offset = (label: string) => {
    if (!fx) return null
    const rad = (fx.angle * Math.PI) / 180
    const x = Math.round(fx.dist * Math.cos(rad))
    const y = Math.round(fx.dist * Math.sin(rad))
    const max = TEXT_FX_RANGE.dist[1]
    const apply = (nx: number, ny: number) => {
      const dist = Math.min(max, Math.hypot(nx, ny))
      set(dist < 0.5 ? { dist: 0 } : { dist: Math.round(dist * 10) / 10, angle: Math.round((Math.atan2(ny, nx) * 180) / Math.PI) })
    }
    return (
      <div className="v2-ts-group" key="offset">
        <b className="v2-ts-label">{label}</b>
        <V2Slider compact label="X" value={x} min={-max} max={max} disabled={disabled} onChange={(v) => apply(v, y)} />
        <V2Slider compact label="Y" value={y} min={-max} max={max} disabled={disabled} onChange={(v) => apply(x, v)} />
      </div>
    )
  }
  const curveVisible = !!text && (curveOn || text.curve !== undefined)
  const curvePct = text?.curve ? Math.round((text.curve / 300) * 100) : 0
  const finish = selected?.finish ?? null
  // ขอบตรา — รูปทรงชิ้นเดียวที่ไม่ใช่เส้นตรง (ผู้ใช้ขอ 8 ธ.ค. 2026)
  const edgeShape = selected?.type === 'shape' && selected.shape !== 'line' ? selected : null
  const chooseEdge = (k: ShapeEdgeKind | null) =>
    patch((d) => {
      if (d.type !== 'shape' || d.shape === 'line') return d
      if (!k) { const { edge: _e, ...rest } = d; return rest }
      return { ...d, edge: { ...DEFAULT_EDGE, ...d.edge, kind: k } }
    })
  // เจาะทะลุเป็นหน้าต่าง — รูปทรงที่ไม่ใช่เส้น หรือ path ปิด (ผู้ใช้ขอ 8 ธ.ค. 2026); เจาะแล้วไม่มีเนื้อให้ลงงานพิเศษ → ล้าง finish
  const cutShape = selected && ((selected.type === 'shape' && selected.shape !== 'line') || (selected.type === 'path' && selected.closed)) ? selected : null
  const isCut = !!cutShape && isCutout(cutShape)
  const chooseCut = (on: boolean) =>
    patch((d) => {
      if (!((d.type === 'shape' && d.shape !== 'line') || (d.type === 'path' && d.closed))) return d
      if (!on) { const { cutout: _c, ...rest } = d; return rest as Deco }
      const { finish: _f, ...rest } = d
      return { ...rest, cutout: true } as Deco
    })
  // เงา/เรืองแสง — รูปทรง (รวมเส้นตรง) หรือเส้นวาดเองชิ้นเดียว (ผู้ใช้ขอ 9 ธ.ค. 2026; ข้อ 2 ของรายการสไตล์รูปทรง)
  // + รูปภาพ (ผู้ใช้ขอ 23 ธ.ค. 2026): เงา/แสงและขอบเดินตามรูปร่างจริงของรูป
  const fxShape = selected && (selected.type === 'shape' || selected.type === 'path' || selected.type === 'image') && !isCutout(selected) ? selected : null
  const shapeFx = !fxShape ? null : fxShape.type === 'image' ? resolveImageFx({ ...fxShape, finish: undefined }) : resolveShapeFx({ ...fxShape, finish: undefined })
  const chooseShapeFx = (k: ShapeFxKind | null) =>
    patch((d) => {
      if (d.type !== 'shape' && d.type !== 'path' && d.type !== 'image') return d
      if (!k) { const { fx: _f, ...rest } = d; return rest as Deco }
      if (d.fx?.kind === k) return d
      // แสงอัตโนมัติของรูปเป็นขาว — บนพื้นสว่างมองไม่เห็น เริ่มเป็นเหลืองทองแทน
      if (d.type === 'image' && k === 'glow' && lightPaper) return { ...d, fx: { kind: k, color: '#f5b83d' } }
      return { ...d, fx: { kind: k } }
    })
  const setShapeFx = (v: Partial<ShapeFx>) =>
    patch((d) => ((d.type === 'shape' || d.type === 'path' || d.type === 'image') && d.fx ? { ...d, fx: { ...d.fx, ...v } } : d))
  // ขอบนอกแบบสติกเกอร์ — รูปทรง (รวมเส้นตรง) หรือเส้นวาดเองชิ้นเดียวที่ไม่ใช่รูเจาะ (ผู้ใช้ขอ 9 ธ.ค. 2026; ข้อ 3)
  const outlineKind = fxShape?.outline ? (fxShape.outline.width2 ? 'double' : 'single') : null
  const lightPaper = !paperColor || hexLuma(paperColor) > 0.82
  const whitePaper = !paperColor || hexLuma(paperColor) > 0.93 // รูปภาพอยากได้ขอบขาวแบบสติกเกอร์ — เลี่ยงเฉพาะพื้นที่ขาวจนมองไม่เห็น
  const chooseOutline = (k: 'single' | 'double' | null) =>
    patch((d) => {
      if (d.type !== 'shape' && d.type !== 'path' && d.type !== 'image') return d
      if (!k) { const { outline: _o, ...rest } = d; return rest as Deco }
      const cur = d.outline
      const base = { width: cur?.width ?? 2, color: cur?.color ?? (k === 'single' && (d.type === 'image' ? whitePaper : lightPaper) ? '#222222' : '#ffffff') }
      return { ...d, outline: k === 'double' ? { ...base, width2: cur?.width2 ?? 1, color2: cur?.color2 ?? '#154049' } : base }
    })
  const setOutline = (v: Partial<ShapeOutline>) =>
    patch((d) => ((d.type === 'shape' || d.type === 'path' || d.type === 'image') && d.outline ? { ...d, outline: { ...d.outline, ...v } } : d))
  // ลายพื้น — รูปทรงที่ไม่ใช่เส้น / path ปิด ชิ้นเดียว ไม่ใช่รูเจาะ (ผู้ใช้ขอ 9 ธ.ค. 2026; ข้อ 5)
  const patShape = selected && ((selected.type === 'shape' && selected.shape !== 'line') || (selected.type === 'path' && selected.closed)) && !isCutout(selected) ? selected : null
  const choosePattern = (k: ShapePatternKind | null) =>
    patch((d) => {
      if (!((d.type === 'shape' && d.shape !== 'line') || (d.type === 'path' && d.closed))) return d
      if (!k) { const { pattern: _p, ...rest } = d; return rest as Deco }
      if (d.pattern?.kind === k) return d
      const color = d.pattern?.color ?? patternDefaultColor(d.grad ? d.grad.from : d.fill)
      return { ...d, pattern: { kind: k, color, size: d.pattern?.size ?? PATTERN_DEFAULT_SIZE, angle: patternDefaultAngle(k) } }
    })
  const setPattern = (v: Partial<ShapePattern>) =>
    patch((d) => ((d.type === 'shape' || d.type === 'path') && d.pattern ? { ...d, pattern: { ...d.pattern, ...v } } : d))
  const setEdge = (v: Partial<ShapeEdge>) =>
    patch((d) => (d.type === 'shape' && d.edge ? { ...d, edge: { ...d.edge, ...v } } : d))
  const pickFinish = (id: FinishKind) => patch((d) => ({ ...d, finish: d.finish === id ? undefined : id }))
  const surfaces = FINISHES.filter((f) => f.id === 'emboss' || f.id === 'deboss')
  const specials = ['foil-rose', 'foil-gold', 'foil-silver', 'spot-uv'].map((id) => FINISHES.find((f) => f.id === id)).filter((f): f is FinishDef => !!f)
  const def = finish ? finishDef(finish) : undefined
  const baseColor = selected?.type === 'text' ? selected.color : selected?.type === 'shape' && selected.fill !== 'none' ? selected.fill : null
  const kinds: { id: TextFxKind | null; nameTh: string; nameEn: string }[] = [{ id: null, nameTh: 'ไม่มี', nameEn: 'None' }, ...TEXT_FX_KINDS]
  // หัวแผงตามชนิดที่เลือก — รูปร่าง (รูปทรง/เส้นวาดเอง) = สไตล์รูปร่าง (ผู้ใช้แจ้ง 7 ธ.ค. 2026 เดิมขึ้นสไตล์ตัวอักษรทุกชนิด)
  const shapeSel = !text && selection.length > 0 && selection.every((d) => d.type === 'shape' || d.type === 'path')
  const imageSel = !text && selection.length > 0 && selection.every((d) => d.type === 'image')
  const styleTitle = text ? t('สไตล์ตัวอักษร', 'Text style')
    : shapeSel ? t('สไตล์รูปร่าง', 'Shape style') : imageSel ? t('สไตล์รูปภาพ', 'Image style') : t('สไตล์', 'Style')
  const title = tab === 'style' ? styleTitle : t('ปรับแต่งการพิมพ์', 'Print finish')
  // หัวข้อที่รูปร่างกับรูปภาพใช้ร่วมกัน
  const fxSection = fxShape && <>
      <h4>{t('เงาและแสง', 'Shadow & glow')}</h4>
      <div className="v2-ts-grid" role="radiogroup" aria-label={t('เงาและแสง', 'Shadow & glow')}>
        {([null, ...SHAPE_FX_KINDS] as (ShapeFxKind | null)[]).map((k) => {
          const l = k === 'drop' ? { th: 'เงา', en: 'Shadow' } : k === 'glow' ? { th: 'เรืองแสง', en: 'Glow' } : { th: 'ไม่มี', en: 'None' }
          return (
            <button key={k ?? 'none'} type="button" role="radio" aria-checked={(fxShape.fx?.kind ?? null) === k} disabled={disabled}
              title={t(l.th, l.en)} aria-label={t(l.th, l.en)} onClick={() => chooseShapeFx(k)}>
              <ShapeFxIcon kind={k} />
              <span aria-hidden="true">{t(l.th, l.en)}</span>
            </button>
          )
        })}
      </div>
      {shapeFx && (() => {
        const max = SHAPE_FX_RANGE.dist[1]
        const rad = (shapeFx.angle * Math.PI) / 180
        const x = Math.round(shapeFx.dist * Math.cos(rad) * 10) / 10
        const y = Math.round(shapeFx.dist * Math.sin(rad) * 10) / 10
        const applyXY = (nx: number, ny: number) => {
          const dist = Math.min(max, Math.hypot(nx, ny))
          setShapeFx(dist < 0.05 ? { dist: 0 } : { dist: Math.round(dist * 10) / 10, angle: Math.round((Math.atan2(ny, nx) * 180) / Math.PI) })
        }
        const auto = shapeFx.kind === 'glow' && !fxShape.fx?.color
        return <>
          <div className="v2-ts-row">
            <span>{shapeFx.kind === 'glow' ? t('สีแสง', 'Glow color') : t('สีเงา', 'Shadow color')}</span>
            <V2ColorDot label={shapeFx.kind === 'glow' ? t('สีแสง', 'Glow color') : t('สีเงา', 'Shadow color')} disabled={disabled}
              value={auto && fxShape.type !== 'image' ? shapeFxAutoColor(fxShape) : shapeFx.color} onChange={(hex) => setShapeFx({ color: hex })} />
          </div>
          {shapeFx.kind === 'drop' && (
            <div className="v2-ts-group">
              <b className="v2-ts-label">{t('ระยะเยื้อง (มม.)', 'Offset (mm)')}</b>
              <V2Slider compact label="X" value={x} min={-max} max={max} step={0.5} disabled={disabled} onChange={(v) => applyXY(v, y)} />
              <V2Slider compact label="Y" value={y} min={-max} max={max} step={0.5} disabled={disabled} onChange={(v) => applyXY(x, v)} />
            </div>
          )}
          <V2Slider label={t('ความฟุ้ง', 'Blur')} value={shapeFx.blur} min={SHAPE_FX_RANGE.blur[0]} max={SHAPE_FX_RANGE.blur[1]} step={0.5} unit={t(' มม.', ' mm')} disabled={disabled}
            onChange={(v) => setShapeFx({ blur: Math.round(v * 10) / 10 })} />
          <V2Slider label={t('ความทึบ', 'Opacity')} value={shapeFx.alpha} min={SHAPE_FX_RANGE.alpha[0] + 5} max={SHAPE_FX_RANGE.alpha[1]} disabled={disabled}
            onChange={(v) => setShapeFx({ alpha: Math.round(v) })} />
          {fxShape.finish && <p className="hint v2-ts-note v2-ts-warn">{t('ชิ้นนี้ตั้งงานพิมพ์พิเศษไว้ — เงา/แสงจะไม่แสดงจนกว่าจะเอางานพิมพ์พิเศษออก', 'This item has a print finish — the shadow/glow is hidden until the finish is removed')}</p>}
        </>
      })()}
    </>
  const outlineSection = fxShape && <>
      <h4>{fxShape.type === 'image' ? t('ขอบสติกเกอร์', 'Sticker outline') : t('ขอบนอก', 'Outline')}</h4>
      <div className="v2-ts-grid" role="radiogroup" aria-label={t('ขอบนอกแบบสติกเกอร์', 'Sticker outline')}>
        {([null, 'single', 'double'] as const).map((k) => {
          const l = k === 'single' ? { th: 'ขอบเดียว', en: 'Single' } : k === 'double' ? { th: 'สองชั้น', en: 'Double' } : { th: 'ไม่มี', en: 'None' }
          return (
            <button key={k ?? 'none'} type="button" role="radio" aria-checked={outlineKind === k} disabled={disabled}
              title={t(l.th, l.en)} aria-label={t(l.th, l.en)} onClick={() => chooseOutline(k)}>
              <ShapeOutlineIcon kind={k} />
              <span aria-hidden="true">{t(l.th, l.en)}</span>
            </button>
          )
        })}
      </div>
      {fxShape.outline && <>
        <div className="v2-ts-row">
          <span>{fxShape.outline.width2 ? t('สีขอบชั้นใน', 'Inner color') : t('สีขอบ', 'Outline color')}</span>
          <V2ColorDot label={t('สีขอบนอก', 'Outline color')} disabled={disabled} value={fxShape.outline.color} onChange={(hex) => setOutline({ color: hex })} />
        </div>
        <V2Slider label={fxShape.outline.width2 ? t('ความหนาชั้นใน', 'Inner width') : t('ความหนา', 'Width')} value={fxShape.outline.width}
          min={OUTLINE_WIDTH_RANGE[0]} max={OUTLINE_WIDTH_RANGE[1]} step={OUTLINE_WIDTH_STEP} unit={t(' มม.', ' mm')} disabled={disabled}
          onChange={(v) => setOutline({ width: Math.round(v / OUTLINE_WIDTH_STEP) * OUTLINE_WIDTH_STEP })} />
        {fxShape.outline.width2 !== undefined && <>
          <div className="v2-ts-row">
            <span>{t('สีขอบชั้นนอก', 'Outer color')}</span>
            <V2ColorDot label={t('สีขอบชั้นนอก', 'Outer color')} disabled={disabled} value={fxShape.outline.color2 ?? '#154049'} onChange={(hex) => setOutline({ color2: hex })} />
          </div>
          <V2Slider label={t('ความหนาชั้นนอก', 'Outer width')} value={fxShape.outline.width2}
            min={OUTLINE_WIDTH_RANGE[0]} max={OUTLINE_WIDTH_RANGE[1]} step={OUTLINE_WIDTH_STEP} unit={t(' มม.', ' mm')} disabled={disabled}
            onChange={(v) => setOutline({ width2: Math.round(v / OUTLINE_WIDTH_STEP) * OUTLINE_WIDTH_STEP })} />
        </>}
        {fxShape.finish && <p className="hint v2-ts-note v2-ts-warn">{t('ชิ้นนี้ตั้งงานพิมพ์พิเศษไว้ — ขอบนอกจะไม่แสดงจนกว่าจะเอางานพิมพ์พิเศษออก', 'This item has a print finish — the outline is hidden until the finish is removed')}</p>}
      </>}
    </>
  return (
    <section className="v2-text-style" aria-label={title}>
      <div className="v2-cp-head">
        <h3>{title}</h3>
        <button type="button" className="v2-cp-head-close" aria-label={t('ปิด', 'Close')} title={t('ปิด', 'Close')} onClick={onClose}><X size={20} aria-hidden="true" /></button>
      </div>
      <div className="v2-ts-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'style'} onClick={() => onTab('style')}>{t('สไตล์', 'Style')}</button>
        <button type="button" role="tab" aria-selected={tab === 'print'} onClick={() => onTab('print')}>{t('การพิมพ์', 'Print')}</button>
      </div>
      {!selection.length && <p className="hint">{t('เลือกข้อความหรือชิ้นงานบนแบบก่อน', 'Select text or an item on the design first')}</p>}
      {selection.length > 0 && !selected && tab === 'print' && <p className="hint">{t('งานพิมพ์พิเศษตั้งทีละชิ้น — เลือกชิ้นเดียว', 'Print finishes are set one item at a time — select a single item')}</p>}
      {shapeSel && tab === 'style' && <>
        <h4>{t('การรวมรูปร่าง', 'Combine shapes')}</h4>
        <div className="v2-ts-grid" role="group" aria-label={t('การรวมรูปร่าง', 'Combine shapes')}>
          {SHAPE_BOOLEAN_OPS.map((op) => {
            const l = BOOLEAN_LABELS[op]
            return (
              <button key={op} type="button" disabled={disabled || !booleanReady} title={t(l.tipTh, l.tipEn)} aria-label={`${t(l.th, l.en)} — ${t(l.tipTh, l.tipEn)}`} onClick={() => onBoolean(op)}>
                <ShapeBooleanIcon op={op} />
                <span aria-hidden="true">{t(l.th, l.en)}</span>
              </button>
            )
          })}
        </div>
        <p className="hint v2-ts-note">{booleanReady
          ? t('ผลเป็นรูปร่างชิ้นเดียว ใช้สีของชิ้นล่างสุด · หักลบ = เอาชิ้นด้านบนออกจากชิ้นล่างสุด · ตัดส่วนซ้อน = เจาะส่วนที่ทับกันออก', 'The result is one shape in the bottom shape’s color · Difference cuts the upper shapes out of the bottom one · Exclude removes where they overlap')
          : t('เลือกรูปร่างตั้งแต่ 2 ชิ้นขึ้นไป (Shift+คลิก หรือลากคลุม) แล้วกดคำสั่ง', 'Select 2 or more shapes (Shift+click or drag a box), then pick a command')}</p>
        {edgeShape && <>
          <h4>{t('ขอบตรา', 'Badge edge')}</h4>
          <div className="v2-ts-grid" role="radiogroup" aria-label={t('ขอบตรา', 'Badge edge')}>
            {([null, ...SHAPE_EDGE_KINDS] as (ShapeEdgeKind | null)[]).map((k) => {
              const l = EDGE_LABELS[k ?? 'none']
              return (
                <button key={k ?? 'none'} type="button" role="radio" aria-checked={(edgeShape.edge?.kind ?? null) === k} disabled={disabled}
                  title={t(l.th, l.en)} aria-label={t(l.th, l.en)} onClick={() => chooseEdge(k)}>
                  <ShapeEdgeIcon kind={k} />
                  <span aria-hidden="true">{t(l.th, l.en)}</span>
                </button>
              )
            })}
          </div>
          {edgeShape.edge && <>
            <V2Slider label={t('จำนวนลอน', 'Count')} value={edgeShape.edge.n} min={EDGE_N_RANGE[0]} max={EDGE_N_RANGE[1]} unit="" disabled={disabled}
              onChange={(v) => setEdge({ n: Math.round(v) })} />
            <V2Slider label={t('ความลึก', 'Depth')} value={edgeShape.edge.depth} min={EDGE_DEPTH_RANGE[0]} max={EDGE_DEPTH_RANGE[1]} disabled={disabled}
              onChange={(v) => setEdge({ depth: Math.round(v) })} />
          </>}
        </>}
        {fxSection}
        {outlineSection}
        {patShape && <>
          <h4>{t('ลายพื้น', 'Pattern')}</h4>
          <div className="v2-ts-grid" role="radiogroup" aria-label={t('ลายพื้น', 'Pattern')}>
            {([null, ...SHAPE_PATTERN_KINDS] as (ShapePatternKind | null)[]).map((k) => {
              const l = PATTERN_LABELS[k ?? 'none']
              return (
                <button key={k ?? 'none'} type="button" role="radio" aria-checked={(patShape.pattern?.kind ?? null) === k} disabled={disabled}
                  title={t(l.th, l.en)} aria-label={t(l.th, l.en)} onClick={() => choosePattern(k)}>
                  <ShapePatternIcon kind={k} />
                  <span aria-hidden="true">{t(l.th, l.en)}</span>
                </button>
              )
            })}
          </div>
          {patShape.pattern && <>
            <div className="v2-ts-row">
              <span>{t('สีลาย', 'Pattern color')}</span>
              <V2ColorDot label={t('สีลาย', 'Pattern color')} disabled={disabled} value={patShape.pattern.color} onChange={(hex) => setPattern({ color: hex })} />
            </div>
            <V2Slider label={t('ขนาดลาย', 'Scale')} value={patShape.pattern.size} min={PATTERN_SIZE_RANGE[0]} max={PATTERN_SIZE_RANGE[1]} step={0.5} unit={t(' มม.', ' mm')} disabled={disabled}
              onChange={(v) => setPattern({ size: Math.round(v * 10) / 10 })} />
            <V2Slider label={t('มุมลาย', 'Angle')} value={patShape.pattern.angle} min={PATTERN_ANGLE_RANGE[0]} max={PATTERN_ANGLE_RANGE[1]} unit="°" zeroMark disabled={disabled}
              onChange={(v) => setPattern({ angle: Math.round(v) })} />
          </>}
        </>}
        {cutShape && <>
          <h4>{t('ไดคัท', 'Die cut')}</h4>
          <div className="v2-ts-grid" role="radiogroup" aria-label={t('ไดคัท', 'Die cut')}>
            {([false, true] as const).map((on) => {
              const l = on ? { th: 'เจาะทะลุ', en: 'Cut out', tipTh: 'ตัดรูปทรงนี้ทะลุวัสดุ เป็นหน้าต่าง/รูเจาะ (เส้นตัดในไฟล์ผลิต)', tipEn: 'Cut this shape through the board as a window (a cut line in the print file)' }
                : { th: 'พิมพ์', en: 'Print', tipTh: 'พิมพ์รูปทรงนี้เป็นลายตามปกติ', tipEn: 'Print this shape as artwork' }
              return (
                <button key={String(on)} type="button" role="radio" aria-checked={isCut === on} disabled={disabled || (on && !cutoutAllowed)}
                  title={t(l.tipTh, l.tipEn)} aria-label={`${t(l.th, l.en)} — ${t(l.tipTh, l.tipEn)}`} onClick={() => chooseCut(on)}>
                  <CutoutIcon cut={on} />
                  <span aria-hidden="true">{t(l.th, l.en)}</span>
                </button>
              )
            })}
          </div>
          <p className={`hint v2-ts-note${isCut && cutoutStatus && cutoutStatus !== 'ok' ? ' v2-ts-warn' : ''}`} role={isCut && cutoutStatus && cutoutStatus !== 'ok' ? 'alert' : undefined}>
            {!cutoutAllowed
              ? t('เจาะทะลุได้กับกล่องและนามบัตร', 'Cut-outs work on boxes and business cards')
              : !isCut ? t(`ใช้ทำหน้าต่างโชว์สินค้า/รูเจาะ — ต้องอยู่ในแผงเดียว ห่างรอยพับและขอบ ≥ ${CUTOUT_MARGIN} มม.`, `For product windows and holes — must sit inside one panel, ≥ ${CUTOUT_MARGIN} mm from folds and edges`)
              : cutoutStatus === 'cross' ? t('ยังไม่เจาะ: รูคร่อมรอยพับหรือขอบแผง — ย้ายให้อยู่ในแผงเดียว', 'Not cut: it crosses a fold or panel edge — keep it inside one panel')
              : cutoutStatus === 'edge' ? t(`ยังไม่เจาะ: ใกล้รอยพับ/ขอบเกินไป — เว้นอย่างน้อย ${CUTOUT_MARGIN} มม.`, `Not cut: too close to a fold or edge — keep ${CUTOUT_MARGIN} mm clear`)
              : cutoutStatus === 'overlap' ? t(`ยังไม่เจาะ: ทับหรือใกล้รูอื่นเกินไป — เว้นอย่างน้อย ${CUTOUT_MARGIN} มม.`, `Not cut: it touches another hole — keep ${CUTOUT_MARGIN} mm apart`)
              : cutoutStatus === 'small' ? t(`ยังไม่เจาะ: เล็กเกินไป — อย่างน้อย ${CUTOUT_MIN} มม.`, `Not cut: too small — at least ${CUTOUT_MIN} mm`)
              : t('เจาะเป็นรูแล้ว — เป็นเส้นตัดในไฟล์ผลิต ไม่พิมพ์หมึก', 'Cut out — it is a cut line in the print file, no ink')}
          </p>
        </>}
      </>}
      {imageSel && tab === 'style' && (selected?.type === 'image'
        ? <V2ImageStyle image={selected} disabled={disabled} colors={usedColors} lightPaper={lightPaper} canRemoveBg={canRemoveBg} onRemoveBg={onRemoveBg} patch={patch}
            outline={outlineSection} shadow={fxSection} />
        : <p className="hint">{t('สไตล์รูปภาพตั้งทีละรูป — เลือกรูปเดียว', 'Image styles are set one at a time — select a single image')}</p>)}
      {selected && tab === 'style' && !text && !shapeSel && !imageSel && <p className="hint">{t('สไตล์ใช้กับข้อความ รูปร่าง และรูปภาพ — ใช้แท็บการพิมพ์กับชิ้นนี้', 'Styles apply to text, shapes and images — use the Print tab for this item')}</p>}
      {text && tab === 'style' && <>
        <h4>{t('สไตล์', 'Style')}</h4>
        <div className="v2-ts-grid" role="radiogroup" aria-label={t('เอฟเฟกต์ข้อความ', 'Text effect')}>
          {kinds.map((k) => (
            <button key={k.id ?? 'none'} type="button" role="radio" aria-checked={kind === k.id} disabled={disabled} onClick={() => choose(k.id)}
              title={t(k.nameTh, k.nameEn)} aria-label={t(k.nameTh, k.nameEn)}>
              <V2FxPreview base={text}
                fx={k.id ? (k.id === 'splice' ? { kind: k.id, color: '#9adbd2' } : { kind: k.id }) : undefined} />
              <span aria-hidden="true">{t(k.nameTh, V2_TILE_EN[k.id ?? ''] ?? k.nameEn)}</span>
            </button>
          ))}
        </div>
        <div className="v2-ts-controls">
          {kind === 'drop' && <>{color('color', t('สีเงา', 'Shadow color'))}{offset(t('ระยะห่างเงา', 'Shadow offset'))}{range('blur', t('ความเบลอ', 'Blur'))}</>}
          {kind === 'background' && <>{color('color', t('สีพื้นหลัง', 'Background color'))}{range('pad', t('ระยะขอบ', 'Padding'))}{range('round', t('ความมนมุม', 'Roundness'))}{range('alpha', t('ความทึบ', 'Opacity'))}</>}
          {kind === 'hollow' && range('width', t('ความหนาเส้น', 'Thickness'))}
          {kind === 'splice' && <>{color('color', t('สีเงาทึบ', 'Offset color'))}{offset(t('ระยะเหลื่อม', 'Offset'))}{range('width', t('ความหนาเส้น', 'Thickness'))}</>}
          {kind === 'double' && <>{color('color', t('สีขอบใน', 'Inner outline'))}{range('width', t('หนาขอบใน', 'Inner thickness'))}{color('color2', t('สีขอบนอก', 'Outer outline'))}{range('width2', t('หนาขอบนอก', 'Outer thickness'))}</>}
          {kind === 'echo' && <>{color('color', t('สีเงา', 'Echo color'), true)}{offset(t('ระยะห่างเงา', 'Echo offset'))}</>}
          {kind === 'glow' && <>{color('color', t('สีเรืองแสง', 'Glow color'), true)}{range('blur', t('ความฟุ้ง', 'Spread'))}{range('alpha', t('ความทึบ', 'Opacity'))}</>}
          {kind === 'long' && <>{color('color', t('สีเงา', 'Shadow color'), true)}{offset(t('ทิศและความยาวเงา', 'Shadow direction & length'))}</>}
        </div>
        <h4>{t('การจัดบรรทัดอื่นๆ', 'More layout')}</h4>
        <div className="v2-ts-grid">
          <button type="button" aria-pressed={curveVisible} disabled={disabled}
            onClick={() => {
              if (curveVisible) { setCurveOn(false); patchText((d) => ({ ...d, curve: undefined })) }
              else { setCurveOn(true); patchText((d) => ({ ...d, curve: 90 })) }
            }}>
            <svg viewBox="0 0 40 26" aria-hidden="true"><path id="v2-ts-arc" d="M3 24 Q20 0 37 24" fill="none" /><text fontSize="17" fontWeight="700" fill="#111"><textPath href="#v2-ts-arc" startOffset="50%" textAnchor="middle">Ag</textPath></text></svg>
            <span>{t('ตัวอักษรโค้ง', 'Curved text')}</span>
          </button>
        </div>
        {curveVisible && <V2Slider label={t('ความโค้ง', 'Curve')} value={curvePct} min={-100} max={100} unit="" disabled={disabled} zeroMark
          onChange={(v) => patchText((d) => ({ ...d, curve: Math.abs(v) >= 1 ? Math.round((v / 100) * 300) : undefined }))} />}
      </>}
      {selected && tab === 'print' && <>
        <h4>{t('พื้นผิวการพิมพ์แบบพิเศษ', 'Special print texture')}</h4>
        <div className="v2-ts-grid">
          {surfaces.map((f) => (
            <button key={f.id} type="button" aria-pressed={finish === f.id} disabled={disabled || !!selected.locked} onClick={() => pickFinish(f.id)}>
              <i className={`v2-ts-dot ${f.id}`} aria-hidden="true" />
              <span>{t(f.nameTh, f.nameEn)}</span>
            </button>
          ))}
        </div>
        {(finish === 'emboss' || finish === 'deboss') && baseColor && (
          <div className="v2-ts-row">
            <span>{t('สี', 'Color')}</span>
            <V2ColorDot label={t('สีชิ้นงาน', 'Item color')} value={baseColor} disabled={disabled || !!selected.locked}
              onChange={(hex) => patch((d) => (d.type === 'text' ? { ...d, color: hex } : d.type === 'shape' ? { ...d, fill: hex } : d))} />
          </div>
        )}
        <h4>{t('พิมพ์สีพิเศษ', 'Special inks')}</h4>
        <div className="v2-ts-grid">
          {specials.map((f) => (
            <button key={f.id} type="button" aria-pressed={finish === f.id} disabled={disabled || !!selected.locked} onClick={() => pickFinish(f.id)}
              title={f.id === 'spot-uv' ? 'Spot UV' : t(f.nameTh, f.nameEn)} aria-label={f.id === 'spot-uv' ? 'Spot UV' : t(f.nameTh, f.nameEn)}>
              <i className="v2-ts-dot" style={finishSwatch(f)} aria-hidden="true" />
              <span aria-hidden="true">{f.id === 'spot-uv' ? 'Spot UV' : t(f.nameTh, V2_TILE_EN[f.id] ?? f.nameEn)}</span>
            </button>
          ))}
        </div>
        {def && (
          <p className="hint v2-ts-note">
            {def.foil
              ? t(`ฟอยล์ปั๊มแทนหมึก — ชิ้นนี้ไม่พิมพ์สี CMYK ไฟล์ส่งออกแยกเป็นเพลต ${def.spot}`, `Foil replaces ink — left out of the CMYK print, exported as plate ${def.spot}`)
              : t(`ทำบนงานที่พิมพ์แล้ว — ชิ้นนี้ยังพิมพ์สีตามปกติ + เพลต ${def.spot} ในไฟล์ส่งออก`, `Applied on top of the print — still prints normally, plus plate ${def.spot}`)}
            {text && finish && text.size < FINISH_MIN_TEXT_MM[finish] && (
              <b>{t(` ⚠ ตัวอักษรเล็กกว่า ${FINISH_MIN_TEXT_MM[finish]} มม. อาจทำงานนี้ไม่ติด/ไม่คม`, ` ⚠ Text under ${FINISH_MIN_TEXT_MM[finish]} mm may not take this finish cleanly`)}</b>
            )}
          </p>
        )}
      </>}
    </section>
  )
}

// กลุ่มเครื่องมือแบบพับเก็บได้ (accordion) — หัวคลิกเพื่อเปิด/ปิด, มีป้ายจำนวน (badge) ได้
function Group({
  title,
  open,
  onToggle,
  badge,
  children,
}: {
  title: string
  open: boolean
  onToggle: () => void
  badge?: number
  children: React.ReactNode
}) {
  return (
    <section className={`tgroup${open ? ' open' : ''}`}>
      <button className="tgroup-head" aria-expanded={open} onClick={onToggle}>
        <span className="tgroup-chev" aria-hidden>
          ▸
        </span>
        <span className="tgroup-title">{title}</span>
        {badge ? <span className="tgroup-badge">{badge}</span> : null}
      </button>
      {open && <div className="tgroup-body">{children}</div>}
    </section>
  )
}

// โมดูลลอยที่ลากย้ายได้ (จับที่แถบหัวข้อ) + จางลงเมื่อไม่ได้ชี้/โฟกัส
// host คือ div เปล่า — เนื้อหา (Group) ถูก portal เข้ามาจาก App ผ่าน hostRef
function FloatModule({ kind, hostRef }: { kind: 'size' | 'bg'; hostRef: (el: HTMLDivElement | null) => void }) {
  const elRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const setRef = (el: HTMLDivElement | null) => {
    elRef.current = el
    hostRef(el)
  }
  // ใช้ native listener บน host — เนื้อหา (Group) ถูก portal เข้ามา event จึง bubble ทาง DOM ไม่ใช่ React tree
  useEffect(() => {
    const el = elRef.current
    if (!el) return
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('.tgroup-head')) return // ลากเฉพาะแถบหัวข้อ
      const start = { sx: e.clientX, sy: e.clientY, l: el.offsetLeft, t: el.offsetTop, moved: false }
      const parent = el.offsetParent as HTMLElement | null
      const onMove = (ev: PointerEvent) => {
        if (!start.moved && Math.hypot(ev.clientX - start.sx, ev.clientY - start.sy) > 3) start.moved = true
        if (!start.moved) return
        let left = start.l + (ev.clientX - start.sx)
        let top = start.t + (ev.clientY - start.sy)
        if (parent) {
          left = Math.max(4, Math.min(left, parent.clientWidth - el.offsetWidth - 4))
          top = Math.max(4, Math.min(top, parent.clientHeight - 44))
        }
        setPos({ left, top })
      }
      const onUp = () => {
        document.removeEventListener('pointermove', onMove)
        document.removeEventListener('pointerup', onUp)
        if (start.moved) {
          // กันคลิกที่ตามมา (ไม่ให้ยุบ/กางกลุ่มหลังลาก)
          const eat = (ce: Event) => ce.stopPropagation()
          document.addEventListener('click', eat, { capture: true, once: true })
          setTimeout(() => document.removeEventListener('click', eat, { capture: true }), 120)
        }
      }
      document.addEventListener('pointermove', onMove)
      document.addEventListener('pointerup', onUp)
    }
    el.addEventListener('pointerdown', onDown)
    return () => el.removeEventListener('pointerdown', onDown)
  }, [])
  const style = pos ? { left: pos.left, top: pos.top, right: 'auto' as const } : undefined
  return <div ref={setRef} className={`${kind}-float card float-module`} style={style} />
}

// จัดเป็นเลเยอร์ตั้งชื่อ cut/crease/dims เพื่อให้เปิดใน Illustrator/CorelDRAW แล้วแยกชั้นได้
// (โปรแกรมพวกนี้เอา id ของ <g> ไปเป็นชื่อเลเยอร์) ส่วน attribute inkscape:* ทำให้
// Inkscape มองเป็นเลเยอร์จริงด้วย — สำคัญตรงที่เลเยอร์ dims ต้องปิด/ลบทิ้งได้ในคลิกเดียว
// ก่อนส่งโรงงาน ไม่งั้นเสี่ยงโดนตัดตามเส้นบอกขนาด
function svgLayer(id: string, attrs: string, body: string): string {
  if (!body) return ''
  return (
    `  <g id="${id}" inkscape:groupmode="layer" inkscape:label="${id}" ${attrs}>\n` +
    `${body}\n  </g>\n`
  )
}

function dielineSVGString(
  d: Dieline,
  withDims: boolean,
  decos: Deco[] = [],
  guides: Guides | null = null,
  fillColor: string | null = null,
  fillImage: FillImage | null = null,
  sheet: { piece: Dieline; layout: SheetLayout } | null = null,
  white: Vec2[][] | null = null,
  finishes: FinishPlate[] = [],
  fillGrad: GradientDef | null = null,
): string {
  const pathsOf = (kind: 'cut' | 'crease') =>
    d.segments
      .filter((s) => s.kind === kind)
      .map((s) => `    <path d="${s.d}"/>`)
      .join('\n')

  const cutLayer = svgLayer('cut', 'fill="none" stroke="#e30613" stroke-width="0.35"', pathsOf('cut'))
  const creaseLayer = svgLayer(
    'crease',
    'fill="none" stroke="#009640" stroke-width="0.35" stroke-dasharray="4 2.5"',
    pathsOf('crease'),
  )

  let dimLayer = ''
  let pad = 5
  if (withDims) {
    const fs = dimTextSize(d.width, d.height)
    const laid = layoutFileDims(d.dims, d.width, d.height, fs)
    pad = laid.pad
    const tk = fileDimTick(fs)
    const gap = fileDimGap(fs)
    const ext = laid.ext.map((e) => `    <line x1="${e.a.x}" y1="${e.a.y}" x2="${e.b.x}" y2="${e.b.y}"/>\n`).join('')
    const marks = ext + laid.dims
      .map((m, i) => {
        const vert = Math.abs(m.a.x - m.b.x) < 0.001
        const mx = (m.a.x + m.b.x) / 2 + (vert ? 0 : laid.shift[i])
        const my = (m.a.y + m.b.y) / 2 + (vert ? laid.shift[i] : 0)
        const ticks = vert
          ? `<line x1="${m.a.x - tk}" y1="${m.a.y}" x2="${m.a.x + tk}" y2="${m.a.y}"/><line x1="${m.b.x - tk}" y1="${m.b.y}" x2="${m.b.x + tk}" y2="${m.b.y}"/>`
          : `<line x1="${m.a.x}" y1="${m.a.y - tk}" x2="${m.a.x}" y2="${m.a.y + tk}"/><line x1="${m.b.x}" y1="${m.b.y - tk}" x2="${m.b.x}" y2="${m.b.y + tk}"/>`
        const label = vert
          ? `<text x="${mx}" y="${my}" transform="rotate(-90 ${mx} ${my})" dy="${-gap}" text-anchor="middle" fill="#1b6ea8" font-size="${fs}" stroke="none">${m.label}</text>`
          : `<text x="${mx}" y="${my - gap}" text-anchor="middle" fill="#1b6ea8" font-size="${fs}" stroke="none">${m.label}</text>`
        return `    <line x1="${m.a.x}" y1="${m.a.y}" x2="${m.b.x}" y2="${m.b.y}"/>${ticks}${label}`
      })
      .join('\n')
    dimLayer = svgLayer('dims', 'stroke="#1b6ea8" stroke-width="0.25" font-family="sans-serif"', marks)
  }

  // สีพื้นอยู่ล่างสุด แล้วลาย แล้วเส้น cut/crease โชว์ทับเป็นไกด์ — ตรงกับที่เห็นบนจอ
  // รูปพื้น (ถ้ามี) มาก่อนสีพื้น — ครอปตามแผงจริงเหมือนกัน
  let fillLayer = fillImage ? fillImageSVGLayer(d, fillImage) : fillSVGLayer(d, fillColor, fillGrad)
  // ชิ้นฟอยล์ไม่พิมพ์หมึก CMYK — อยู่ในเลเยอร์ Foil_* แทน
  decos = decos.filter((e) => printsCmyk(e))
  let artLayer = svgArtworkLayer(decos)
  if (sheet) {
    // แผ่นหลายดวง: สีพื้น+ลายของดวงเดียวเก็บใน defs แล้ววางซ้ำตามตำแหน่ง (คลิปกรอบเส้นตัด + เผื่อสี)
    const piece = sheet.piece
    const one =
      (fillImage ? fillImageSVGLayer(piece, fillImage) : fillSVGLayer(piece, fillColor, fillGrad)) + svgArtworkLayer(decos)
    const c = artClipBox(cutBox(piece))
    const uses = sheet.layout.placements
      .map((pl) => `    <g transform="${placementSVG(pl)}"><use href="#sticker-one" xlink:href="#sticker-one" clip-path="url(#sticker-clip)"/></g>`)
      .join('\n')
    fillLayer = ''
    artLayer = one
      ? `  <defs>\n    <clipPath id="sticker-clip"><rect x="${c.x0}" y="${c.y0}" width="${c.x1 - c.x0}" height="${c.y1 - c.y0}"/></clipPath>\n` +
        `    <g id="sticker-one">\n${one}    </g>\n  </defs>\n` +
        svgLayer('artwork', '', uses)
      : ''
  }
  const guideLayer = guides ? guidesSVGLayer(guides) : ''
  // หมึกขาวรอง (ฟิล์มใส): เลเยอร์ White ล่างสุด เติม even-odd (รูในตัวอักษรเว้นใส) — สีฟ้าอ่อนแค่ให้มองเห็นบนจอ
  const whiteLayer = white?.length
    ? svgLayer(WHITE_SPOT, 'fill="#8fd3f4" fill-rule="evenodd"', `    <path d="${whiteInkPath(white)}"/>`)
    : ''

  // งานพิมพ์พิเศษ: เลเยอร์ละชนิด ชื่อ = ชื่อสี spot (ทึบเต็ม — สีเลเยอร์มีไว้มองเห็น ไม่ใช่สีจริง)
  const finishLayers = finishes
    .map((p) => {
      const def = finishDef(p.kind)
      return def && p.loops.length
        ? svgLayer(def.spot, `fill="${def.display}" fill-rule="evenodd"`, `    <path d="${whiteInkPath(p.loops)}"/>`)
        : ''
    })
    .join('')

  const w = d.width + pad * 2
  const h = d.height + pad * 2
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"` +
    ` xmlns:xlink="http://www.w3.org/1999/xlink"` +
    ` width="${w}mm" height="${h}mm" viewBox="${-pad} ${-pad} ${w} ${h}">\n` +
    `<!-- สเกลจริง 1:1 หน่วย mm | White = หมึกขาวรอง (ฟิล์มใส) | fill = สีพื้น | artwork = ลายพิมพ์ (ไม่รวมชิ้นฟอยล์) | Foil_*/Spot_UV/Emboss/Deboss = เพลตงานพิมพ์พิเศษ | cut = เส้นตัด (แดง) | crease = เส้นพับ (เขียวประ) | guides = เผื่อตัด/ปลอดภัย | dims = เส้นบอกขนาด (ห้ามใช้ผลิต) -->\n` +
    `${whiteLayer}${fillLayer}${artLayer}${finishLayers}${cutLayer}${creaseLayer}${guideLayer}${dimLayer}</svg>\n`
  )
}

// ช่องจำนวนเก็บข้อความที่กำลังพิมพ์ไว้ต่างหาก ไม่ผูกกับตัวเลขโดยตรง
// ถ้า clamp ทุกครั้งที่พิมพ์ พอผู้ใช้ลบจนว่างช่องจะเด้งเป็นค่าต่ำสุดทันที
// แล้วพิมพ์ต่อจะได้เลขปนกัน — จำนวนเป็นค่าที่แก้บ่อย ต้องพิมพ์ได้ลื่น
// จึงยอมให้ค่าระหว่างพิมพ์ยังไม่ถูกต้องได้ แล้วค่อยจัดให้เข้าที่ตอนออกจากช่อง
function QtyField({
  value,
  disabled,
  onChange,
}: {
  value: number
  disabled?: boolean
  onChange: (v: number) => void
}) {
  const t = useT()
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])

  const type = (raw: string) => {
    setDraft(raw)
    const n = Math.round(Number(raw))
    if (raw.trim() !== '' && Number.isFinite(n) && n >= QTY_MIN && n <= QTY_MAX) onChange(n)
  }

  const settle = () => {
    if (draft.trim() === '' || !Number.isFinite(Number(draft))) {
      setDraft(String(value)) // ปล่อยว่างแล้วออก = ไม่เปลี่ยนอะไร
      return
    }
    const v = parseQty(draft)
    onChange(v)
    setDraft(String(v))
  }

  return (
    <input
      type="number"
      min={QTY_MIN}
      max={QTY_MAX}
      step={50}
      value={draft}
      disabled={disabled}
      aria-label={t('จำนวนที่จะสั่ง', 'Order quantity')}
      onChange={(e) => type(e.target.value)}
      onBlur={settle}
    />
  )
}

// สแนปช็อตสถานะที่ผู้ใช้แก้ได้ สำหรับ undo/redo (ต่างจาก DesignVersion ที่เก็บเฉพาะสเปกจาก AI)
interface EditSnapshot {
  templateId: string
  materialId: string
  W: number
  D: number
  H: number
  handle: boolean
  qty: number
  fillColor: string | null
  fillImage: FillImage | null
  fillGrad: GradientDef | null
  labelStyle: LabelStyle
  neckH: number | undefined
  shoulderH: number | undefined
  rectDepth: number | undefined
  vesselPolygon: boolean
  shoulderStyle: ShoulderStyle
  labelBox: LabelBox | undefined
  capStyle: CapStyle
  capColor: string | null
  bleed: number
  pouchStyle: PouchStyle
  zipper: boolean
  pouchAddons: PouchAddons
  vents: VentConfig
  stickerCut: StickerCut
  decos: Deco[]
  projectHistory?: {
    history: DesignVersion[]
    histIdx: number
    artSnapshots: ArtworkSnapshot[]
    artCurrentId: string | null
  }
}

const sameSnap = (a: EditSnapshot, b: EditSnapshot) =>
  a.templateId === b.templateId &&
  a.materialId === b.materialId &&
  a.W === b.W &&
  a.D === b.D &&
  a.H === b.H &&
  a.handle === b.handle &&
  a.qty === b.qty &&
  a.fillColor === b.fillColor &&
  a.fillImage === b.fillImage &&
  a.fillGrad === b.fillGrad &&
  a.labelStyle === b.labelStyle &&
  a.neckH === b.neckH &&
  a.shoulderH === b.shoulderH &&
  a.rectDepth === b.rectDepth &&
  a.vesselPolygon === b.vesselPolygon &&
  a.shoulderStyle === b.shoulderStyle &&
  sameLabelBox(a.labelBox, b.labelBox) &&
  a.capStyle === b.capStyle &&
  a.capColor === b.capColor &&
  a.bleed === b.bleed &&
  a.pouchStyle === b.pouchStyle &&
  a.zipper === b.zipper &&
  a.pouchAddons === b.pouchAddons &&
  a.vents === b.vents &&
  sameStickerCut(a.stickerCut, b.stickerCut) &&
  a.decos === b.decos

const sameSpec = (a: CurrentSpec, b: CurrentSpec) =>
  a.template === b.template &&
  a.materialId === b.materialId &&
  a.W === b.W &&
  a.D === b.D &&
  a.H === b.H &&
  a.handle === b.handle

const sameLabelBox = (a: LabelBox | undefined, b: LabelBox | undefined) =>
  a?.y === b?.y && a?.h === b?.h && a?.w === b?.w && a?.rot === b?.rot

const samePouchAddons = (a: PouchAddons | undefined, b: PouchAddons | undefined) =>
  Boolean(a?.hangHole) === Boolean(b?.hangHole)
  && Boolean(a?.valve) === Boolean(b?.valve)
  && Boolean(a?.tinTie) === Boolean(b?.tinTie)
  && a?.zipAt === b?.zipAt
  && a?.tearAt === b?.tearAt
  && a?.spoutAt === b?.spoutAt
  && a?.tear === b?.tear

// เทียบรูระบายอากาศ — ไม่เปิดทั้งคู่ = เท่ากัน (undefined = ปิด); เปิดทั้งคู่ค่อยเทียบค่า
const sameVents = (a: VentConfig | undefined, b: VentConfig | undefined) => {
  const ao = Boolean(a?.on)
  const bo = Boolean(b?.on)
  if (!ao && !bo) return true
  return (
    ao === bo &&
    a!.walls === b!.walls &&
    a!.dia === b!.dia &&
    a!.rows === b!.rows &&
    a!.cols === b!.cols
  )
}

// --- บันทึกหลายงาน (project) + ประวัติเวอร์ชันของแต่ละงานลง localStorage ---

// local demo ใช้ key เดิมเพื่อรักษาความเข้ากันได้; cloud draft ส่ง storageKey ที่ผูกกับ app user
export const STORAGE_KEY = 'gen-package-projects-v1'
export const LEGACY_KEY = 'gen-package-design-v1'

const SHOW_GUIDES_KEY = 'packit-show-guides'

export interface ProjectStoreSnapshot {
  projects: Project[]
  activeId: string
  showDims: boolean
}

// สถานะการโหลดสิทธิ์แพ็กเกจ (cloud) — ดู CloudWorkspace: 'error' = ยังไม่เคยโหลดได้ (รวมเปิดแบบออฟไลน์)
export type EntitlementsStatus = 'loading' | 'ready' | 'error'

export interface CloudProjectBridge {
  items: ProjectSummary[]
  appUserId: string
  workspaceId: string
  readOnly?: boolean
  // ภาพย่อ 3D ของแกลเลอรีงาน — บันทึกทับของเดิม (คืน version) / โหลดตัวรูปตาม id (≤ THUMBNAIL_BATCH_MAX ต่อครั้ง)
  putThumbnail(projectId: string, input: PutProjectThumbnailInput): Promise<ProjectThumbnailReceipt>
  fetchThumbnails(projectIds: string[]): Promise<ProjectThumbnailImage[]>
  online: boolean
  saveState: ProjectSaveState
  // error ของการบันทึกล่าสุด (saveState 'error') — แยกข้อความพื้นที่เก็บงานเต็มจาก "บันทึกไม่สำเร็จ" (ไม่ส่ง = ข้อความเดิม)
  saveError?: Error | null
  onProjectChange(project: Project): Promise<void>
  switchProject(current: Project, targetId: string): Promise<Project>
  // seed = งานตั้งต้นที่ App เตรียมไว้ (เช่นชิ้นงานใหม่จากการเปลี่ยนประเภทงาน) — ไม่ส่ง = งานเปล่าค่าเริ่มต้น
  createProject(current: Project, name: string, seed?: Project): Promise<Project>
  deleteProject(current: Project, targetId: string): Promise<Project>
  importProject(current: Project, imported: Project): Promise<Project>
  beforeLogout(current: Project): Promise<void>
  resolveConflict(current: Project, action: 'reload' | 'copy'): Promise<Project>
  retrySave(): Promise<void>
  subscribeRemoteProject(listener: (project: Project) => void): () => void
  // ให้ route ออกจาก Editor อ่านสถานะงานล่าสุดได้ทันที (ไม่รอ debounce 300 ms ของ App) — ROUTES-PHASE-1.md §7 R4
  registerFlush?(flush: () => Project | null): () => void
  // AI บน cloud ใช้คีย์ของระบบ (ไม่รับคีย์ผู้ใช้) หัก 1 เครดิต/คำขอ — bridge อัปเดต entitlements.credits เอง
  requestAiSpec: (
    prompt: string,
    current?: CurrentSpec,
    imageBase64?: string,
  ) => Promise<AiBoxSpec>
  // AI ออกแบบหน้าตาบน cloud: payload เดียวกับ legacy /api/ai-artwork (bridge เติม workspace/operation เอง) หัก 1 เครดิต/แบบ;
  // ลายเซ็นเดียวกับ requestArtworkPlan ให้ CopilotDrawer สลับได้ — อาร์กิวเมนต์คีย์ถูกละบน cloud
  requestAiArtwork: (input: ArtworkRequestInput, anthropicApiKey?: string, signal?: AbortSignal) => Promise<ArtworkResponse>
  listAiHistory(cursor: string | null, signal?: AbortSignal): Promise<AiHistoryPage>
  // --- billing/entitlement (ดู docs/billing-freemium-pro.md §4) — null = โหลดไม่ได้ ปฏิบัติเหมือน Freemium ---
  entitlements: Entitlements | null
  entitlementsStatus: EntitlementsStatus
  // โหลดสิทธิ์ใหม่ (คำขอซ้อนกันใช้ promise เดียว) — App เรียกตอนเปิดหน้าแพ็กเกจ/paywall, ปุ่มลองใหม่บนชิป, เครดิตหมด
  refreshEntitlements(): Promise<Entitlements | null>
  // ขอสิทธิ์ดาวน์โหลดไฟล์ผลิตของแบบ (server ตัดสิน) — โยน ApiClientError PAYMENT_REQUIRED เมื่อต้องซื้อ,
  // PRO_REQUIRED เมื่อขอรูปแบบเฉพาะ Pro (SVG/AI) แต่ไม่ใช่ Pro
  authorizeExport(projectId: string, format?: ExportFormat): Promise<ExportAuthorization>
  createOrder(kind: OrderKind, projectId?: string): Promise<Order>
  devFulfilOrder(orderId: string): Promise<Order>
}

// หยุดแก้นานเท่านี้ก่อนถ่ายภาพย่อแกลเลอรี (mount viewer ซ่อน ~0.1–0.3 วิของ main thread — ไม่ถ่ายระหว่างลาก/พิมพ์)
const THUMB_IDLE_MS = 4000

function cloudSaveLabel(state: ProjectSaveState, error: Error | null | undefined, t: (th: string, en: string) => string): string {
  switch (state) {
    case 'loading': return t('กำลังโหลด…', 'Loading…')
    case 'clean': return t('บันทึกสำเร็จ', 'Saved')
    case 'dirty': return t('มีการแก้ไข', 'Unsaved changes')
    case 'saving': return t('กำลังบันทึก…', 'Saving…')
    case 'offline': return t('ออฟไลน์ · เก็บ draft แล้ว', 'Offline · draft kept')
    // 409 REVISION_CONFLICT = มีการบันทึกงานนี้จากที่อื่นก่อน — แท็บอื่นหรืออุปกรณ์อื่น (เช่นเปิดงานเดียวกันทั้งคอมและ iPad); เดิมเขียนว่า "อีกแท็บ" ชวนสับสน
    case 'conflict': return t('มีการแก้ไขจากที่อื่น', 'Changed elsewhere')
    // โควตาพื้นที่เก็บงาน (ยังไม่เปิดใช้ — src/core/storageQuota.ts): draft ยังอยู่ในเครื่อง ลบงาน/รูปแล้วกดลองอีกครั้งได้
    case 'error': return isStorageQuotaError(error) ? t('พื้นที่เก็บงานเต็ม', 'Storage full') : t('บันทึกไม่สำเร็จ', 'Save failed')
  }
}

// modal ตั้งชื่องาน — ใช้ทั้งตอนสร้างงานใหม่และเปลี่ยนชื่อ (แทน window.prompt เดิม)
function NameModal({
  title,
  initial,
  onOk,
  onCancel,
}: {
  title: string
  initial: string
  onOk: (name: string) => void
  onCancel: () => void
}) {
  const t = useT()
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return (
    <div className="modal-overlay" onMouseDown={onCancel}>
      <div className="modal" role="dialog" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <input
          ref={ref}
          type="text"
          value={value}
          maxLength={60}
          aria-label={title}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onOk(value.trim())
            else if (e.key === 'Escape') onCancel()
          }}
        />
        <div className="modal-actions">
          <button onClick={onCancel}>{t('ยกเลิก', 'Cancel')}</button>
          <button className="primary" onClick={() => onOk(value.trim())}>
            {t('ตกลง', 'OK')}
          </button>
        </div>
      </div>
    </div>
  )
}

function loadStore(storageKey: string, migrateLegacy: boolean): ProjectStoreSnapshot {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const d = JSON.parse(raw) as Record<string, unknown>
      const projects = Array.isArray(d.projects)
        ? d.projects
            .map((p: unknown, i: number) => parseProject(p, i))
            .filter((p): p is Project => p !== null)
        : []
      if (projects.length > 0) {
        const activeId = projects.some((p) => p.id === d.activeId)
          ? (d.activeId as string)
          : projects[0].id
        return { projects, activeId, showDims: d.showDims !== false }
      }
    }
  } catch {
    // ตกไปเช็คข้อมูลรุ่นเก่า
  }

  if (migrateLegacy) {
    // ย้ายข้อมูลรุ่นเก่า (งานเดียว) เข้าระบบหลายงานเฉพาะ local demo
    try {
      const legacy = localStorage.getItem(LEGACY_KEY)
      if (legacy) {
        const d = JSON.parse(legacy) as Record<string, unknown>
        const live = parseSpec(d.live)
        if (live) {
          const history = parseHistory(d.history)
          const p: Project = {
            id: crypto.randomUUID(),
            name: loadLang() === 'en' ? 'Project 1' : 'งาน 1',
            updatedAt: Date.now(),
            live,
            qty: DEFAULT_QTY,
            fillColor: null,
            decos: [],
            history,
            histIdx: clampIdx(d.histIdx, history.length),
          }
          return { projects: [p], activeId: p.id, showDims: d.showDims !== false }
        }
      }
    } catch {
      // ใช้ค่าเริ่มต้น
    }
  }

  const p = freshProject(1, loadLang() === 'en' ? 'Project' : 'งาน')
  return { projects: [p], activeId: p.id, showDims: true }
}

// แบบจำลองการพิมพ์ (ผู้ใช้ขอ 18 ธ.ค. 2026 ให้เหมือนจริง): ชิ้นงานเป็นรูปทรงไดคัทจริง วางตามกริดของ computeImposition
// เว้นระยะห่างจริง — สีตามตัวอย่างผู้ใช้: แผ่น #f7ffc1 · ชิ้นงาน #9ae9ea · เส้นตัด #02c39a (รอยพับเส้นประจาง)
const IMP_SHEET = '#f7ffc1'
const IMP_PIECE = '#9ae9ea'
const IMP_LINE = '#02c39a'
function ImpositionDiagram({
  sheet,
  dieline,
  layout,
  margin,
  gutter,
}: {
  sheet: Sheet
  dieline: Dieline
  layout: Layout
  margin: number
  gutter: number
}) {
  const t = useT()
  const uid = useId().replace(/:/g, '')
  const pieceW = layout.rotated ? dieline.height : dieline.width
  const pieceH = layout.rotated ? dieline.width : dieline.height
  const s = Math.min(200 / sheet.w, 260 / sheet.h)
  const W = sheet.w * s
  const H = sheet.h * s
  const cells: { x: number; y: number }[] = []
  for (let r = 0; r < layout.rows; r++) for (let c = 0; c < layout.cols; c++) cells.push({ x: margin + c * (pieceW + gutter), y: margin + r * (pieceH + gutter) })
  // ชิ้นเดียวในพิกัดแผ่นคลี่ (มม.) — หมุน 90° เมื่อ layout หมุน ให้กรอบเริ่มที่ (0,0) กว้าง pieceW
  const pieceTf = layout.rotated ? `translate(${dieline.height} 0) rotate(90)` : undefined
  return (
    <svg className="imp-diagram" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img"
      aria-label={t(`แผนภาพการวางบนแผ่น ระยะห่างระหว่างชิ้น ${gutter} มม. ขอบแผ่น ${margin} มม.`, `Sheet layout diagram, ${gutter} mm gap between pieces, ${margin} mm sheet margin`)}>
      <defs>
        <g id={`imp-piece-${uid}`} transform={pieceTf}>
          {dieline.panels.map((p) => (
            <path key={p.id} fillRule="evenodd" fill={IMP_PIECE} stroke="none"
              d={[p.outline, ...(p.holes ?? [])].map((ring) => ring.map((v, i) => `${i ? 'L' : 'M'}${v.x} ${v.y}`).join('') + 'Z').join('')} />
          ))}
          {dieline.segments.map((sg, i) => (
            <path key={i} d={sg.d} fill="none" stroke={IMP_LINE} vectorEffect="non-scaling-stroke"
              strokeWidth={sg.kind === 'cut' ? 1 : 0.6} opacity={sg.kind === 'cut' ? 1 : 0.5} strokeDasharray={sg.kind === 'crease' ? '3 2' : undefined} />
          ))}
        </g>
      </defs>
      <rect x={0} y={0} width={W} height={H} fill={IMP_SHEET} />
      <g transform={`scale(${s})`}>
        {cells.map((c, i) => <use key={i} href={`#imp-piece-${uid}`} x={c.x} y={c.y} />)}
      </g>
    </svg>
  )
}

interface AppProps {
  onLogout?: () => void | Promise<void>
  onBackToProjects?: () => void
  storageKey?: string
  migrateLegacy?: boolean
  initialStore?: ProjectStoreSnapshot
  cloud?: CloudProjectBridge
}

// ความหนาเส้นขอบต่ำสุด/ค่าเริ่มต้นของรูปทรงและเส้น (มม.) — ผู้ใช้ขอ 8 ธ.ค. 2026
const SHAPE_STROKE_MIN = 1

export default function App({
  onLogout,
  onBackToProjects,
  storageKey = STORAGE_KEY,
  migrateLegacy = true,
  initialStore: suppliedStore,
  cloud,
}: AppProps) {
  const readOnly = cloud?.readOnly === true
  const initialStore = useMemo(
    () => suppliedStore ?? loadStore(storageKey, migrateLegacy),
    [suppliedStore, storageKey, migrateLegacy],
  )
  const initialActive = initialStore.projects.find((p) => p.id === initialStore.activeId)
    ?? initialStore.projects[0]
  const [projects, setProjects] = useState<Project[]>(initialStore.projects)
  const [activeId, setActiveId] = useState(initialActive.id)
  const [projectOperation, setProjectOperation] = useState<'create' | 'delete' | 'switch' | 'import' | 'reload' | 'copy' | 'logout' | null>(null)
  const projectBusy = projectOperation !== null
  const [visibleProjectOperation, setVisibleProjectOperation] = useState<typeof projectOperation>(null)
  const startProjectOperation = (operation: NonNullable<typeof projectOperation>) => {
    setVisibleProjectOperation(null)
    setProjectOperation(operation)
  }

  useEffect(() => {
    if (!projectOperation) {
      setVisibleProjectOperation(null)
      return
    }
    const timer = window.setTimeout(() => setVisibleProjectOperation(projectOperation), 320)
    return () => window.clearTimeout(timer)
  }, [projectOperation])

  const projectOperationPair: [string, string] | null = projectOperation && projectOperation === visibleProjectOperation ? ({
    create: ['กำลังสร้างงานใหม่…', 'Creating project…'],
    delete: ['กำลังลบงาน…', 'Deleting project…'],
    switch: ['กำลังเปิดงาน…', 'Opening project…'],
    import: ['กำลังนำเข้างาน…', 'Importing project…'],
    reload: ['กำลังโหลดงานล่าสุด…', 'Loading latest version…'],
    copy: ['กำลังเก็บสำเนา…', 'Saving a copy…'],
    logout: ['กำลังออกจากระบบ…', 'Signing out…'],
  } as Record<string, [string, string]>)[projectOperation] : null
  const [templateId, setTemplateId] = useState(initialActive.live.template)
  const [materialId, setMaterialId] = useState(initialActive.live.materialId)
  const [W, setW] = useState(initialActive.live.W)
  const [D, setD] = useState(initialActive.live.D)
  const [H, setH] = useState(initialActive.live.H)
  const [handle, setHandle] = useState(initialActive.live.handle)
  const [qty, setQty] = useState(initialActive.qty)
  const [fillColor, setFillColor] = useState<string | null>(initialActive.fillColor)
  // ไล่สีพื้นแพ็กเกจ — มีค่า = fillColor เป็นสีต้นทางเสมอ (ทางที่ยังรู้จักแค่สีเดียว เช่นซีลถุง/ใบสเปก เห็นสีใกล้เคียง)
  const [fillGrad, setFillGrad] = useState<GradientDef | null>(initialActive.fillGrad ?? null)
  // สีพื้นทึบ = เลิกไล่สี (กติกาเดียวกับสีรูปทรง: เลือกสีเดี่ยวแล้วไล่สีหาย)
  const setSolidFill = (c: string | null) => { setFillColor(c); setFillGrad(null) }
  const changeFillGrad = (g: GradientDef | undefined) => { setFillGrad(g ?? null); if (g) setFillColor(g.from) }
  const [fillImage, setFillImage] = useState<FillImage | null>(initialActive.fillImage ?? null)
  // พรีวิวสีงานพิมพ์ CMYK บน blueprint (soft-proof) — ตั้งใจไม่จำค่าข้ามรอบ กันลืมเปิดค้างแล้วนึกว่าสีลายเพี้ยน
  const [softProof, setSoftProof] = useState(false)
  const [labelStyle, setLabelStyle] = useState<LabelStyle>(initialActive.labelStyle ?? 'body')
  // ความสูงคอขวด (มม.) — undefined = สัดส่วนมาตรฐานตามวัสดุ; ตั้งเองเมื่อผู้ใช้ปรับคอ/ตัวแยกกัน
  const [neckH, setNeckH] = useState<number | undefined>(initialActive.neckH)
  // ไหล่ (รอยต่อตัว→คอ): ความสูง มม. (undefined = สัดส่วนมาตรฐาน) + รูปทรง
  const [shoulderH, setShoulderH] = useState<number | undefined>(initialActive.shoulderH)
  // ขวดเหลี่ยม: ความลึกลำตัว (มม.) — undefined = ขวดกลม; ใช้ได้เฉพาะแก้ว/PET (`canRectBottle`)
  const [rectDepth, setRectDepth] = useState<number | undefined>(initialActive.rectDepth)
  const [vesselPolygon, setVesselPolygon] = useState(Boolean(initialActive.vesselPolygon))
  const [shoulderStyle, setShoulderStyle] = useState<ShoulderStyle>(initialActive.shoulderStyle ?? 'round')
  // ฉลากกำหนดเอง (ตำแหน่ง/สูง/ยาวรอบตัว) — undefined = ตามรูปแบบฉลาก
  const [labelBox, setLabelBox] = useState<LabelBox | undefined>(initialActive.labelBox)
  // ฝาขวด (ภาพ 3D) — ไม่มีฝาเป็นค่าเริ่มต้น; สี null = ขาวมาตรฐาน
  const [capStyle, setCapStyle] = useState<CapStyle>(initialActive.capStyle ?? 'none')
  const [capColor, setCapColor] = useState<string | null>(initialActive.capColor ?? null)
  // ระยะตัดตก (มม.) — เส้นรอบชั้นในร่นจากเส้นรอบนอกของแผ่นเข้ามาเท่านี้ทุกด้าน (เขตที่ไม่ควรวางกราฟิก/ข้อมูลสำคัญ)
  const [bleed, setBleed] = useState<number>(initialActive.bleed ?? BLEED_MM)
  const [pouchStyle, setPouchStyle] = useState<PouchStyle>(initialActive.pouchStyle ?? 'stand')
  const [zipper, setZipper] = useState<boolean>(initialActive.zipper ?? false)
  const [pouchAddons, setPouchAddons] = useState<PouchAddons>(initialActive.pouchAddons ?? {})
  const [vents, setVents] = useState<VentConfig>(initialActive.vents ?? DEFAULT_VENTS)
  // สติกเกอร์: รูปทรงไดคัท (สี่เหลี่ยมมุมมน / ตามรูป) + ขอบขาว
  const [stickerCut, setStickerCut] = useState<StickerCut>(initialActive.stickerCut ?? DEFAULT_STICKER_CUT)
  // ธีมสว่าง/มืด — เก็บใน localStorage, ตั้ง data-theme บน <html> (canvas/3D คงขาวเสมอ)
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  useEffect(() => {
    if (dark) document.documentElement.dataset.theme = 'dark'
    else delete document.documentElement.dataset.theme
    localStorage.setItem('packit-theme', dark ? 'dark' : 'light')
  }, [dark])
  // ภาษา (ไทย/อังกฤษ) — เก็บใน localStorage; t(ไทย, อังกฤษ) เลือกตามภาษาปัจจุบัน
  const [lang, setLang] = useState<Lang>(loadLang)
  useEffect(() => {
    try {
      localStorage.setItem(LANG_KEY, lang)
    } catch {
      /* ปิด storage — ข้าม */
    }
  }, [lang])
  const t = (th: string, en: string) => (lang === 'en' ? en : th)
  const projectOperationLabel = projectOperationPair ? t(...projectOperationPair) : null
  // --- ด่านสิทธิ์แพ็กเกจ (cloud เท่านั้น; local-demo ไม่มี paywall/ลายน้ำ) — server ตัดสินสิทธิ์จริงทุกครั้ง
  // entitlements null (โหลดไม่ได้) = ปฏิบัติเหมือน Freemium ยกเว้นลายน้ำ (ดูด้านล่าง)
  const entitlements = cloud?.entitlements ?? null
  const gatePlan = entitlements?.plan ?? 'free'
  const gateCredits = entitlements?.credits ?? 0
  const licensed = useMemo(() => new Set(entitlements?.licensedProjectIds ?? []), [entitlements])
  const entitlementsStatus: EntitlementsStatus = cloud?.entitlementsStatus ?? 'ready'
  // ช่วงเปิดใช้ฟรี (server ตัดสิน, ตัดสินใจ 15 ต.ค. 2026): ทุกบัญชีได้รอบ Pro ฟรี — ไม่มีลายน้ำ/ป้ายราคาเลย
  const openAccess = entitlements?.openAccess === true
  // ลายน้ำ (และป้ายราคาบนปุ่มดาวน์โหลด) เฉพาะเมื่อโหลดสิทธิ์สำเร็จแล้วรู้แน่ว่ายังไม่มีสิทธิ์ — ดู previewWatermarked
  const watermarkOn = cloud !== undefined && previewWatermarked(entitlements, entitlementsStatus === 'ready', activeId)
  const watermark = watermarkOn ? WATERMARK_TEXT[lang] : null
  const designLicenseOf = (id: string) =>
    designLicenseKnowledge(id, licensed, cloud !== undefined, entitlementsStatus === 'ready')
  // ยังไม่เปิดขาย (server ตัดสิน; entitlements null = ไม่รู้ → ถือว่าไม่เปิด): ซ่อนทุกปุ่มที่ชวนซื้อ
  const purchasesEnabled = !readOnly && entitlements?.purchasesEnabled === true
  // AI ถูกบล็อกฝั่ง client เฉพาะเมื่อรู้แน่ว่าเครดิต 0 (สิทธิ์ 'ready') — โหลดไม่ได้/กำลังโหลด ปล่อยให้ server ตัดสิน
  const aiBlockedReason = cloud && entitlementsStatus === 'ready' && entitlements?.credits === 0
    ? gatePlan === 'pro'
      ? t('เครดิต AI รอบนี้หมดแล้ว', 'AI credits for this period are used up')
      : t('ต้องมีเครดิต AI — ดูแพ็กเกจ', 'AI credits required — see plans')
    : undefined
  // ดาวน์โหลดไฟล์ผลิตบน cloud ต้องขอสิทธิ์จาก server ทุกครั้ง — ออฟไลน์จึงกดไม่ได้
  const exportOffline = cloud !== undefined && !cloud.online
  const exportOfflineMessage = t('ต้องออนไลน์เพื่อดาวน์โหลดไฟล์ผลิต', 'Go online to download production files')
  const designPrice = Math.round((entitlements?.catalog.design.amountMinor ?? 14900) / 100)
  const proUntilLabel = entitlements?.proUntil
    ? new Date(entitlements.proUntil).toLocaleDateString(lang === 'en' ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
    : ''
  // paywall ที่เปิดอยู่ + action ที่ค้าง (ดาวน์โหลด) ทำต่อหลังได้สิทธิ์
  // proOnly = เปิดเพราะไฟล์เฉพาะ Pro (SVG/AI) → modal ไม่เสนอซื้อรายแบบ
  const [paywall, setPaywall] = useState<{ kind: OrderKind; after?: () => void | Promise<void>; proOnly?: boolean } | null>(null)
  const [paywallBusy, setPaywallBusy] = useState(false)
  // หน้าแพ็กเกจและราคา (cloud) — เปิดจากชิปแพ็กเกจ/ลิงก์ใน paywall/ปุ่ม AI เมื่อเครดิตหมด; ปุ่มซื้อเปิด paywall ซ้อนด้านบน
  const [pricingOpen, setPricingOpen] = useState(false)
  // เปิดหน้าแพ็กเกจหรือ paywall = โหลดสิทธิ์ใหม่ (ราคา/เครดิต/เปิดขายหรือยัง อาจเปลี่ยนตั้งแต่โหลดครั้งก่อน)
  const paywallOpen = paywall !== null
  // deps เฉพาะสถานะเปิด/ปิดโดยเจตนา — ไม่รีเฟรชซ้ำทุกครั้งที่ bridge (cloud) สร้างใหม่
  useEffect(() => {
    if (cloud && (pricingOpen || paywallOpen)) void cloud.refreshEntitlements()
  }, [pricingOpen, paywallOpen])
  // ป้ายราคาบนปุ่มดาวน์โหลดเมื่อยังไม่มีสิทธิ์ (cloud + ไม่ใช่ Pro + แบบนี้ยังไม่ซื้อ) — ยังไม่เปิดขาย: ไม่ชวนซื้อ
  const exportLock = cloud && watermarkOn ? (
    <span
      className="export-lock"
      title={purchasesEnabled
        ? t('ต้องซื้อแบบนี้หรือสมัคร Pro ก่อนดาวน์โหลด', 'Buy this design or go Pro to download')
        : t('ไฟล์ผลิตดาวน์โหลดได้เมื่อซื้อแบบนี้หรือเป็น Pro — ยังไม่เปิดขาย', 'Production files need this design bought or Pro — not on sale yet')}
    >
      {designPrice} ฿
    </span>
  ) : null
  // ป้าย Pro บนปุ่มไฟล์เวกเตอร์ (SVG/AI) — เฉพาะ Pro (ซื้อรายแบบแล้วก็ยังโหลดไม่ได้); local-demo ไม่มีด่าน
  const isProPlan = entitlements?.plan === 'pro'
  const proLock = cloud && !isProPlan ? (
    <span className="export-lock pro" title={t('เฉพาะสมาชิก Pro', 'Pro members only')}>
      Pro
    </span>
  ) : null
  // หน่วยวัดช่องขนาด (มม./ซม./นิ้ว) — ค่าจริงเก็บเป็น มม. เสมอ สลับแค่การแสดงผล
  const [unit, setUnit] = useState<LengthUnit>(() => {
    try {
      return parseLengthUnit(localStorage.getItem('packit-unit'))
    } catch {
      return 'mm'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('packit-unit', unit)
    } catch {
      /* ปิด storage — ข้าม */
    }
  }, [unit])
  const imperial = unit === 'in'
  // แสดงขนาดบนโมเดล 3D + แสงสด: ปิดทุกครั้งที่เปิดแอป/สร้างงานใหม่ (ไม่จำข้ามรอบโดยเจตนา)
  // — ทั้งสองเพิ่มภาระเรนเดอร์ (ป้าย DOM ตามกล้องทุกเฟรม / ไฟเพิ่ม) จึงให้ผู้ใช้เปิดเองเมื่อต้องการ ลดอาการแอปหน่วง
  const [showDims3d, setShowDims3d] = useState(false)
  // แสงสด: เพิ่มไฟ + ปิด tone mapping ฟิล์มให้สีสด/สว่างขึ้นในมุมมอง 3D
  const [vivid3d, setVivid3d] = useState(false)
  // รูปแบบแสงเมื่อเปิดแสงสด: 'studio' = ฟุ้งรอบด้าน (เช็กลาย) / 'threePoint' = key+fill+rim (มีมิติแบบภาพโฆษณา)
  const [lightRig3d, setLightRig3d] = useState<'studio' | 'threePoint'>(() => {
    try {
      return localStorage.getItem('packit-lightrig3d') === 'threePoint' ? 'threePoint' : 'studio'
    } catch {
      return 'studio'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('packit-lightrig3d', lightRig3d)
    } catch {
      /* ปิด storage — ข้าม */
    }
  }, [lightRig3d])
  const lightMode3d: LightMode = vivid3d ? lightRig3d : 'soft'
  const [decos, setDecos] = useState<Deco[]>(initialActive.decos)
  const textFontKey = decos
    .filter((d): d is TextEl => d.type === 'text' && !d.hidden)
    .map((d) => `${d.id}:${d.font ?? 'noto'}:${d.weight ?? 400}:${d.size}:${d.text}`)
    .sort()
    .join('\u0000')
  useEffect(() => {
    const textDecos = decos.filter((d): d is TextEl => d.type === 'text' && !d.hidden)
    if (!textDecos.length) return
    let cancelled = false
    void Promise.all(textDecos.map((d) => loadTextFont(d.font, d.weight ?? 400, d.text))).then(() => {
      if (cancelled) return
      setDecos((current) => {
        let changed = false
        const measured = current.map((d) => {
          if (d.type !== 'text') return d
          const width = withTextW(d).w
          if (Math.abs(width - d.w) < 0.01) return d
          changed = true
          // ความกว้างจริงมาทีหลัง: คงจุดยึดเหมือนตอนพิมพ์ (จัดกลาง/ข้อความใหม่กลางหน้า = กึ่งกลางเดิม)
          return reflowText(d.id === freshText.current ? dielineRef.current : null, d, { ...d, w: width })
        })
        // วัดใหม่จากฟอนต์จริงไม่ใช่การแก้ของผู้ใช้ — ถ้าไม่มีการแก้ค้างรอลง undo อยู่ ห้ามกลายเป็นก้าว undo (ลากแถบขนาดกล่องเคยถูกหั่นเป็นสองก้าว)
        if (changed) {
          if (lastSnap.current?.decos === current) skipCapture.current = true
          else absorbEdit.current = true
        }
        return changed ? measured : current
      })
    })
    return () => { cancelled = true }
    // The key tracks text, face, weight, and size without rerunning after width-only corrections.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textFontKey])
  const freshText = useRef<string | null>(null) // ข้อความที่เพิ่งเพิ่ม: พิมพ์ครั้งแรกแล้วยังอยู่กลางหน้า
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [renamingId, setRenamingId] = useState<string | null>(null) // เลเยอร์ที่กำลังแก้ชื่อ (ดับเบิลคลิก)
  const [lockAspect, setLockAspect] = useState(true) // ล็อกสัดส่วนกรอบรูป: ปรับกว้าง/สูงพร้อมกันตามสัดส่วนรูปจริง
  const [presetColor, setPresetColor] = useState('#2f8a99') // สีเริ่มต้นของลายจากไลบรารี
  // กลุ่มเครื่องมือหน้าตกแต่งที่เปิดอยู่ (accordion) — เก็บค่าเริ่มต้นตามการใช้งานบ่อย
  const [groups, setGroups] = useState({
    // หน้าออกแบบ
    mode: true,
    tpl: true,
    mat: true,
    label: true,
    cap: true,
    size: true,
    // หน้าตกแต่ง (bg เปิดไว้ — เป็นโมดูลลอยแล้ว)
    bg: true,
    ai: true,
    add: true,
    lib: false,
    layers: true,
    props: true,
    // หน้าส่งออก
    exp: true,
    qty: true,
    backup: false,
  })
  const toggleGroup = (k: keyof typeof groups) => setGroups((g) => ({ ...g, [k]: !g[k] }))
  // Copilot (แผง AI ด้านขวา) + เวที 3D: ผล artwork แต่ละรอบเก็บเป็น snapshot ให้สลับดูบนเวทีได้
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [stageOpen, setStageOpen] = useState(false)
  const [artSnapshots, setArtSnapshots] = useState<ArtworkSnapshot[]>([])
  const [artCurrentId, setArtCurrentId] = useState<string | null>(null)
  const [legacyArtworkPreview, setLegacyArtworkPreview] = useState<{ dieline: Dieline; matches: LegacyArtworkMatch[] } | null>(null)
  // ถามก่อนสลับประเภทงาน/รูปแบบเมื่อมีงานตกแต่งแล้ว (ยืนยัน = บันทึกงานนี้แล้วเปิดชิ้นงานใหม่ตามเป้าหมายนี้)
  const [switchGuard, setSwitchGuard] = useState<NewWorkTarget | null>(null)
  const [confirmNewProject, setConfirmNewProject] = useState(false)
  // AI ออกแบบหน้าตา: ชิ้นงานที่แปลงแล้ววางลงงานในจังหวะเดียว (snapshot undo จับเป็นก้าวเดียว) — สีพื้น/รูปพื้นตั้งเมื่อแผนระบุ
  const applyAiArtwork = (r: AiArtworkResult) => {
    const nextDecos = r.mode === 'replace' ? r.decos : [...decos, ...r.decos]
    const nextFill = r.mode === 'append' ? fillColor : r.fillColor ?? fillColor
    const nextFillImage = r.mode === 'append' ? fillImage : r.fillImage ?? (r.fillColor ? null : fillImage)
    const nextGrad = r.mode === 'replace' && (r.fillColor || r.fillImage) ? null : fillGrad
    setFillGrad(nextGrad)
    setDecos(nextDecos)
    setFillColor(nextFill)
    setFillImage(nextFillImage)
    const id = `art-${Date.now().toString(36)}`
    setArtSnapshots((s) => [...s, {
      id, label: t(`แบบ ${s.length + 1}`, `Design ${s.length + 1}`), decos: nextDecos, fillColor: nextFill, fillImage: nextFillImage, fillGrad: nextGrad, explanation: r.explanation, at: Date.now(), regions: artRegions,
      model: r.model, usage: r.usage, seconds: r.seconds,
    }])
    setArtCurrentId(id)
  }
  const pickArtSnapshot = (id: string) => {
    const s = artSnapshots.find((x) => x.id === id)
    if (!s) return
    setDecos(s.regions ? followPanels(s.decos, s.regions, artRegions) : s.decos) // แบบที่ออกแบบไว้ตอนกล่องคนละขนาด
    setFillColor(s.fillColor)
    setFillImage(s.fillImage)
    setFillGrad(s.fillGrad ?? null)
    setArtCurrentId(id)
  }
  // แถบปรับแต่งชิ้นที่เลือก ย้ายไปอยู่ "ด้านบน blueprint" แบบ Canva ผ่าน portal (host อยู่ใน main)
  const [decoBar, setDecoBar] = useState<HTMLDivElement | null>(null)
  const [decoMore, setDecoMore] = useState(false) // กาง/ยุบเครื่องมือขั้นสูงในแถบบน (สร้างสำเนาตาราง ฯลฯ)
  // โมดูล "ขนาด" ลอยด้านขวา work area (portal จากแถบข้างไปที่ host ใน main)
  const [sizeFloatEl, setSizeFloatEl] = useState<HTMLDivElement | null>(null)
  // โมดูล "พื้นหลังแพ็กเกจ" ลอยด้านขวา work area (แท็บตกแต่ง)
  const [bgFloatEl, setBgFloatEl] = useState<HTMLDivElement | null>(null)

  // tooltip กล่องข้อความตอนชี้ปุ่มในแถบเครื่องมือบน — อ่านจาก title ของปุ่ม (ครอบทุกปุ่มอัตโนมัติ)
  // แล้วแสดงเป็นกล่องสไตล์ Canva (พร้อมถอด title ออกชั่วคราวกัน tooltip เนทีฟซ้อน)
  useEffect(() => {
    let tip: HTMLDivElement | null = null
    let cur: HTMLElement | null = null
    const hide = () => {
      if (cur && cur.dataset.tipHold != null) {
        cur.setAttribute('title', cur.dataset.tipHold)
        delete cur.dataset.tipHold
      }
      cur = null
      tip?.classList.remove('on')
    }
    const show = (el: HTMLElement) => {
      const txt = el.getAttribute('title')
      if (!txt) return
      el.dataset.tipHold = txt
      el.removeAttribute('title')
      if (!tip) {
        tip = document.createElement('div')
        tip.className = 'hover-tip'
        document.body.appendChild(tip)
      }
      tip.textContent = txt
      const r = el.getBoundingClientRect()
      tip.style.left = `${r.left + r.width / 2}px`
      tip.style.top = `${r.bottom + 8}px`
      cur = el
      // ป๊อปอัปของแถบเปิดอยู่: ถอด title ไว้เฉย ๆ ไม่โชว์กล่อง — ไม่งั้นทับช่องที่กำลังแก้ (U33)
      if (document.querySelector('.field-pop-menu, .tool-pop-menu')) return
      void tip.offsetHeight // บังคับ reflow ให้ transition ทำงาน (ไม่พึ่ง requestAnimationFrame)
      tip.classList.add('on')
    }
    const over = (e: Event) => {
      const el = (e.target as Element).closest?.('.deco-topbar [title]') as HTMLElement | null
      if (el && el !== cur) {
        hide()
        show(el)
      }
    }
    const out = (e: MouseEvent) => {
      if (cur && !cur.contains(e.relatedTarget as Node)) hide()
    }
    // กดปุ่มแล้ว = ซ่อนกล่องทันที (title ยังถอดไว้จนเมาส์ออก จึงไม่เด้งกลับระหว่างใช้ป๊อปอัปที่เพิ่งเปิด)
    const press = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') tip?.classList.remove('on')
    }
    document.addEventListener('mouseover', over)
    document.addEventListener('mouseout', out)
    document.addEventListener('pointerdown', press, true)

    // จอสัมผัส (ไม่มี hover): แตะค้าง ~0.45 วิ = โชว์ tooltip เดียวกัน แล้วกันไม่ให้ปุ่มถูกกดจริง
    let pressTimer = 0
    let pressEl: HTMLElement | null = null
    let pressXY = { x: 0, y: 0 }
    let lpShown = false
    let autoHide = 0
    const clearPress = () => {
      if (pressTimer) window.clearTimeout(pressTimer)
      pressTimer = 0
    }
    const eatClick = (ev: Event) => {
      ev.preventDefault()
      ev.stopPropagation()
    }
    const pDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      const el = (e.target as Element).closest?.('.deco-topbar [title]') as HTMLElement | null
      if (!el) return
      pressEl = el
      pressXY = { x: e.clientX, y: e.clientY }
      lpShown = false
      clearPress()
      pressTimer = window.setTimeout(() => {
        if (!pressEl) return
        hide()
        show(pressEl)
        lpShown = true
      }, 450)
    }
    const pMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !pressEl) return
      // ขยับเกินระยะ = ตั้งใจลาก/เลื่อน ไม่ใช่แตะค้าง
      if (Math.hypot(e.clientX - pressXY.x, e.clientY - pressXY.y) > 10) {
        clearPress()
        if (lpShown) hide()
        pressEl = null
        lpShown = false
      }
    }
    const pUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      clearPress()
      if (lpShown) {
        // กันคลิกที่จะตามมาหลังปล่อยนิ้ว (แตะค้าง = ดูข้อมูล ไม่สั่งทำงาน)
        document.addEventListener('click', eatClick, { capture: true, once: true })
        window.setTimeout(() => document.removeEventListener('click', eatClick, { capture: true }), 500)
        if (autoHide) window.clearTimeout(autoHide)
        autoHide = window.setTimeout(hide, 1600) // ปล่อยแล้วค้างไว้ให้อ่านครู่หนึ่ง
      }
      pressEl = null
      lpShown = false
    }
    document.addEventListener('pointerdown', pDown, true)
    document.addEventListener('pointermove', pMove, true)
    document.addEventListener('pointerup', pUp, true)
    document.addEventListener('pointercancel', pUp, true)

    return () => {
      document.removeEventListener('mouseover', over)
      document.removeEventListener('mouseout', out)
      document.removeEventListener('pointerdown', pDown, true)
      document.removeEventListener('pointermove', pMove, true)
      document.removeEventListener('pointerup', pUp, true)
      document.removeEventListener('pointercancel', pUp, true)
      document.removeEventListener('click', eatClick, { capture: true })
      clearPress()
      if (autoHide) window.clearTimeout(autoHide)
      tip?.remove()
    }
  }, [])
  // เลือกชิ้น → เปิดกลุ่ม "ปรับแต่งที่เลือก" ให้อัตโนมัติ (ไม่ปิดกลุ่มอื่น)
  useEffect(() => {
    if (selectedIds.length) setGroups((g) => (g.props ? g : { ...g, props: true }))
  }, [selectedIds.length])
  const [fold, setFold] = useState(1)
  const [showDims, setShowDims] = useState(initialStore.showDims)
  // เส้นไกด์ระยะตัดตก/ปลอดภัย — เปิดเป็นค่าเริ่มต้นทุกบรรจุภัณฑ์ (ระยะตัดตก 3 มม. ต้องเห็นโดยไม่ต้องไปปรับก่อน);
  // ปิดแล้วจำไว้ในเบราว์เซอร์ (ค่าของผู้ใช้ ไม่ใช่ของงาน)
  const [showGuides, setShowGuides] = useState(() => {
    try {
      return localStorage.getItem(SHOW_GUIDES_KEY) !== '0'
    } catch {
      return true
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(SHOW_GUIDES_KEY, showGuides ? '1' : '0')
    } catch {
      // storage ถูกปิด — ใช้ค่าในหน่วยความจำต่อ
    }
  }, [showGuides])
  // ความละเอียดลายใน PDF/AI — เลือกตอนส่งออก จำในเบราว์เซอร์ ไม่ใช่ค่าของงาน (exportDpi.ts)
  const [exportDpiPref, setExportDpiPref] = useState(() => {
    try {
      return parseExportDpi(localStorage.getItem(EXPORT_DPI_KEY))
    } catch {
      return DEFAULT_EXPORT_DPI
    }
  })
  const chooseExportDpi = (dpi: number) => {
    setExportDpiPref(dpi)
    try {
      localStorage.setItem(EXPORT_DPI_KEY, String(dpi))
    } catch {
      // storage ถูกปิด — ใช้ค่าในหน่วยความจำต่อ
    }
  }
  const [nameModal, setNameModal] = useState<{ title: string; value: string; onOk: (n: string) => void } | null>(null)
  const [editorVersion, setEditorVersion] = useState(loadEditorVersion)
  const isV2 = editorVersion === 'v2'
  const [sideTab, setSideTab] = useState<'design' | 'artwork' | 'export'>(() => editorVersion === 'v2' && readOnly ? 'artwork' : 'design')
  const [v2Tool, setV2Tool] = useState<EditorTool>('model')
  const [modelTab, setModelTab] = useState<ModelTab>('type')
  const [modelLightsOpen, setModelLightsOpen] = useState(false)
  const v2Model = isV2 && !readOnly && sideTab === 'design'
  const [v2Advanced, setV2Advanced] = useState(false)
  // แถบ ••• ปิดไปพร้อมการเลิกเลือก — เลือกชิ้นถัดไปแล้วไม่เด้งกลับมาบังแบบ (U7 รายงานกระปุกโลหะ); เลือกชิ้นต่อชิ้นโดยไม่เลิกเลือก = ยังเปิดอยู่
  const nothingSelected = selectedIds.length === 0
  useEffect(() => { if (nothingSelected) setV2Advanced(false) }, [nothingSelected])
  const [v2StyleTab, setV2StyleTab] = useState<'style' | 'print'>('style')
  const [v2ColorTarget, setV2ColorTarget] = useState<'fill' | 'stroke'>('fill')
  const [v2PanelClosed, setV2PanelClosed] = useState(false)
  const changeEditorVersion = (version: EditorVersion) => {
    if (version === editorVersion) return
    setEditorVersion(version)
    setV2Advanced(false)
    setV2PanelClosed(false)
    if (version === 'v2' && !readOnly) {
      setSideTab('design')
      setV2Tool('model')
      setModelTab('type')
    }
    setModelLightsOpen(false)
    try { localStorage.setItem(EDITOR_VERSION_KEY, version) } catch { /* usable without storage */ }
  }
  // V2 ส่งออก = modal กลางจอ (ExportModal) ไม่ใช่แผงซ้าย — ทุกทางที่เปิดเครื่องมือ export มาที่นี่ (ผู้ใช้ขอ 11 ธ.ค. 2026)
  const [exportOpen, setExportOpen] = useState(false)
  const chooseV2Tool = (tool: EditorTool) => {
    if (tool === 'export') { setExportOpen(true); return }
    setCopilotOpen(false) // V2: Copilot ใช้แผงซ้ายเดียวกับเครื่องมือ — เลือกเครื่องมืออื่น = ปิด Copilot
    setV2Tool(tool)
    setV2PanelClosed(false)
    setModelLightsOpen(false)
    setSideTab(tool === 'model' ? 'design' : 'artwork')
    if (tool === 'layers') setGroups(g => ({ ...g, layers: true }))
    if (tool === 'templates') setGroups(g => ({ ...g, lib: true }))
  }
  // เปิดแผงสีเส้นขอบครั้งแรกของชิ้นที่ยังไม่มีขอบ (รูปทรงที่ไม่ใช่เส้น/เส้นวาด) = ใส่ขอบทึบดำหนา SHAPE_STROKE_MIN ให้เลย
  // ครั้งต่อไปไม่ตั้งทับ — ผู้ใช้เลือก "ไม่มี"/ค่าอื่นแล้วคงตามนั้น (จำ id ในรอบการใช้งานนี้; ผู้ใช้ขอ 11 ธ.ค. 2026)
  const strokeAutoInit = useRef(new Set<string>())
  const openV2Color = (target: 'background' | 'fill' | 'stroke') => {
    setV2Advanced(false)
    if (target === 'background') chooseV2Tool('background')
    else {
      if (target === 'stroke' && selected && selectedIds.length === 1 && !selected.locked
        && ((selected.type === 'shape' && selected.shape !== 'line') || selected.type === 'path')
        && !strokeAutoInit.current.has(selected.id)) {
        strokeAutoInit.current.add(selected.id)
        if (selected.stroke === 'none' || !(selected.strokeW > 0)) {
          patchSelected((deco) => (deco.type === 'shape' || deco.type === 'path')
            ? (() => { const next = { ...deco, stroke: '#000000', strokeW: SHAPE_STROKE_MIN }; delete next.dash; return next })()
            : deco)
        }
      }
      setV2ColorTarget(target)
      chooseV2Tool('color')
    }
  }
  const asideRef = useRef<HTMLElement>(null)
  // สลับเครื่องมือ/แท็บ = แผงเริ่มที่บนสุด ไม่ค้างตำแหน่งเลื่อนของแผงก่อน (U24 รายงาน ai-pilot รอบ 3)
  useLayoutEffect(() => { if (asideRef.current) asideRef.current.scrollTop = 0 }, [v2Tool, sideTab, modelTab, copilotOpen])
  const headerRef = useRef<HTMLElement>(null)
  // สลับขั้นตอน + เลื่อน sidebar ขึ้นบนสุด (จะได้ไม่ต้องเลื่อนหาแท็บเอง)
  const goStep = (tab: 'design' | 'artwork' | 'export') => {
    setSideTab(tab)
    if (isV2) { setV2Tool(tab === 'design' ? 'model' : tab === 'export' ? 'export' : 'elements'); setV2PanelClosed(false) }
    requestAnimationFrame(() => {
      const el = asideRef.current
      if (!el) return
      el.scrollTop = 0 // เดสก์ท็อป: aside เลื่อนภายในตัวเอง
      el.scrollIntoView({ block: 'start' }) // มือถือ: ดึงหัว sidebar กลับเข้าจอ
    })
  }
  const [palette, setPalette] = useState<string[]>(loadPalette)
  const [sr, setSr] = useState({ cols: 3, rows: 1, dx: 30, dy: 30, brick: false })
  const [expand3d, setExpand3d] = useState(false) // ขยาย 3D viewer เป็น popup ใหญ่
  const [pip3dMin, setPip3dMin] = useState(false) // ซ่อนจอเล็ก 3D เหลือปุ่มกลม
  const [sheetId, setSheetId] = useState(SHEET_PRESETS[0].id)
  const [customSheet, setCustomSheet] = useState({ w: 640, h: 900 })
  const [gutter, setGutter] = useState(DEFAULT_OPT.gutter)
  const [aiBusy, setAiBusy] = useState(false)
  const [history, setHistory] = useState<DesignVersion[]>(initialActive.history)
  const [histIdx, setHistIdx] = useState(initialActive.histIdx)
  const [undoStack, setUndoStack] = useState<EditSnapshot[]>([])
  const [redoStack, setRedoStack] = useState<EditSnapshot[]>([])
  // ข้ามการบันทึกลง undo หนึ่งครั้ง — ใช้ตอน apply undo/redo หรือสลับงาน (ไม่ใช่การแก้ของผู้ใช้)
  const skipCapture = useRef(false)
  const lastSnap = useRef<EditSnapshot | null>(null)
  const seenSnap = useRef<EditSnapshot | null>(null) // สถานะล่าสุดที่เห็น (รวมที่ยังรอลง undo)
  const burstItems = useRef(false) // การแก้ที่รออยู่เปลี่ยนชุดชิ้นงาน (เพิ่ม/ลบ/จัดกลุ่ม)
  const absorbEdit = useRef(false) // การแก้ถัดไปเป็นผลตามมาของระบบ — รวมกับก้าวที่รออยู่
  const resizingArtwork = useRef(false)
  const followMemory = useRef<FollowMemory>(new Map()) // ขนาดเดิมของลายก่อนถูกย่อตามแผง (panelFollow.ts)
  const raf = useRef(0)

  const template = getTemplate(templateId)
  const mat = getMaterial(materialId)
  // ลึก D สูงสุดตาม template (FEFCO 0215 ถึง 200) — สลับไป template/วัสดุที่เพดานต่ำกว่า ตัด D ลงให้อยู่ในช่วง
  const dMax = templateMaxD(templateId, mat.foldable)
  useEffect(() => {
    if (D > dMax) setD(dMax)
  }, [D, dMax])
  const maxW = packKind(mat) === 'box' ? templateSizeRange(templateId).maxW : templateSizeRange('').maxW
  useEffect(() => {
    if (W > maxW) setW(maxW)
  }, [W, maxW])
  const kind = packKind(mat) // 'box' | 'vessel' | 'pouch' — เลือก path dieline/3D
  // นามบัตร/แบนเนอร์/โปสเตอร์ = box แผ่นแบนบนกระดาษการ์ด นำเสนอเป็น "ประเภทงาน" แยกใน UI (หมวดนามบัตร)
  // isCard = แผ่นพิมพ์แบนทั้งสามแบบ (ไม่มีพับ/ความจุ/ช่อง D, ใช้กระดาษ card-*); isBusinessCard = นามบัตรเท่านั้น
  const mediaId = kind === 'box' && isPrintMedia(templateId) ? templateId : null
  const isBanner = mediaId === 'banner'
  const isBusinessCard = kind === 'box' && templateId === 'card'
  const isCard = isBusinessCard || !!mediaId
  // สติกเกอร์ไดคัท = box (แผ่นแบนชิ้นเดียว) นำเสนอเป็นประเภทงานแยก
  const isSticker = kind === 'box' && templateId === 'sticker'
  // ช่วงกว้าง/สูง (มม.) ตาม template — ภาชนะ/ถุงใช้ช่วงทั่วไป 30..250 × 30..300
  const sizeRange = kind === 'box' ? templateSizeRange(templateId) : templateSizeRange('')
  // สี/ผิวกระดาษใต้แผงของงานพิมพ์แบน (blueprint) — object คงที่ต่อวัสดุ ให้ DielineSVG (memo) ไม่วาดใหม่ทุกครั้ง
  const stockLook = useMemo(() => ({ color: mat.color, surface: mat.surface }), [mat])
  // แผ่นคลี่โชว์สีวัสดุใต้แผง (พรีวิวเท่านั้น ไม่ลงไฟล์): สติกเกอร์/กระดาษการ์ด/ถุงคราฟท์
  const stockShown = (((isSticker || isCard) && !isBanner) || mat.id === 'pouch-kraft') && !mat.clear
  // หลอดครีม = vessel (revolve) วัสดุ tube นำเสนอเป็นประเภทงานแยก
  const isTube = kind === 'vessel' && mat.form === 'tube'
  // วัสดุพับไม่ได้แยกเป็น 2 เส้นทาง: ภาชนะ (revolve + ฉลากพันรอบ) กับ ถุงฟิล์ม (doypack)
  // ทั้งคู่ผลิต Dieline ธรรมดา ระบบเดิม (artwork/export/guides/ใบสเปก/CMYK) จึงใช้ต่อได้เลย
  // ขวด/โหล/กระป๋อง: แยกขนาดตัวกับคอ — H ยังเป็นความสูงรวม (ตัว = H − คอ)
  const showNeck = kind === 'vessel' && hasNeck(mat.id)
  const neckEff = showNeck ? resolveNeckH(mat.id, H, neckH) : 0
  const bodyH = H - neckEff
  const isTin = mat.id === 'aluminum' // กระป๋อง/กระปุกโลหะ: ใช้คำกลาง "ภาชนะ" แทน "ขวด" (U9 รายงานกระปุกโลหะ)
  const vesselMatLabel = isTin ? t('วัสดุภาชนะ', 'Container material') : t('วัสดุขวด', 'Bottle material')
  const neckD = showNeck ? neckDiameter(W, D, vesselPolygon) : D // ⌀ คอที่ 3D วาดจริง (ไม่เกินตัวขวด)
  const capShown = capColor ?? (isTube ? TUBE_CAP_COLOR : defaultCapColor(capStyle)) // สีฝาที่ 3D ใช้อยู่จริง
  const shoulderEff = showNeck ? resolveShoulderH(mat.id, bodyH, shoulderH) : 0
  // หมุนฉลากรอบขวด (`labelBox.rot`) ถอด UI ออกก่อน (ตัดสินใจ 23 ต.ค. 2026: ยังไม่จำเป็น) — ไม่ใช้ค่าที่เคยตั้งไว้ด้วย
  // ฉลากจึงอยู่ด้านหน้าเสมอ ไม่ค้างมุมที่ผู้ใช้แก้คืนไม่ได้; engine (`Vessel.labelRot`) ยังรองรับไว้เผื่อเปิดกลับ
  const labelNoRot = useMemo(() => (labelBox?.rot === undefined ? labelBox : { ...labelBox, rot: undefined }), [labelBox])
  const vessel = useMemo(
    () => (kind === 'vessel' ? generateVessel({ W, D, H, handle }, mat, labelStyle, { neckH, shoulderH, shoulderStyle, label: labelNoRot, capStyle, rectDepth, polygon: vesselPolygon }) : null),
    [W, D, H, handle, mat, labelStyle, neckH, shoulderH, shoulderStyle, labelNoRot, capStyle, rectDepth, vesselPolygon, kind],
  )
  const pouch = useMemo(
    () =>
      kind === 'pouch'
        ? generatePouch({ W, D, H, handle }, mat, { style: pouchStyle, zipper, addons: pouchAddons })
        : null,
    [W, D, H, handle, mat, kind, pouchStyle, zipper, pouchAddons],
  )
  const zipIssues = useMemo(() => (pouch ? [...pouchZipIssues(pouch), ...pouchZipArtIssues(pouch, pouch.label, decos)] : []), [pouch, decos])
  // สติกเกอร์: alpha ของลาย (ไม่รวมสีพื้น) — ใช้ทั้งไดคัทตามรูปและตรวจไฟล์ตามข้อจำกัดผลิต
  // หน่วงหลังแก้ลาย/ขนาด (raster + distance transform หนัก ไม่ควรทำทุกครั้งที่ state ขยับ)
  const [stickerArt, setStickerArt] = useState<AlphaMask | null>(null)
  // setState ใน effect ที่ผูกกับ decos ต้องข้ามเมื่อค่าไม่เปลี่ยน: ระหว่างมี transition ค้าง decos เป็นชุดใหม่ทุกรอบ render
  // สั่งซ้ำทุกรอบ = วนไม่จบ autosave ไม่ทำงาน (T1)
  useEffect(() => {
    if (!isSticker) {
      if (stickerArt) setStickerArt(null)
      return
    }
    let alive = true
    const pad = 3 // มม. รอบแผ่น — เห็นสีที่เลยเส้นตัดออกไป (เช็คระยะเผื่อสี)
    const tm = setTimeout(async () => {
      // ความละเอียดปรับตามขนาดแผ่น (คุมจำนวนพิกเซล ~1.5 ล้าน) — 3–8 px/มม.
      const s = Math.max(3, Math.min(8, Math.sqrt(1.5e6 / ((W + 2 * pad) * (H + 2 * pad)))))
      const m = await renderArtworkAlpha(decos, W, H, s, pad)
      if (alive) setStickerArt(m)
    }, 250)
    return () => {
      alive = false
      clearTimeout(tm)
    }
  }, [isSticker, decos, W, H])
  // ไดคัทตามรูป: คำนวณใน Web Worker (หนักเกินจะทำบน main thread)
  const { loops: stickerLoops, status: contourStatus } = useStickerContour(isSticker, stickerCut, stickerArt, W, H)
  const baseDieline = useMemo(
    () =>
      kind === 'box'
        ? isSticker && stickerLoops
          ? generateStickerContour(stickerLoops, W, H)
          : isSticker
            // รูปทรงพื้นฐาน (ตามรูปที่ยังคำนวณไม่เสร็จ = สี่เหลี่ยมมุมมนชั่วคราว)
            ? generateSticker({ W, D, H }, stickerCut.shape === 'contour' ? 'rect' : stickerCut.shape)
            : applyVents(
              template.generate({ W, D, H, handle }, mat),
              template.supportsVents ? vents : undefined,
            )
        : kind === 'vessel'
          ? vessel!.label
          : pouch!.label,
    [W, D, H, handle, mat, template, vessel, pouch, kind, vents, isSticker, stickerLoops, stickerCut.shape],
  )
  // รูปทรงที่ตั้งเป็นรูเจาะ/หน้าต่าง → เส้นตัด + Panel.holes (กล่อง/นามบัตรเท่านั้น — ถุง/ฉลากไม่ตัดทะลุ, สติกเกอร์มีไดคัทของตัวเอง)
  // คีย์เฉพาะชิ้นที่เจาะ: แก้/ลากชิ้นอื่นไม่สร้างแผ่นใหม่ (3D/ไกด์/ไฟล์ไม่คำนวณซ้ำทุกเฟรม)
  const cutoutAllowed = kind === 'box' && !isSticker
  const cutoutKey = cutoutAllowed ? JSON.stringify(decos.filter((d) => isCutout(d) && !d.hidden)) : ''
  const cutoutDecos = useMemo(() => (cutoutKey ? (JSON.parse(cutoutKey) as Deco[]) : []), [cutoutKey])
  const cut = useMemo(
    () => (cutoutDecos.length ? applyCutouts(baseDieline, cutoutDecos) : { dieline: baseDieline, results: [] }),
    [baseDieline, cutoutDecos],
  )
  const dieline = cut.dieline
  const dielineRef = useRef(dieline)
  dielineRef.current = dieline
  const cutoutStatus = useMemo(() => new Map(cut.results.map((r) => [r.id, r.status] as const)), [cut])
  const hexFaceWidth = vessel?.rect?.polygon ? vessel.rect.a : undefined
  const artworkFollowsPanels = (kind === 'box' && templateId === 'tuck-end') || hexFaceWidth !== undefined || kind === 'pouch'
  const artworkAnchorPanels = useMemo(() => {
    if (!artworkFollowsPanels) return undefined
    const panels = panelBoxes(dieline)
    if (hexFaceWidth !== undefined) return hexLabelAnchorPanels(panels, hexFaceWidth)
    return pouch ? pouchAnchorPanels(panels, pouch) : panels
  }, [artworkFollowsPanels, dieline, hexFaceWidth, pouch])
  const canPreviewLegacyArtwork = !readOnly && artworkAnchorPanels !== undefined && decos.some(isLegacyAiArtwork)
  const showingLegacyArtworkPreview = !readOnly && legacyArtworkPreview?.dieline === dieline
  // ลายตามแผง (T3): ทุกปุ่ม/ช่องที่ทำให้แผ่นคลี่เปลี่ยนต้องเรียก resizeArtworkFor… คู่กับการตั้งค่า — แผ่นใหม่คำนวณจากค่าที่กำลังจะตั้ง
  // สติกเกอร์อิงแผ่นออกแบบ W×H (เส้นไดคัทตามรูปสร้างจากลายเอง ใช้เป็นแผงอ้างอิงไม่ได้)
  const sheetRegion = (w: number, h: number): FollowRegion[] => [{ id: 'sheet', tile: true, x0: 0, y0: 0, x1: w, y1: h }]
  const vesselRegions = (v: Vessel) => followRegions(v.label, v.rect?.polygon ? hexLabelAnchorPanels(panelBoxes(v.label), v.rect.a) : [])
  const pouchRegions = (p: Pouch) => followRegions(p.label, pouchAnchorPanels(panelBoxes(p.label), p))
  const artRegions = useMemo(
    () => (isSticker ? sheetRegion(W, H) : vessel ? vesselRegions(vessel) : pouch ? pouchRegions(pouch) : followRegions(baseDieline)),
    [isSticker, W, H, vessel, pouch, baseDieline],
  )
  const followArtwork = (next: FollowRegion[]) => {
    if (decos.length) setDecos(followPanels(decos, artRegions, next, followMemory.current))
  }
  const resizeArtworkForBox = (box: BoxParams, material = mat) =>
    followArtwork(isSticker ? sheetRegion(box.W, box.H) : followRegions(template.generate(box, material)))
  // ไดคัทตามรูปไม่ใช้เส้นเผื่อตัด 3 มม. แบบกล่อง — สติกเกอร์ใช้กติกาเผื่อสี/ระยะห่างของตัวเอง (ตรวจด้านล่าง)
  const guides = useMemo(
    () => (showGuides && dieline && !(isSticker && stickerLoops) ? computeGuides(dieline, bleed) : null),
    [showGuides, dieline, isSticker, stickerLoops, bleed],
  )
  // ตรวจไฟล์สติกเกอร์ตามข้อจำกัดการผลิตไดคัท (ระยะจากเส้นตัด/เผื่อสี/ระยะห่าง/ช่องเจาะ/มุมแหลม)
  const stickerIssues = useMemo<PreflightIssue[]>(
    () =>
      isSticker && dieline
        ? preflightSticker({
            loops: dieline.panels.map((p) => p.outline),
            art: stickerArt,
            sheet: { w: dieline.width, h: dieline.height },
            contour: !!stickerLoops,
            empty: !fillColor && !fillImage && !fillGrad && !decos.some(isInked),
            clearNoWhite:
              mat.clear && !mat.underbase ? { lightFill: !!fillColor && hexLuminance(fillColor) > 0.8 } : undefined,
          })
        : [],
    [isSticker, dieline, stickerArt, stickerLoops, mat.clear, mat.underbase, fillColor, fillImage, fillGrad, decos],
  )
  // แผ่นสติกเกอร์หลายดวง: ออกแบบดวงเดียว ระบบเรียงซ้ำเต็มแผ่น (ไฟล์ส่งออกเป็นทั้งแผ่น)
  // memo: แผ่นกำหนดเองสร้าง object ใหม่ทุกครั้ง — ถ้าไม่ memo พรีวิว/ภาพย่อจะคำนวณซ้ำไม่จบ
  const stickerSheet = useMemo(
    () =>
      isSticker
        ? resolveStickerSheet({ sheet: stickerCut.sheet, sheetW: stickerCut.sheetW, sheetH: stickerCut.sheetH })
        : undefined,
    [isSticker, stickerCut.sheet, stickerCut.sheetW, stickerCut.sheetH],
  )
  const sheetMargin = stickerCut.sheetMargin ?? SHEET_MARGIN
  const sheetGap = stickerCut.sheetGap ?? SHEET_GAP
  const sheetLayout = useMemo(
    () =>
      stickerSheet && dieline
        ? layoutStickerSheet(cutBox(dieline), stickerSheet, sheetMargin, sheetGap, stickerCut.perSheet)
        : null,
    [stickerSheet, dieline, sheetMargin, sheetGap, stickerCut.perSheet],
  )
  const sheetOut = useMemo(
    () => (sheetLayout && sheetLayout.count > 0 && dieline ? { piece: dieline, layout: sheetLayout } : null),
    [sheetLayout, dieline],
  )
  // dieline ที่ใช้ส่งออก (ทั้งแผ่นเมื่อเลือกแผ่นหลายดวง)
  // ป้ายบอกขนาด/ป้ายกำกับตามภาษาที่เลือก (พรีวิวและไฟล์ส่งออก)
  const exportDieline = useMemo(
    () => localizeDieline(sheetOut ? sheetDieline(sheetOut.piece, sheetOut.layout) : dieline, lang),
    [sheetOut, dieline, lang],
  )
  const shownDieline = useMemo(() => localizeDieline(dieline, lang), [dieline, lang])
  // หมึกขาวรองสำหรับไฟล์ส่งออก (สติกเกอร์ฟิล์มใสรองขาว): สีพื้น/รูปพื้นพิมพ์เต็มดวง → ขาวเต็มรูปทรงดวง,
  // ไม่มีพื้น → ตามรูปทรงลาย (เว้นรูในตัวอักษร) — แผ่นหลายดวงวางซ้ำตามตำแหน่งแต่ละดวง
  const whiteInkForExport = async (): Promise<Vec2[][] | null> => {
    if (!isSticker || !mat.underbase || !dieline) return null
    let loops: Vec2[][]
    if (fillColor || fillImage) loops = dieline.panels.map((p) => p.outline)
    else {
      const s = Math.max(4, Math.min(10, Math.sqrt(4e6 / (dieline.width * dieline.height))))
      const m = await renderArtworkAlpha(decos, dieline.width, dieline.height, s, 0)
      if (!m) return null
      loops = traceWhiteInk(m)
    }
    if (sheetOut) loops = sheetOut.layout.placements.flatMap((pl) => loops.map((l) => l.map((q) => placePoint(pl, q))))
    return loops.length ? loops : null
  }

  // เพลตงานพิมพ์พิเศษสำหรับไฟล์ส่งออก: แต่ละชนิด trace จากรูปทรงจริงของชิ้น (alpha) เป็นเส้นปิด
  // ไม่หด/ขยาย (choke 0) — โรงพิมพ์ปรับ trap ของเพลตเอง; แผ่นหลายดวงวางซ้ำตามตำแหน่งแต่ละดวง
  const finishPlatesForExport = async (): Promise<FinishPlate[]> => {
    if (!dieline) return []
    const groups = finishGroups(decos)
    if (!groups.length) return []
    const s = Math.max(4, Math.min(12, Math.sqrt(8e6 / (dieline.width * dieline.height))))
    const out: FinishPlate[] = []
    for (const g of groups) {
      const m = await renderArtworkAlpha(g.items, dieline.width, dieline.height, s, 0)
      if (!m) continue
      let loops = traceWhiteInk(m, 0)
      if (sheetOut) loops = sheetOut.layout.placements.flatMap((pl) => loops.map((l) => l.map((q) => placePoint(pl, q))))
      if (loops.length) out.push({ kind: g.def.id, loops })
    }
    return out
  }
  const pdfSpots = (plates: FinishPlate[]): PdfSpotPlate[] =>
    plates.flatMap((p) => {
      const def = finishDef(p.kind)
      return def ? [{ name: def.spot, alt: def.alt, loops: p.loops }] : []
    })

  // กำหนดจำนวนต่อแผ่น: ขนาดดวงถูกล็อกตามจำนวน (ช่อง W/H แก้เองไม่ได้)
  const perSheetLocked = isSticker && !!stickerCut.sheet && !!stickerCut.perSheet
  // ไดคัทตามรูป: ขอบขาวกว้างคงที่ไม่ย่อตามลาย (ไม่มีขอบขาว = ตัดเข้าเนื้อ → ติดลบ); สี่เหลี่ยม = 0
  const stickerEdge = stickerLoops ? (stickerCut.border === 'white' ? stickerCut.offset : -NO_BORDER_INSET) : 0
  // ขนาดดวงใหญ่สุด (แผ่นออกแบบ + ลายทั้งชุด) ที่ได้ n ดวงต่อแผ่น — คำนวณอย่างเดียว; null = ใส่ไม่ครบ
  const planCount = (n: number) => {
    if (!stickerSheet || !dieline || n < 1) return null
    const box = cutBox(dieline)
    // ไดคัทตามรูป: เส้นตัดถูก trace ใหม่หลังย่อลาย (raster/เกลี่ยเส้น คลาด ~0.2 มม.) → เผื่อ 0.6 มม. ต่อดวง
    return planStickerCount({
      n,
      size: { w: W, h: H },
      cut: { w: box.x1 - box.x0, h: box.y1 - box.y0 },
      edge: stickerEdge,
      sheet: stickerSheet,
      margin: sheetMargin,
      gap: sheetGap,
      slack: stickerLoops ? 0.6 : 0,
    })
  }
  const countPlan = perSheetLocked ? planCount(stickerCut.perSheet ?? 0) : null
  const perSheetErr = perSheetLocked && !!dieline && !countPlan
  // แผ่น/ขอบ/ระยะห่างเปลี่ยน = ดวงคงขนาดเดิม (มีปุ่มจัดขนาดใหม่ให้กดเอง) — ห้ามย่อ/ขยายลายเองโดยไม่ถาม (U20)
  const updateSheet = (patch: Partial<StickerCut>) => setStickerCut({ ...stickerCut, ...patch })
  const [countAsk, setCountAsk] = useState<{ n: number; w: number; h: number; scale: number } | null>(null)
  // กำหนดจำนวน: ขนาดต้องเปลี่ยน = ถามก่อน (คืน false = ยังไม่ตั้งค่า); ใส่ไม่ครบ/ขนาดพอดีอยู่แล้ว = ตั้งเลย
  const askCount = (n: number): boolean => {
    const plan = planCount(n)
    if (plan && Math.abs(plan.scale - 1) > 0.005) {
      setCountAsk({ n, ...plan })
      return false
    }
    updateSheet({ perSheet: n })
    return true
  }
  const applyCount = () => {
    if (!countAsk) return
    updateSheet({ perSheet: countAsk.n })
    setW(countAsk.w)
    setH(countAsk.h)
    setDecos(scaleDecos(decos, countAsk.scale))
    setCountAsk(null)
  }
  useEffect(() => setCountAsk(null), [activeId])
  const sizeText = (w: number, h: number) => `${dimValue(w, unit)} × ${fmtDim(h, unit, lang)}`

  // เส้นตัดชนขอบแผ่น: ปุ่มเลื่อนลายทั้งชุดมากลางแผ่น (คงตำแหน่งระหว่างกัน) + ขนาดที่ต้องใช้เมื่อลายใหญ่กว่าแผ่น (U19)
  const edgeAction = (() => {
    if (!stickerIssues.some((i) => i.code === 'edge')) return null
    const b = rotatedSelectionBounds(decos, decos.filter(isInked).map((d) => d.id))
    if (!b) return null
    const c = centerOnSheet(b, { w: W, h: H }, stickerEdge)
    return (
      <span className="issue-action">
        {!c.fits && <span>{t(`ลายชุดนี้ต้องใช้ขนาดอย่างน้อย ${sizeText(c.need.w, c.need.h)}`, `This artwork needs at least ${sizeText(c.need.w, c.need.h)}`)}</span>}
        {c.off && (
          <button type="button" disabled={aiBusy} onClick={() => setDecos(decos.map((d) => ({ ...d, x: d.x + c.dx, y: d.y + c.dy })))}>
            {t('จัดลายไว้กลางแผ่น', 'Centre artwork')}
          </button>
        )}
      </span>
    )
  })()

  // ภาพย่อลายดวงเดียว (ความละเอียดต่ำ) สำหรับพรีวิวแผ่น
  const [stickerThumb, setStickerThumb] = useState<string | null>(null)
  useEffect(() => {
    if (!sheetOut) {
      if (stickerThumb) setStickerThumb(null) // ข้ามเมื่อว่างอยู่แล้ว (เหตุผลเดียวกับ stickerArt ด้านบน)
      return
    }
    let alive = true
    const tm = setTimeout(async () => {
      const base = fillImage ? { dieline: sheetOut.piece, fillImage } : fillGrad ? { dieline: sheetOut.piece, fillGrad } : null
      const c = await renderArtworkCanvas(decos, sheetOut.piece.width, sheetOut.piece.height, 96, base)
      if (alive) setStickerThumb(c ? c.toDataURL('image/png') : null)
    }, 300)
    return () => {
      alive = false
      clearTimeout(tm)
    }
  }, [sheetOut, decos, fillImage])

  // ความจุโดยประมาณ (มล.) ตามชนิดบรรจุภัณฑ์ — การ์ด/สติกเกอร์เป็นแผ่นแบน ไม่มีความจุ
  const capacityMl = useMemo(() => {
    if (isCard || isSticker) return null
    if (kind === 'pouch' && pouch) return pouchVolumeMl(W, H, pouch.depth3D, pouchStyle)
    if (kind === 'vessel' && vessel)
      return isTube && vessel.tube
        ? tubeVolumeMl(vessel.tube)
        : vesselVolumeMl(vessel.profile, vessel.rect)
    if (kind === 'box') {
      const averageWidth = templateId === TAPERED_LID_BOX_ID ? (W + taperedLidWidth(W)) / 2 : W
      return boxVolumeMl(averageWidth, D, H)
    }
    return null
  }, [kind, W, D, H, pouch, vessel, pouchStyle, isTube, isCard, isSticker, templateId])

  // imposition: กล่องแผ่นคลี่วางบนแผ่นใหญ่ได้กี่ชิ้น (ประเมินต้นทุน/สั่งวัสดุ)
  const sheet: Sheet =
    sheetId === 'custom'
      ? { id: 'custom', nameTh: 'กำหนดเอง', nameEn: 'Custom', w: customSheet.w, h: customSheet.h }
      : SHEET_PRESETS.find((s) => s.id === sheetId) ?? SHEET_PRESETS[0]
  const imposition = useMemo(
    () => (dieline ? computeImposition(dieline.width, dieline.height, sheet, { ...DEFAULT_OPT, gutter }) : null),
    [dieline, sheet.w, sheet.h, gutter],
  )

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  // sync สถานะปัจจุบันเข้างานที่เปิดอยู่ (หน่วงสั้นๆ กันเขียนถี่ตอนลาก slider)
  useEffect(() => {
    const t = setTimeout(() => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeId
            ? sameSpec(p.live, { template: templateId, materialId, W, D, H, handle })
              && p.qty === qty
              && p.fillColor === fillColor
              && p.fillImage === fillImage
              && (p.fillGrad ?? null) === fillGrad
              && (p.labelStyle ?? 'body') === labelStyle
              && p.neckH === neckH
              && p.shoulderH === shoulderH
              && p.rectDepth === rectDepth
              && Boolean(p.vesselPolygon) === vesselPolygon
              && (p.shoulderStyle ?? 'round') === shoulderStyle
              && sameLabelBox(p.labelBox, labelBox)
              && (p.capStyle ?? 'none') === capStyle
              && (p.capColor ?? null) === capColor
          && (p.bleed ?? BLEED_MM) === bleed
              && (p.pouchStyle ?? 'stand') === pouchStyle
              && Boolean(p.zipper) === zipper
              && samePouchAddons(p.pouchAddons, pouchAddons)
              && sameVents(p.vents, vents)
              && sameStickerCut(p.stickerCut, stickerCut)
              && p.decos === decos
              && p.history === history
              && p.histIdx === histIdx
                ? p
                : {
                    ...p,
                    live: { template: templateId, materialId, W, D, H, handle },
                    qty,
                    fillColor,
                    fillImage,
                    fillGrad: fillGrad ?? undefined,
                    labelStyle,
                    neckH,
                    shoulderH,
                    rectDepth,
                    vesselPolygon: vesselPolygon || undefined,
                    shoulderStyle,
                    labelBox,
                    capStyle,
                    capColor: capColor ?? undefined, bleed: bleed !== BLEED_MM ? bleed : undefined,
                    pouchStyle,
                    zipper,
                    pouchAddons,
                    vents,
                    stickerCut: storedStickerCut(stickerCut),
                    decos,
                    history,
                    histIdx,
                    updatedAt: Date.now(),
                  }
            : p,
        ),
      )
    }, 300)
    return () => clearTimeout(t)
  }, [history, histIdx, templateId, materialId, W, D, H, handle, qty, fillColor, fillImage, fillGrad, labelStyle, neckH, shoulderH, rectDepth, vesselPolygon, shoulderStyle, labelBox, capStyle, capColor, bleed, pouchStyle, zipper, pouchAddons, vents, stickerCut, decos, activeId])

  // local demo เขียน localStorage; cloud ส่ง active project เข้า durable IndexedDB/save queue
  useEffect(() => {
    if (cloud) {
      if (readOnly) return
      const active = projects.find((project) => project.id === activeId)
      if (active) void cloud.onProjectChange(active).catch(() => {
        // Cloud bridge exposes the durable-save error in its status indicator.
      })
      return
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify({ projects, activeId, showDims }))
    } catch {
      // storage เต็มหรือถูกปิดไว้ — ข้ามการ save เงียบๆ
    }
  }, [projects, activeId, showDims, storageKey, readOnly])

  // save จานสี (ใช้ร่วมทุกงาน)
  useEffect(() => {
    try {
      localStorage.setItem(PALETTE_KEY, JSON.stringify(palette))
    } catch {
      /* ข้าม */
    }
  }, [palette])

  // เพิ่มสีลงจาน (ใหม่สุดอยู่หน้า, ไม่ซ้ำ, สูงสุด 16)
  const saveSwatch = (hex: string) => {
    if (!isHex(hex)) return
    const c = hex.toLowerCase()
    setPalette((p) => [c, ...p.filter((x) => x !== c)].slice(0, 16))
  }

  // สีที่ใช้อยู่บนแบบ (แผงสี V2 แสดงต่อจากปุ่มดูดสี) — สูตรเดียวกับชุดสีในใบสเปก ไม่รวมสีฝาภาชนะ (อยู่แค่ภาพ 3D ไม่อยู่บนแบบ)
  // + ไล่สีที่ใช้อยู่เป็นวงไล่สีในแถวเดียวกันตามลำดับที่พบ (`paints`; กดแล้วใช้ไล่สีชุดนั้น — ผู้ใช้ขอ 4 ธ.ค. 2026)
  const usedColors = useMemo(() => designPalette({ decos, fillColor, fillImage, fillGrad, sort: 'order' }).paints, [decos, fillColor, fillImage, fillGrad])

  // ปิด popup 3D ด้วย Esc
  useEffect(() => {
    if (!expand3d) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpand3d(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expand3d])

  const play = () => {
    cancelAnimationFrame(raf.current)
    const t0 = performance.now()
    const dur = 3000
    const step = (now: number) => {
      const u = clamp((now - t0) / dur, 0, 1)
      setFold(u)
      if (u < 1) raf.current = requestAnimationFrame(step)
    }
    setFold(0)
    raf.current = requestAnimationFrame(step)
  }

  const liveSpec = (): CurrentSpec => ({ template: templateId, materialId, W, D, H, handle })

  const setSpec = (spec: CurrentSpec) => {
    setTemplateId(spec.template)
    setMaterialId(spec.materialId)
    const range = templateSizeRange(spec.template)
    setW(clamp(spec.W, range.min, range.maxW))
    setD(clamp(spec.D, 20, templateMaxD(spec.template, getMaterial(spec.materialId).foldable)))
    setH(clamp(spec.H, range.min, range.maxH))
    setHandle(spec.handle && getTemplate(spec.template).supportsHandle)
  }

  // --- undo/redo ของสถานะที่แก้ได้ ---
  const snapshot = (): EditSnapshot => ({
    templateId,
    materialId,
    W,
    D,
    H,
    handle,
    qty,
    fillColor,
    fillImage,
    fillGrad,
    labelStyle,
    neckH,
    shoulderH,
    rectDepth,
    vesselPolygon,
    shoulderStyle,
    labelBox,
    capStyle,
    capColor,
    bleed,
    pouchStyle,
    zipper,
    pouchAddons,
    vents,
    stickerCut,
    decos,
  })

  const endSizeEdit = () => { resizingArtwork.current = false }
  const sizeEditBoundary = decos.length ? endSizeEdit : undefined
  const recordEditUndo = () => {
    const before = snapshot()
    const recorded = lastSnap.current
    // Keep a preceding edit even if it is still waiting for the regular undo debounce.
    const pending = recorded && !sameSnap(recorded, before) ? [recorded, before] : [before]
    setUndoStack((stack) => [...stack, ...pending].slice(-50))
    setRedoStack([])
    skipCapture.current = true
  }
  const recordArtworkSizeEdit = () => {
    if (!decos.length) return
    if (!resizingArtwork.current) {
      recordEditUndo()
      resizingArtwork.current = true
    }
    skipCapture.current = true
  }
  const openLegacyArtworkPreview = () => {
    if (!artworkAnchorPanels || !canPreviewLegacyArtwork || aiBusy || projectBusy) return
    setLegacyArtworkPreview({ dieline, matches: previewLegacyArtworkMatches(decos, artworkAnchorPanels, dieline) })
  }
  const confirmLegacyArtworkMatches = (choices: ReadonlyMap<string, string>) => {
    setLegacyArtworkPreview(null)
    if (!legacyArtworkPreview || !showingLegacyArtworkPreview || aiBusy || projectBusy) return
    const next = applyLegacyArtworkMatches(decos, legacyArtworkPreview.matches, choices)
    if (next === decos) return
    endSizeEdit()
    recordEditUndo()
    setDecos(next)
  }
  const resizeArtworkForVessel = (box: BoxParams, shape: VesselShape = {}, style = labelStyle, material = mat) => {
    if (!decos.length) return
    const next = generateVessel(box, material, style, {
      neckH, shoulderH, shoulderStyle, label: labelNoRot, capStyle, rectDepth, polygon: vesselPolygon, ...shape,
    })
    recordArtworkSizeEdit()
    followArtwork(vesselRegions(next))
  }
  const resizeArtworkForPouch = (box: BoxParams, addons = pouchAddons) => {
    if (!decos.length || kind !== 'pouch') return
    const next = generatePouch(box, mat, { style: pouchStyle, zipper, addons })
    recordArtworkSizeEdit()
    followArtwork(pouchRegions(next))
  }
  const changeDimension = (axis: 'W' | 'D' | 'H', value: number) => {
    const box = { W, D, H, handle }
    if (box[axis] === value) return
    const next = { ...box, [axis]: value }
    if (kind === 'vessel') resizeArtworkForVessel(next)
    else if (kind === 'pouch') resizeArtworkForPouch(next)
    else {
      recordArtworkSizeEdit()
      resizeArtworkForBox(next)
    }
    if (axis === 'W') setW(value)
    else if (axis === 'D') setD(value)
    else setH(value)
  }
  // แบนเนอร์/โปสเตอร์: ตั้งกว้าง+สูงพร้อมกัน (ขนาดสำเร็จรูป/สลับแนว) — ลายที่ยึดแผงย่อ/ขยายตามแบบเดียวกับ changeDimension
  const changeSize = (nextW: number, nextH: number) => {
    if (nextW === W && nextH === H) return
    endSizeEdit()
    recordArtworkSizeEdit()
    resizeArtworkForBox({ W: nextW, D, H: nextH, handle })
    setW(nextW)
    setH(nextH)
    endSizeEdit()
  }
  // ปรับสูงตัวโดยตรึงคอ หรือปรับสูงคอโดยตรึงตัว
  const changeVesselHeight = (height: number, neck: number) => {
    const nextH = clamp(height + neck, 30, 300)
    if (H === nextH && neckH === neck) return
    resizeArtworkForVessel({ W, D, H: nextH, handle }, { neckH: neck })
    setNeckH(neck)
    setH(nextH)
  }
  const setBodyH = (value: number) => changeVesselHeight(value, neckEff)
  const setNeckLen = (value: number) => changeVesselHeight(bodyH, value)
  const changeShoulderHeight = (value: number) => {
    if (shoulderH === value) return
    resizeArtworkForVessel({ W, D, H, handle }, { shoulderH: value })
    setShoulderH(value)
  }
  const changeShoulderStyle = (style: ShoulderStyle) => {
    if (shoulderStyle === style) return
    endSizeEdit()
    resizeArtworkForVessel({ W, D, H, handle }, { shoulderStyle: style })
    setShoulderStyle(style)
    endSizeEdit()
  }
  const changeRectDepth = (value: number | undefined, polygon = vesselPolygon) => {
    if (rectDepth === value && vesselPolygon === polygon) return
    resizeArtworkForVessel({ W, D, H, handle }, { rectDepth: value, polygon })
    setRectDepth(value)
    setVesselPolygon(polygon)
  }
  const pickBodyShape = (shape: 'round' | 'rect' | 'polygon') => {
    endSizeEdit()
    changeRectDepth(shape === 'rect' ? rectDepth ?? defaultRectDepth(W, neckDiameter(W, D)) : undefined, shape === 'polygon')
    endSizeEdit()
  }
  const changeLabel = (label: LabelBox | undefined, style = labelStyle, discrete = false) => {
    if (labelStyle === style && sameLabelBox(labelBox, label)) return
    if (discrete) endSizeEdit()
    resizeArtworkForVessel({ W, D, H, handle }, {
      label: label?.rot === undefined ? label : { ...label, rot: undefined },
    }, style)
    setLabelBox(label)
    setLabelStyle(style)
    if (discrete) endSizeEdit()
  }

  // เก็บสถานะตั้งต้นทันทีเพื่อให้ย้อนการแก้ครั้งแรกได้ ส่วนการลาก slider/ลากลายรอให้ค่านิ่งก่อนลง undo
  useEffect(() => {
    const cur = snapshot()
    if (skipCapture.current || lastSnap.current === null) {
      skipCapture.current = false
      lastSnap.current = seenSnap.current = cur
      burstItems.current = absorbEdit.current = false
      return
    }
    // คำสั่งที่เปลี่ยนชุดชิ้นงาน (ทำสำเนา/ลบ/จัดกลุ่ม) แยกก้าวจากการแก้ก่อนและหลังเสมอ ไม่รอให้ค่านิ่ง
    const seen = seenSnap.current ?? lastSnap.current
    if (!sameSnap(seen, cur)) {
      const items = itemsChanged(seen.decos, cur.decos)
      if (absorbEdit.current && !items) absorbEdit.current = false
      else {
        const done = lastSnap.current
        if ((items || burstItems.current) && !sameSnap(done, seen)) {
          setUndoStack((s) => [...s.slice(-49), done])
          setRedoStack([])
          lastSnap.current = seen
        }
        burstItems.current = items
      }
      seenSnap.current = cur
    }
    const t = setTimeout(() => {
      if (lastSnap.current && !sameSnap(lastSnap.current, cur)) {
        const prev = lastSnap.current
        setUndoStack((s) => [...s.slice(-49), prev])
        setRedoStack([])
      }
      lastSnap.current = cur
      burstItems.current = false
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, templateId, materialId, W, D, H, handle, qty, fillColor, fillImage, fillGrad, labelStyle, neckH, shoulderH, rectDepth, vesselPolygon, shoulderStyle, labelBox, capStyle, capColor, bleed, pouchStyle, zipper, pouchAddons, vents, stickerCut, decos])

  const applySnapshot = (s: EditSnapshot) => {
    endSizeEdit()
    skipCapture.current = true
    setTemplateId(s.templateId)
    setMaterialId(s.materialId)
    setW(s.W)
    setD(s.D)
    setH(s.H)
    setHandle(s.handle)
    setQty(s.qty)
    setFillColor(s.fillColor)
    setFillImage(s.fillImage ?? null)
    setFillGrad(s.fillGrad ?? null)
    setLabelStyle(s.labelStyle ?? 'body')
    setNeckH(s.neckH)
    setShoulderH(s.shoulderH)
    setRectDepth(s.rectDepth)
    setVesselPolygon(s.vesselPolygon)
    setShoulderStyle(s.shoulderStyle ?? 'round')
    setLabelBox(s.labelBox)
    setCapStyle(s.capStyle ?? 'none')
    setCapColor(s.capColor ?? null)
    setBleed(s.bleed ?? BLEED_MM)
    setPouchStyle(s.pouchStyle ?? 'stand')
    setZipper(s.zipper ?? false)
    setPouchAddons(s.pouchAddons ?? {})
    setVents(s.vents ?? DEFAULT_VENTS)
    setStickerCut(s.stickerCut ?? DEFAULT_STICKER_CUT)
    setDecos(s.decos)
    if (s.projectHistory) {
      setHistory(s.projectHistory.history)
      setHistIdx(s.projectHistory.histIdx)
      setArtSnapshots(s.projectHistory.artSnapshots)
      setArtCurrentId(s.projectHistory.artCurrentId)
    }
    // คืนการเลือก (U4 รายงานถุงมัทฉะ): ชิ้นที่เลือกอยู่และยังมีในงาน + ชิ้นที่กลับมาจากการย้อน (ลบ/รวมรูปร่าง)
    // ย้อนข้ามผลของ AI ลายเปลี่ยนทั้งชุด = ไม่เลือกอะไร
    const had = new Set(decos.map((d) => d.id))
    setSelectedIds(s.projectHistory ? [] : expandGroups(s.decos, s.decos.filter((d) => !d.hidden && (had.has(d.id) ? selectedIds.includes(d.id) : !d.locked)).map((d) => d.id)))
  }

  const snapshotWithProjectHistory = (): EditSnapshot => ({
    ...snapshot(),
    projectHistory: { history, histIdx, artSnapshots, artCurrentId },
  })

  // การแก้ที่ยังรอลง undo (ภายใน 350 มส.): ย้อน = กลับไปก่อนการแก้นั้นก้าวเดียว ไม่ข้ามไปถึงก้าวก่อนหน้า
  const pendingFrom = () => {
    const last = lastSnap.current
    return last && !skipCapture.current && !sameSnap(last, snapshot()) ? last : null
  }

  const undo = () => {
    if (aiBusy) return
    const pending = pendingFrom()
    if (pending) {
      setRedoStack([snapshot()])
      applySnapshot(pending)
      return
    }
    if (undoStack.length === 0) return
    const prev = undoStack[undoStack.length - 1]
    setRedoStack((r) => [...r, prev.projectHistory ? snapshotWithProjectHistory() : snapshot()])
    setUndoStack((u) => u.slice(0, -1))
    applySnapshot(prev)
  }

  const redo = () => {
    if (aiBusy || redoStack.length === 0 || pendingFrom()) return
    const next = redoStack[redoStack.length - 1]
    setUndoStack((u) => [...u, next.projectHistory ? snapshotWithProjectHistory() : snapshot()])
    setRedoStack((r) => r.slice(0, -1))
    applySnapshot(next)
  }

  // ขนาดจากประวัติ/AI ของกล่องแบบเดิม → ลายตามแผงเหมือนปรับช่องขนาดเอง
  const followSpec = (s: CurrentSpec) => {
    const m = getMaterial(s.materialId)
    if (kind === 'box' && s.template === templateId && packKind(m) === 'box') resizeArtworkForBox({ W: s.W, D: s.D, H: s.H, handle: s.handle }, m)
  }
  const applySpec = (spec: AiBoxSpec, label: string) => {
    const applied: CurrentSpec = {
      template: spec.template,
      materialId: spec.materialId,
      W: clamp(spec.W, templateSizeRange(spec.template).min, templateSizeRange(spec.template).maxW),
      D: clamp(spec.D, 20, templateMaxD(spec.template, getMaterial(spec.materialId).foldable)),
      H: clamp(spec.H, templateSizeRange(spec.template).min, templateSizeRange(spec.template).maxH),
      handle: spec.handle && getTemplate(spec.template).supportsHandle,
    }
    // เก็บเวอร์ชัน: ตัด redo tail, เก็บสถานะก่อนหน้า (ตั้งต้น/ปรับเอง) ถ้ายังไม่ถูกเก็บ
    const live = liveSpec()
    const h = history.slice(0, histIdx + 1)
    if (h.length === 0) h.push({ label: t('แบบตั้งต้น', 'Original'), spec: live })
    else if (!sameSpec(h[h.length - 1].spec, live)) h.push({ label: t('ปรับเองด้วยมือ', 'Manual edits'), spec: live })
    h.push({
      label,
      spec: applied,
      ai: {
        assumptions: spec.assumptions,
        layoutNote: spec.layoutNote,
        reasoning: spec.reasoning,
      },
    })
    if (h.length > MAX_HISTORY) h.splice(0, h.length - MAX_HISTORY)
    setHistory(h)
    setHistIdx(h.length - 1)

    // งานที่ยังใช้ชื่ออัตโนมัติ ("งาน N") ตั้งชื่อตาม prompt แรกให้เลย
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeId && /^(งาน|Project) \d+$/.test(p.name) && label
          ? { ...p, name: label.slice(0, 40) }
          : p,
      ),
    )

    followSpec(applied)
    setSpec(applied)
    if (getMaterial(applied.materialId).foldable) play()
    else setFold(1)
  }

  const restoreVersion = (i: number) => {
    const v = history[i]
    if (!v || aiBusy) return
    cancelAnimationFrame(raf.current)
    setHistIdx(i)
    followSpec(v.spec)
    setSpec(v.spec)
    setFold(1)
  }

  const clearHistory = () => {
    if (aiBusy) return
    if (!window.confirm(t('ลบประวัติเวอร์ชันทั้งหมด? (แบบปัจจุบันยังอยู่)', 'Clear all version history? (The current design stays.)'))) return
    setHistory([])
    setHistIdx(-1)
  }

  // --- จัดการหลายงาน (navbar) ---

  const flushInto = (list: Project[]): Project[] =>
    list.map((p) =>
      p.id === activeId
        ? sameSpec(p.live, liveSpec())
          && p.qty === qty
          && p.fillColor === fillColor
          && p.fillImage === fillImage
              && (p.fillGrad ?? null) === fillGrad
          && (p.labelStyle ?? 'body') === labelStyle
          && p.neckH === neckH
          && p.shoulderH === shoulderH
          && p.rectDepth === rectDepth
          && Boolean(p.vesselPolygon) === vesselPolygon
          && (p.shoulderStyle ?? 'round') === shoulderStyle
          && sameLabelBox(p.labelBox, labelBox)
          && (p.capStyle ?? 'none') === capStyle
          && (p.capColor ?? null) === capColor
          && (p.bleed ?? BLEED_MM) === bleed
          && (p.pouchStyle ?? 'stand') === pouchStyle
          && Boolean(p.zipper) === zipper
          && samePouchAddons(p.pouchAddons, pouchAddons)
          && sameVents(p.vents, vents)
          && sameStickerCut(p.stickerCut, stickerCut)
          && p.decos === decos
          && p.history === history
          && p.histIdx === histIdx
            ? p
            : { ...p, live: liveSpec(), qty, fillColor, fillImage, fillGrad: fillGrad ?? undefined, labelStyle, neckH, shoulderH, rectDepth, vesselPolygon: vesselPolygon || undefined, shoulderStyle, labelBox, capStyle, capColor: capColor ?? undefined, bleed: bleed !== BLEED_MM ? bleed : undefined, pouchStyle, zipper, pouchAddons, vents, stickerCut: storedStickerCut(stickerCut), decos, history, histIdx, updatedAt: Date.now() }
        : p,
    )

  const openProject = (p: Project) => {
    cancelAnimationFrame(raf.current)
    endSizeEdit()
    setLegacyArtworkPreview(null)
    followMemory.current.clear()
    // สลับงาน = ไม่ใช่การแก้ที่ควร undo — ล้างสแตกและข้ามการบันทึกครั้งนี้
    skipCapture.current = true
    setUndoStack([])
    setRedoStack([])
    setActiveId(p.id)
    setSpec(p.live)
    setQty(p.qty)
    setFillColor(p.fillColor)
    setFillImage(p.fillImage ?? null)
    setFillGrad(p.fillGrad ?? null)
    setLabelStyle(p.labelStyle ?? 'body')
    setNeckH(p.neckH)
    setShoulderH(p.shoulderH)
    setRectDepth(p.rectDepth)
    setVesselPolygon(Boolean(p.vesselPolygon))
    setShoulderStyle(p.shoulderStyle ?? 'round')
    setLabelBox(p.labelBox)
    setCapStyle(p.capStyle ?? 'none')
    setCapColor(p.capColor ?? null)
    setBleed(p.bleed ?? BLEED_MM)
    setPouchStyle(p.pouchStyle ?? 'stand')
    setZipper(p.zipper ?? false)
    setPouchAddons(p.pouchAddons ?? {})
    setVents(p.vents ?? DEFAULT_VENTS)
    setStickerCut(p.stickerCut ?? DEFAULT_STICKER_CUT)
    setDecos(p.decos)
    setSelectedIds([])
    setHistory(p.history)
    setHistIdx(p.histIdx)
    setFold(1)
  }

  // งานที่เปิดอยู่รวมการแก้ที่ยังรอ debounce — closure ของ render ล่าสุดเสมอ
  const flushLatestRef = useRef<() => Project | null>(() => null)
  flushLatestRef.current = () => flushInto(projects).find((project) => project.id === activeId) ?? null
  useEffect(() => {
    if (readOnly || !cloud?.registerFlush) return
    return cloud.registerFlush(() => flushLatestRef.current())
    // registerFlush is stable for the lifetime of a cloud workspace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud?.registerFlush, readOnly])

  useEffect(() => {
    if (!cloud) return
    return cloud.subscribeRemoteProject((project) => {
      setProjects([project])
      openProject(project)
    })
    // subscribeRemoteProject is stable for the lifetime of a cloud workspace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud?.subscribeRemoteProject])

  const switchProject = async (id: string) => {
    if (id === activeId || aiBusy || projectBusy) return
    if (cloud) {
      const current = flushInto(projects).find((project) => project.id === activeId)
      if (!current) return
      startProjectOperation('switch')
      try {
        const target = await cloud.switchProject(current, id)
        setProjects([target])
        openProject(target)
      } catch (error) {
        window.alert(error instanceof Error ? error.message : t('เปิดงานไม่สำเร็จ', 'Could not open the project'))
      } finally {
        setProjectOperation(null)
      }
      return
    }
    const target = projects.find((p) => p.id === id)
    if (!target) return
    setProjects((prev) => flushInto(prev))
    openProject(target)
  }

  const promptNewProject = () => {
    if (aiBusy || projectBusy || (cloud && !cloud.online)) return
    setNameModal({
      title: t('ตั้งชื่องานใหม่', 'Name the new project'),
      value: `${t('งาน', 'Project')} ${(cloud?.items.length ?? projects.length) + 1}`,
      onOk: (name) => {
        // งานใหม่เริ่มมุมมอง 3D แบบเบา: ปิดป้ายขนาดและแสงสด
        setShowDims3d(false)
        setVivid3d(false)
        if (cloud) {
          const current = flushInto(projects).find((project) => project.id === activeId)
          if (!current) return
          startProjectOperation('create')
          void cloud.createProject(current, name).then((created) => {
            setProjects([created])
            openProject(created)
          }).catch((error: unknown) => {
            window.alert(error instanceof Error ? error.message : t('สร้างงานไม่สำเร็จ', 'Could not create the project'))
          }).finally(() => setProjectOperation(null))
          return
        }
        const p = freshProject(projects.length + 1, t('งาน', 'Project'))
        p.name = name.slice(0, 60) || p.name
        setProjects((prev) => [...flushInto(prev), p])
        openProject(p)
      },
    })
  }

  const newProject = () => {
    if (aiBusy || projectBusy || (cloud && !cloud.online)) return
    if (isV2 && hasDesignWork(decos, fillImage, fillColor)) {
      setConfirmNewProject(true)
      return
    }
    promptNewProject()
  }

  const deleteProject = (id: string) => {
    if (aiBusy || projectBusy || (cloud && !cloud.online)) return
    const victim = cloud?.items.find((project) => project.id === id) ?? projects.find((p) => p.id === id)
    if (!victim) return
    // แบบที่มีสิทธิ์ดาวน์โหลดแล้ว: สิทธิ์ผูกกับ id ของงาน — ลบแล้วหายถาวร (สำเนา/นำเข้าใหม่ได้ id ใหม่ ไม่ได้สิทธิ์ตาม)
    // สิทธิ์ยังโหลดไม่ได้ → เตือนแบบมีเงื่อนไข ไม่ถือว่า "ไม่ได้ซื้อ"
    if (!window.confirm(deleteProjectConfirmText(victim.name, designLicenseOf(id), t))) return
    if (cloud) {
      const current = flushInto(projects).find((project) => project.id === activeId)
      if (!current) return
      startProjectOperation('delete')
      void cloud.deleteProject(current, id).then((next) => {
        setProjects([next])
        if (next.id !== activeId) openProject(next)
      }).catch((error: unknown) => {
        window.alert(error instanceof Error ? error.message : t('ลบงานไม่สำเร็จ', 'Could not delete the project'))
      }).finally(() => setProjectOperation(null))
      return
    }
    let rest = projects.filter((p) => p.id !== id)
    if (rest.length === 0) rest = [freshProject(1, t('งาน', 'Project'))]
    setProjects(rest)
    if (id === activeId) openProject(rest[rest.length - 1])
  }

  const renameActive = (name: string) => {
    const n = name.trim().slice(0, 60)
    if (!n || aiBusy) return
    setProjects((prev) => prev.map((p) => (p.id === activeId ? { ...p, name: n } : p)))
  }

  const renameProject = () => {
    if (aiBusy) return
    const cur = projects.find((p) => p.id === activeId)
    setNameModal({
      title: t('ตั้งชื่องาน', 'Rename project'),
      value: cur?.name ?? '',
      onOk: renameActive,
    })
  }

  // --- ส่งออก/นำเข้างานเป็นไฟล์ .genpkg.json (สำรอง/ย้ายเครื่อง/ส่งให้ลูกค้าเปิดต่อ) ---

  const exportProject = () => {
    if (aiBusy) return
    // flushInto ให้ได้สถานะล่าสุดที่ยังไม่ทันเขียนเข้า projects (debounce 300ms)
    const cur = flushInto(projects).find((p) => p.id === activeId)
    if (!cur) return
    // ตั้งชื่อไฟล์ตามชื่องาน (ไม่ใช้ saveFile ที่ตั้งชื่อตามสเปกกล่อง)
    const blob = new Blob([serializeProject(cur)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = projectFileName(cur.name)
    a.click()
    URL.revokeObjectURL(url)
  }

  const importProject = async (file: File | undefined) => {
    if (!file || aiBusy || projectBusy || (cloud && !cloud.online)) return
    let res
    try {
      res = parseProjectFile(await file.text(), lang)
    } catch {
      window.alert(t('อ่านไฟล์ไม่สำเร็จ', 'Could not read the file'))
      return
    }
    if (!res.ok) {
      window.alert(t(`นำเข้าไม่สำเร็จ: ${res.error}`, `Import failed: ${res.error}`))
      return
    }
    if (cloud) {
      const current = flushInto(projects).find((project) => project.id === activeId)
      if (!current) return
      startProjectOperation('import')
      try {
        const imported = await cloud.importProject(current, res.project)
        setProjects([imported])
        openProject(imported)
      } catch (error) {
        window.alert(error instanceof Error ? error.message : t('นำเข้างานขึ้น cloud ไม่สำเร็จ', 'Could not import the project to the cloud'))
        return
      } finally {
        setProjectOperation(null)
      }
      if (res.warnings.length) {
        window.alert(t(`นำเข้าสำเร็จ แต่มีการปรับข้อมูลบางส่วน:\n• ${res.warnings.join('\n• ')}`, `Imported, but some data was adjusted:\n• ${res.warnings.join('\n• ')}`))
      }
      return
    }
    // บันทึกงานที่เปิดอยู่ก่อน แล้วเพิ่มงานที่นำเข้าเป็นงานใหม่ (ไม่ทับของเดิม) และสลับไป
    setProjects((prev) => [...flushInto(prev), res.project])
    openProject(res.project)
    if (res.warnings.length) {
      window.alert(t(`นำเข้าสำเร็จ แต่มีการปรับข้อมูลบางส่วน:\n• ${res.warnings.join('\n• ')}`, `Imported, but some data was adjusted:\n• ${res.warnings.join('\n• ')}`))
    }
  }

  const changeTemplate = (id: string) => {
    cancelAnimationFrame(raf.current)
    setTemplateId(id)
    const tp = getTemplate(id)
    setW(tp.defaults.W)
    setD(tp.defaults.D)
    setH(tp.defaults.H)
    if (!tp.supportsHandle) setHandle(false)
    if (mat.foldable) play()
  }

  // ตอนยังไม่เริ่มงาน → ตั้งขนาดมาตรฐาน + ล้างทรงขวด/ฉลากที่ตั้งเอง (มีลาย/รูปพื้นแล้วคงขนาดเดิม ลายจะได้ไม่หลุดตำแหน่ง)
  const applyStdSize = (sz: StdSize | null) => {
    if (!sz || !isFreshWork(decos, fillImage)) return
    setW(sz.W)
    setD(sz.D)
    setH(sz.H)
    setNeckH(undefined)
    setShoulderH(undefined)
    setLabelBox(undefined)
  }
  // สลับประเภทงาน: กล่อง = ค่าเริ่มต้นของ template; ภาชนะ = ตามวัสดุที่จะใช้; ถุง = ตามรูปแบบถุงปัจจุบัน
  const resetKindSize = (k: 'box' | 'vessel' | 'pouch', matId = materialId) =>
    applyStdSize(k === 'box' ? getTemplate(templateId).defaults : standardSizeFor(matId, pouchStyle, k))

  const changeMaterial = (id: string) => {
    cancelAnimationFrame(raf.current)
    // สลับวัสดุภาชนะ (PET ↔ แก้ว ↔ กระป๋อง) ตอนยังไม่เริ่มงาน → ขนาดมาตรฐานของวัสดุนั้น (ขวด 500 มล. ≠ กระป๋อง 330 มล.)
    const m = getMaterial(id)
    if (kind === 'box' && id !== materialId && packKind(m) === 'box') resizeArtworkForBox({ W, D, H, handle }, m)
    else if (kind === 'vessel' && id !== materialId && !isTube && packKind(m) === 'vessel' && m.form !== 'tube') {
      const body = canRectBottle(id) ? {} : { rectDepth: undefined, polygon: false }
      const label = vessel && !isFreshWork(decos, fillImage)
        ? keepLabelBox(vessel, labelBox, generateVessel({ W, D, H, handle }, m, labelStyle, {
          neckH, shoulderH, shoulderStyle, capStyle, rectDepth, polygon: vesselPolygon, ...body, label: { w: labelBox?.w },
        }))
        : labelBox
      resizeArtworkForVessel({ W, D, H, handle }, { ...body, label: label?.rot === undefined ? label : { ...label, rot: undefined } }, labelStyle, m)
      setLabelBox(label)
    }
    if (id !== materialId && kind === 'vessel' && !isTube && packKind(m) === 'vessel' && m.form !== 'tube') {
      applyStdSize(standardSizeFor(id, pouchStyle, 'vessel'))
    }
    setMaterialId(id)
    if (!m.foldable) setFold(1)
    if (!canRectBottle(id)) {
      setRectDepth(undefined)
      setVesselPolygon(false)
    }
  }
  const changePouchStyle = (s: PouchStyle) => {
    if (s !== pouchStyle) applyStdSize(standardSizeFor(materialId, s, 'pouch'))
    setPouchStyle(s)
  }

  // สลับประเภทงาน/รูปแบบบรรจุภัณฑ์/รูปแบบถุง: ยังไม่มีงานตกแต่ง → สลับในงานนี้ทันที (`apply`); มีแล้ว (แม้ชิ้นเดียว/แค่สีพื้น)
  // → ถามก่อน: ยืนยัน = บันทึกงานนี้ไว้ตามเดิมแล้วเปิดชิ้นงานใหม่ตาม `target` ที่ไม่มีการตั้งค่า/การตกแต่งของงานเก่าเลย
  const guardedSwitch = (target: NewWorkTarget, apply: () => void) => {
    if (!hasDesignWork(decos, fillImage, fillColor)) {
      apply()
      return
    }
    setSwitchGuard(target)
  }
  const startNewWork = (target: NewWorkTarget) => {
    setSwitchGuard(null)
    if (aiBusy || projectBusy) return
    if (cloud && !cloud.online) {
      window.alert(t('ต้องออนไลน์ก่อนเริ่มชิ้นงานใหม่', 'You need to be online to start a new piece'))
      return
    }
    // งานใหม่เริ่มมุมมอง 3D แบบเบาเหมือน "สร้างงาน" + แบบจาก AI ของงานเก่าไม่ตามมา
    setShowDims3d(false)
    setVivid3d(false)
    setArtSnapshots([])
    setArtCurrentId(null)
    const seed = freshProjectFor((cloud?.items.length ?? projects.length) + 1, target, t('งาน', 'Project'))
    if (cloud) {
      const current = flushInto(projects).find((project) => project.id === activeId)
      if (!current) return
      startProjectOperation('create')
      void cloud.createProject(current, seed.name, seed).then((created) => {
        setProjects([created])
        openProject(created)
      }).catch((error: unknown) => {
        window.alert(error instanceof Error ? error.message : t('สร้างงานไม่สำเร็จ', 'Could not create the project'))
      }).finally(() => setProjectOperation(null))
      return
    }
    setProjects((prev) => [...flushInto(prev), seed])
    openProject(seed)
  }

  const replaceModel = (target: NewWorkTarget) => {
    if (aiBusy || projectBusy || (cloud && !cloud.online)) return
    const current = flushInto(projects).find((project) => project.id === activeId)
    if (!current) return
    const previousEdit = snapshotWithProjectHistory()
    const replacement = { ...freshProjectFor(1, target, t('งาน', 'Project')), id: current.id, name: current.name }
    setSwitchGuard(null)
    setShowDims3d(false)
    setVivid3d(false)
    setArtSnapshots([])
    setArtCurrentId(null)
    openProject(replacement)
    setUndoStack([...undoStack.slice(-49), previousEdit])
  }

  // ชื่อไฟล์ที่ดาวน์โหลด = ชื่องาน (แก้ได้ในหน้าส่งออก — ผู้ใช้แจ้ง 11 ธ.ค. 2026; เดิมใช้สเปก template_WxDxH_วัสดุ)
  const saveFile = (data: BlobPart, mime: string, ext: string, name = safeFileBase(activeName, `${templateId}_${W}x${D}x${H}_${mat.id}`)) => {
    const blob = new Blob([data], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}.${ext}`
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadSVG = async () => {
    if (!dieline) return
    const white = await whiteInkForExport()
    await loadImageStyles(decos) // ขอบสติกเกอร์/เงาของรูปต้องอ่านพิกเซลจริง
    const printed = await bakeImageTones(decos)
    // แผ่นหลายดวง: ไม่ใส่เส้นเผื่อตัด 3 มม. ของดวงเดียว (ดวงเรียงชิดกันตามกติกาเว้น 2 มม. อยู่แล้ว)
    saveFile(
      dielineSVGString(exportDieline, showDims, printed, sheetOut ? null : guides, fillColor, fillImage, sheetOut, white, await finishPlatesForExport(), fillGrad),
      'image/svg+xml',
      'svg',
    )
  }

  // แบนเนอร์โซเชียลมีเดีย: ภาพ PNG/JPG พิกเซลตรงขนาดแบนเนอร์ (1 px = 0.25 มม.) — ลายแบบที่เห็นบนจอ (รวมชิ้นฟอยล์เป็นสีโลหะ)
  const downloadBannerImage = async (format: 'png' | 'jpeg') => {
    if (!dieline) return
    const base = fillImage ? { dieline, fillImage } : fillColor || fillGrad ? { dieline, fillColor, fillGrad } : null
    const art = await renderArtworkCanvas(decos, dieline.width, dieline.height, BANNER_DPI, base, 'preview')
    const out = document.createElement('canvas')
    out.width = bannerPx(dieline.width)
    out.height = bannerPx(dieline.height)
    const ctx = out.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = fillColor ?? '#ffffff'
    ctx.fillRect(0, 0, out.width, out.height)
    if (art) ctx.drawImage(art, 0, 0, out.width, out.height)
    const blob = await new Promise<Blob | null>((res) => out.toBlob(res, `image/${format}`, 0.92))
    if (blob) saveFile(blob, `image/${format}`, format === 'png' ? 'png' : 'jpg', safeFileBase(activeName, `banner_${out.width}x${out.height}`))
  }

  // DXF คือไฟล์ที่โรงทำมีดไดคัทใช้จริง — มีแต่เลเยอร์ CUT/CREASE ไม่มีเส้นบอกขนาด
  const downloadDXF = () => {
    if (!dieline) return
    saveFile(dielineDXFString(exportDieline), 'application/dxf', 'dxf')
  }

  // PDF สเกล 1:1 สำหรับพิมพ์ตรวจ/ส่งโรงงาน — เลเยอร์ปิด-เปิดได้ใน Acrobat
  // ลายฝังเป็นภาพตาม dpi ที่เลือกในแผงส่งออก (ค่าเริ่มต้น 150; ไทยได้ ไม่ต้องฝังฟอนต์) ใต้เส้น cut/crease
  // ext 'ai' = ไฟล์ Illustrator: เนื้อหาเป็น PDF ชุดเดียวกัน (Illustrator เปิด .ai แบบ PDF-compatible ได้ตรง ๆ)
  // เลเยอร์ artwork/cut/crease/dims ยังแยกให้แก้ต่อ
  // ขนาดแผ่นที่ฝังภาพลาย (มม.) = แผ่นสติกเกอร์ทั้งแผ่น หรือแผ่นคลี่
  const exportSheetMm = () => (sheetOut ? { w: sheetOut.layout.sheet.w, h: sheetOut.layout.sheet.h } : dieline ? { w: dieline.width, h: dieline.height } : null)
  const exportArtDpi = () => {
    const mm = exportSheetMm()
    return mm ? effectiveExportDpi(exportDpiPref, mm.w, mm.h) : exportDpiPref
  }
  const downloadPDF = async (ext: 'pdf' | 'ai' = 'pdf') => {
    if (!dieline) return
    let art
    // รูปพื้น/สีพื้น baked เข้า raster เป็นชั้นล่างสุด — ภาพลายเป็น JPEG ทึบ ถ้าไม่ bake สีพื้นลงไป
    // พื้นขาวของภาพจะทับเลเยอร์สีพื้นเวกเตอร์ข้างใต้จนสีพื้นหายจาก PDF
    const base = fillImage ? { dieline, fillImage } : fillColor || fillGrad ? { dieline, fillColor, fillGrad } : null
    // 'print' = เพลต CMYK: ชิ้นฟอยล์ไม่อยู่ในภาพลาย (ไปอยู่เพลต spot ของตัวเอง)
    // ความละเอียดที่ผู้ใช้เลือก ลดลงเองถ้าแผ่น (ทั้งแผ่นสติกเกอร์) ใหญ่เกินเพดาน canvas
    const dpi = exportArtDpi()
    let canvas = await renderArtworkCanvas(decos, dieline.width, dieline.height, dpi, base, 'print')
    if (canvas && sheetOut) {
      // แผ่นหลายดวง: วางภาพลายดวงเดียวซ้ำตามตำแหน่ง (หมุนตามแผน) คลิปกรอบเส้นตัด + เผื่อสี
      const sc = dpi / 25.4
      const { layout, piece } = sheetOut
      const sheetC = document.createElement('canvas')
      sheetC.width = Math.round(layout.sheet.w * sc)
      sheetC.height = Math.round(layout.sheet.h * sc)
      const ctx = sheetC.getContext('2d')
      if (ctx) {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, sheetC.width, sheetC.height)
        const c = artClipBox(cutBox(piece))
        for (const pl of layout.placements) {
          ctx.save()
          ctx.scale(sc, sc)
          ctx.translate(pl.tx, pl.ty)
          if (pl.rot) ctx.rotate(Math.PI / 2)
          ctx.beginPath()
          ctx.rect(c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0)
          ctx.clip()
          ctx.drawImage(canvas, 0, 0, piece.width, piece.height)
          ctx.restore()
        }
        canvas = sheetC
      }
    }
    if (canvas) {
      const b64 = canvas.toDataURL('image/jpeg', 0.92).split(',')[1]
      const bin = atob(b64)
      const jpeg = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i)
      art = { jpeg, w: canvas.width, h: canvas.height }
    }
    saveFile(
      dielinePDFBytes(
        exportDieline,
        showDims,
        art,
        sheetOut ? null : guides,
        // ไล่สีพื้นอยู่ในภาพลาย (raster) แล้ว — เลเยอร์สีพื้นเวกเตอร์ทึบจะขัดกับไล่สี
        fillImage || fillGrad ? null : fillColor,
        await whiteInkForExport(),
        // ป้ายบอกขนาดภาษาไทย (ฉลาก/ถุง) → ภาพ 1 บิต — Helvetica ใน PDF ไม่มีอักษรไทย
        showDims
          ? await renderDimTextMasks(exportDieline.dims.map((m) => m.label), dimTextSize(exportDieline.width, exportDieline.height))
          : null,
        pdfSpots(await finishPlatesForExport()),
      ),
      'application/pdf',
      ext,
    )
  }
  const downloadAI = () => downloadPDF('ai')

  // เลือกได้หลายชิ้น — เมื่อเลือกชิ้นเดียวจึงโชว์แผงแก้ไขรายชิ้น; หลายชิ้นโชว์แผงหลายชิ้น
  const multi = selectedIds.length > 1
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null
  const selected = selectedId ? decos.find((d) => d.id === selectedId) ?? null : null
  // ช่อง X/Y = มุมซ้ายบนของกรอบที่ตาเห็นหลังหมุน ไม่ใช่กรอบก่อนหมุน (U25)
  const selectedBox = (selected && rotatedSelectionBounds([selected], [selected.id])) ?? { x0: 0, y0: 0 }
  const selIdx = selected ? decos.findIndex((d) => d.id === selectedId) : -1
  // ลบพื้นหลังได้: รูป raster ที่ผู้ใช้ใส่เอง (ไม่ใช่ SVG/ลายจากไลบรารี) และไม่ล็อก; cloud ต้องออนไลน์ (รูปใหม่ต้องอัปโหลดตอนบันทึก)
  const canEditImages = !(cloud && !cloud.online)
  const bgRemovable = (d: Deco | null): d is ImageEl => !!d && d.type === 'image' && !d.preset && !d.locked && !isVectorSrc(d.src)

  // เลือกชิ้น (พร้อมทั้งกลุ่มของมัน) — additive = Shift/Ctrl คลิกเพื่อสลับเข้า/ออกชุดเลือก
  const selectDeco = (id: string | null, additive = false) => {
    if (id === null) {
      setSelectedIds([])
      return
    }
    setGroups((g) => (g.props ? g : { ...g, props: true })) // คลิกเลือก = เปิดกลุ่มปรับแต่งให้เห็นเครื่องมือ
    const grp = expandGroups(decos, [id])
    setSelectedIds((cur) => {
      if (!additive) return grp
      const all = grp.every((g) => cur.includes(g))
      return all ? cur.filter((x) => !grp.includes(x)) : [...new Set([...cur, ...grp])]
    })
  }
  // แถวสมาชิกกลุ่มในเลเยอร์ = เฉพาะชิ้นนั้น (หัวกลุ่ม = ทั้งกลุ่ม) — U15 รายงาน ai-pilot รอบ 3
  const selectOnly = (id: string, additive = false) => {
    setGroups((g) => (g.props ? g : { ...g, props: true }))
    setSelectedIds((cur) => (!additive ? [id] : cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  }
  // ลากคลุมเลือก: ขยายเป็นทั้งกลุ่มของแต่ละชิ้น; additive (Shift/โหมดเลือกหลายรายการ) = เพิ่มเข้าชุดเดิม
  const selectMany = (ids: string[], additive: boolean) => {
    const grp = expandGroups(decos, ids)
    if (grp.length) setGroups((g) => (g.props ? g : { ...g, props: true }))
    setSelectedIds((cur) => (additive ? [...new Set([...cur, ...grp])] : grp))
  }
  // V2 แผง "เติมสีพื้นหลัง" เปิดอยู่แล้วคลิกชิ้นบนแบบ → แผงของชิ้นนั้นเอง (ผู้ใช้ขอ 23 ธ.ค. 2026): ข้อความ/รูปทรง/เส้น = แผงสี, รูป = แผงรูป,
  // ที่เหลือ (ตารางโภชนาการ/หลายชิ้น) = แถบตกแต่ง — ตั้งแค่เครื่องมือ ไม่เปิดแผงที่ผู้ใช้ซ่อนไว้และไม่ปิด Copilot
  const leaveBackgroundPanel = (ids: string[], additive: boolean) => {
    if (!isV2 || v2Tool !== 'background' || !ids.length) return
    const next = new Set([...(additive ? selectedIds : []), ...expandGroups(decos, ids)])
    const only = next.size === 1 ? decos.find((d) => next.has(d.id)) : undefined
    if (only?.type === 'text' || only?.type === 'shape' || only?.type === 'path') {
      setV2ColorTarget('fill')
      setV2Tool('color')
    } else setV2Tool(only?.type === 'image' ? 'images' : 'elements')
  }
  const isSelected = (id: string) => selectedIds.includes(id)
  const currentAi = histIdx >= 0 ? history[histIdx]?.ai : undefined

  const activeName = projects.find((p) => p.id === activeId)?.name ?? t('งาน', 'Project')

  // ใบสรุปสเปกสำหรับส่งโรงงานขอราคา — รวมจำนวน + สิ่งที่ AI สันนิษฐาน + หน้าตารางรหัสสีที่ใช้ในงาน (ทุกชนิดงาน)
  const downloadSpecSheet = async () => {
    if (!dieline) return
    const bytes = await specSheetPDFBytes({
      lang,
      projectName: activeName,
      templateNameTh:
        kind === 'box'
          ? t(template.nameTh, template.nameEn)
          : kind === 'pouch'
            ? (() => {
                const st = POUCH_STYLES.find((s) => s.id === pouchStyle)
                return `${st ? t(st.nameTh, st.nameEn) : t('ถุงฟิล์ม', 'Film pouch')} — ${t(mat.nameTh, mat.nameEn)}`
              })()
            : t(`ภาชนะ ${t(mat.nameTh, mat.nameEn)} + ฉลากพันรอบ`, `${mat.nameEn} container + wrap label`),
      materialNameTh: t(mat.nameTh, mat.nameEn),
      materialLabel: showNeck ? vesselMatLabel : undefined,
      materialThickness: mat.thickness,
      W,
      D: neckD,
      H,
      qty,
      handle,
      vents: kind === 'box' && template.supportsVents ? vents : undefined,
      assumptions: currentAi?.assumptions ?? [],
      layoutNote: currentAi?.layoutNote ?? '',
      reasoning: currentAi?.reasoning ?? '',
      dieline,
      decos,
      fillColor,
      fillImage,
      fillGrad,
      finishes: finishGroups(decos).map((g) => t(`${g.def.nameTh} (${g.items.length} ชิ้น) · เพลต ${g.def.spot}`, `${g.def.nameEn} (${g.items.length} item(s)) · plate ${g.def.spot}`)),
      palette: designPalette({
        decos,
        fillColor,
        fillImage,
        fillGrad,
        // ฝาภาชนะ (ภาพ 3D) — หลอดครีมใช้ capStyle เป็นทรงฝาและมีฝาเสมอ
        capColor: kind === 'vessel' && (capStyle !== 'none' || isTubeMat(mat)) ? capShown : null,
      }),
    })
    saveFile(bytes, 'application/pdf', 'spec.pdf')
  }

  // ดาวน์โหลดไฟล์ผลิต (ใบสเปก/DXF/PDF/SVG) ผ่านด่านสิทธิ์: local → ทำทันที; cloud → authorizeExport ก่อนเสมอ
  // (server ตัดสิน; Pro ได้ license อัตโนมัติ) → ไม่มีสิทธิ์ (402 PAYMENT_REQUIRED) → เปิด paywall รายแบบ
  // แล้วทำต่อหลังชำระ/จำลองการชำระ; .genpkg.json (exportProject) ไม่ผ่านด่านนี้โดยเจตนา
  // คืน true เมื่อสร้างไฟล์จริง (false = เปิด paywall/ไม่มีสิทธิ์/ออฟไลน์/ผิดพลาด) — toast ของหน้าส่งออกใช้บอกเสร็จสิ้น
  const gatedDownload = async (run: () => void | Promise<void>, format?: ExportFormat): Promise<boolean> => {
    if (!cloud) {
      await run()
      return true
    }
    // SVG/AI เฉพาะ Pro: รู้สิทธิ์แล้วว่าไม่ใช่ Pro → เปิดหน้าสมัคร Pro เลย (server ยังตรวจซ้ำด้านล่างเสมอ)
    if (isProOnlyExport(format) && entitlementsStatus === 'ready' && !isProPlan) {
      if (readOnly) window.alert(t('ไฟล์ SVG / AI ต้องใช้แพ็กเกจ Pro ของพื้นที่งาน', 'SVG / AI downloads require a Pro workspace'))
      else setPaywall({ kind: 'pro', after: run, proOnly: true })
      return false
    }
    // ขอสิทธิ์จาก server ไม่ได้ขณะออฟไลน์ — ปุ่มถูก disable อยู่แล้ว กันกรณีหลุดออฟไลน์ระหว่างทาง (เช่น หลังชำระใน paywall)
    if (!cloud.online) {
      window.alert(exportOfflineMessage)
      return false
    }
    try {
      await cloud.authorizeExport(activeId, format)
      await run()
      return true
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'PRO_REQUIRED') {
        if (readOnly) window.alert(e.message)
        else setPaywall({ kind: 'pro', after: run, proOnly: true })
        return false
      }
      if (e instanceof ApiClientError && e.code === 'PAYMENT_REQUIRED') {
        // สิทธิ์ฝั่ง client อาจค้าง (เช่น Pro หมดอายุระหว่างเปิดแท็บ) — เปิด paywall แล้ว effect โหลดสิทธิ์ใหม่
        // (ซิงก์ชิป/ลายน้ำ/ป้ายราคา/เปิดขายหรือยัง ข้างหลัง modal)
        if (readOnly) window.alert(t('พื้นที่งานนี้ยังไม่มีสิทธิ์ดาวน์โหลดไฟล์ผลิตของงานนี้', 'This workspace cannot download production files for this project yet'))
        else setPaywall({ kind: 'design', after: run })
        return false
      }
      if (e instanceof ApiClientError && e.code === 'NETWORK_ERROR') {
        window.alert(t('เชื่อมต่อ server ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่', 'Cannot reach the server — check your connection and try again'))
        return false
      }
      window.alert(e instanceof Error ? e.message : t('ขอสิทธิ์ดาวน์โหลดไม่สำเร็จ', 'Could not authorize the download'))
      return false
    }
  }

  // ชิ้นที่กดเพิ่ม → กึ่งกลางส่วนของแบบที่เห็นบนจอ (ผู้ใช้ขอ 23 ธ.ค. 2026; เห็นทั้งแผ่นอยู่ = กลางหน้าโชว์ตามเดิม)
  const sheetViewRef = useRef<SheetView | null>(null)
  const inView = <T extends Deco>(els: T[]): T[] => (dieline ? avoidHoles(dieline, offsetStacked(dieline, placeInView(dieline, els, sheetViewRef.current?.visible() ?? null), decos)) : els)
  const addImage = async (file: File | undefined) => {
    if (!file || !dieline) return
    if (cloud && !cloud.online) {
      window.alert(t('ต้องออนไลน์ก่อนเพิ่มรูปใหม่ งานแก้ไขอื่นยังเก็บเป็น draft ได้', 'Go online to add new images. Other edits are still kept as a draft.'))
      return
    }
    if (cloud && file.type === 'image/svg+xml') {
      window.alert(t('Cloud ยังไม่รองรับ SVG ที่นำเข้า กรุณาแปลงเป็น PNG หรือ JPG ก่อน', 'Cloud does not support imported SVG yet — please convert it to PNG or JPG first'))
      return
    }
    try {
      const { src, aspect } = await loadImageFile(file)
      const [el] = inView([makeImageEl(dieline, src, aspect)])
      setDecos((ds) => [...ds, el])
      setSelectedIds([el.id])
    } catch {
      window.alert(t('เปิดไฟล์รูปนี้ไม่ได้ ลองไฟล์ PNG, JPG หรือ SVG อีกครั้ง', 'Could not open this image. Try a PNG, JPG or SVG file.'))
    }
  }

  // ลากไฟล์รูปจากเครื่องมาวาง (FileDropZone; ผู้ใช้ขอ 23 ธ.ค. 2026) — หลายรูปพร้อมกันได้ วางลงงานก้าวเดียว (undo ครั้งเดียว)
  const [dropBusy, setDropBusy] = useState(false)
  const dropProjectRef = useRef(activeId)
  dropProjectRef.current = activeId
  const dropImages = async (files: File[], at: { clientX: number; clientY: number } | null) => {
    if (!dieline || dropBusy) return
    if (cloud && !cloud.online) {
      window.alert(t('ต้องออนไลน์ก่อนเพิ่มรูปใหม่ งานแก้ไขอื่นยังเก็บเป็น draft ได้', 'Go online to add new images. Other edits are still kept as a draft.'))
      return
    }
    const point = at ? sheetViewRef.current?.toSheet(at.clientX, at.clientY) ?? null : null // อ่านก่อน await — ซูม/เลื่อนระหว่างโหลดได้
    const { images, rejected, extra } = pickImageFiles(files)
    const svgs = cloud ? images.filter(isSvgFile) : []
    const failed: string[] = []
    const made: ImageEl[] = []
    const project = activeId
    if (images.length > svgs.length) {
      setDropBusy(true)
      for (const file of images) {
        if (svgs.includes(file)) continue
        try {
          const { src, aspect } = await loadImageFile(file)
          made.push(makeImageEl(dieline, src, aspect))
        } catch {
          failed.push(file.name)
        }
      }
      setDropBusy(false)
    }
    if (dropProjectRef.current !== project) return // สลับงานระหว่างโหลด — ไม่วางลงงานอื่น
    if (made.length) {
      const dropped = placeDropped(dieline, made, point)
      const placed = point ? dropped : inView(dropped)
      setDecos((ds) => [...ds, ...placed])
      setSelectedIds(placed.map((d) => d.id))
      // วางตอนอยู่แท็บโมเดล/ส่งออก → พาไปหน้าตกแต่งให้เห็นรูปที่เพิ่งวาง
      if (sideTab !== 'artwork') { if (isV2) chooseV2Tool('images'); else setSideTab('artwork') }
      // จอมือถือ: แผงซ้าย V2 ลอยทับแบบ (editor-v2.css ≤ 760px) — ปิดให้เห็นรูปที่เพิ่งวาง
      if (isV2 && window.matchMedia('(max-width: 760px)').matches) setV2PanelClosed(true)
    }
    const notes = [
      rejected.length ? t(`ไม่ใช่ไฟล์รูป: ${rejected.map((f) => f.name).join(', ')}`, `Not an image: ${rejected.map((f) => f.name).join(', ')}`) : '',
      svgs.length ? t('Cloud ยังไม่รองรับ SVG ที่นำเข้า กรุณาแปลงเป็น PNG หรือ JPG ก่อน', 'Cloud does not support imported SVG yet — please convert it to PNG or JPG first') : '',
      failed.length ? t(`เปิดไฟล์นี้ไม่ได้: ${failed.join(', ')} — ลองแปลงเป็น PNG หรือ JPG ก่อน (รูป HEIC จาก iPhone เปิดได้เฉพาะบางเบราว์เซอร์)`, `Could not open: ${failed.join(', ')} — try converting to PNG or JPG first (iPhone HEIC photos only open in some browsers)`) : '',
      extra ? t(`วางได้ครั้งละ ${DROP_MAX_FILES} รูป — ยังไม่ได้เพิ่มอีก ${extra} รูป`, `You can drop ${DROP_MAX_FILES} images at a time — ${extra} more were not added`) : '',
    ].filter(Boolean)
    if (notes.length) window.alert(notes.join('\n'))
  }

  // ข้อความใหม่ใช้สีของงาน แล้วเข้าโหมดพิมพ์ทันที (U4 รายงาน ai-pilot รอบ 3) — ระหว่างพิมพ์ครั้งแรกคงอยู่กลางแผง
  const makeText = (text: string): TextEl => ({
    ...makeTextEl(dieline, text),
    color: newTextColor(decos, fillImage || fillGrad ? null : fillColor ?? (kind === 'box' ? mat.color : kind === 'pouch' ? pouchBaseColor(mat) : '#ffffff')),
  })
  const addText = (font?: string) => {
    if (!dieline) return
    // makeText จัดกลางด้วยความกว้างของฟอนต์เริ่มต้น — การ์ดฟอนต์อื่นกว้างต่างกัน ต้องจัดกลางใหม่ (T2 รายงาน Chips)
    const base = withTextW(makeText(font ? t('ข้อความของคุณ', 'Your text') : t('ข้อความ', 'Text')))
    const [el] = inView([font ? reflowText(dieline, base, withTextW({ ...base, font })) : base])
    setDecos((ds) => [...ds, el])
    setSelectedIds([el.id])
    freshText.current = el.id
    sheetViewRef.current?.editText(el.id)
  }

  // วางลายจากไลบรารี — เก็บ preset id + สีไว้บนชิ้น เพื่อเปลี่ยนสีทีหลังได้
  const addPreset = async (p: Preset) => {
    if (!dieline) return
    if (cloud && !cloud.online) {
      window.alert(t('ต้องออนไลน์ก่อนเพิ่มลาย preset ใหม่', 'Go online to add a new preset graphic.'))
      return
    }
    try {
      const src = cloud
        ? await rasterizeTrustedPreset(p.id, presetColor, p.aspect)
        : presetDataUrl(p.svg(presetColor))
      const [el] = inView([{ ...makeImageEl(dieline, src, p.aspect), preset: p.id, presetColor }])
      setDecos((ds) => [...ds, el])
      setSelectedIds([el.id])
    } catch (error) {
      window.alert(error instanceof Error ? error.message : t('แปลงลาย preset ไม่สำเร็จ', 'Could not convert the preset graphic'))
    }
  }

  const changePresetColor = async (targetId: string, presetId: string, hex: string) => {
    const preset = presetById(presetId)
    if (!preset) return
    if (cloud && !cloud.online) {
      window.alert(t('ต้องออนไลน์ก่อนเปลี่ยนสีลาย preset', 'Go online to change the preset colour.'))
      return
    }
    try {
      const src = cloud
        ? await rasterizeTrustedPreset(preset.id, hex, preset.aspect)
        : presetDataUrl(preset.svg(hex))
      setDecos((current) => current.map((deco) => (
        deco.id === targetId && deco.type === 'image'
          ? { ...deco, presetColor: hex, src, aspect: preset.aspect }
          : deco
      )))
    } catch (error) {
      window.alert(error instanceof Error ? error.message : t('เปลี่ยนสีลาย preset ไม่สำเร็จ', 'Could not change the preset colour'))
    }
  }

  // รูปพื้นแพ็กเกจ: โหลด+ย่อไฟล์เดียวกับโลโก้ แล้วตั้งเป็นพื้น (fit=cover ครอปพอดี blueprint)
  const addFillImage = async (file: File | undefined) => {
    if (!file) return
    if (cloud && !cloud.online) {
      window.alert(t('ต้องออนไลน์ก่อนเพิ่มรูปพื้นใหม่ งานแก้ไขอื่นยังเก็บเป็น draft ได้', 'Go online to add a new background image. Other edits are still kept as a draft.'))
      return
    }
    if (cloud && file.type === 'image/svg+xml') {
      window.alert(t('Cloud ยังไม่รองรับ SVG ที่นำเข้า กรุณาแปลงเป็น PNG หรือ JPG ก่อน', 'Cloud does not support imported SVG yet — please convert it to PNG or JPG first'))
      return
    }
    try {
      const { src, aspect } = await loadImageFile(file)
      setFillImage({ src, aspect, fit: 'cover' })
    } catch {
      window.alert(t('เปิดไฟล์รูปนี้ไม่ได้ ลองไฟล์ PNG หรือ JPG อีกครั้ง', 'Could not open this image. Try a PNG or JPG file.'))
    }
  }
  const patchFillImage = (patch: Partial<FillImage>) =>
    setFillImage((fi) => (fi ? { ...fi, ...patch } : fi))

  // ตารางแบบปกติที่เลือกอยู่ทั้งกลุ่ม (tableOps.ts) — แก้ผ่าน TableEditor ในแถบ •••; หลังแก้เลือกทั้งกลุ่มใหม่ (ชิ้นที่เพิ่มเข้ากลุ่มด้วย)
  const tableSel = useMemo(() => (selectedIds.length > 1 ? selectedTable(decos, selectedIds) : null), [decos, selectedIds])
  const tableLabels = { head: (i: number) => t(`หัวข้อ ${i}`, `Header ${i}`), cell: t('ข้อความ', 'Text') }
  const tableEdit = (op: (ds: Deco[], g: TableGrid) => Deco[]) => {
    if (!tableSel) return
    const gid = tableSel.groupId
    const next = op(decos, tableSel)
    setDecos(next)
    setSelectedIds(next.filter((d) => d.groupId === gid).map((d) => d.id))
  }
  const addShape = (shape: ShapeKind, opts?: { sides?: number; flat?: boolean }) => {
    if (!dieline) return
    const made = makeShapeEl(dieline, shape)
    const base = shape === 'polygon' && opts?.sides ? { ...made, sides: opts.sides, ...(opts.flat ? { flat: true } : {}) } : made
    const [el] = inView([isV2 ? { ...base, ...(shape === 'line' ? { stroke: '#00a896' } : { fill: '#00a896' }) } : base])
    setDecos((ds) => [...ds, el])
    setSelectedIds([el.id])
  }

  // Pen tool: โหมดวาดเวกเตอร์ — กดปุ่มเข้าโหมด, วาดบน blueprint, เสร็จแล้วได้ path deco
  const [penMode, setPenMode] = useState(false)
  // ลบพื้นหลังสีเรียบ (ไม้กายสิทธิ์) — id รูปที่เปิดหน้าต่างอยู่; V1 ปุ่มบนแถบแก้รูป, V2 คีย์ลัด I (ผู้ใช้ขอ 19 ธ.ค. 2026)
  const [bgRemoveId, setBgRemoveId] = useState<string | null>(null)
  const startPen = () => {
    setSelectedIds([])
    setPenMode(true)
  }
  // ออกจาก blueprint (แท็บออกแบบ 3D) = ออกจากโหมดปากกา ไม่ค้างไว้รอกลับมา
  useEffect(() => {
    if (sideTab === 'design') setPenMode(false)
  }, [sideTab])
  const addPath = (raw: RawAnchor[], closed: boolean) => {
    const el = makePathEl(raw, closed, newPathColor(decos, closed), newPathWidth(decos, SHAPE_STROKE_MIN)) // สี/ความหนาล่าสุดของงาน
    if (!el) return
    setDecos((ds) => [...ds, el])
    setSelectedIds([el.id])
  }
  // ปากกาวาดต่อจากปลายเส้นเปิดเดิม: เรขาคณิตใหม่ (พิกัดแผ่น ไม่หมุน/ไม่พลิก) แทนของเดิม คงสี/เส้น/สไตล์ทั้งหมด
  const extendPath = (id: string, raw: RawAnchor[], closed: boolean) => {
    const el = makePathEl(raw, closed)
    if (!el) return
    setDecos((ds) =>
      ds.map((d) =>
        d.id === id && d.type === 'path'
          ? { ...d, anchors: el.anchors, closed, x: el.x, y: el.y, w: el.w, h: el.h, rot: 0, flipX: undefined, flipY: undefined }
          : d,
      ),
    )
    setSelectedIds([id])
  }
  // แก้จุด path ทีละจุด (ลาก anchor/แขนโค้ง, เพิ่ม-ลบจุด)
  const editPath = (id: string, anchors: PathAnchor[]) =>
    setDecos((ds) => ds.map((d) => (d.id === id && d.type === 'path' ? { ...d, anchors } : d)))

  // เลื่อน/ซูมรูปในกรอบครอป (double-click แล้วลาก/สกอลล์) — เก็บ cropX/cropY (−1..1) + cropZoom (≥1)
  const cropDeco = (id: string, cropX: number, cropY: number, cropZoom: number) =>
    setDecos((ds) =>
      ds.map((d) =>
        d.id === id && d.type === 'image'
          ? { ...d, cropX, cropY, cropZoom: cropZoom > 1 ? cropZoom : undefined }
          : d,
      ),
    )

  const addNutrition = () => {
    if (!dieline) return
    const [el] = inView([makeNutritionEl(dieline)])
    setDecos((ds) => [...ds, el])
    setSelectedIds([el.id])
  }

  // อัปเดตจุดอ้างอิงแผงเมื่อผู้ใช้ย้ายหรือปรับขนาดเลเยอร์ด้วยมือ
  const editDecos = (edit: (current: Deco[]) => Deco[]) => {
    if (!decos.some((deco) => deco.panelAnchor)) {
      setDecos(edit)
      return
    }
    const panels = artworkAnchorPanels ?? panelBoxes(dieline)
    setDecos((current) => refreshArtworkPanelAnchors(current, edit(current), panels))
  }

  // แก้เฉพาะชิ้นที่เลือก (ชิ้นเดียว) ผ่านฟังก์ชันแปลง (คงชนิด image/text ไว้)
  const patchSelected = (fn: (d: Deco) => Deco) => {
    if (selectedId) patchItems([selectedId], fn)
  }
  // แก้หลายชิ้นก้าวเดียว (สี/ฟอนต์ทั้งชุด — U1 รายงาน ai-pilot รอบ 3)
  const patchItems = (ids: readonly string[], fn: (d: Deco) => Deco) => {
    editDecos((ds) => ds.map((d) => {
      if (!ids.includes(d.id)) return d
      const next = fn(d)
      // ข้อความกว้าง/สูงเปลี่ยน → คงจุดยึด (จัดกลาง = กึ่งกลางเดิม) ทุกช่องปรับผ่านที่นี่
      return d.type === 'text' && next.type === 'text' ? reflowText(next.text === d.text ? dieline : null, d, next) : next
    }))
  }

  // แก้แถวตารางโภชนาการทีละแถว (rows = สารอาหาร, vitamins = วิตามิน/แร่ธาตุ)
  const patchNutriRow = (key: 'rows' | 'vitamins', i: number, patch: Partial<NutriRow>) =>
    patchSelected((d) => (d.type === 'nutrition' ? { ...d, [key]: d[key].map((r, j) => (j === i ? { ...r, ...patch } : r)) } : d))
  const removeNutriRow = (key: 'rows' | 'vitamins', i: number) =>
    patchSelected((d) => (d.type === 'nutrition' ? { ...d, [key]: d[key].filter((_, j) => j !== i) } : d))
  const moveNutriRow = (key: 'rows' | 'vitamins', i: number, dir: -1 | 1) =>
    patchSelected((d) => {
      if (d.type !== 'nutrition') return d
      const j = i + dir
      if (j < 0 || j >= d[key].length) return d
      const arr = [...d[key]]
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
      return { ...d, [key]: arr }
    })
  const addNutriRow = (key: 'rows' | 'vitamins') =>
    patchSelected((d) =>
      d.type === 'nutrition'
        ? { ...d, [key]: [...d[key], key === 'rows' ? { label: t('สารอาหาร', 'Nutrient'), value: t('0 ก.', '0 g') } : { label: t('วิตามิน', 'Vitamin'), value: '', rdi: '0' }] }
        : d,
    )

  // ลากชิ้น: ถ้าอยู่ในชุดเลือกหลายชิ้น ให้ย้ายทั้งชุดตามระยะเดียวกัน (ชิ้นที่ลากตรง snap)
  const moveDeco = (id: string, x: number, y: number) =>
    editDecos((ds) => {
      const g = ds.find((d) => d.id === id)
      if (!g) return ds
      const move = multi && selectedIds.includes(id) ? new Set(selectedIds) : new Set([id])
      const dx = x - g.x
      const dy = y - g.y
      return ds.map((d) => (move.has(d.id) ? { ...d, x: d.x + dx, y: d.y + dy } : d))
    })

  const rotateDeco = (id: string, deg: number) =>
    editDecos((ds) => ds.map((d) => (d.id === id ? { ...d, rot: deg } : d)))

  // ลากจุดปลายเส้นตรง — ตำแหน่ง/ความยาว/มุมเปลี่ยนพร้อมกัน (ความหนา h คงเดิม)
  const lineEndsDeco = (id: string, x: number, y: number, w: number, rot: number) =>
    editDecos((ds) => ds.map((d) => (d.id === id && d.type === 'shape' && d.shape === 'line' ? { ...d, x, y, w: Math.max(MIN_ITEM_MM, w), rot } : d)))

  const removeDeco = (id: string) =>
    setDecos((ds) => {
      setSelectedIds((cur) => cur.filter((x) => x !== id))
      return ds.filter((d) => d.id !== id)
    })

  // ย่อ-ขยายจากมือจับมุม — DielineSVG ส่งกรอบใหม่ (x,y,w,h) มาให้ แล้วปรับตามชนิดชิ้น
  const r1 = (v: number) => Math.round(v * 10) / 10
  const resizeDeco = (id: string, x: number, y: number, w: number, h: number, anchor: ResizeAnchor) =>
    editDecos((ds) =>
      ds.map((d) => {
        if (d.id !== id) return d
        let next: Deco
        if (d.type === 'shape' || d.type === 'path') {
          // กรอบที่ลาก = กรอบตามรูปจริง (เส้นวาดรวมส่วนโค้ง) → คูณกลับเป็น w,h ของชิ้น
          const f = frameRect(d)
          next = { ...d, w: (d.w * Math.max(MIN_ITEM_MM, r1(w))) / f.w, h: (d.h * Math.max(MIN_ITEM_MM, r1(h))) / f.h }
        } else if (d.type === 'nutrition') next = { ...d, x, y, w: Math.max(20, r1(w)) }
        else if (d.type === 'image') {
          if (lockAspect) {
            const nw = Math.max(MIN_ITEM_MM, r1(w))
            next = { ...d, x, y, w: nw, h: r1(nw / d.aspect) }
          } else next = { ...d, x, y, w: Math.max(MIN_ITEM_MM, r1(w)), h: Math.max(MIN_ITEM_MM, r1(h)) }
        } else if (d.type === 'text') {
          if (anchor.sy === 0) {
            // มือจับขอบซ้าย/ขวา (แบบ Canva): กำหนดความกว้างกล่อง ข้อความตัดบรรทัดเอง ขนาดตัวอักษรไม่เปลี่ยน;
            // ความสูงตามจำนวนบรรทัด → ตรึงขอบบนไว้ (ข้อความงอกลงล่าง) แทนกึ่งกลางแนวตั้ง
            const boxW = Math.max(d.size * 0.8, r1(w))
            const wrapped = withTextW({ ...d, x, y, boxW, sx: undefined })
            const pos = reanchorBox({ x, y, w, h }, { w: elW(wrapped), h: elH(wrapped) }, d.rot, { sx: anchor.sx, sy: -1 })
            return { ...wrapped, x: pos.x, y: pos.y }
          }
          // มุม: ย่อขยายทั้งก้อน (ขนาดตัวอักษรตามความสูง) กล่องกว้างคงที่ขยายตามสัดส่วนเดียวกัน
          const cur = frameRect(d).h || 1
          const size = clamp(Math.round((d.size * h) / cur), ...TEXT_SIZE_RANGE)
          const boxW = d.boxW ? r1((d.boxW * size) / d.size) : undefined
          next = withTextW({ ...d, size, x, y, ...(boxW ? { boxW } : {}) })
        } else return d
        // ขนาดจริงต่างจากกรอบที่ลาก (ปัดฟอนต์/วัดความกว้างข้อความ/ล็อกสัดส่วน/สูงตามเนื้อหา) → วางใหม่ให้มุมตรึงไม่เลื่อน
        const f = frameRect(next)
        const pos = reanchorBox({ x, y, w, h }, f, d.rot, anchor)
        return { ...next, x: next.x + pos.x - f.x, y: next.y + pos.y - f.y }
      }),
    )

  // สัดส่วนที่ต้องล็อกตอนย่อ-ขยาย (รูปที่ล็อกสัดส่วน + ข้อความ) — null = ปรับอิสระ (รูปทรง/ตาราง)
  const resizeAspect =
    selected && selectedIds.length === 1
      ? selected.type === 'text' || (selected.type === 'image' && lockAspect)
        ? frameRect(selected).w / (frameRect(selected).h || 1)
        : null
      : null

  // ลบทุกชิ้นที่เลือก (ข้ามชิ้นที่ล็อก)
  const removeSelected = () => {
    if (!selectedIds.length) return
    const kill = new Set(decos.filter((d) => selectedIds.includes(d.id) && !d.locked).map((d) => d.id))
    if (!kill.size) return
    setDecos((ds) => ds.filter((d) => !kill.has(d.id)))
    setSelectedIds((cur) => cur.filter((x) => !kill.has(x)))
  }

  // ชิ้นที่เลือกหลุดออกนอกแผ่นทั้งชิ้น (T12) — แถบปรับแต่งเตือนพร้อมปุ่มนำกลับ
  const offSheetSel = dieline && selected ? offSheet(dieline, decos, [selected.id]) : null

  const recenterSelected = () => {
    if (!selected || !dieline) return
    patchSelected((d) => recenter(dieline, d))
  }

  // จัดแนว: เลือกชิ้นเดียว = เทียบแผงหน้า; หลายชิ้น = เทียบกรอบรวมของสิ่งที่เลือก
  const alignSelected = (mode: AlignMode) => {
    if (!dieline || !selectedIds.length) return
    if (multi) editDecos((ds) => alignInSelection(ds, selectedIds, mode))
    else patchSelected((d) => alignToFace(dieline, d, mode))
  }

  const distributeSelected = (axis: 'h' | 'v') => {
    if (selectedIds.length < 3) return
    editDecos((ds) => distribute(ds, selectedIds, axis))
  }

  // ย่อขยาย/หมุนทั้งชุดที่เลือกจากกรอบรวมบน blueprint: ทุกค่าเทียบกับลายตอนเริ่มลาก (ไม่สะสมเพี้ยนทีละเฟรม)
  const groupBase = useRef<Deco[] | null>(null)
  const transformGroupSel = (op: SelectionTransform | null) => {
    if (!op) {
      groupBase.current = null
      return
    }
    const base = (groupBase.current ??= decos)
    const sel = new Set(selectedIds.filter((id) => !base.find((d) => d.id === id)?.locked))
    const next = new Map(transformSelection(base.filter((d) => sel.has(d.id)), sel, op).map((d) => [d.id, d]))
    editDecos((ds) => ds.map((d) => next.get(d.id) ?? d))
  }

  // จัดกลุ่ม/แยกกลุ่ม (groupId ร่วมกัน = เลือก/ย้ายพร้อมกัน)
  const groupSelected = () => {
    if (selectedIds.length < 2 || isWholeGroup(decos, selectedIds)) return // เป็นกลุ่มเดียวอยู่แล้ว ไม่สร้างกลุ่มซ้ำ
    const gid = newGroupId()
    const sel = new Set(selectedIds)
    setDecos((ds) => ds.map((d) => (sel.has(d.id) ? { ...d, groupId: gid, groupName: undefined } : d)))
  }
  const ungroupSelected = () => {
    const sel = new Set(selectedIds)
    setDecos((ds) => ds.map((d) => (sel.has(d.id) ? { ...d, groupId: undefined, groupName: undefined } : d)))
  }
  // รวม/หักลบ/ซ้อนทับรูปร่างที่เลือก (แผงสไตล์รูปร่าง V2 — ผู้ใช้ขอ 7 ธ.ค. 2026) → path ชิ้นเดียว ณ เลเยอร์ของชิ้นล่างสุด; undo ก้าวเดียว
  const booleanSelected = (op: ShapeBooleanOp) => {
    if (!canShapeBoolean(decos, selectedIds)) return
    const res = applyShapeBoolean(decos, selectedIds, op)
    if (!res) {
      window.alert(t('ไม่มีพื้นที่เหลือจากคำสั่งนี้ — ให้รูปร่างซ้อนทับกันก่อน', 'Nothing is left after this — make the shapes overlap first'))
      return
    }
    editDecos(() => res.decos)
    setSelectedIds([res.id])
    setMultiMode(false)
  }
  // โหมดเลือกหลายรายการ V2 (flow ผู้ใช้ 5 ธ.ค. 2026; ปุ่มในแท่งเครื่องมือมุมมอง ทุกอุปกรณ์):
  // 'pick' = แตะ/คลิกชิ้นเพิ่ม-เอาออก แสดงจำนวน ขยับ/ย่อ/หมุนไม่ได้ ที่ว่างไม่ออกจากโหมด → ยืนยัน →
  // 'edit' = ชุดที่ยืนยันย้าย/ย่อ/หมุน/จัดกลุ่มได้ คลิกที่ว่างหรือ "เสร็จสิ้น" = กลับโหมดปกติและยกเลิกการเลือกทั้งหมด
  const [multiMode, setMultiMode] = useState<false | 'pick' | 'edit'>(false)
  const multiSet = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (multiMode && (!isV2 || sideTab !== 'artwork' || readOnly)) setMultiMode(false)
  }, [multiMode, isV2, sideTab, readOnly])
  useEffect(() => {
    if (multiMode !== 'edit') return
    // ขั้นจัดการ: ล้างการเลือก (คลิกที่ว่าง) หรือคลิกเลือกชิ้นเดียวนอกชุด = ออกจากโหมด; ทำสำเนา/จัดกลุ่มแล้วชุดเปลี่ยน = ตามชุดใหม่
    if (!selectedIds.length || (selectedIds.length === 1 && !multiSet.current.has(selectedIds[0]))) setMultiMode(false)
    else multiSet.current = new Set(selectedIds)
  }, [multiMode, selectedIds])
  const confirmMultiMode = () => {
    if (!selectedIds.length) { setMultiMode(false); return }
    multiSet.current = new Set(selectedIds)
    setMultiMode('edit')
  }
  const finishMultiMode = () => { setMultiMode(false); setSelectedIds([]) }

  // สลับ ซ่อน/ล็อก ให้ทุกชิ้นที่เลือก (อิงค่าของชิ้นแรกเป็นตัวตั้ง)
  const toggleHiddenSelected = () => {
    const sel = new Set(selectedIds)
    const anyShown = decos.some((d) => sel.has(d.id) && !d.hidden)
    setDecos((ds) => ds.map((d) => (sel.has(d.id) ? { ...d, hidden: anyShown } : d)))
  }
  const toggleLockedSelected = () => {
    const sel = new Set(selectedIds)
    const anyUnlocked = decos.some((d) => sel.has(d.id) && !d.locked)
    setDecos((ds) => ds.map((d) => (sel.has(d.id) ? { ...d, locked: anyUnlocked } : d)))
  }

  // ทำสำเนาทุกชิ้นที่เลือก (สำเนาของกลุ่มเดิม → กลุ่มใหม่ร่วมกัน) แล้วเลือกสำเนา
  const duplicateSelected = () => {
    if (!selectedIds.length) return
    const copies = pasteCopies(decos.filter((d) => selectedIds.includes(d.id)))
    editDecos((ds) => [...ds, ...copies])
    setSelectedIds(copies.map((c) => c.id))
  }

  // ทำซ้ำเป็นแพตเทิร์นกริด: สร้างสำเนา + ดึงต้นฉบับเข้ากลุ่มเดียวกัน แล้วเลือกทั้งชุด
  const applyStepRepeat = () => {
    if (!selectedIds.length) return
    const copies = stepRepeat(decos, selectedIds, sr)
    if (!copies.length) return
    const gid = copies[0].groupId!
    const sel = new Set(selectedIds)
    editDecos((ds) => [...ds.map((d) => (sel.has(d.id) ? { ...d, groupId: gid } : d)), ...copies])
    setSelectedIds([...selectedIds, ...copies.map((c) => c.id)])
  }

  const nudgeSelected = (dx: number, dy: number) => {
    if (!selectedIds.length) return
    const move = new Set(decos.filter((d) => selectedIds.includes(d.id) && !d.locked).map((d) => d.id))
    editDecos((ds) => ds.map((d) => (move.has(d.id) ? { ...d, x: d.x + dx, y: d.y + dy } : d)))
  }

  // จัดเลเยอร์: ลำดับใน decos = ลำดับวาด (ท้าย = หน้าสุด) — เลื่อนชิ้นที่เลือกขึ้นหน้า/ลงหลัง
  // step +1 = ขึ้นหน้าหนึ่งชั้น, -1 = ลงหลังหนึ่งชั้น; toEnd = ไปสุด (หน้าสุด/หลังสุด)
  const restackSelected = (dir: 1 | -1, toEnd = false) => {
    if (!selectedId) return
    setDecos((ds) => {
      const i = ds.findIndex((d) => d.id === selectedId)
      if (i < 0) return ds
      const j = dir > 0 ? ds.length - 1 : 0
      if (i === j) return ds // อยู่สุดแล้ว
      const next = [...ds]
      const [el] = next.splice(i, 1)
      next.splice(toEnd ? j : i + dir, 0, el)
      return next
    })
  }

  const toggleHidden = (id: string) =>
    setDecos((ds) => ds.map((d) => (d.id === id ? { ...d, hidden: !d.hidden } : d)))
  const toggleLocked = (id: string) =>
    setDecos((ds) => ds.map((d) => (d.id === id ? { ...d, locked: !d.locked } : d)))
  // ตั้งชื่อชิ้นด้วยดับเบิลคลิกที่เลเยอร์ (ชื่อว่าง = ใช้ป้ายอัตโนมัติตามชนิด)
  const renameDeco = (id: string, name: string) =>
    setDecos((ds) =>
      ds.map((d) => (d.id === id ? { ...d, name: name.trim() ? name.trim().slice(0, 40) : undefined } : d)),
    )
  const layerNames = useMemo(() => layerLabels(decos, lang), [decos, lang])
  const renameGroup = (gid: string, name: string) =>
    setDecos((ds) => ds.map((d) => (d.groupId === gid ? { ...d, groupName: name.trim() ? name.trim().slice(0, 40) : undefined } : d)))

  // คีย์ลัด: Ctrl+Z/Ctrl+Shift+Z undo/redo, Delete ลบ, Esc เลิกเลือก, ลูกศรเลื่อน, Ctrl+D สำเนา
  // ข้ามเมื่อกำลังพิมพ์ในช่อง input/textarea (ไม่แย่งคีย์); ตัวอักษรเทียบผ่าน isLetterKey — แป้นไทยใช้ได้ทุกคีย์
  useEffect(() => {
    if (readOnly || showingLegacyArtworkPreview) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
      const mod = e.ctrlKey || e.metaKey
      // ช่องพิมพ์ข้อความ (ชื่องาน/ตัวเลข/textarea/แก้ข้อความบนแบบ) = undo/redo ของเบราว์เซอร์ในช่องนั้น ไม่ย้อนงานทั้งชิ้น
      // (ผู้ใช้แจ้ง Ctrl+Z ในช่องชื่อชิ้นงานหน้าส่งออกไม่ทำงาน 11 ธ.ค. 2026); แถบเลื่อน/checkbox ยังใช้ undo ของงาน
      const textEntry = !!t && (t.tagName === 'TEXTAREA' || t.isContentEditable
        || (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'color', 'file'].includes((t as HTMLInputElement).type)))
      if (mod && textEntry && (isLetterKey(e, 'z') || isLetterKey(e, 'y'))) return
      if (mod && isLetterKey(e, 'z')) {
        e.preventDefault()
        e.shiftKey ? redo() : undo()
        return
      }
      if (mod && isLetterKey(e, 'y')) {
        e.preventDefault()
        redo()
        return
      }
      // Ctrl+A = เลือกทุกชิ้นบนแบบ (ไม่รวมที่ซ่อน/ล็อก; T8 รายงาน ai-pilot รอบ 3 — เดิมไปเลือกข้อความหน้าเว็บ)
      // ช่องพิมพ์/หน้าต่างที่เปิดทับ/แท็บออกแบบ (ไม่มี blueprint) = ของเบราว์เซอร์ตามเดิม
      if (mod && !e.shiftKey && !e.altKey && isLetterKey(e, 'a') && !textEntry && sideTab !== 'design' && !document.querySelector('[aria-modal="true"]')) {
        e.preventDefault()
        if (!penMode) selectMany(decos.filter((d) => !d.hidden && !d.locked).map((d) => d.id), false)
        return
      }
      if (typing) return
      if (bgRemoveId) return // หน้าต่างลบพื้นหลังเปิดอยู่ — ไม่ให้คีย์ลบ/ลูกศร/สำเนาไปโดนชิ้นงานข้างหลัง
      if (mod && isLetterKey(e, 'd')) {
        e.preventDefault()
        duplicateSelected()
      } else if (mod && isLetterKey(e, 'g')) {
        e.preventDefault()
        e.shiftKey ? ungroupSelected() : groupSelected() // Ctrl+G = จัดกลุ่ม, Ctrl+Shift+G = แยกกลุ่ม
      } else if (isLetterKey(e, 'p') && !mod && !e.altKey && !e.shiftKey) {
        // P = เข้า/ออกโหมดปากกา (ไม่มีปุ่มบนจอ — ผู้ใช้ขอ 8 ธ.ค. 2026)
        // ใช้ได้เฉพาะตอน blueprint อยู่บนจอ (ไม่ใช่แท็บออกแบบ 3D) และ AI ไม่ได้กำลังทำงาน
        if (sideTab === 'design' || aiBusy) return
        e.preventDefault()
        if (penMode) setPenMode(false)
        else { setMultiMode(false); startPen() }
      } else if (isLetterKey(e, 'i') && !mod && !e.altKey && !e.shiftKey) {
        // I = ลบพื้นหลังของรูปที่เลือก (V2 ยังไม่มีปุ่มบนจอ; V1 มีปุ่มบนแถบแก้รูปด้วย)
        const target = selected
        if (!bgRemovable(target) || aiBusy || projectBusy || !canEditImages) return
        e.preventDefault()
        setPenMode(false)
        setBgRemoveId(target.id)
      } else if (isLetterKey(e, 'v') && !mod && !e.altKey && !e.shiftKey && penMode) {
        // V = กลับเครื่องมือเลือก (แบบ Figma/Illustrator) — ออกจากโหมดปากกา เก็บเส้นที่วาดไว้
        e.preventDefault()
        setPenMode(false)
      } else if (e.key === 'Escape') {
        // Esc: ขั้นเลือก = ออกจากโหมด (คงชุดที่เลือก); ขั้นจัดการ/ปกติ = ยกเลิกการเลือก
        if (multiMode === 'pick') setMultiMode(false)
        else { setMultiMode(false); setSelectedIds([]) }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length) {
        e.preventDefault()
        removeSelected()
      } else if (selectedIds.length && multiMode !== 'pick' && e.key.startsWith('Arrow')) { // ขั้นเลือกขยับไม่ได้
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        if (e.key === 'ArrowLeft') nudgeSelected(-step, 0)
        else if (e.key === 'ArrowRight') nudgeSelected(step, 0)
        else if (e.key === 'ArrowUp') nudgeSelected(0, -step)
        else if (e.key === 'ArrowDown') nudgeSelected(0, step)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds, selected, undoStack, redoStack, aiBusy, decos, templateId, materialId, W, D, H, handle, qty, fillColor, readOnly, showingLegacyArtworkPreview, multiMode, penMode, sideTab, bgRemoveId, projectBusy, canEditImages])

  // กดบนแบบขณะพิมพ์ค้างในช่อง (ตัวเลข/สี/ข้อความ) → ออกจากช่องก่อน ค่าจึงลงชิ้นที่กำลังแก้
  // ไม่งั้นการเลือกเปลี่ยนก่อนช่องเสียโฟกัส แล้วค่าที่พิมพ์ไปลงชิ้นที่เพิ่งเลือก/หายไป (T2 รายงาน ai-pilot รอบ 3)
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const a = document.activeElement
      const target = e.target as Element | null
      if (!(a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) || !target || a.contains(target)) return
      if (target.closest('.dieline-svg')) a.blur()
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [])

  // คัดลอก/ตัด/วางชิ้นงาน (Ctrl+C / Ctrl+X / Ctrl+V — ผู้ใช้แจ้ง 8 ธ.ค. 2026): ใช้เหตุการณ์ copy/cut/paste ของเบราว์เซอร์
  // (ไม่ใช่ keydown) จึงเขียน/อ่านคลิปบอร์ดระบบได้โดยไม่ต้องขอสิทธิ์ — ข้ามเมื่อพิมพ์อยู่ในช่อง/กล่องแก้ข้อความ (คัดลอกตัวอักษรตามปกติ)
  // วาง: ชิ้นงานของ PackIt (แท็บนี้ใช้ชุดในหน่วยความจำ, แท็บอื่นผ่าน JSON) → รูปจากคลิปบอร์ด → ข้อความธรรมดาเป็นกล่องข้อความใหม่
  const clipRef = useRef<{ sig: string; text: string; decos: Deco[]; n: number } | null>(null)
  useEffect(() => {
    if (readOnly || showingLegacyArtworkPreview) return
    const busyTarget = () => {
      if (document.querySelector('.bg-remove-modal')) return true // หน้าต่างลบพื้นหลังเปิดอยู่
      const a = document.activeElement as HTMLElement | null
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable)) return true
      // มีตัวอักษรถูกลากเลือกบนหน้า (เช่นข้อความในแผง) = ให้เบราว์เซอร์คัดลอกตามปกติ
      return !!window.getSelection()?.toString()
    }
    const copyOut = (e: ClipboardEvent): boolean => {
      if (busyTarget() || !e.clipboardData) return false
      const sel = decos.filter((d) => selectedIds.includes(d.id))
      if (!sel.length) return false
      const sig = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const text = decoClipText(sel)
      e.preventDefault()
      e.clipboardData.setData('text/plain', text)
      e.clipboardData.setData(DECO_CLIP_MIME, encodeDecoClip({ sig, decos: sel }))
      clipRef.current = { sig, text, decos: sel, n: 0 }
      return true
    }
    const onCopy = (e: ClipboardEvent) => { copyOut(e) }
    const onCut = (e: ClipboardEvent) => {
      if (!copyOut(e)) return
      // ตัด = วางกลับที่ตำแหน่งเดิม (ไม่เยื้อง) เหมือนย้าย; ชิ้นที่ล็อกไม่ถูกลบ (removeSelected ข้ามเอง)
      if (clipRef.current) clipRef.current.n = -1
      removeSelected()
    }
    const onPaste = (e: ClipboardEvent) => {
      if (busyTarget() || !dieline || aiBusy || projectBusy) return
      const cd = e.clipboardData
      if (!cd) return
      const own = clipRef.current
      const raw = cd.getData(DECO_CLIP_MIME)
      const fromClip = raw ? decodeDecoClip(raw) : null
      const plain = cd.getData('text/plain')
      const file = [...cd.files].find((f) => f.type.startsWith('image/'))
      // ชุดในแท็บนี้: รหัสตรง JSON หรือ (เบราว์เซอร์ที่ไม่เก็บชนิดพิเศษ) ข้อความตรงกับที่คัดลอกไว้และไม่มีรูปมาแทน
      const mine = own && (fromClip ? fromClip.sig === own.sig : !raw && !file && plain === own.text) ? own : null
      const src = mine?.decos ?? fromClip?.decos
      if (src?.length) {
        e.preventDefault()
        const n = mine ? (mine.n += 1) : 1
        const copies = pasteCopies(src, Math.max(0, n))
        editDecos((ds) => [...ds, ...copies])
        setSelectedIds(copies.map((c) => c.id))
        return
      }
      if (file) {
        e.preventDefault()
        void addImage(file)
        return
      }
      const text = plain.replace(/\r\n?/g, '\n').trim()
      if (text) {
        e.preventDefault()
        const [el] = inView([withTextW(makeText(text.slice(0, 2000)))])
        editDecos((ds) => [...ds, el])
        setSelectedIds([el.id])
      }
    }
    document.addEventListener('copy', onCopy)
    document.addEventListener('cut', onCut)
    document.addEventListener('paste', onPaste)
    return () => {
      document.removeEventListener('copy', onCopy)
      document.removeEventListener('cut', onCut)
      document.removeEventListener('paste', onPaste)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds, decos, dieline, readOnly, showingLegacyArtworkPreview, aiBusy, projectBusy])

  // ควบคุมการพับ — แถบบนสุดของมุมมอง 3D (โชว์เฉพาะวัสดุที่พับได้)
  const foldBar = mat.foldable && !isCard && !isSticker ? (
    <div className={isV2 ? 'fold-bar v2-model-fold' : 'fold-bar'}>
      <button type="button" className="fold-play" onClick={play}>
        {isV2 ? <><img src={modelViewerAssets.play} alt="" />{t('เริ่มการพับ', 'Play folding')}</> : t('▶ พับให้ดู', '▶ Play fold')}
      </button>
      <span className="fold-label">{t('กาง', 'Flat')}</span>
      <input
        type="range"
        className="fold-range"
        style={isV2 ? { '--fold-progress': `${fold * 100}%` } as CSSProperties : undefined}
        min={0}
        max={1}
        step={0.01}
        value={fold}
        aria-label={t('กาง-พับ', 'Unfold–fold')}
        aria-valuetext={`${Math.round(fold * 100)}%`}
        onChange={(e) => {
          cancelAnimationFrame(raf.current)
          setFold(Number(e.target.value))
        }}
      />
      <span className="fold-label">{t('พับ', 'Folded')}</span>
    </div>
  ) : null

  // สำเนาลาย/สีพื้นที่จำลองสีพิมพ์ CMYK ส่งให้ blueprint (ปิดอยู่ = ค่าเดิม)
  const proofed = useSoftProof(softProof, decos, fillColor, fillImage, fillGrad)
  // ความละเอียดรูปตามขนาดที่วางจริง — ป้ายเตือนบน blueprint, ค่าในแผงปรับแต่ง, และสรุปก่อนส่งออก
  const imgDpi = useImageDpi(decos, fillImage, dieline, lang)
  const lowResMap = useMemo(
    () => new Map(imgDpi.low.filter((l) => l.id !== 'fill').map((l) => [l.id, l.dpi] as const)),
    [imgDpi],
  )
  const fillLowDpi = imgDpi.fillDpi != null && imgDpi.fillDpi < LOW_DPI ? imgDpi.fillDpi : null
  // ปุ่มเปิด/ปิด soft-proof — ส่งเข้าแถบเครื่องมือซ้ายบนของ blueprint; memo ไว้ไม่ให้ DielineSVG (memo) re-render ทุกรอบ
  const proofToggle = useMemo(
    () => (
      <button
        type="button"
        className={`proof-toggle${softProof ? ' on' : ''}`}
        aria-pressed={softProof}
        title={
          softProof
            ? t(`กำลังจำลองสีงานพิมพ์ CMYK (${CMYK_PROOF_PROFILE}) — สีที่หม่นลงคือสีที่หมึกพิมพ์ทำไม่ได้ · ไฟล์ส่งออกไม่เปลี่ยน`, `Simulating CMYK print colour (${CMYK_PROOF_PROFILE}) — dulled colours are ones ink can't reach · exports are unchanged`)
            : t('จำลองสีเมื่อพิมพ์จริงด้วยหมึก CMYK — ดูว่าสีไหนจะหม่นลง (เฉพาะการแสดงผล)', 'Simulate how CMYK ink will print — see which colours dull (display only)')
        }
        onClick={() => setSoftProof((v) => !v)}
      >
        <span className="proof-dots" aria-hidden>
          <i style={{ background: '#00a3e0' }} />
          <i style={{ background: '#d6007e' }} />
          <i style={{ background: '#f5e100' }} />
          <i style={{ background: '#222' }} />
        </span>
        {softProof ? t('พรีวิวสีพิมพ์ CMYK', 'CMYK print preview') : t('ดูสีแบบพิมพ์', 'Print colours')}
      </button>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [softProof, lang],
  )

  // มุมมอง 3D (ใช้ซ้ำได้ทั้งจอเล็ก PiP และจอหลักในแท็บออกแบบ)
  // ป้ายขนาดบนมุมมอง 3D — ป้ายชื่อตามชนิดงาน (ภาชนะ W/D = เส้นผ่านศูนย์กลางตัว/ปาก)
  const dims3d: Dim3D[] =
    kind === 'vessel'
      ? [
          { label: vessel?.rect ? t('กว้าง', 'Width') : t('⌀ ตัว', '⌀ Body'), mm: W },
          { label: showNeck ? t('⌀ คอ', '⌀ Neck') : t('⌀ ปาก', '⌀ Mouth'), mm: neckD },
          { label: t('สูง', 'Height'), mm: H },
        ]
      : [
          { label: t('กว้าง', 'Width'), mm: W },
          { label: t('ลึก', 'Depth'), mm: D },
          { label: t('สูง', 'Height'), mm: H },
        ]
  // จอ 3D เล็กมุมจอ (PiP ในแท็บตกแต่ง/ส่งออก ที่ยังไม่ได้ขยาย): ซ่อนปุ่มและเส้นบอกขนาดให้เห็นโมเดลเต็ม ๆ
  // — กดขยายเป็นหน้าต่างใหญ่หรืออยู่แท็บออกแบบ (จอหลัก) ค่อยแสดง; โหมดแสงที่ตั้งไว้ยังมีผลเหมือนเดิม
  const pip3dCompact = sideTab !== 'design' && !expand3d
  const dims3dOn = showDims3d && !pip3dCompact ? dims3d : undefined
  // ---- ภาพย่อ 3D ของแกลเลอรีงาน ----
  // ถ่ายจากงานที่เปิดอยู่หลังหยุดแก้ THUMB_IDLE_MS: mount viewer ซ่อนนอกจอ (พับเสร็จ/มุมกล้องเริ่มต้น) แล้วถอดทันทีที่ถ่ายเสร็จ
  // เก็บในแคชเบราว์เซอร์ (IndexedDB) + cloud อัปโหลดทับของเดิม — งานเก่าได้ภาพย่อเมื่อเปิดแล้วถูกถ่ายรอบแรก
  const thumbScope = cloud ? cloudThumbnailScope(cloud.appUserId, cloud.workspaceId) : 'local'
  const thumbCache = useMemo(
    () => new ThumbnailCache(thumbScope, typeof indexedDB === 'undefined' ? null : new IndexedDbThumbStore()),
    [thumbScope],
  )
  useEffect(() => () => thumbCache.dispose(), [thumbCache])
  const thumbTick = useSyncExternalStore(thumbCache.subscribe, thumbCache.version)
  const [thumbJob, setThumbJob] = useState<{ id: string; source: number } | null>(null)
  const thumbFailed = useRef<{ id: string; source: number } | null>(null)
  const activeForThumb = projects.find((project) => project.id === activeId)
  const activeCloudThumb = cloud?.items.find((item) => item.id === activeId)?.thumbnail?.version
  useEffect(() => {
    void thumbCache.load([activeId])
  }, [thumbCache, activeId])
  useEffect(() => {
    if (readOnly || !activeForThumb || thumbJob) return
    const source = activeForThumb.updatedAt
    if (thumbIsFresh(source, thumbCache.record(activeId), activeCloudThumb)) return
    if (thumbFailed.current?.id === activeId && thumbFailed.current.source === source) return
    const t = window.setTimeout(() => setThumbJob({ id: activeId, source }), THUMB_IDLE_MS)
    return () => window.clearTimeout(t)
    // thumbTick: แคชโหลดเสร็จ/เปลี่ยน → ตัดสินใหม่
  }, [activeId, activeForThumb, activeCloudThumb, thumbJob, thumbCache, thumbTick, readOnly])
  const onThumbCaptured = (shot: ThumbnailShot | null) => {
    const job = thumbJob
    setThumbJob(null)
    if (!job) return
    const project = projects.find((p) => p.id === job.id)
    if (!shot || !project) {
      thumbFailed.current = job
      return
    }
    const pk = projectKind(project)
    const meta = { kind: pk === 'unknown' ? ('box' as const) : pk, label: projectTypeLabel(project).slice(0, 60) }
    void (async () => {
      await thumbCache.save({ projectId: job.id, version: String(job.source), sourceUpdatedAt: job.source, blob: shot.blob, ...meta })
      if (!cloud?.online) return
      try {
        const receipt = await cloud.putThumbnail(job.id, { mimeType: shot.mimeType, imageBase64: await blobToBase64(shot.blob), ...meta })
        // version ของ server แทนของเครื่องนี้ — เปิดแกลเลอรีครั้งหน้าไม่ต้องโหลดรูปเดิมซ้ำ
        if (thumbCache.record(job.id)?.blob === shot.blob) {
          await thumbCache.save({ projectId: job.id, version: receipt.version, sourceUpdatedAt: job.source, blob: shot.blob, ...meta })
        }
      } catch {
        // งานยังไม่ขึ้น cloud/ออฟไลน์ — ถ่ายรอบหน้า (แก้งานครั้งถัดไป) จะอัปโหลดใหม่
      }
    })()
  }
  // แกลเลอรีเปิด: อ่านภาพย่อจากแคชเครื่องนี้ แล้ว (cloud) โหลดเฉพาะรูปที่ version ของ server ใหม่กว่าในแคช
  const loadGalleryThumbs = useCallback(async (ids: string[]) => {
    await thumbCache.load(ids)
    if (!cloud?.online) return
    const want = new Set(ids)
    const stale = cloud.items.filter((item) =>
      want.has(item.id) && !!item.thumbnail && thumbNeedsFetch(item.thumbnail.version, thumbCache.record(item.id)))
    for (let i = 0; i < stale.length; i += THUMBNAIL_BATCH_MAX) {
      const chunk = stale.slice(i, i + THUMBNAIL_BATCH_MAX)
      try {
        const images = await cloud.fetchThumbnails(chunk.map((item) => item.id))
        for (const image of images) {
          const meta = chunk.find((item) => item.id === image.projectId)?.thumbnail
          await thumbCache.save({
            projectId: image.projectId,
            version: image.version,
            blob: base64ToBlob(image.imageBase64, image.mimeType),
            ...(meta ? { kind: meta.kind, label: meta.label } : {}),
          })
        }
      } catch {
        return // ออฟไลน์/server ล้ม — การ์ดแสดงไอคอนไปก่อน
      }
    }
  }, [cloud, thumbCache])

  const thumbCapture = <ThumbnailCapture decos={decos} fillImage={fillImage} onCapture={onThumbCaptured} />
  const thumbnailStage = thumbJob && thumbJob.id === activeId && (
    <div className="thumb-stage" aria-hidden="true">
      <Suspense fallback={null}>
        {kind === 'box' ? (
          <Viewer3D
            dieline={dieline}
            mat={mat}
            fold={1}
            depth={template.foldDepth({ W, D, H }, mat)}
            tilt={template.tilt}
            spin={template.spin}
            decos={decos}
            fillColor={fillColor}
            fillGrad={fillGrad}
            fillImage={fillImage}
            watermark={watermark}
            extra={thumbCapture}
          />
        ) : kind === 'vessel' && vessel ? (
          <VesselViewer3D vessel={vessel} mat={mat} decos={decos} fillColor={fillColor} fillImage={fillImage} fillGrad={fillGrad} watermark={watermark} capStyle={capStyle} capColor={capColor} extra={thumbCapture} />
        ) : kind === 'pouch' && pouch ? (
          <PouchViewer3D pouch={pouch} mat={mat} decos={decos} fillColor={fillColor} fillImage={fillImage} fillGrad={fillGrad} watermark={watermark} extra={thumbCapture} />
        ) : null}
      </Suspense>
    </div>
  )

  const viewer3D = (
    <>
      <Suspense fallback={<div className="viewer-loading">{t('กำลังโหลดมุมมอง 3 มิติ…', 'Loading 3D view…')}</div>}>
        {kind === 'box' ? (
          <Viewer3D
            dieline={dieline}
            mat={mat}
            fold={fold}
            artworkPreview={!!artCurrentId && (copilotOpen || stageOpen) && templateId === 'tuck-end'}
            depth={template.foldDepth({ W, D, H }, mat)}
            tilt={template.tilt}
            spin={template.spin}
            decos={decos}
            fillColor={fillColor}
            fillGrad={fillGrad}
            fillImage={fillImage}
            dims={dims3dOn}
            lengthUnit={unit}
            dimVariant="lines"
            transparentBackground={isV2}
            lightMode={lightMode3d}
            watermark={watermark}
          />
        ) : kind === 'vessel' ? (
          <VesselViewer3D vessel={vessel!} mat={mat} decos={decos} fillColor={fillColor} fillImage={fillImage} fillGrad={fillGrad} dims={dims3dOn} lengthUnit={unit} transparentBackground={isV2} lightMode={lightMode3d} watermark={watermark} capStyle={capStyle} capColor={capColor} />
        ) : (
          <PouchViewer3D pouch={pouch!} mat={mat} decos={decos} fillColor={fillColor} fillImage={fillImage} fillGrad={fillGrad} dims={dims3dOn} lengthUnit={unit} dimVariant="lines" transparentBackground={isV2} lightMode={lightMode3d} watermark={watermark} />
        )}
      </Suspense>
      {/* V2: แท็บโมเดล + มุมมอง 3D ที่ขยายจากจอเล็ก ใช้แถบพับ/เครื่องมือขนาด-แสงชุดเดียวกัน (ดีไซน์ผู้ใช้ 4 ธ.ค. 2026) */}
      {isV2 ? !pip3dCompact && (
        <div className="v2-model-view-tools" onKeyDown={(event) => {
          if (event.key === 'Escape') setModelLightsOpen(false)
        }}>
          <button type="button" aria-pressed={showDims3d} title={t('แสดงขนาดบนโมเดล', 'Show model dimensions')}
            aria-label={t('แสดงขนาดบนโมเดล', 'Show model dimensions')} onClick={() => setShowDims3d((value) => !value)}>
            <img src={modelViewerAssets.dimensions} alt="" />
          </button>
          <button type="button" aria-expanded={modelLightsOpen} aria-controls="v2-model-light-options"
            aria-label={t('รูปแบบแสง', 'Lighting presets')} title={t('รูปแบบแสง', 'Lighting presets')}
            onClick={() => setModelLightsOpen((value) => !value)}>
            <img src={modelViewerAssets.lighting} alt="" />
          </button>
          {modelLightsOpen && (
            <div className="v2-model-light-options" id="v2-model-light-options" role="group" aria-label={t('รูปแบบแสง', 'Lighting presets')}>
              {([
                ['threePoint', t('แสง 3 จุด', 'Three-point'), modelViewerAssets.threePoint],
                ['studio', t('สตูดิโอ', 'Studio'), modelViewerAssets.studio],
              ] as const).map(([id, label, icon]) => (
                <button key={id} type="button" aria-pressed={vivid3d && lightRig3d === id} onClick={() => {
                  setVivid3d(!(vivid3d && lightRig3d === id))
                  setLightRig3d(id)
                }}>
                  <img src={icon} alt="" />{label}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : !pip3dCompact && (
      <div className="viewer3d-tools">
        <button
          type="button"
          className={`dim3d-toggle${showDims3d ? ' on' : ''}`}
          aria-pressed={showDims3d}
          title={showDims3d ? t('ซ่อนขนาดบนโมเดล', 'Hide model dimensions') : t('แสดงขนาดบนโมเดล', 'Show model dimensions')}
          onClick={() => setShowDims3d((v) => !v)}
        >
          <span className="dim3d-toggle-ic" aria-hidden>
            ⟺
          </span>
          {t('ขนาด', 'Size')}
        </button>
        <button
          type="button"
          className={`light3d-toggle${vivid3d ? ' on' : ''}`}
          aria-pressed={vivid3d}
          title={vivid3d ? t('ปิดแสงสด (แสงนุ่ม)', 'Turn off vivid light (soft light)') : t('เปิดแสงสด (สีสด/สว่างขึ้น)', 'Turn on vivid light (brighter, richer colour)')}
          onClick={() => setVivid3d((v) => !v)}
        >
          <span className="light3d-toggle-ic" aria-hidden>
            ☀
          </span>
          {t('แสงสด', 'Vivid light')}
        </button>
        {vivid3d && (
          <div className="light-rig" role="group" aria-label={t('รูปแบบแสง', 'Lighting')}>
            {(
              [
                ['studio', t('สตูดิโอ', 'Studio'), t('แสงฟุ้งรอบด้าน เงาน้อย — เช็กลาย/สีได้ทุกด้าน', 'Soft light all round, few shadows — check art/colour on every side')],
                ['threePoint', t('3 จุด', '3-point'), t('ไฟหลัก + ไฟเติม + ไฟส่องขอบ — มีมิติแบบภาพโฆษณาสินค้า', 'Key + fill + rim light — dimensional, like a product ad')],
              ] as const
            ).map(([id, label, tip]) => (
              <button
                key={id}
                type="button"
                className={lightRig3d === id ? 'on' : ''}
                aria-pressed={lightRig3d === id}
                title={tip}
                onClick={() => setLightRig3d(id)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      )}
    </>
  )
  // แท็บ "ออกแบบ" = โชว์ 3D ของแพ็กเกจเป็นจอหลัก (แทน blueprint)
  const design3D = sideTab === 'design'
  const renderStepTabs = (className: string) => (
    <div className={`tabbar ${className}`} role="tablist" aria-label={readOnly ? t('มุมมองงาน', 'Project views') : t('ขั้นตอนงาน', 'Workflow steps')}>
      {(
        [
          ['design', readOnly ? t('ดู 3D', '3D view') : t('ออกแบบ', 'Design')],
          ['artwork', readOnly ? t('แผ่นคลี่', 'Blueprint') : t('ตกแต่ง', 'Decorate')],
          ['export', t('ส่งออก', 'Export')],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          role="tab"
          className={`tab${sideTab === id ? ' active' : ''}`}
          aria-selected={sideTab === id}
          onClick={() => {
            setSideTab(id)
            if (className === 'mobile-tabbar') {
              requestAnimationFrame(() => {
                const aside = asideRef.current
                const header = headerRef.current
                if (!aside || !header) return
                aside.scrollTop = 0
                window.scrollTo({ top: window.scrollY + aside.getBoundingClientRect().top - header.getBoundingClientRect().height - 8 })
              })
            }
          }}
        >
          {label}
        </button>
      ))}
    </div>
  )

  const modelBusy = aiBusy || projectBusy
  const modelMaterials = MATERIALS.filter((material) => {
    if (packKind(material) !== kind) return false
    if (isCard) return CARD_STOCK_IDS.includes(material.id)
    if (isSticker) return material.id.startsWith('sticker-')
    if (isTube) return material.form === 'tube'
    return !material.id.startsWith('sticker-') && material.form !== 'tube' && !isCardMat(material)
  }).sort((a, b) => isCard ? CARD_STOCK_IDS.indexOf(a.id) - CARD_STOCK_IDS.indexOf(b.id) : 0)

  const selectModelOption = (target: NewWorkTarget, selected: boolean) => {
    if (selected || modelBusy) return
    guardedSwitch(target, () => {
      const nextKind = packKind(getMaterial(target.materialId))
      if (nextKind === 'box') {
        if (kind !== 'box' || isCard || isSticker || target.template === 'card' || target.template === 'sticker' || isPrintMedia(target.template)) {
          changeMaterial(target.materialId)
        }
        changeTemplate(target.template)
      } else {
        changeMaterial(target.materialId)
        if (nextKind === 'pouch' && target.pouchStyle) {
          setPouchStyle(target.pouchStyle)
          applyStdSize(standardSizeFor(target.materialId, target.pouchStyle, 'pouch'))
        } else {
          resetKindSize(nextKind, target.materialId)
        }
      }
    })
  }
  const boxOption = (tp: typeof TEMPLATES[number]): ModelOption => {
    const selected = kind === 'box' && templateId === tp.id
    const image = tp.id === 'tuck-end' ? modelTypeAssets.foldingBox : tp.id === 'mailer' ? modelTypeAssets.mailer : modelPreviewAssets[tp.id]
    const icon = tp.id === 'card' ? <img src={modelTypeAssets.card} alt="" />
      : tp.id === 'banner' ? <ImageIcon size={40} strokeWidth={1.5} /> : tp.id === 'poster' ? <FileImage size={40} strokeWidth={1.5} />
      : tp.id === 'sticker' ? <img src={modelTypeAssets.sticker} alt="" /> : <IconBox size={40} />
    const title = tp.id === 'tuck-end' ? t('กล่องพับ', 'Folding box')
      : tp.id === 'mailer' ? t('กล่องไปรษณีย์', 'Mailer box') : t(tp.nameTh, tp.nameEn)
    const detail = tp.id === 'tuck-end' ? t('เครื่องสำอางและขนม', 'Cosmetics and snacks')
      : tp.id === 'mailer' ? t('ส่งของและชุดของฝาก', 'Shipping and gift sets') : t(tp.detail, tp.detailEn)
    return {
      id: tp.id, title, detail, searchText: `${t(tp.nameTh, tp.nameEn)} ${t(tp.detail, tp.detailEn)}`, selected, image, icon,
      category: tp.id === 'card' || isPrintMedia(tp.id) ? 'card' : tp.id === 'sticker' ? 'sticker' : 'box',
      onSelect: () => selectModelOption({
        template: tp.id,
        materialId: tp.id === 'card' || isPrintMedia(tp.id) ? DEFAULT_CARD_MAT : tp.id === 'sticker' ? 'sticker-vinyl' : 'carton-300',
      }, selected),
    }
  }
  const boxOptions = v2Model ? TEMPLATES.map(boxOption) : []
  const bottleSelected = kind === 'vessel' && !isTube
  const modelOptions: ModelOption[] = v2Model ? [
    boxOptions.find((option) => option.id === 'tuck-end')!,
    {
      id: 'bottle', title: t('ขวดและภาชนะ', 'Bottles & vessels'),
      detail: t('ขวด PET · แก้ว · กระป๋อง', 'PET · Glass · Cans'),
      category: 'vessel', selected: bottleSelected, image: modelTypeAssets.bottle,
      onSelect: () => selectModelOption({ template: 'tuck-end', materialId: 'pet-bottle' }, bottleSelected),
    },
    boxOptions.find((option) => option.id === 'mailer')!,
    {
      id: 'tube', title: t('หลอดครีม', 'Cosmetic tube'), category: 'tube', selected: isTube, image: modelPreviewAssets.tube, icon: <IconTube size={40} />,
      onSelect: () => selectModelOption({ template: 'tuck-end', materialId: 'tube-laminate' }, isTube),
    },
    ...POUCH_STYLES.filter((option) => option.id !== 'box' || pouchStyle === 'box').map((option): ModelOption => {
      const selected = kind === 'pouch' && pouchStyle === option.id
      return {
        id: `pouch-${option.id}`, title: t(option.nameTh, option.nameEn), detail: t(option.detail, option.detailEn), category: 'pouch', selected,
        image: modelPreviewAssets[`pouch-${option.id}`], icon: <IconPouch size={40} />,
        onSelect: () => selectModelOption({
          template: 'tuck-end', materialId: kind === 'pouch' ? materialId : 'pouch-foil', pouchStyle: option.id,
        }, selected),
      }
    }),
    ...boxOptions.filter((option) => option.id !== 'tuck-end' && option.id !== 'mailer'),
  ] : []

  const v2CapPresets = [
    { id: 'screw', title: t('ฝาเกลียว', 'Screw cap'), image: modelMaterialAssets.screw },
    { id: 'flip', title: t('ฝาฟลิปท็อป', 'Flip-top cap'), image: modelMaterialAssets.flipTop },
    { id: 'pump', title: t('หัวปั๊ม', 'Pump'), image: modelMaterialAssets.pump },
  ] as const
  const v2MaterialPanel = v2Model && (isBanner ? (
    // แบนเนอร์เป็นภาพดิจิทัลสำหรับโซเชียลมีเดีย — ไม่มีวัสดุให้เลือก
    <div className="v2-model-fields">
      <section className="v2-model-section">
        <h2>{t('วัสดุของบรรจุภัณฑ์', 'Packaging material')}</h2>
        <p className="hint">{t('แบนเนอร์เป็นภาพสำหรับโพสต์บนโซเชียลมีเดีย ไม่ต้องเลือกวัสดุ — ส่งออกเป็นไฟล์ PNG/JPG ตามขนาดพิกเซล', 'Banners are images for social media posts, so there is no material to choose — export as PNG/JPG at the pixel size')}</p>
      </section>
    </div>
  ) : (
    <div className="v2-model-fields">
      <section className="v2-model-section">
        <h2>{t('วัสดุของบรรจุภัณฑ์', 'Packaging material')}</h2>
        <div className="v2-model-material-list">
          {modelMaterials.map((material) => {
            const image = material.id === 'pouch-foil' || material.id === 'aluminum' ? modelMaterialAssets.foil
              : material.id === 'carton-300' || material.id === 'carton-400' ? modelMaterialAssets.paper : undefined
            const grammage = /^carton-(300|400)$/.exec(material.id)?.[1]
            return (
              <button key={material.id} type="button" disabled={modelBusy} aria-pressed={materialId === material.id}
                onClick={() => changeMaterial(material.id)}>
                {image ? <img src={image} alt="" /> : <span className="v2-model-material-swatch" style={{ backgroundColor: material.color }} />}
                <span>
                  <strong>{grammage ? t('กระดาษกล่องแป้ง', 'Paperboard') : t(material.nameTh, material.nameEn)}</strong>
                  <small>{grammage ? t(`หนา ${grammage} แกรม`, `${grammage} gsm`)
                    : material.foldable ? t(`หนา ${material.thickness} มม.`, `${material.thickness} mm thick`) : t(material.process, material.processEn)}</small>
                </span>
              </button>
            )
          })}
        </div>
      </section>
      {(showNeck || isTube) && (
        <section className="v2-model-section">
          <h2>{isTube ? t('ฝาหลอด', 'Tube cap') : t('รูปแบบฝาขวด', 'Bottle cap style')}</h2>
          <div className="v2-model-cap-color">
            {t('สีฝา', 'Cap colour')}
            <V2ColorDot value={capShown} label={t('สีฝา', 'Cap colour')} disabled={modelBusy} onChange={setCapColor} />
          </div>
          {showNeck ? (
            <>
              <div className="v2-model-tiles">
                {v2CapPresets.map((cap) => (
                  <ModelTile key={cap.id} title={cap.title} image={cap.image} selected={capStyle === cap.id}
                    disabled={modelBusy} onClick={() => setCapStyle(cap.id)} />
                ))}
              </div>
              <details className="v2-model-more">
                <summary>{t('ฝาแบบอื่น', 'More cap styles')}</summary>
                <div className="unit-toggle">
                  {CAP_STYLES.filter((cap) => !v2CapPresets.some((preset) => preset.id === cap.id)).map((cap) => (
                    <button key={cap.id} type="button" disabled={modelBusy} aria-pressed={capStyle === cap.id}
                      className={capStyle === cap.id ? 'active' : ''} onClick={() => setCapStyle(cap.id)}>{t(cap.nameTh, cap.nameEn)}</button>
                  ))}
                </div>
              </details>
            </>
          ) : (
            <div className="unit-toggle">
              {TUBE_CAP_STYLES.map((cap) => {
                const selected = cap.id === 'oval' ? capStyle === 'oval' : capStyle !== 'oval'
                return <button key={cap.id} type="button" disabled={modelBusy} aria-pressed={selected}
                  className={selected ? 'active' : ''} onClick={() => setCapStyle(cap.id)}>{t(cap.nameTh, cap.nameEn)}</button>
              })}
            </div>
          )}
        </section>
      )}
    </div>
  ))

  const stickerSettings = !readOnly && isSticker && (
    <>
      {isSticker && (
        <Group title={t('ไดคัท', 'Die cut')} open={groups.label} onToggle={() => toggleGroup('label')}>
          {/* รูปทรงไดคัท: รูปทรงพื้นฐาน (พอดีกรอบ W×H — ปรับกว้าง/สูงได้จากช่องขนาด) หรือ ตามรูปลาย */}
          <div className="sticker-shapes" role="group" aria-label={t('รูปทรงไดคัท', 'Cut shape')}>
            {STICKER_BASIC_SHAPES.map((sh) => {
              const pts = stickerOutline(sh.id, 30, 30)
              return (
                <button
                  key={sh.id}
                  type="button"
                  className={`sticker-shape${stickerCut.shape === sh.id ? ' active' : ''}`}
                  aria-pressed={stickerCut.shape === sh.id}
                  disabled={aiBusy}
                  title={t(sh.nameTh, sh.nameEn)}
                  onClick={() => setStickerCut({ ...stickerCut, shape: sh.id })}
                >
                  <svg viewBox="-3 -3 36 36" aria-hidden="true">
                    <path d={`M ${pts.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L ')} Z`} />
                  </svg>
                  <span>{t(sh.linesTh, sh.linesEn).split('|').map((word) => <span key={word} className="word">{word}</span>)}</span>
                </button>
              )
            })}
            <button
              type="button"
              className={`sticker-shape${stickerCut.shape === 'contour' ? ' active' : ''}`}
              aria-pressed={stickerCut.shape === 'contour'}
              disabled={aiBusy}
              title={t('ตามรูป', 'Follow artwork')}
              onClick={() => setStickerCut({ ...stickerCut, shape: 'contour' })}
            >
              <svg viewBox="-3 -3 36 36" aria-hidden="true">
                <path d="M6 22 C2 14 8 4 15 7 C20 1 31 6 26 15 C31 22 22 31 15 26 C10 31 3 28 6 22 Z" strokeDasharray="3 2" />
              </svg>
              <span>{t('ตามรูป', 'Follow artwork')}</span>
            </button>
          </div>
          {stickerCut.shape !== 'contour' && (
            <p className="hint">
              {t('ปรับกว้าง (W) × สูง (H) ได้ที่ช่องขนาด — วงกลมตั้ง W = H', 'Set width (W) × height (H) in the size panel — W = H for a circle')}
            </p>
          )}
          {stickerCut.shape === 'contour' && (
            <>
              <div className="unit-toggle sticker-seg" role="group" aria-label={t('ขอบ', 'Border')}>
                <button
                  type="button"
                  className={stickerCut.border === 'white' ? 'active' : ''}
                  aria-pressed={stickerCut.border === 'white'}
                  disabled={aiBusy}
                  onClick={() => setStickerCut({ ...stickerCut, border: 'white' })}
                >
                  {t('มีขอบขาว', 'White border')}
                </button>
                <button
                  type="button"
                  className={stickerCut.border === 'none' ? 'active' : ''}
                  aria-pressed={stickerCut.border === 'none'}
                  disabled={aiBusy}
                  onClick={() => setStickerCut({ ...stickerCut, border: 'none' })}
                >
                  {t('ไม่มีขอบขาว', 'No border')}
                </button>
              </div>
              {stickerCut.border === 'white' && (
                <DimField
                  lengthUnit={unit}
                  label={t('ความกว้างขอบขาว', 'Border width')}
                  value={stickerCut.offset}
                  min={STICKER_OFFSET_MIN}
                  max={STICKER_OFFSET_MAX}
                  disabled={aiBusy}
                  onChange={(v) => setStickerCut({ ...stickerCut, offset: v })}
                />
              )}
              <p className="hint">
                {contourStatus === 'no-art'
                  ? t(
                      'ยังไม่มีลายบนแผ่น — วางรูป (แนะนำ PNG พื้นใส) หรือข้อความในแท็บตกแต่ง ระบบจะสร้างเส้นตัดตามรูปให้เอง ระหว่างนี้ใช้สี่เหลี่ยมไปก่อน',
                      'No artwork yet — add an image (transparent PNG works best) or text in Decorate and the cut line will follow it; a rectangle is used meanwhile',
                    )
                  : contourStatus === 'pending'
                    ? t('กำลังสร้างเส้นตัดตามรูป…', 'Tracing the cut line…')
                    : contourStatus === 'empty'
                      ? stickerCut.border === 'none'
                        ? t(
                            `ลายบางเกินไปสำหรับแบบไม่มีขอบขาว — ตัดเข้าเนื้อ ${NO_BORDER_INSET} มม. แล้วไม่เหลือชิ้นที่ตัดได้ (เส้นที่บางกว่า ~2 มม. หายหมด) ลองใช้แบบมีขอบขาว หรือขยาย/หนาลาย`,
                            `Artwork too thin for no-border — after cutting ${NO_BORDER_INSET} mm inside nothing is left (strokes under ~2 mm vanish); use a white border or enlarge/thicken the art`,
                          )
                        : t('ลายเล็กเกินไป ไม่พบชิ้นที่ตัดได้ — ขยายลาย', 'Artwork too small to cut — enlarge it')
                      : stickerCut.border === 'white'
                    ? t(
                        `เส้นตัดห่างขอบลาย ${stickerCut.offset} มม. รอบตัว (ขั้นต่ำ ${STICKER_RULES.minBorder} มม.) มุมโค้งมนให้ตัดสวย`,
                        `Cut runs ${stickerCut.offset} mm outside the artwork (min ${STICKER_RULES.minBorder} mm), corners rounded`,
                      )
                    : t(
                        `ตัดเข้าในเนื้อลาย ${NO_BORDER_INSET} มม. — สีจึงเลยเส้นตัดออกไปพอดีเงื่อนไขเผื่อสี ≥${STICKER_RULES.minBleed} มม. (ส่วนที่บางกว่า 2 มม. อาจหาย)`,
                        `Cut sits ${NO_BORDER_INSET} mm inside the artwork so colour runs past it (bleed ≥${STICKER_RULES.minBleed} mm); parts thinner than 2 mm may drop out`,
                      )}
              </p>
            </>
          )}
          <StickerIssues issues={stickerIssues} actions={{ edge: edgeAction }} />
        </Group>
      )}

      {isSticker && (
        <Group title={t('แผ่นสติกเกอร์', 'Sticker sheet')} open={groups.label} onToggle={() => toggleGroup('label')}>
          <div className="sticker-sheets" role="group" aria-label={t('ขนาดแผ่น', 'Sheet size')}>
            <button
              type="button"
              className={!stickerCut.sheet ? 'active' : ''}
              aria-pressed={!stickerCut.sheet}
              disabled={aiBusy}
              onClick={() => updateSheet({ sheet: undefined, perSheet: undefined })}
            >
              {t('ดวงเดียว', 'Single')}
            </button>
            {STICKER_SHEETS.map((sh) => (
              <button
                key={sh.id}
                type="button"
                className={stickerCut.sheet === sh.id ? 'active' : ''}
                aria-pressed={stickerCut.sheet === sh.id}
                disabled={aiBusy}
                onClick={() => updateSheet({ sheet: sh.id })}
              >
                {sh.nameTh}
              </button>
            ))}
            <button
              type="button"
              className={stickerCut.sheet === 'custom' ? 'active' : ''}
              aria-pressed={stickerCut.sheet === 'custom'}
              disabled={aiBusy}
              onClick={() => updateSheet({ sheet: 'custom' })}
            >
              {t('กำหนดเอง', 'Custom')}
            </button>
          </div>
          {stickerCut.sheet === 'custom' && (
            <>
              <DimField
                lengthUnit={unit}
                label={t('กว้างแผ่น', 'Sheet width')}
                value={stickerCut.sheetW ?? DEFAULT_CUSTOM_SHEET.w}
                min={CUSTOM_SHEET_MIN}
                max={CUSTOM_SHEET_MAX}
                disabled={aiBusy}
                onChange={(v) => updateSheet({ sheetW: v })}
              />
              <DimField
                lengthUnit={unit}
                label={t('ยาวแผ่น', 'Sheet height')}
                value={stickerCut.sheetH ?? DEFAULT_CUSTOM_SHEET.h}
                min={CUSTOM_SHEET_MIN}
                max={CUSTOM_SHEET_MAX}
                disabled={aiBusy}
                onChange={(v) => updateSheet({ sheetH: v })}
              />
              <div className="sheet-presets">
                {[
                  { label: 'SRA3', w: 320, h: 450 },
                  { label: 'SRA4', w: 225, h: 320 },
                  { label: '13×19″', w: 330, h: 483 },
                ].map((pz) => (
                  <button
                    key={pz.label}
                    type="button"
                    disabled={aiBusy}
                    onClick={() => updateSheet({ sheetW: pz.w, sheetH: pz.h })}
                  >
                    {pz.label} <span>{pz.w}×{pz.h}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {stickerCut.sheet && (
            <DimField
              lengthUnit={unit}
              label={t('ขอบแผ่น (ตามโรงพิมพ์)', 'Sheet margin (per printer)')}
              value={sheetMargin}
              min={0}
              max={SHEET_MARGIN_MAX}
              disabled={aiBusy}
              onChange={(v) => updateSheet({ sheetMargin: v === SHEET_MARGIN ? undefined : v })}
            />
          )}
          {stickerCut.sheet && (
            <DimField
              lengthUnit={unit}
              label={t('ระยะห่างระหว่างดวง', 'Gap between stickers')}
              value={sheetGap}
              min={SHEET_GAP}
              max={SHEET_GAP_MAX}
              disabled={aiBusy}
              onChange={(v) => updateSheet({ sheetGap: v === SHEET_GAP ? undefined : v })}
            />
          )}
          {sheetLayout && (
            <>
              <div className="unit-toggle sticker-seg" role="group" aria-label={t('วิธีกำหนด', 'Sizing')}>
                <button
                  type="button"
                  className={!stickerCut.perSheet ? 'active' : ''}
                  aria-pressed={!stickerCut.perSheet}
                  disabled={aiBusy}
                  onClick={() => updateSheet({ perSheet: undefined })}
                >
                  {t('กำหนดขนาด', 'Set size')}
                </button>
                <button
                  type="button"
                  className={stickerCut.perSheet ? 'active' : ''}
                  aria-pressed={!!stickerCut.perSheet}
                  disabled={aiBusy}
                  onClick={() => updateSheet({ perSheet: Math.max(1, sheetLayout.count || 1) })}
                >
                  {t('กำหนดจำนวน', 'Set count')}
                </button>
              </div>
              {!!stickerCut.perSheet && (
                <PerSheetField
                  value={stickerCut.perSheet}
                  disabled={aiBusy}
                  onCommit={askCount}
                  label={t('จำนวนต่อแผ่น', 'Stickers per sheet')}
                  unit={t('ดวง', 'pcs')}
                />
              )}
              {perSheetErr && (
                <div className="sticker-issues has-err" role="alert">
                  {t(
                    `ใส่ ${stickerCut.perSheet} ดวงไม่ได้ — ดวงจะเล็กกว่า ${STICKER_MIN_SIZE} มม. (หรือขอบขาวกว้างเกินช่อง) ลดจำนวน หรือเลือกแผ่นใหญ่ขึ้น`,
                    `Can't fit ${stickerCut.perSheet} — stickers would be under ${STICKER_MIN_SIZE} mm (or the border is too wide); lower the count or pick a bigger sheet`,
                  )}
                </div>
              )}
              {!perSheetErr && !!stickerCut.perSheet && sheetLayout.count < stickerCut.perSheet && (
                <div className="sticker-issues" role="alert">
                  {t(
                    `ตอนนี้ได้ ${sheetLayout.count} จาก ${stickerCut.perSheet} ดวงที่ขนาดนี้ — `,
                    `Currently ${sheetLayout.count} of ${stickerCut.perSheet} fit at this size — `,
                  )}
                  <button type="button" className="link-btn" onClick={() => askCount(stickerCut.perSheet!)}>
                    {t('จัดขนาดใหม่', 'Resize again')}
                  </button>
                </div>
              )}
              {!!stickerCut.perSheet && sheetLayout.count >= stickerCut.perSheet && !!countPlan && countPlan.scale > 1.02 && (
                <p className="hint">
                  {t(
                    `ที่ ${stickerCut.perSheet} ดวง ขยายได้ถึง ${sizeText(countPlan.w, countPlan.h)} — `,
                    `At ${stickerCut.perSheet} per sheet it can grow to ${sizeText(countPlan.w, countPlan.h)} — `,
                  )}
                  <button type="button" className="link-btn" onClick={() => askCount(stickerCut.perSheet!)}>
                    {t('ขยายให้เต็ม', 'Enlarge')}
                  </button>
                </p>
              )}
            </>
          )}
          {!sheetLayout ? (
            <p className="hint">
              {t(
                'เลือกขนาดแผ่นเพื่อเรียงสติกเกอร์ดวงนี้ซ้ำเต็มแผ่นอัตโนมัติ (แบบแผ่นสติกเกอร์ไดคัท) — ไฟล์ส่งออกจะเป็นทั้งแผ่น',
                'Pick a sheet size to repeat this sticker across a kiss-cut sheet automatically — exports become the whole sheet',
              )}
            </p>
          ) : sheetLayout.count === 0 ? (
            <div className="sticker-issues has-err" role="alert">
              {t(
                `ดวงใหญ่เกินแผ่น ${sheetLayout.sheet.nameTh} (${sheetLayout.sheet.w}×${sheetLayout.sheet.h} มม. เว้นขอบ ${sheetMargin} มม.) — ลดขนาดสติกเกอร์ ลดขอบแผ่น หรือเลือกแผ่นใหญ่ขึ้น`,
                `Sticker is larger than ${sheetLayout.sheet.nameTh} (${sheetLayout.sheet.w}×${sheetLayout.sheet.h} mm, ${sheetMargin} mm margin) — shrink it, reduce the margin or pick a bigger sheet`,
              )}
            </div>
          ) : (
            <>
              <StickerSheetPreview
                layout={sheetLayout}
                sheetDieline={exportDieline}
                piece={dieline}
                thumb={stickerThumb}
                fillColor={fillImage ? null : fillColor}
                watermark={watermark}
              />
              <div className="sheet-stats">
                <b>
                  {t(
                    `${sheetLayout.count} ดวง/แผ่น ${sheetLayout.sheet.nameTh}`,
                    `${sheetLayout.count} per ${sheetLayout.sheet.nameTh} sheet`,
                  )}
                </b>
                <span>
                  {t('ดวงละ', 'each')} {fmtMm(cutBox(dieline).x1 - cutBox(dieline).x0)}×
                  {fmtMm(cutBox(dieline).y1 - cutBox(dieline).y0)} {t('มม.', 'mm')} · {sheetLayout.cols}×{sheetLayout.rows}
                  {sheetLayout.rotated ? t(' · หมุน 90°', ' · rotated 90°') : ''}
                  {sheetLayout.sheet.perA3 > 1 &&
                    ' · ' +
                      t(
                        `A3 1 แผ่น = ${sheetLayout.sheet.perA3} แผ่น = ${sheetLayout.count * sheetLayout.sheet.perA3} ดวง`,
                        `1 A3 = ${sheetLayout.sheet.perA3} sheets = ${sheetLayout.count * sheetLayout.sheet.perA3} stickers`,
                      )}
                </span>
                <span>
                  {t(
                    `สั่ง ${qty.toLocaleString('th-TH')} ดวง → ${stickerSheetsNeeded(qty, sheetLayout.count).toLocaleString('th-TH')} แผ่น ${sheetLayout.sheet.nameTh}` +
                      (sheetLayout.sheet.perA3 > 1
                        ? ` (≈ ${Math.ceil(stickerSheetsNeeded(qty, sheetLayout.count) / sheetLayout.sheet.perA3).toLocaleString('th-TH')} แผ่น A3)`
                        : ''),
                    `${qty.toLocaleString('en-US')} stickers → ${stickerSheetsNeeded(qty, sheetLayout.count).toLocaleString('en-US')} ${sheetLayout.sheet.nameTh} sheets` +
                      (sheetLayout.sheet.perA3 > 1
                        ? ` (≈ ${Math.ceil(stickerSheetsNeeded(qty, sheetLayout.count) / sheetLayout.sheet.perA3).toLocaleString('en-US')} A3)`
                        : ''),
                  )}
                </span>
              </div>
              <p className="hint">
                {t(
                  `เส้นตัดแต่ละดวงห่างกัน ${sheetGap} มม. (ขั้นต่ำ ${SHEET_GAP} มม. ตามโรงพิมพ์) · ห่างขอบแผ่น ${sheetMargin} มม. · ไฟล์ PDF/SVG/DXF ที่ดาวน์โหลดเป็นทั้งแผ่น`,
                  `Cut lines ${sheetGap} mm apart (printer minimum ${SHEET_GAP} mm) · ${sheetMargin} mm from the sheet edge · PDF/SVG/DXF downloads contain the whole sheet`,
                )}
              </p>
            </>
          )}
        </Group>
      )}
    </>
  )

  // ปรับขนาดแล้วลายย่อ/บีบตามแผงเอง → เตือนเมื่อเล็กเกินอ่าน ทับกัน หรือฉลากเกือบหาย (T2–T4 รายงานขวด)
  const sizeWarnOn = v2Model ? modelTab === 'size' : !!sizeFloatEl
  const sizeWarn = useMemo(() => {
    if (!sizeWarnOn) return null
    const label = vessel && !isTube ? Math.round((vessel.labelY1 - vessel.labelY0) * 2) / 2 : null
    const squeezed = label !== null && labelSqueezed(label, labelBox?.h) ? label : null
    const small = isBanner ? [] : smallTexts(decos) // แบนเนอร์เป็นพิกเซลบนจอ ไม่ใช่งานพิมพ์
    const clash = textClashes(decos)
    return squeezed !== null || small.length || clash.length ? { squeezed, small, clash } : null
  }, [sizeWarnOn, vessel, isTube, isBanner, labelBox, decos])
  const sizeWarnEl = sizeWarn && (() => {
    const { squeezed, small, clash } = sizeWarn
    const mm = t('มม.', 'mm')
    const name = (d: Deco) => {
      const s = decoLabel(d, lang).replace(/\s+/g, ' ').trim()
      return s.length > 18 ? `${s.slice(0, 17)}…` : s
    }
    const some = (list: string[]) => list.slice(0, 2).join(', ') + (list.length > 2 ? t(` และอีก ${list.length - 2}`, ` and ${list.length - 2} more`) : '')
    return (
      <div className="size-warn" role="status">
        {squeezed !== null && <p>
          <b>{t(`ฉลากเหลือสูง ${squeezed} ${mm}`, `Label is only ${squeezed} ${mm} high`)}{labelBox?.h !== undefined && t(` จากที่ตั้งไว้ ${labelBox.h}`, ` (set to ${labelBox.h})`)}</b>
          {t(`ลดความสูงไหล่ หรือเพิ่มความสูง${isTin ? 'ตัวภาชนะ' : 'ตัวขวด'}`, 'Lower the shoulder or make the body taller')}
        </p>}
        {small.length > 0 && <p>
          <b>{t(`ตัวอักษรเล็กเกินอ่าน ${small.length} ชิ้น`, `${small.length} text item(s) too small to read`)}</b>
          {t(`เล็กสุด ${Math.min(...small.map((d) => d.size)).toFixed(1)} ${mm} ควรอย่างน้อย ${MIN_READ_TEXT_MM} ${mm}: `, `Smallest ${Math.min(...small.map((d) => d.size)).toFixed(1)} ${mm}, use at least ${MIN_READ_TEXT_MM} ${mm}: `)}
          {some(small.map(name))}
        </p>}
        {clash.length > 0 && <p>
          <b>{t(`ข้อความทับกัน ${clash.length} คู่`, `${clash.length} overlapping text pair(s)`)}</b>
          {some(clash.map(([a, b]) => `${name(a)} × ${name(b)}`))}
        </p>}
      </div>
    )
  })()

  const v2LabelSettings = v2Model && vessel && !isTube && (() => {
    const short = labelStyle === 'band' || labelStyle === 'neck'
    const height = Math.round((vessel.labelY1 - vessel.labelY0) * 2) / 2
    const lower = Math.ceil(vessel.labelRange[0] * 2) / 2
    const upper = Math.max(lower, Math.floor((vessel.labelRange[1] - height) * 2) / 2)
    const y = Math.round(vessel.labelY0 * 2) / 2
    const placeLabel = (position: number, discrete = false) =>
      changeLabel({ ...labelBox, y: position, h: height }, labelStyle, discrete)
    const selectLabel = (style: LabelStyle) => {
      if (labelStyle === style) return
      changeLabel(labelBox?.w === undefined ? undefined : { w: labelBox.w }, style, true)
    }
    const positions = [
      { id: 'top', value: upper, label: t('ขอบบน', 'Top'), image: modelSizeAssets.labelTop },
      { id: 'middle', value: Math.round(lower + upper) / 2, label: t('กึ่งกลาง', 'Center'), image: modelSizeAssets.labelMiddle },
      { id: 'bottom', value: lower, label: t('ขอบล่าง', 'Bottom'), image: modelSizeAssets.labelBottom },
    ]
    const labelHeightControl = <DimField compact lengthUnit={unit} label={t('ความกว้างฉลาก', 'Label height')} value={height}
      min={LABEL_MIN} max={Math.max(LABEL_MIN, Math.floor((vessel.labelRange[1] - vessel.labelRange[0]) * 2) / 2)}
      disabled={modelBusy} onChange={(value) => changeLabel({ ...labelBox, y, h: value })} onEditBoundary={sizeEditBoundary} />
    const rect = vessel.rect
    return (
      <section className="v2-model-section">
        <h2>{t('รูปแบบฉลาก', 'Label style')}</h2>
        <div className="v2-model-tiles v2-model-tiles--wide">
          <ModelTile title={t('คลุมลำตัว', 'Full body')} image={modelSizeAssets.fullLabel} selected={!short}
            disabled={modelBusy} onClick={() => { if (short) selectLabel('body') }} />
          <ModelTile title={t('ครึ่งลำตัว', 'Half body')} image={modelSizeAssets.halfLabel} selected={short}
            disabled={modelBusy} onClick={() => { if (!short) selectLabel('band') }} />
        </div>
        {short && labelHeightControl}
        <DimField compact lengthUnit={unit} label={t('ความยาวฉลาก', 'Label length')}
          value={vessel.labelArc >= 2 * Math.PI - 1e-9 ? Math.round(vessel.circ * 2) / 2 : vessel.label.width}
          min={LABEL_MIN} max={Math.max(LABEL_MIN, Math.round(vessel.circ * 2) / 2)}
          disabled={modelBusy} onChange={(value) => changeLabel({ ...labelBox, w: value })} onEditBoundary={sizeEditBoundary} />
        {short && (
          <>
            <div className="v2-label-position">
              <span>{t('ตำแหน่งฉลาก', 'Label position')}</span>
              <div role="group" aria-label={t('จัดตำแหน่งฉลาก', 'Align label')}>
                {positions.map(({ id, value, label, image }) => (
                  <button key={id} type="button" aria-label={label} title={label} aria-pressed={y === value}
                    disabled={modelBusy} onClick={() => placeLabel(value, true)}><img src={image} alt="" /></button>
                ))}
              </div>
            </div>
            <input type="range" className="v2-label-range" aria-label={t('ตำแหน่งฉลาก', 'Label position')}
              min={lower} max={upper} step={0.5} value={y} style={rangeFill(y, lower, upper)} disabled={modelBusy || upper === lower}
              onChange={(event) => placeLabel(Number(event.target.value))}
              onPointerDown={sizeEditBoundary} onPointerUp={sizeEditBoundary}
              onPointerCancel={sizeEditBoundary} onLostPointerCapture={sizeEditBoundary}
              onKeyUp={sizeEditBoundary} onBlur={sizeEditBoundary} />
          </>
        )}
        <details className="v2-model-more">
          <summary>{t('รูปแบบฉลากเพิ่มเติม', 'More label styles')}</summary>
          <div className="unit-toggle">
            {LABEL_STYLES.filter(({ id }) => id === 'full' || id === 'neck').map(({ id, nameTh, nameEn }) => (
              <button key={id} type="button" aria-pressed={labelStyle === id} className={labelStyle === id ? 'active' : ''}
                disabled={modelBusy} onClick={() => selectLabel(id)}>{t(nameTh, nameEn)}</button>
            ))}
          </div>
          {!short && showNeck && <>
            {labelHeightControl}
            <DimField compact lengthUnit={unit} label={t('ตำแหน่งฉลาก', 'Label position')} value={y}
              min={lower} max={upper} disabled={modelBusy || upper === lower}
              onChange={placeLabel} onEditBoundary={sizeEditBoundary} />
          </>}
          {rect && <div className="unit-toggle" role="group" aria-label={t('แบบฉลาก', 'Label coverage')}>
            <button type="button" aria-pressed={vessel.labelArc >= 2 * Math.PI - 1e-9}
              disabled={modelBusy} onClick={() => changeLabel({ ...labelBox, w: undefined }, labelStyle, true)}>
              {t('พันรอบ', 'Wrap-around')}
            </button>
            <button type="button" aria-pressed={vessel.labelArc < 2 * Math.PI - 1e-9}
              disabled={modelBusy} onClick={() => changeLabel({
                ...labelBox, w: Math.floor((rect.polygon ? rect.a : 2 * (rect.a - rect.rc)) * 0.9 * 2) / 2,
              }, labelStyle, true)}>
              {t('หน้าเดียว', 'Front only')}
            </button>
          </div>}
          {labelBox && <button type="button" className="link-btn" disabled={modelBusy} onClick={() => changeLabel(undefined, labelStyle, true)}>
            {t('กลับเป็นขนาดตามรูปแบบฉลาก', 'Reset to label style')}
          </button>}
        </details>
      </section>
    )
  })()

  const v2SizePanel = v2Model && (
    <div className="v2-model-fields">
      {showNeck && vessel ? (
        <>
          {capacityMl != null && <div className="v2-model-capacity">
            {t('ความจุโดยประมาณ', 'Est. capacity')} <strong>{formatCapacity(capacityMl, imperial, lang)}</strong>
          </div>}
          {canRectBottle(mat.id) && <section className="v2-model-section">
            <h2>{t('ทรงขวด', 'Bottle shape')}</h2>
            <div className="v2-model-tiles">
              {([
                ['round', t('ทรงกระบอก', 'Cylinder'), modelSizeAssets.cylinder, !vesselPolygon && rectDepth === undefined],
                ['rect', t('ทรงเหลี่ยม', 'Rectangular'), modelSizeAssets.rectangle, !vesselPolygon && rectDepth !== undefined],
                ['polygon', t('ทรงหลายเหลี่ยม', 'Hexagonal'), modelSizeAssets.polygon, vesselPolygon],
              ] as const).map(([id, title, image, selected]) => (
                <ModelTile key={id} title={title} image={image} selected={selected} disabled={modelBusy} onClick={() => pickBodyShape(id)} />
              ))}
            </div>
          </section>}
          <section className="v2-model-section">
            <div className="v2-size-heading">
              <h2>{t('ปรับแต่งบรรจุภัณฑ์', 'Adjust package')}</h2>
              <select aria-label={t('หน่วยวัด', 'Unit')} value={unit} onChange={(event) => setUnit(event.target.value as typeof unit)}>
                {LENGTH_UNITS.map((option) => <option key={option} value={option}>{t(unitLabelOf(option), option === 'in' ? 'inch' : option)}</option>)}
              </select>
            </div>
            <h3>{isTin ? t('ตัวภาชนะ', 'Container body') : t('ตัวขวด', 'Bottle body')}</h3>
            <DimField compact lengthUnit={unit} label={t('ความกว้าง', 'Body width')} value={W} min={30} max={250}
              disabled={modelBusy} onChange={(value) => changeDimension('W', value)} onEditBoundary={sizeEditBoundary} />
            <DimField compact lengthUnit={unit} label={t('ความสูง', 'Body height')} value={bodyH} min={Math.max(BODY_MIN, 30 - neckEff)}
              max={300 - neckEff} disabled={modelBusy} onChange={setBodyH} onEditBoundary={sizeEditBoundary} />
            {vessel.rect && !vesselPolygon && <DimField compact lengthUnit={unit} label={t('ความลึก', 'Body depth')}
              value={Math.round(vessel.rect.b * 4) / 2} min={rectDepthMin(neckD)} max={RECT_DEPTH_MAX} disabled={modelBusy} onChange={(v) => changeRectDepth(v)} onEditBoundary={sizeEditBoundary} />}
            <h3>{isTin ? t('คอภาชนะ', 'Container neck') : t('คอขวด', 'Bottle neck')}</h3>
            <DimField compact lengthUnit={unit} label={isTin ? t('ความกว้างคอ', 'Neck width') : t('ความกว้างคอขวด', 'Neck width')} value={neckD} min={20} max={neckMaxD(W, vesselPolygon)}
              disabled={modelBusy} onChange={(value) => changeDimension('D', value)} onEditBoundary={sizeEditBoundary} />
            <DimField compact lengthUnit={unit} label={isTin ? t('ความสูงคอ', 'Neck height') : t('ความสูงคอขวด', 'Neck height')} value={neckEff} min={NECK_MIN}
              max={Math.max(NECK_MIN, Math.min(150, 300 - bodyH))} disabled={modelBusy} onChange={setNeckLen} onEditBoundary={sizeEditBoundary} />
          </section>
          <section className="v2-model-section">
            <h2>{t('ทรงไหล่', 'Shoulder shape')}</h2>
            <div className="v2-model-tiles">
              {([
                ['flat', t('ตั้งฉาก', 'Square'), modelSizeAssets.squareShoulder],
                ['slope', t('ลาดตรง', 'Sloped'), modelSizeAssets.straightShoulder],
                ['round', t('โค้งมน', 'Rounded'), modelSizeAssets.roundShoulder],
              ] as const).map(([id, title, image]) => (
                <ModelTile key={id} title={title} image={image} flipImage selected={shoulderStyle === id} disabled={modelBusy} onClick={() => changeShoulderStyle(id)} />
              ))}
            </div>
            <DimField compact lengthUnit={unit} label={t('ความสูงไหล่', 'Shoulder height')} value={shoulderEff} min={SHOULDER_MIN}
              max={shoulderMax(mat.id, bodyH)} disabled={modelBusy} onChange={changeShoulderHeight} onEditBoundary={sizeEditBoundary} />
          </section>
        </>
      ) : (
        <>
          {stickerSettings}
          <div className="v2-size-host" ref={setSizeFloatEl} />
        </>
      )}
      {v2LabelSettings}
      {sizeWarnEl}
    </div>
  )

  // แผงสี V2 แก้ทั้งชุดที่เลือก (U1): ข้อความ/รูปทรง/เส้นวาดที่ไม่ล็อก — ตารางทั้งกลุ่ม = เฉพาะตัวอักษร (ช่องกับข้อความเป็นสีเดียวกันแล้วอ่านไม่ออก)
  // ค่าที่แสดงในแผง = ชิ้นแรกของชุด; ในชุดผสม "เส้น" ใช้สีเส้นแทนสีพื้นเสมอ และไม่ถูกล้างสีจนหาย
  type PaintDeco = Extract<Deco, { type: 'text' | 'shape' | 'path' }>
  const isLine = (d: Deco) => paintsStroke(d, multi)
  const paintItems = (multi ? decos.filter((d) => selectedIds.includes(d.id) && !d.locked && (!tableSel || d.type === 'text')) : selected ? [selected] : [])
    .filter((d): d is PaintDeco => d.type === 'text' || d.type === 'shape' || d.type === 'path')
  const selectedPaint: PaintDeco | undefined = paintItems[0]
  const colorPopoverOpen = useRef(false) // ป๊อปอัปสีเปิดค้างเมื่อเปลี่ยนชิ้นที่เลือก (U21)
  const paintBlocked = aiBusy || projectBusy || !selectedPaint || !!selectedPaint.locked
  const paintIsStroke = v2ColorTarget === 'stroke' || paintItems.length > 0 && paintItems.every(isLine)
  const patchPaint = (fn: (d: Deco) => Deco) => patchItems(paintItems.map((d) => d.id), fn)
  const paintAllText = paintItems.length > 0 && paintItems.every((d) => d.type === 'text')
  const changeFont = (font: string) => {
    const ids = decos.filter((d) => selectedIds.includes(d.id) && d.type === 'text' && !d.locked).map((d) => d.id)
    patchItems(ids, (d) => (d.type === 'text' ? withTextW({ ...d, font }) : d))
    if (tableSel) editDecos((ds) => refitTable(ds, tableSel.groupId))
  }
  const paintValue = selectedPaint?.type === 'text'
    ? paintIsStroke ? selectedPaint.strokeColor ?? null : selectedPaint.color
    : selectedPaint ? paintIsStroke ? selectedPaint.stroke : selectedPaint.fill : null
  const changePaint = (hex: string) => {
    if (paintBlocked) return
    patchPaint((deco) => {
      if (deco.type === 'text') return paintIsStroke
        ? { ...deco, strokeColor: hex, strokeW: deco.strokeW || .25 }
        : { ...deco, color: hex, grad: undefined }
      if (deco.type === 'shape' || deco.type === 'path') return paintIsStroke || isLine(deco)
        ? { ...deco, stroke: hex, strokeW: Math.max(SHAPE_STROKE_MIN, deco.strokeW || 0), ...(deco.type === 'shape' && deco.shape === 'line' ? { h: Math.max(SHAPE_STROKE_MIN, deco.strokeW || 0) } : {}) }
        : { ...deco, fill: hex, grad: undefined }
      return deco
    })
  }
  const clearPaint = () => {
    if (paintBlocked) return
    patchPaint((deco) => {
      if (multi && isLine(deco)) return deco
      if (deco.type === 'text') return paintIsStroke ? { ...deco, strokeColor: undefined, strokeW: undefined } : deco
      if (deco.type === 'shape' || deco.type === 'path') return paintIsStroke
        ? { ...deco, stroke: 'none', strokeW: 0 }
        : { ...deco, fill: 'none', grad: undefined }
      return deco
    })
  }

  // สไตล์เส้นขอบ (รูปทรง/เส้นวาด) — ไม่มี = ล้างเส้นขอบ; เลือกเส้นตอนยังไม่มีขอบ = ดำ หนา SHAPE_STROKE_MIN (ผู้ใช้ขอ 8 ธ.ค. 2026)
  // ความหนาเส้นขอบต่ำสุดในแผงสีเส้นขอบ: รูปทรง/เส้น/เส้นวาด 1 มม. (= ค่าเริ่มต้น, ผู้ใช้ขอ 8 ธ.ค. 2026); ขอบตัวอักษรคงเดิม 0
  const strokeMin = selectedPaint && selectedPaint.type !== 'text' ? SHAPE_STROKE_MIN : 0
  const strokeStyle: StrokeStyleId = !selectedPaint || selectedPaint.type === 'text' || selectedPaint.stroke === 'none' || !(selectedPaint.strokeW > 0)
    ? 'none' : selectedPaint.dash === true ? 'dash' : selectedPaint.dash ?? 'solid'
  const changeStrokeStyle = (style: StrokeStyleId) => {
    if (paintBlocked) return
    if (style === 'none') { clearPaint(); return }
    patchPaint((deco) => {
      if (deco.type !== 'shape' && deco.type !== 'path') return deco
      const strokeW = Math.max(SHAPE_STROKE_MIN, deco.strokeW || 0)
      const next = { ...deco, stroke: deco.stroke !== 'none' ? deco.stroke : '#000000', strokeW,
        ...(deco.type === 'shape' && deco.shape === 'line' ? { h: strokeW } : {}) }
      if (style === 'solid') delete next.dash
      else next.dash = style === 'dash' ? true : style
      return next
    })
  }

  // สรุปงานเป็นชื่อที่คนอ่านสำหรับข้อความทักทายของ Copilot (V2)
  const copilotJob: CopilotJob = (() => {
    const mm = t('มม.', 'mm')
    const n = (v: number) => String(Math.round(v * 10) / 10)
    const material = t(mat.nameTh, mat.nameEn)
    if (kind === 'pouch') {
      const ps = POUCH_STYLES.find((o) => o.id === pouchStyle)
      const flat = pouchStyle === 'flat' || pouchStyle === 'pillow'
      return { kind: 'pouch', name: ps ? t(ps.nameTh, ps.nameEn) : t('ถุง', 'Pouch'), material,
        size: flat ? `${n(W)} x ${n(H)} ${mm}` : `${n(W)} x ${n(H)} ${t('ก้น', 'base')} ${n(D)} ${mm}` }
    }
    if (kind === 'vessel') {
      return { kind: isTube ? 'tube' : 'vessel', name: isTube ? t('หลอดครีม', 'Cosmetic tube') : material, material,
        size: `⌀${n(W)} x ${t('สูง', 'H')} ${n(H)} ${mm}` }
    }
    const jobKind = templateId === 'card' ? 'card' : isBanner ? 'banner' : mediaId === 'poster' ? 'poster' : templateId === 'sticker' ? 'sticker' : 'box'
    // ชื่อเดียวกับการ์ดในแผงเลือกแบบ (boxOption)
    const name = templateId === 'tuck-end' ? t('กล่องพับ', 'Folding box') : templateId === 'mailer' ? t('กล่องไปรษณีย์', 'Mailer box') : t(template.nameTh, template.nameEn)
    return { kind: jobKind, name, material,
      size: jobKind === 'box' ? `${n(W)} x ${n(D)} x ${n(H)} ${mm}` : isBanner ? `${bannerPx(W)} x ${bannerPx(H)} px` : `${n(W)} x ${n(H)} ${mm}` }
  })()

  // แผง Copilot: V1 = ด้านขวา (drawer), V2 = แทนเนื้อหาแผงซ้ายเมื่อกดปุ่ม Copilot ในแถบซ้าย (panel)
  const renderCopilot = (variant: 'drawer' | 'panel') => (
          <CopilotDrawer
            variant={variant}
            job={copilotJob}
            open
            onClose={() => setCopilotOpen(false)}
            current={{ template: templateId, materialId, W, D, H, handle }}
            hasDesign={history.length > 0}
            onApplySpec={applySpec}
            requestSpec={cloud?.requestAiSpec}
            historySource={cloud}
            artwork={dieline ? {
              dieline, kind, template: pouch?.style ?? (kind === 'vessel' ? mat.form ?? 'vessel' : templateId), materialId, box: { W, D, H }, fillColor,
              existingCount: decos.length, decos, pouch,
              anchorRegions: artworkAnchorPanels, hexFaceWidth, onApply: applyAiArtwork,
              request: cloud?.requestAiArtwork, prepareImages: cloud ? rasterizeArtworkImages : undefined,
            } : null}
            lastSnapshotId={artCurrentId}
            onOpenStage={() => setStageOpen(true)}
            onLoadingChange={setAiBusy}
            allowApiKey={!cloud}
            credits={cloud && entitlementsStatus === 'ready' ? gateCredits : undefined}
            blockedReason={aiBlockedReason}
            onBlocked={() => setPricingOpen(true)}
            // ช่วงพัฒนา: เลือกรุ่น AI + ดูโทเคน/ค่าใช้จ่าย — local เปิดเสมอ, cloud ตามที่ server บอก (production ปิด)
            modelChoice={cloud ? entitlements?.aiModelChoice === true : true}
            onError={(code) => {
              // server บอกว่าเครดิตหมด (ฝั่ง client อาจยังเห็นเครดิตค้าง) — ซิงก์สิทธิ์แล้วให้ดูแพ็กเกจ ไม่ใช่ paywall รายแบบ
              if (code === 'AI_CREDITS_EXHAUSTED' && cloud) {
                void cloud.refreshEntitlements()
                setPricingOpen(true)
              }
            }}
          />
  )

  return (
    <LangCtx.Provider value={lang}>
    <div className={`app${isV2 ? ' editor-v2' : ''}${v2Model ? ' v2-model-workspace' : ''}${isV2 && v2PanelClosed && !readOnly ? ' v2-panel-closed' : ''}${readOnly ? ' editor-readonly' : ''}`} data-editor-version={editorVersion}>
      <header ref={headerRef} className={cloud ? 'with-plan' : undefined}>
        <h1>{isV2 && <img src={studioAssets.imgGroup} alt="" />}PackIt</h1>
        {onBackToProjects && !isV2 && <button type="button" className="editor-projects-link" disabled={projectBusy} onClick={onBackToProjects}>{t('งานของฉัน', 'My projects')}</button>}
        <ProjectGallery
          variant={isV2 ? 'studio' : 'classic'}
          items={cloud?.items ?? projects}
          activeId={activeId}
          activeProject={projects.find((project) => project.id === activeId)}
          busy={aiBusy || projectBusy}
          readOnly={readOnly}
          createDisabled={aiBusy || projectBusy || (cloud !== undefined && !cloud.online)}
          deleteDisabled={aiBusy || projectBusy || (cloud !== undefined && !cloud.online)}
          onCreate={newProject}
          onSwitch={(id) => void switchProject(id)}
          onRename={renameProject}
          onRenameTo={renameActive}
          onDelete={deleteProject}
          licensedIds={cloud ? licensed : undefined}
          thumbUrl={(id) => thumbCache.url(id)}
          thumbTick={thumbTick}
          onNeedThumbs={loadGalleryThumbs}
          onOpenList={isV2 ? onBackToProjects : undefined}
        />
        {cloud && !readOnly && (
          <div className="cloud-save-wrap">
            <span
              className={`cloud-save-state ${projectOperationLabel ? 'saving' : cloud.saveState}`}
              title={projectOperationLabel || (cloud.saveState === 'error' && isStorageQuotaError(cloud.saveError)
                ? storageQuotaHint(storageQuotaDetails(cloud.saveError), lang)
                : cloud.saveState === 'conflict'
                  ? t('งานนี้ถูกบันทึกจากแท็บหรืออุปกรณ์อื่นหลังจากที่หน้านี้เปิดไว้ การแก้ไขในหน้านี้จึงยังไม่ถูกบันทึก — เลือกโหลดเวอร์ชันล่าสุด (ทิ้งการแก้ไขในหน้านี้) หรือเก็บการแก้ไขในหน้านี้เป็นงานสำเนา',
                    'This project was saved from another tab or device after this page opened, so the edits here are not saved yet — reload the latest version (drops the edits here) or keep the edits here as a copy')
                  : t('สถานะบันทึก cloud', 'Cloud save status'))}
              role={projectOperationLabel ? 'status' : undefined}
              aria-live={projectOperationLabel ? 'polite' : undefined}
            >
              {projectOperationLabel || cloudSaveLabel(cloud.saveState, cloud.saveError, t)}
            </span>
            {cloud.saveState === 'conflict' && (
              <>
                <button
                  className="cloud-conflict-btn"
                  disabled={projectBusy || !cloud.online}
                  onClick={() => {
                    const current = flushInto(projects).find((project) => project.id === activeId)
                    if (!current || !window.confirm(t('ทิ้งการแก้ไขในหน้านี้แล้วโหลดเวอร์ชันล่าสุดจาก cloud?', 'Discard the edits on this page and reload the latest cloud version?'))) return
                    startProjectOperation('reload')
                    void cloud.resolveConflict(current, 'reload').then((resolved) => {
                      setProjects([resolved])
                      openProject(resolved)
                    }).catch((error: unknown) => {
                      window.alert(error instanceof Error ? error.message : t('โหลด cloud ล่าสุดไม่สำเร็จ', 'Could not load the latest cloud version'))
                    }).finally(() => setProjectOperation(null))
                  }}
                title={t('โหลดเวอร์ชันล่าสุดที่บันทึกจากที่อื่น — ทิ้งการแก้ไขในหน้านี้', 'Load the latest version saved elsewhere — drops the edits on this page')}
                >{t('โหลดล่าสุด', 'Reload latest')}</button>
                <button
                  className="cloud-conflict-btn"
                  disabled={projectBusy || !cloud.online}
                  onClick={() => {
                    const current = flushInto(projects).find((project) => project.id === activeId)
                    if (!current) return
                    // สำเนาได้ id ใหม่ = แบบใหม่ที่ไม่มีสิทธิ์ดาวน์โหลด — เตือนก่อน และชี้ทางที่เก็บสิทธิ์ไว้ได้ (โหลดล่าสุด)
                    const copyWarning = saveAsCopyConfirmText(designLicenseOf(activeId), t)
                    if (copyWarning && !window.confirm(copyWarning)) return
                    startProjectOperation('copy')
                    void cloud.resolveConflict(current, 'copy').then((resolved) => {
                      setProjects([resolved])
                      openProject(resolved)
                    }).catch((error: unknown) => {
                      window.alert(error instanceof Error ? error.message : t('บันทึกเป็นสำเนาไม่สำเร็จ', 'Could not save as a copy'))
                    }).finally(() => setProjectOperation(null))
                  }}
                title={t('เก็บการแก้ไขในหน้านี้เป็นงานใหม่ (สำเนา) — งานเดิมเป็นเวอร์ชันจากที่อื่น', 'Keep the edits on this page as a new project (copy) — the original keeps the other version')}
                >{t('เก็บเป็นสำเนา', 'Save as copy')}</button>
              </>
            )}
            {cloud.saveState === 'error' && (
              <button
                className="cloud-conflict-btn"
                disabled={projectBusy || !cloud.online}
                onClick={() => void cloud.retrySave()}
              >{t('ลองอีกครั้ง', 'Try again')}</button>
            )}
          </div>
        )}
        {cloud && (entitlementsStatus === 'ready' ? (
          isV2 ? <button type="button" className="v2-credit-chip"
            aria-label={t(`เครดิต AI คงเหลือ ${gateCredits} · แพ็กเกจและเครดิต`, `${gateCredits} AI credits · Plan & credits`)}
            title={t('แพ็กเกจและเครดิต AI', 'Plan & AI credits')} onClick={() => setPricingOpen(true)}>
            <span className="v2-credit-balance"><span className="v2-credit-coin"><img src={studioAssets.imgCreditCoin} alt="" /></span><b>{gateCredits}</b></span>
            <span className="v2-credit-upgrade">{gatePlan === 'pro' ? t('แพ็กเกจ', 'Plan') : purchasesEnabled ? 'Upgrade' : t('ดูแพ็กเกจ', 'See plans')}</span>
          </button> : (
          /* ชิปแพ็กเกจ: Freemium / Pro ถึงวันที่ + เครดิต AI คงเหลือ — กดเปิดหน้าแพ็กเกจ */
          <button
            type="button"
            className={`plan-chip${gatePlan === 'pro' ? ' pro' : ''}`}
            title={t('แพ็กเกจและเครดิต AI — กดเพื่อดูแพ็กเกจทั้งหมด', 'Plan & AI credits — open to compare plans')}
            onClick={() => setPricingOpen(true)}
          >
            <b>
              {gatePlan !== 'pro'
                ? t('Freemium', 'Freemium')
                : openAccess
                  ? t('Pro · ใช้ฟรีช่วงนี้', 'Pro · free for now')
                  : t(`Pro · ถึง ${proUntilLabel}`, `Pro · until ${proUntilLabel}`)}
            </b>
            <span className="plan-chip-credits">
              <span className="plan-chip-long">{t('เครดิต AI', 'AI credits')}</span>
              <span className="plan-chip-short">AI</span> {gateCredits}
            </span>
            {gatePlan !== 'pro' && (
              <span className="plan-chip-upgrade">
                {purchasesEnabled ? t('อัปเกรด Pro', 'Upgrade to Pro') : t('ดูแพ็กเกจ', 'See plans')}
              </span>
            )}
          </button>
          )
        ) : entitlementsStatus === 'error' ? (
          /* โหลดสิทธิ์ไม่ได้ (รวมเปิดแบบออฟไลน์) — กดลองใหม่; AI/ดาวน์โหลดยังให้ server ตัดสินตามปกติ */
          <button
            type="button"
            className="plan-chip error"
            title={t('โหลดแพ็กเกจและเครดิต AI ไม่สำเร็จ — กดเพื่อลองใหม่', 'Could not load your plan and AI credits — click to retry')}
            onClick={() => void cloud.refreshEntitlements()}
          >
            {t('โหลดแพ็กเกจไม่สำเร็จ · ลองใหม่', 'Plan unavailable · Retry')}
          </button>
        ) : (
          <button type="button" className="plan-chip" disabled aria-busy="true">
            {t('กำลังโหลดแพ็กเกจ…', 'Loading plan…')}
          </button>
        ))}
        {isV2 && !cloud && <span className="v2-local-save">{t('บันทึกในเครื่องอัตโนมัติ', 'Saved on this device')}</span>}
        {/* V2: ปุ่ม AI ย้ายไปแถบซ้าย (Copilot) + ปุ่ม Export บนแถบบนแทน (ดีไซน์ผู้ใช้ 2 ธ.ค. 2026) */}
        {isV2 && <button type="button" className="v2-export-btn" aria-pressed={exportOpen}
          title={t('ส่งออกและไฟล์', 'Export & files')} onClick={() => chooseV2Tool('export')}>
          Export <Share size={18} absoluteStrokeWidth strokeWidth={2} aria-hidden="true" />
        </button>}
        {!readOnly && !isV2 && <AiTrigger
          icon={isV2 ? studioAssets.imgLucideSparkle : undefined}
          open={copilotOpen}
          onToggle={() => setCopilotOpen((v) => !v)}
          credits={cloud && entitlementsStatus === 'ready' ? gateCredits : undefined}
          blockedReason={aiBlockedReason}
        />}
        <button
          className="lang-btn"
          title={lang === 'en' ? 'เปลี่ยนเป็นภาษาไทย' : 'Switch to English'}
          aria-label="Toggle language / สลับภาษา"
          onClick={() => setLang((l) => (l === 'en' ? 'th' : 'en'))}
        >
          {isV2 ? (lang === 'en' ? 'EN' : 'ไทย') : (lang === 'en' ? 'ไทย' : 'EN')}{isV2 && <img src={studioAssets.imgSectionDefaultIconDropdownStateNormal} alt="" />}
        </button>
        <button
          className="theme-btn"
          title={t('สลับเป็นโหมดมืด', 'Switch to dark mode')}
          aria-label={t('สลับธีมสว่าง/มืด', 'Toggle light/dark theme')}
          aria-pressed={dark}
          onClick={() => setDark((d) => !d)}
        >
          {isV2 && !dark ? <img src={studioAssets.imgIconButton10} alt="" /> : dark ? '☀' : '☾'}
        </button>
        {onLogout && (
          <button
            className="logout-btn"
            title={t('ออกจากระบบ','Sign out')}
            aria-label={t('ออกจากระบบ','Sign out')}
            disabled={projectBusy}
            onClick={() => {
              const current = flushInto(projects).find((project) => project.id === activeId)
              startProjectOperation('logout')
              void (async () => {
                if (cloud && current) await cloud.beforeLogout(current)
                await onLogout()
              })().catch((error: unknown) => {
                window.alert(error instanceof Error ? error.message : t('ออกจากระบบไม่สำเร็จ', 'Could not sign out'))
              }).finally(() => setProjectOperation(null))
            }}
          >
            <>{isV2 ? <img src={studioAssets.imgIconButton11} alt="" /> : <LogOut size={16} aria-hidden="true" />}</>
            <span>{t('ออกจากระบบ','Sign out')}</span>
          </button>
        )}
        {/* V2: สวิตช์หน้าตาอยู่ในแผง "พื้นที่ทำงาน" (ไม่อยู่ในดีไซน์แถบบน) */}
        {!isV2 && <EditorVersionSwitch value={editorVersion} onChange={changeEditorVersion} />}
        {(!isV2 || readOnly) && renderStepTabs('mobile-tabbar')}
        {projectOperationLabel && (
          <div className="project-progress" role="progressbar" aria-label={projectOperationLabel}>
            <span className="project-progress-beat" />
            <span className="project-progress-beat" />
            <span className="project-progress-beat" />
          </div>
        )}
      </header>
      {readOnly && <div className="readonly-banner" role="status">{t('พื้นที่งานนี้คุณดูได้อย่างเดียว', 'You have view-only access to this workspace')}</div>}
      <div className="body">
        {isV2 && !readOnly && <EditorRail active={sideTab === 'design' ? 'model' : sideTab === 'export' ? 'export' : v2Tool} onSelect={chooseV2Tool}
          copilotOpen={copilotOpen} onCopilot={() => { setCopilotOpen((v) => !v); setV2PanelClosed(false) }}
          copilotTitle={aiBlockedReason ? `${t('เปิดแผง Copilot', 'Open Copilot')} — ${aiBlockedReason}` : undefined}
          onSwitchVersion={() => changeEditorVersion('v1')} />}
        <aside ref={asideRef} className={isV2 ? `v2-panel${copilotOpen && !readOnly ? ' copilot-on' : ''}` : undefined} data-tool={readOnly ? sideTab : isV2 ? v2Tool : undefined}>
          {isV2 && !readOnly && copilotOpen && renderCopilot('panel')}
          {(!isV2 || readOnly) && renderStepTabs('aside-tabbar')}
          {isV2 && !readOnly && <button type="button" className="v2-panel-close" aria-label={t('ซ่อนแผงเครื่องมือ', 'Hide tools panel')} onClick={() => setV2PanelClosed(true)}>×</button>}
          {canPreviewLegacyArtwork && sideTab !== 'export' && (
            <button type="button" className="legacy-artwork-trigger" aria-haspopup="dialog" disabled={aiBusy || projectBusy} onClick={openLegacyArtworkPreview}>
              <Link2 size={16} aria-hidden="true" />
              {t('พรีวิวจับคู่ลาย AI กับแผง', 'Preview AI artwork matching')}
            </button>
          )}
          {v2Model && (
            <ModelPanel tab={modelTab} onTab={setModelTab} options={modelOptions} material={v2MaterialPanel}
              size={v2SizePanel} disabled={modelBusy} onNext={() => {
                if (modelTab === 'type') setModelTab('material')
                else if (modelTab === 'material') setModelTab('size')
                else chooseV2Tool('elements')
              }} />
          )}
          {isV2 && !readOnly && sideTab === 'artwork' && <>
            {v2Tool === 'elements' && <ElementLibrary disabled={aiBusy || projectBusy} onShape={addShape} onNutrition={addNutrition}
              onTable={(cols, rows) => { if (!dieline) return; const els = inView(makeTableGroup(dieline, cols, rows, { head: (i) => t(`หัวข้อ ${i}`, `Header ${i}`), cell: t('ข้อความ', 'Text') })); setDecos((ds) => [...ds, ...els]); setSelectedIds(els.map((e) => e.id)) }} onNext={() => chooseV2Tool('export')}
              backgroundColor={fillColor} backgroundGrad={fillGrad} onBackground={() => openV2Color('background')}
              onFreeShape={kind => { const made = makeLibraryShape(dieline, kind); if (made) { const [deco] = inView([made]); setDecos(ds => [...ds, deco]); setSelectedIds([deco.id]) } }} />}
            {v2Tool === 'text' && <div className="v2-insertion-panel">
              <h2>{t('ตัวอักษร', 'Text')}</h2><p className="hint">{t('กดเพิ่มข้อความแล้วพิมพ์ได้เลย', 'Add text and start typing right away.')}</p>
              <button type="button" className="v2-add-text" disabled={aiBusy || projectBusy} onClick={() => addText()}>{t('+ เพิ่มข้อความ', '+ Add text')}</button>
              {FONTS.map(f => <button type="button" className="v2-font-sample" key={f.id} disabled={aiBusy || projectBusy} style={{ fontFamily: f.css }} onClick={() => addText(f.id)}>{f.nameTh}<span style={{ fontFamily: f.css }}>{t('สร้างสรรค์ในแบบคุณ', 'Make it yours')}</span></button>)}
            </div>}
            {v2Tool === 'images' && <div className="v2-insertion-panel">
              <h2>{t('เพิ่มรูป', 'Images')}</h2><label className="v2-upload"><img src={studioAssets.imgIconButton4} alt="" /><strong>{t('อัปโหลดรูปภาพ', 'Upload an image')}</strong><span>{t('หรือลากไฟล์มาวางบนแบบได้เลย', 'or drop files onto the design')}</span><span>{cloud ? 'PNG, JPG' : 'PNG, JPG, SVG'}</span><input type="file" aria-label={t('อัปโหลดรูปภาพ', 'Upload an image')} accept={cloud ? 'image/png,image/jpeg' : 'image/*,.svg'} disabled={aiBusy || projectBusy || (cloud !== undefined && !cloud.online)} onChange={e => { void addImage(e.target.files?.[0]); e.target.value = '' }} /></label>
              <button type="button" className="v2-panel-link" onClick={() => chooseV2Tool('background')}>{t('สีและรูปพื้นหลังแพ็กเกจ', 'Package background')}</button>
              <div className="v2-image-library">{decos.filter(d => d.type === 'image').map(d => d.type === 'image' && <button type="button" key={d.id} aria-label={t('เลือกรูปบนแบบ', 'Select image on canvas')} onClick={() => setSelectedIds([d.id])}><img src={d.src} alt="" /></button>)}</div>
            </div>}
            {/* แผงเติมสีพื้นหลัง (V2) ตามดีไซน์ผู้ใช้ 2 ธ.ค. 2026: ✕ กลับแถบตกแต่ง, สีที่บันทึก + สีแนะนำ,
                สวิตช์แสดงพื้นที่ระยะตัดตก, ระยะตัดตก −/+, ปุ่มเพิ่มรูปพื้นหลัง (มีรูปแล้ว → แผงครอปรูปด้านล่าง) */}
            {v2Tool === 'background' && <div className="v2-background-host">
              <EditorColorPanel title={t('เติมสีพื้นหลัง', 'Background fill')} value={fillColor}
                onChange={setSolidFill} palette={palette} onSave={saveSwatch} onClear={() => setSolidFill(null)}
                gradient={fillGrad ?? undefined} onGradientChange={changeFillGrad}
                disabled={aiBusy || projectBusy} onClose={() => chooseV2Tool('elements')}
                suggested={BG_SUGGESTED_COLORS} colors={usedColors}>
                <div className="v2-bg-options">
                  <div className="v2-bg-row">
                    <span>{t('แสดงพื้นที่ระยะตัดตก', 'Show bleed area')}</span>
                    <button type="button" role="switch" className="v2-bg-switch" aria-checked={showGuides}
                      aria-label={t('แสดงพื้นที่ระยะตัดตก', 'Show bleed area')} onClick={() => setShowGuides((v) => !v)}><span aria-hidden="true" /></button>
                  </div>
                  <div className="v2-bg-row">
                    <span>{t('ระยะตัดตก', 'Bleed')}</span>
                    <span className="v2-bg-stepper">
                      <button type="button" aria-label={t('ลดระยะตัดตก', 'Decrease bleed')} disabled={aiBusy || bleed <= BLEED_MIN}
                        onClick={() => { setBleed(clampBleed(bleed - 0.5)); setShowGuides(true) }}><Minus size={18} aria-hidden="true" /></button>
                      <BleedInput value={bleed} disabled={aiBusy} label={t('ระยะตัดตก (มม.)', 'Bleed (mm)')}
                        onCommit={(v) => { setBleed(v); setShowGuides(true) }} />
                      <button type="button" aria-label={t('เพิ่มระยะตัดตก', 'Increase bleed')} disabled={aiBusy || bleed >= BLEED_MAX}
                        onClick={() => { setBleed(clampBleed(bleed + 0.5)); setShowGuides(true) }}><Plus size={18} aria-hidden="true" /></button>
                    </span>
                    <span className="v2-bg-unit">{t('มม.', 'mm')}</span>
                  </div>
                  <label className={`v2-bg-image${aiBusy || (cloud !== undefined && !cloud.online) ? ' disabled' : ''}`}>
                    <input type="file" accept={cloud ? 'image/png,image/jpeg' : 'image/*,.svg'}
                      disabled={aiBusy || (cloud !== undefined && !cloud.online)}
                      onChange={(e) => { void addFillImage(e.target.files?.[0]); e.target.value = '' }} />
                    <ImagePlus size={20} aria-hidden="true" />
                    {fillImage ? t('เปลี่ยนรูปพื้นหลัง', 'Change background image') : t('เพิ่มรูปพื้นหลัง', 'Add background image')}
                  </label>
                  {fillImage && <button type="button" className="v2-bg-remove" disabled={aiBusy} onClick={() => setFillImage(null)}>{t('ลบรูปพื้นหลัง', 'Remove background image')}</button>}
                </div>
              </EditorColorPanel>
              {fillImage && <div ref={setBgFloatEl} />}
            </div>}
            {/* สีรูปร่าง / สีเส้นขอบ ตามดีไซน์ผู้ใช้ 3 ธ.ค. 2026: หัว + ✕ กลับแถบตกแต่ง → ความทึบแสง (→ ความหนา) → สีพื้น → สีแนะนำ */}
            {v2Tool === 'color' && <EditorColorPanel keepOpen={colorPopoverOpen} key={`${paintItems.map((d) => d.id).join() || 'none'}-${paintIsStroke}`}
              empty={selectedPaint ? undefined : t('ยังไม่ได้เลือกชิ้น — คลิกข้อความหรือรูปทรงบนแบบเพื่อปรับสี', 'Nothing selected — click text or a shape on the design to edit its color')}
              title={!selectedPaint ? t('สี', 'Color') : `${paintIsStroke ? t('สีเส้นขอบ', 'Stroke color') : paintAllText ? t('สีตัวอักษร', 'Text color') : paintItems.some((d) => d.type === 'text') ? t('สีองค์ประกอบ', 'Element color') : t('สีรูปร่าง', 'Shape color')}${paintItems.length > 1 ? ` · ${t(`${paintItems.length} ชิ้น`, `${paintItems.length} items`)}` : ''}`}
              onClose={() => chooseV2Tool('elements')} suggested={BG_SUGGESTED_COLORS} colors={usedColors}
              swatchTitle={paintIsStroke ? t('สีเส้น', 'Line color') : t('สีพื้น', 'Fill color')}
              topControls={paintIsStroke && selectedPaint && selectedPaint.type !== 'text' ? <StrokeStyleRow value={strokeStyle} disabled={paintBlocked}
                allowNone={!(selectedPaint.type === 'shape' && selectedPaint.shape === 'line')} onChange={changeStrokeStyle} /> : undefined}
              controls={paintIsStroke && selectedPaint ? <div className="v2-cp-opacity"><div><strong>{t('ความหนา', 'Thickness')}</strong><span>{Math.round((selectedPaint.strokeW ?? 0) * 10) / 10} {t('มม.', 'mm')}</span></div>
                <input type="range" min={strokeMin} max="20" step="0.1" value={Math.max(strokeMin, selectedPaint.strokeW ?? 0)} disabled={paintBlocked} style={{ '--fill': `${Math.min(100, Math.max(0, ((selectedPaint.strokeW ?? 0) - strokeMin) / (20 - strokeMin) * 100))}%` } as CSSProperties} aria-label={t('ความหนาเส้นขอบ', 'Stroke width')}
                  onChange={(event) => {
                    if (paintBlocked) return
                    const strokeW = Number(event.target.value)
                    patchPaint((deco) => deco.type === 'text' ? { ...deco, strokeW }
                      : deco.type === 'shape' ? { ...deco, strokeW, ...(deco.shape === 'line' ? { h: strokeW } : {}) }
                      : deco.type === 'path' ? { ...deco, strokeW } : deco)
                  }} /></div> : undefined}
              value={paintValue === 'none' ? null : paintValue} onChange={changePaint} palette={palette} onSave={saveSwatch}
              disabled={paintBlocked} opacity={selectedPaint?.opacity ?? 1}
              onOpacityChange={(opacity) => { if (!paintBlocked) patchPaint((deco) => ({ ...deco, opacity })) }}
              onClear={paintIsStroke || !paintAllText ? clearPaint : undefined}
              gradient={!paintIsStroke ? selectedPaint?.grad : undefined}
              onGradientChange={!paintIsStroke && selectedPaint ? (gradient) => {
                if (!paintBlocked) patchPaint((deco) => !isLine(deco) && (deco.type === 'text' || deco.type === 'shape' || deco.type === 'path')
                  ? { ...deco, grad: gradient } : deco)
              } : undefined}>
            </EditorColorPanel>}
            {v2Tool === 'style' && <V2StylePanel selected={selected ?? null} selection={decos.filter((d) => selectedIds.includes(d.id))} disabled={aiBusy || projectBusy}
              tab={v2StyleTab} onTab={setV2StyleTab} onClose={() => chooseV2Tool('elements')} patch={patchSelected}
              booleanReady={canShapeBoolean(decos, selectedIds)} onBoolean={booleanSelected}
              cutoutAllowed={cutoutAllowed} cutoutStatus={selected ? cutoutStatus.get(selected.id) : undefined} paperColor={fillColor}
              usedColors={usedColors.filter((c): c is string => typeof c === 'string')} canRemoveBg={canEditImages && bgRemovable(selected)}
              onRemoveBg={() => { if (selected) { setPenMode(false); setBgRemoveId(selected.id) } }} />}
            {v2Tool === 'layers' && <EditorLayersPanel decos={decos} sheet={dieline} selectedIds={selectedIds} disabled={aiBusy || projectBusy}
              lockAspect={lockAspect} onLockAspect={setLockAspect} onSelect={selectDeco} onSelectOnly={selectOnly}
              onToggleHidden={toggleHidden} onToggleLocked={toggleLocked} onRename={renameDeco} onRenameGroup={renameGroup}
              onEdit={editDecos} onPatch={patchSelected} onAlign={alignSelected} onRestack={restackSelected}
              onAdvanced={() => setV2Advanced(true)} onClose={() => chooseV2Tool('elements')} />}
            {v2Tool === 'account' && <div className="v2-insertion-panel"><h2>{t('พื้นที่ทำงาน', 'Workspace')}</h2><p>{cloud ? t('พื้นที่ทำงานบนคลาวด์', 'Cloud workspace') : t('ทำงานบนเครื่องนี้', 'On this device')}</p><p className="hint">{cloud ? cloudSaveLabel(cloud.saveState, cloud.saveError, t) : t('งานบันทึกอัตโนมัติในเบราว์เซอร์นี้ สำรองงานได้ในเมนูส่งออก', 'Projects are saved in this browser. Back up your work from Export & files.')}</p>{cloud && <button type="button" onClick={() => setPricingOpen(true)}>{t('แพ็กเกจและเครดิต', 'Plan & credits')}</button>}<button type="button" onClick={() => chooseV2Tool('export')}>{t('สำรองและส่งออกงาน', 'Back up & export')}</button><div className="v2-version-row"><span>{t('หน้าตาเครื่องมือ', 'Editor layout')}</span><EditorVersionSwitch value={editorVersion} onChange={changeEditorVersion} /></div></div>}
          </>}

          {!readOnly && sideTab === 'design' && (
          <>
          {!v2Model && <>
          <Group title={t('ประเภทงาน', 'Job type')} open={groups.mode} onToggle={() => toggleGroup('mode')}>
            <div className="pick-list">
              <button
                className={`pick-item mode${kind === 'box' && !isCard && !isSticker ? ' active' : ''}`}
                disabled={aiBusy}
                aria-pressed={kind === 'box' && !isCard && !isSticker}
                onClick={() => {
                  if (kind === 'box' && !isCard && !isSticker) return
                  guardedSwitch({ template: 'tuck-end', materialId: 'carton-300' }, () => {
                    if (kind !== 'box' || isSticker || materialId.startsWith('card-')) changeMaterial('carton-300')
                    if (templateId === 'card' || templateId === 'sticker' || isPrintMedia(templateId)) changeTemplate('tuck-end')
                    else if (kind !== 'box') resetKindSize('box')
                  })
                }}
              >
                <span className="mode-ic">
                  <IconBox size={20} />
                </span>
                <span className="pick-body">
                  <span className="pick-name">{t('กล่องพับ', 'Folding box')}</span>
                  <span className="pick-detail">{t('เครื่องสำอาง · อาหาร/ขนม · ส่งของออนไลน์', 'Cosmetics · food/snacks · e-commerce')}</span>
                </span>
              </button>
              <button
                className={`pick-item mode${kind === 'vessel' && !isTube ? ' active' : ''}`}
                disabled={aiBusy}
                aria-pressed={kind === 'vessel' && !isTube}
                onClick={() => {
                  if (kind === 'vessel' && !isTube) return
                  guardedSwitch({ template: 'tuck-end', materialId: 'pet-bottle' }, () => {
                    changeMaterial('pet-bottle')
                    resetKindSize('vessel', 'pet-bottle')
                  })
                }}
              >
                <span className="mode-ic">
                  <IconBottle size={20} />
                </span>
                <span className="pick-body">
                  <span className="pick-name">{t('ภาชนะ + ฉลาก', 'Vessel + label')}</span>
                  <span className="pick-detail">{t('น้ำดื่ม/เครื่องดื่ม · ครีม/โลชั่น · อาหารในโหล', 'Drinks/beverages · cream/lotion · jarred food')}</span>
                </span>
              </button>
              <button
                className={`pick-item mode${kind === 'pouch' ? ' active' : ''}`}
                disabled={aiBusy}
                aria-pressed={kind === 'pouch'}
                onClick={() => {
                  if (kind === 'pouch') return
                  guardedSwitch({ template: 'tuck-end', materialId: 'pouch-foil' }, () => {
                    changeMaterial('pouch-foil')
                    resetKindSize('pouch')
                  })
                }}
              >
                <span className="mode-ic">
                  <IconPouch size={20} />
                </span>
                <span className="pick-body">
                  <span className="pick-name">{t('ถุงฟิล์ม', 'Film pouch')}</span>
                  <span className="pick-detail">{t('กาแฟ/ชา · ขนม/ของแห้ง · ผงชง/อาหารเสริม', 'Coffee/tea · snacks/dry goods · drink mixes')}</span>
                </span>
              </button>
              <button
                className={`pick-item mode${isTube ? ' active' : ''}`}
                disabled={aiBusy}
                aria-pressed={isTube}
                onClick={() => {
                  if (isTube) return
                  guardedSwitch({ template: 'tuck-end', materialId: 'tube-laminate' }, () => {
                    changeMaterial('tube-laminate')
                    // หลอดครีมทรงชะลูด — ตั้งสัดส่วนเริ่มต้นให้ดูเป็นหลอด ไม่ใช่กระปุก (ตั้งเสมอ แม้มีลายแล้ว)
                    const sz = VESSEL_STANDARD['tube-laminate']
                    setW(sz.W)
                    setD(sz.D)
                    setH(sz.H)
                  })
                }}
              >
                <span className="mode-ic">
                  <IconTube size={20} />
                </span>
                <span className="pick-body">
                  <span className="pick-name">{t('หลอดครีม (tube)', 'Cosmetic tube')}</span>
                  <span className="pick-detail">{t('ครีม/โลชั่น · ยาสีฟัน · เจล/ยาทา', 'Cream/lotion · toothpaste · gel/topical')}</span>
                </span>
              </button>
              <button
                className={`pick-item mode${isBusinessCard ? ' active' : ''}`}
                disabled={aiBusy}
                aria-pressed={isBusinessCard}
                onClick={() => {
                  if (isBusinessCard) return
                  guardedSwitch({ template: 'card', materialId: DEFAULT_CARD_MAT }, () => {
                    // กระดาษนามบัตรโดยเฉพาะ (card-*) เป็นค่าเริ่มต้น — ไม่ใช้กระดาษกล่องที่ค้างจากงานก่อน
                    if (!materialId.startsWith('card-')) changeMaterial(DEFAULT_CARD_MAT)
                    changeTemplate('card')
                  })
                }}
              >
                <span className="mode-ic">
                  <IconCard size={20} />
                </span>
                <span className="pick-body">
                  <span className="pick-name">{t('นามบัตร', 'Business card')}</span>
                  <span className="pick-detail">{t('นามบัตร · การ์ดสะสม · คูปอง/การ์ดเชิญ', 'Business cards · collectible cards · coupons/invites')}</span>
                </span>
              </button>
              <button
                className={`pick-item mode${templateId === 'banner' && kind === 'box' ? ' active' : ''}`}
                disabled={aiBusy}
                aria-pressed={templateId === 'banner' && kind === 'box'}
                onClick={() => {
                  if (templateId === 'banner' && kind === 'box') return
                  guardedSwitch({ template: 'banner', materialId: DEFAULT_CARD_MAT }, () => {
                    if (!materialId.startsWith('card-')) changeMaterial(DEFAULT_CARD_MAT)
                    changeTemplate('banner')
                  })
                }}
              >
                <span className="mode-ic">
                  <ImageIcon size={20} />
                </span>
                <span className="pick-body">
                  <span className="pick-name">{t('แบนเนอร์', 'Banner')}</span>
                  <span className="pick-detail">{t(getTemplate('banner').detail, getTemplate('banner').detailEn)}</span>
                </span>
              </button>
              <button
                className={`pick-item mode${templateId === 'poster' && kind === 'box' ? ' active' : ''}`}
                disabled={aiBusy}
                aria-pressed={templateId === 'poster' && kind === 'box'}
                onClick={() => {
                  if (templateId === 'poster' && kind === 'box') return
                  guardedSwitch({ template: 'poster', materialId: DEFAULT_CARD_MAT }, () => {
                    if (!materialId.startsWith('card-')) changeMaterial(DEFAULT_CARD_MAT)
                    changeTemplate('poster')
                  })
                }}
              >
                <span className="mode-ic">
                  <FileImage size={20} />
                </span>
                <span className="pick-body">
                  <span className="pick-name">{t('โปสเตอร์', 'Poster')}</span>
                  <span className="pick-detail">{t(getTemplate('poster').detail, getTemplate('poster').detailEn)}</span>
                </span>
              </button>
              <button
                className={`pick-item mode${isSticker ? ' active' : ''}`}
                disabled={aiBusy}
                aria-pressed={isSticker}
                onClick={() => {
                  if (isSticker) return
                  guardedSwitch({ template: 'sticker', materialId: 'sticker-vinyl' }, () => {
                    if (!materialId.startsWith('sticker-')) changeMaterial('sticker-vinyl')
                    changeTemplate('sticker')
                  })
                }}
              >
                <span className="mode-ic">
                  <IconSticker size={20} />
                </span>
                <span className="pick-body">
                  <span className="pick-name">{t('สติกเกอร์', 'Sticker')}</span>
                  <span className="pick-detail">{t('ฉลากสินค้า · โลโก้แบรนด์ · สติกเกอร์ตกแต่ง', 'Product labels · brand logos · decorative stickers')}</span>
                </span>
              </button>
            </div>
          </Group>

          {mat.foldable && !isCard && !isSticker && (
            <Group title={t('รูปแบบบรรจุภัณฑ์', 'Package style')} open={groups.tpl} onToggle={() => toggleGroup('tpl')}>
              <div className="pick-list">
                {TEMPLATES.filter((tp) => tp.id !== 'card' && tp.id !== 'sticker' && !isPrintMedia(tp.id)).map((tp) => (
                  <button
                    key={tp.id}
                    className={`pick-item${templateId === tp.id ? ' active' : ''}`}
                    disabled={aiBusy}
                    aria-pressed={templateId === tp.id}
                    onClick={() => {
                      if (templateId === tp.id) return
                      guardedSwitch({ template: tp.id, materialId: 'carton-300' }, () => changeTemplate(tp.id))
                    }}
                  >
                    <span className="pick-name">{t(tp.nameTh, tp.nameEn)}</span>
                    <span className="pick-detail">{t(tp.detail, tp.detailEn)}</span>
                  </button>
                ))}
              </div>
            </Group>
          )}

          {kind === 'pouch' && (
            <Group title={t('รูปแบบถุง', 'Pouch style')} open={groups.label} onToggle={() => toggleGroup('label')}>
              <div className="pick-list">
                {POUCH_STYLES.filter((s) => s.id !== 'box').map((s) => (
                  <button
                    key={s.id}
                    className={`pick-item${pouchStyle === s.id ? ' active' : ''}`}
                    disabled={aiBusy}
                    aria-pressed={pouchStyle === s.id}
                    onClick={() => {
                      if (pouchStyle === s.id) return
                      guardedSwitch({ template: 'tuck-end', materialId: 'pouch-foil', pouchStyle: s.id }, () => changePouchStyle(s.id))
                    }}
                  >
                    <span className="pick-name">{t(s.nameTh, s.nameEn)}</span>
                    <span className="pick-detail">{t(s.detail, s.detailEn)}</span>
                  </button>
                ))}
              </div>
              <p className="hint">
                {pouchStyle === 'flat'
                  ? t('ซองแบน 3 ด้าน — ไม่มีก้น ไม่ใช้ค่า D', '3-side seal flat pouch — no base, D is not used')
                  : pouchStyle === 'pillow'
                    ? t('ซองหลังกลาง — พองนุ่ม ซีลหลังกลาง ไม่ใช้ค่า D', 'Pillow pouch — puffy with a centre back seal, D is not used')
                    : pouchStyle === 'gusset'
                      ? t('ซองข้างจีบ — ค่า “จีบข้าง” = ความลึกทรงแท่ง (ถุงกาแฟ)', 'Side gusset pouch — “Side gusset” = brick depth (coffee bag)')
                      : pouchStyle === 'box'
                        ? t('ถุงก้นแบนตั้งเหลี่ยม — ค่า “จีบข้าง” = ความลึกทรงกล่อง (ตั้งได้)', 'Flat-bottom box pouch — “Side gusset” = box depth (stands up)')
                        : pouchStyle === 'spout'
                          ? t('ถุงมีจุก — ก้นตั้งได้ + จุก/ฝาที่ปากบน ค่า “ลึกก้น” = ความจุ', 'Spout pouch — stands up + spout/cap on top; “Base depth” sets the capacity')
                          : pouchStyle === 'kseal'
                            ? t('ถุงตั้งก้น K — ก้นตรงมุมเหลี่ยม ซีลมุมก้นทแยง ค่า “ลึกก้น” ยิ่งมากยิ่งตั้งมั่น/จุมาก', 'K-seal stand-up pouch — straight square base with diagonal corner seals; a deeper “Base depth” stands steadier and holds more')
                            : t('ถุงตั้งได้ — ค่า “ลึกก้น” ยิ่งมากยิ่งตั้งมั่น/จุมาก', 'Stand-up pouch — a deeper “Base depth” stands steadier and holds more')}
              </p>
            </Group>
          )}

          {!isBanner && (
          <Group
            title={
              isCard
                ? isBusinessCard ? t('กระดาษนามบัตร', 'Card stock') : t('กระดาษ', 'Paper stock')
                : isSticker
                  ? t('วัสดุสติกเกอร์', 'Sticker material')
                  : isTube
                    ? t('วัสดุหลอด', 'Tube material')
                    : kind === 'box'
                      ? t('วัสดุกล่อง', 'Box material')
                      : kind === 'pouch'
                        ? t('ชนิดถุง', 'Pouch type')
                        : t('ชนิดภาชนะ', 'Vessel type')
            }
            open={groups.mat}
            onToggle={() => toggleGroup('mat')}
          >
            <div className="pick-list">
              {modelMaterials.map((m) => (
                <button
                  key={m.id}
                  className={`pick-item mat${materialId === m.id ? ' active' : ''}`}
                  disabled={aiBusy}
                  aria-pressed={materialId === m.id}
                  onClick={() => changeMaterial(m.id)}
                >
                  <span className="mat-sw" style={{ background: m.color }} />
                  <span className="pick-body">
                    <span className="pick-name">{t(m.nameTh, m.nameEn)}</span>
                    <span className="pick-detail">
                      {m.foldable ? t(`หนา ${m.thickness} มม. · พับได้`, `${m.thickness} mm thick · foldable`) : t(m.process, m.processEn)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mat-info">
              <div>{t(mat.detail, mat.detailEn)}</div>
              {mat.foldable ? (
                <div className="ok">{t('พับได้ — dieline เผื่อระยะตามความหนาให้อัตโนมัติ', 'Foldable — the dieline adds thickness allowances automatically')}</div>
              ) : (
                <div className="warn">{mat.note && t(mat.note, mat.noteEn ?? mat.note)}</div>
              )}
            </div>
          </Group>
          )}

          {kind === 'vessel' && (
            <Group title={t('รูปแบบฉลาก', 'Label style')} open={groups.label} onToggle={() => toggleGroup('label')}>
              <div className="pick-list">
                {LABEL_STYLES.map((s) => (
                  <button
                    key={s.id}
                    className={`pick-item${labelStyle === s.id ? ' active' : ''}`}
                    disabled={aiBusy}
                    aria-pressed={labelStyle === s.id}
                    onClick={() => {
                      // กลับไปใช้ตำแหน่งและสูงตามรูปแบบ โดยคงความยาวรอบตัวที่ตั้งไว้
                      changeLabel(labelBox?.w !== undefined ? { w: labelBox.w } : undefined, s.id, true)
                    }}
                  >
                    <span className="pick-name">{t(s.nameTh, s.nameEn)}</span>
                    <span className="pick-detail">{t(s.detail, s.detailEn)}</span>
                  </button>
                ))}
              </div>
              <p className="hint">
                {t('ฉลากพันรอบตัว — เลือกว่าคลุมช่วงความสูงแค่ไหน ความสูงฉลากในไฟล์ปรับตามนี้', 'Wrap-around label — choose how much of the height it covers; the label height in the file follows this')}
              </p>
              {showNeck && vessel && (
                <>
                  {/* ฉลากกำหนดเอง: ตำแหน่งแนวตั้ง/สูง/ยาวรอบตัว — อยู่บนลำตัวตรงเสมอ (ขอบเขตจาก vessel.labelRange) */}
                  <DimField
                    lengthUnit={unit}
                    label={t('ตำแหน่งฉลาก (ขอบล่างจากก้น)', 'Label position (bottom edge)')}
                    value={Math.round(vessel.labelY0 * 2) / 2}
                    min={Math.ceil(vessel.labelRange[0] * 2) / 2}
                    max={Math.max(Math.ceil(vessel.labelRange[0] * 2) / 2, Math.floor((vessel.labelRange[1] - (vessel.labelY1 - vessel.labelY0)) * 2) / 2)}
                    disabled={aiBusy}
                    onChange={(v) => changeLabel({ ...labelBox, y: v, h: Math.round((vessel.labelY1 - vessel.labelY0) * 2) / 2 })}
                    onEditBoundary={sizeEditBoundary}
                  />
                  <DimField
                    lengthUnit={unit}
                    label={t('สูงฉลาก', 'Label height')}
                    value={Math.round((vessel.labelY1 - vessel.labelY0) * 2) / 2}
                    min={LABEL_MIN}
                    max={Math.max(LABEL_MIN, Math.floor((vessel.labelRange[1] - vessel.labelRange[0]) * 2) / 2)}
                    disabled={aiBusy}
                    onChange={(v) => changeLabel({ ...labelBox, y: Math.round(vessel.labelY0 * 2) / 2, h: v })}
                    onEditBoundary={sizeEditBoundary}
                  />
                  {vessel.rect && (
                    // ขวดเหลี่ยม: เลือกฉลากพันรอบ (ยาวเท่าเส้นรอบรูป) หรือหน้าเดียว (90% ของหน้าแบนด้านหน้า ไม่อ้อมมุมมน)
                    <div className="unit-toggle" role="group" aria-label={t('แบบฉลาก', 'Label type')}>
                      <button
                        type="button"
                        className={vessel.labelArc >= 2 * Math.PI - 1e-9 ? 'active' : ''}
                        aria-pressed={vessel.labelArc >= 2 * Math.PI - 1e-9}
                        disabled={aiBusy}
                        onClick={() => changeLabel({ ...labelBox, w: undefined }, labelStyle, true)}
                      >
                        {t('พันรอบ', 'Wrap-around')}
                      </button>
                      <button
                        type="button"
                        className={vessel.labelArc < 2 * Math.PI - 1e-9 ? 'active' : ''}
                        aria-pressed={vessel.labelArc < 2 * Math.PI - 1e-9}
                        disabled={aiBusy}
                        onClick={() => {
                          const rs = vessel.rect!
                          changeLabel({ ...labelBox, w: Math.floor((rs.polygon ? rs.a : 2 * (rs.a - rs.rc)) * 0.9 * 2) / 2 }, labelStyle, true)
                        }}
                      >
                        {t('หน้าเดียว', 'Front only')}
                      </button>
                    </div>
                  )}
                  <DimField
                    lengthUnit={unit}
                    label={t('ยาวรอบขวด', 'Length around')}
                    value={vessel.labelArc >= 2 * Math.PI - 1e-9 ? Math.round(vessel.circ * 2) / 2 : vessel.label.width}
                    min={LABEL_MIN}
                    max={Math.round(vessel.circ * 2) / 2}
                    disabled={aiBusy}
                    onChange={(v) => changeLabel({ ...labelBox, w: v })}
                    onEditBoundary={sizeEditBoundary}
                  />
                  <p className="hint">
                    {vessel.labelArc >= 2 * Math.PI - 1e-9
                      ? t(
                          `ยาวเท่าเส้นรอบวง = พันรอบตัว (+ทับกาว ${LABEL_OVERLAP} มม.) — ลดลงเพื่อทำฉลากแผ่นหน้า`,
                          `Full circumference = wrap-around (+${LABEL_OVERLAP} mm glue overlap) — shorten for a front label`,
                        )
                      : t('ฉลากแผ่นหน้า (ไม่พันรอบ) จัดกึ่งกลางด้านหน้าขวด', 'Front label (not wrap-around), centred on the front')}
                  </p>
                  {labelBox && (
                    <button type="button" className="link-btn" disabled={aiBusy} onClick={() => changeLabel(undefined, labelStyle, true)}>
                      {t('กลับเป็นขนาดตามรูปแบบฉลาก', 'Reset to label style')}
                    </button>
                  )}
                </>
              )}
            </Group>
          )}

          {showNeck && (
            <Group title={t('ฝาขวด', 'Cap')} open={groups.cap} onToggle={() => toggleGroup('cap')}>
              <div className="pick-list">
                {CAP_STYLES.map((c) => (
                  <button
                    key={c.id}
                    className={`pick-item${capStyle === c.id ? ' active' : ''}`}
                    disabled={aiBusy}
                    aria-pressed={capStyle === c.id}
                    onClick={() => setCapStyle(c.id)}
                  >
                    <span className="pick-name">{t(c.nameTh, c.nameEn)}</span>
                    <span className="pick-detail">{t(c.detail, c.detailEn)}</span>
                  </button>
                ))}
              </div>
              {capStyle !== 'none' && (
                <label className="check" style={{ marginTop: 10 }}>
                  <input
                    type="color"
                    value={capShown}
                    disabled={aiBusy}
                    aria-label={t('สีฝา', 'Cap colour')}
                    onChange={(e) => setCapColor(e.target.value)}
                  />
                  {t('สีฝา', 'Cap colour')}
                </label>
              )}
              <p className="hint">{t('ฝาแสดงในภาพ 3D เท่านั้น — ไม่อยู่ในไฟล์ฉลาก', 'The cap is shown in 3D only — not part of the label file')}</p>
            </Group>
          )}

          {isTube && (
            <Group title={t('ฝาหลอด', 'Tube cap')} open={groups.cap} onToggle={() => toggleGroup('cap')}>
              <div className="pick-list">
                {TUBE_CAP_STYLES.map((c) => {
                  // หลอดใช้แค่ฝากลม/ฝาเหลี่ยม — ฝาขวดที่ติดมาจากงานเดิมนับเป็นฝากลม
                  const on = c.id === 'oval' ? capStyle === 'oval' : capStyle !== 'oval'
                  return (
                    <button
                      key={c.id}
                      className={`pick-item${on ? ' active' : ''}`}
                      disabled={aiBusy}
                      aria-pressed={on}
                      onClick={() => setCapStyle(c.id)}
                    >
                      <span className="pick-name">{t(c.nameTh, c.nameEn)}</span>
                      <span className="pick-detail">{t(c.detail, c.detailEn)}</span>
                    </button>
                  )
                })}
              </div>
              <label className="check" style={{ marginTop: 10 }}>
                <input
                  type="color"
                  value={capShown}
                  disabled={aiBusy}
                  aria-label={t('สีฝา', 'Cap colour')}
                  onChange={(e) => setCapColor(e.target.value)}
                />
                {t('สีฝา', 'Cap colour')}
              </label>
            </Group>
          )}

          {stickerSettings}
          </>}

          {sizeFloatEl && (!v2Model || (modelTab === 'size' && !showNeck)) && createPortal(
          <Group
            title={
              kind === 'box'
                ? templateId === 'card'
                  ? t('ขนาดนามบัตร', 'Card size')
                  : isBanner
                    ? t('ขนาดแบนเนอร์', 'Banner size')
                    : mediaId === 'poster'
                      ? t('ขนาดโปสเตอร์', 'Poster size')
                  : templateId === 'sticker'
                    ? t('ขนาดสติกเกอร์', 'Sticker size')
                    : t('ขนาดกล่อง (ด้านใน)', 'Box size (inside)')
                : kind === 'pouch'
                  ? t('ขนาดถุง', 'Pouch size')
                  : isTube
                    ? t('ขนาดหลอด', 'Tube size')
                    : t('ขนาดภาชนะ', 'Vessel size')
            }
            open={groups.size}
            onToggle={() => toggleGroup('size')}
          >
            {!v2Model && sizeWarnEl}
            {!isBanner && <div className="unit-toggle" role="group" aria-label={t('หน่วยวัด', 'Unit')}>
              {LENGTH_UNITS.map((u) => (
                <button
                  key={u}
                  type="button"
                  className={unit === u ? 'active' : ''}
                  aria-pressed={unit === u}
                  onClick={() => setUnit(u)}
                >
                  {t(unitLabelOf(u), u === 'in' ? 'inch' : u)}
                </button>
              ))}
            </div>}
            {/* แบนเนอร์ (px) / โปสเตอร์ (A4–A1): ขนาดสำเร็จรูป + สลับแนวตั้ง/นอน — ช่องกว้าง/สูงด้านล่างยังกำหนดเองได้ */}
            {mediaId && (() => {
              const presets = isBanner ? BANNER_PRESETS : POSTER_PRESETS
              const current = matchPreset(mediaId, W, H) ?? matchPreset(mediaId, H, W)
              const toMm = (v: number) => (isBanner ? bannerMm(v) : v)
              const landscape = W > H
              return (
                <div className="media-sizes">
                  <div className="media-preset-grid" role="group" aria-label={t('ขนาดสำเร็จรูป', 'Preset sizes')}>
                    {presets.map((ps) => {
                      const on = current?.id === ps.id
                      // โปสเตอร์คงแนวที่เลือกไว้ (แนวนอน = สลับกว้าง/สูง); แบนเนอร์แต่ละแพลตฟอร์มมีแนวของตัวเอง
                      const [pw, ph] = !isBanner && landscape ? [ps.h, ps.w] : [ps.w, ps.h]
                      return (
                        <button key={ps.id} type="button" className={`media-preset${on ? ' active' : ''}`} aria-pressed={on} disabled={aiBusy}
                          onClick={() => changeSize(toMm(pw), toMm(ph))}>
                          <span className="media-preset-name">{t(ps.nameTh, ps.nameEn)}</span>
                          <span className="media-preset-size">{pw} × {ph} {isBanner ? 'px' : t('มม.', 'mm')}</span>
                        </button>
                      )
                    })}
                  </div>
                  {!isBanner && (
                    <div className="unit-toggle" role="group" aria-label={t('แนวกระดาษ', 'Orientation')}>
                      <button type="button" className={!landscape ? 'active' : ''} aria-pressed={!landscape} disabled={aiBusy}
                        onClick={() => landscape && changeSize(H, W)}>{t('แนวตั้ง', 'Portrait')}</button>
                      <button type="button" className={landscape ? 'active' : ''} aria-pressed={landscape} disabled={aiBusy}
                        onClick={() => !landscape && changeSize(H, W)}>{t('แนวนอน', 'Landscape')}</button>
                    </div>
                  )}
                </div>
              )
            })()}
            <DimField
              lengthUnit={isBanner ? 'mm' : unit}
              label={
                kind === 'box'
                  ? t('กว้าง W', 'Width W')
                  : kind === 'pouch'
                    ? pouchStyle === 'flat'
                      ? t('กว้างซอง W', 'Sachet width W')
                      : pouchStyle === 'gusset' || pouchStyle === 'box'
                        ? t('กว้างหน้า W', 'Front width W')
                        : pouchStyle === 'pillow'
                          ? t('กว้าง W', 'Width W')
                          : t('กว้างถุง W', 'Pouch width W')
                    : vessel?.rect
                      ? t('กว้างขวด W', 'Bottle width W')
                      : t('⌀ ตัว W', '⌀ body W')
              }
              {...(isBanner
                ? { unit: 'px', step: 1, value: bannerPx(W), min: bannerPx(sizeRange.min), max: bannerPx(sizeRange.maxW),
                    onChange: (px: number) => changeDimension('W', bannerMm(px)) }
                : { value: W, min: sizeRange.min, max: sizeRange.maxW, onChange: (value: number) => changeDimension('W', value) })}
              disabled={aiBusy || perSheetLocked}
              onEditBoundary={sizeEditBoundary}
            />
            {/* ขวดเหลี่ยม (แก้ว/PET): สลับทรงกลม/เหลี่ยม + ความลึกลำตัว (สี่เหลี่ยมผืนผ้า กว้าง W × ลึก) */}
            {kind === 'vessel' && canRectBottle(mat.id) && (
              <div className="field">
                <span className="field-head">{t('ทรงขวด', 'Bottle shape')}</span>
                <div className="unit-toggle" role="group" aria-label={t('ทรงขวด', 'Bottle shape')}>
                  <button
                    type="button"
                    className={rectDepth === undefined && !vesselPolygon ? 'active' : ''}
                    aria-pressed={rectDepth === undefined && !vesselPolygon}
                    disabled={aiBusy}
                    onClick={() => pickBodyShape('round')}
                  >
                    {t('กลม', 'Round')}
                  </button>
                  <button
                    type="button"
                    className={rectDepth !== undefined && !vesselPolygon ? 'active' : ''}
                    aria-pressed={rectDepth !== undefined && !vesselPolygon}
                    disabled={aiBusy}
                    onClick={() => pickBodyShape('rect')}
                  >
                    {t('เหลี่ยม', 'Rectangular')}
                  </button>
                </div>
              </div>
            )}
            {kind === 'vessel' && vessel?.rect && !vesselPolygon && (
              <DimField
                lengthUnit={unit}
                label={t('ลึกขวด', 'Bottle depth')}
                value={Math.round(vessel.rect.b * 4) / 2}
                min={rectDepthMin(neckD)}
                max={RECT_DEPTH_MAX}
                disabled={aiBusy}
                onChange={(v) => changeRectDepth(v)}
                onEditBoundary={sizeEditBoundary}
              />
            )}
            {showNeck && (
              <DimField
                lengthUnit={unit}
                label={isTin ? t('สูงตัวภาชนะ', 'Body height') : t('สูงตัวขวด', 'Body height')}
                value={bodyH}
                min={Math.max(BODY_MIN, 30 - neckEff)}
                max={300 - neckEff}
                disabled={aiBusy}
                onChange={setBodyH}
                onEditBoundary={sizeEditBoundary}
              />
            )}
            {/* ซองแบน/หลังกลางไม่มีก้น-จีบ, นามบัตร/สติกเกอร์เป็นแผ่นแบน → ซ่อนช่อง D */}
            {!(kind === 'pouch' && (pouchStyle === 'flat' || pouchStyle === 'pillow')) &&
              !(kind === 'box' && (isCard || templateId === 'sticker')) && (
              <DimField
                lengthUnit={unit}
                label={
                  kind === 'box'
                    ? t('ลึก D', 'Depth D')
                    : kind === 'pouch'
                      ? pouchStyle === 'gusset' || pouchStyle === 'box'
                        ? t('จีบข้าง D', 'Side gusset D')
                        : t('ลึกก้น D', 'Bottom depth D')
                      : showNeck
                        ? isTin ? t('⌀ คอภาชนะ D', '⌀ neck D') : t('⌀ คอขวด D', '⌀ neck D')
                        : t('⌀ ปาก/คอ D', '⌀ mouth/neck D')
                }
                value={neckD}
                min={20}
                max={showNeck ? neckMaxD(W, vesselPolygon) : dMax}
                disabled={aiBusy}
                onChange={(value) => changeDimension('D', value)}
                onEditBoundary={sizeEditBoundary}
              />
            )}
            {showNeck ? (
              <>
                <DimField
                  lengthUnit={unit}
                  label={isTin ? t('สูงคอภาชนะ', 'Neck height') : t('สูงคอขวด', 'Neck height')}
                  value={neckEff}
                  min={NECK_MIN}
                  max={Math.max(NECK_MIN, Math.min(150, 300 - bodyH))}
                  disabled={aiBusy}
                  onChange={setNeckLen}
                  onEditBoundary={sizeEditBoundary}
                />
                {/* ไหล่ = รอยต่อตัว→คอ: สูงไหล่อยู่ในความสูงตัว (สูงรวมไม่เปลี่ยน) */}
                <DimField
                  lengthUnit={unit}
                  label={t('สูงไหล่', 'Shoulder height')}
                  value={shoulderEff}
                  min={SHOULDER_MIN}
                  max={shoulderMax(mat.id, bodyH)}
                  disabled={aiBusy}
                  onChange={changeShoulderHeight}
                  onEditBoundary={sizeEditBoundary}
                />
                <div className="field">
                  <span className="field-head">{t('ทรงไหล่', 'Shoulder shape')}</span>
                  <div className="unit-toggle" role="group" aria-label={t('ทรงไหล่', 'Shoulder shape')}>
                    {SHOULDER_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        className={shoulderStyle === st.id ? 'active' : ''}
                        aria-pressed={shoulderStyle === st.id}
                        disabled={aiBusy}
                        onClick={() => changeShoulderStyle(st.id)}
                      >
                        {t(st.nameTh, st.nameEn)}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="hint">
                  {t(`สูงรวม ${dimValue(H, unit)} ${unitLabelOf(unit)}`, `Total height ${dimValue(H, unit)} ${unitLabelOf(unit, 'en')}`)}
                </p>
              </>
            ) : (
              <DimField
                lengthUnit={isBanner ? 'mm' : unit}
                label={kind === 'pouch' ? t('สูงลำตัว H', 'Body height H') : t('สูง H', 'Height H')}
                {...(isBanner
                  ? { unit: 'px', step: 1, value: bannerPx(H), min: bannerPx(sizeRange.min), max: bannerPx(sizeRange.maxH),
                      onChange: (px: number) => changeDimension('H', bannerMm(px)) }
                  : { value: H, min: sizeRange.min, max: sizeRange.maxH, onChange: (value: number) => changeDimension('H', value) })}
                disabled={aiBusy || perSheetLocked}
                onEditBoundary={sizeEditBoundary}
              />
            )}
            {perSheetLocked && (
              <p className="hint">
                {t(
                  `ขนาดถูกกำหนดจากจำนวน ${stickerCut.perSheet} ดวงต่อแผ่น — เปลี่ยนเป็น "กำหนดขนาด" ในกลุ่มแผ่นสติกเกอร์เพื่อแก้เอง`,
                  `Size is set by ${stickerCut.perSheet} per sheet — switch to "Set size" in Sticker sheet to edit`,
                )}
              </p>
            )}
            {capacityMl != null && (
              <div className="capacity">
                <span className="capacity-label">{t('ความจุโดยประมาณ', 'Est. capacity')}</span>
                <span className="capacity-value">{formatCapacity(capacityMl, imperial, lang)}</span>
              </div>
            )}
            {mat.foldable && template.supportsHandle && (
              <label className="check" style={{ marginTop: 12 }}>
                <input
                  type="checkbox"
                  checked={handle}
                  disabled={aiBusy}
                  onChange={(e) => {
                    resizeArtworkForBox({ W, D, H, handle: e.target.checked })
                    setHandle(e.target.checked)
                  }}
                />
                {t('เจาะรูหิ้ว (die-cut handle)', 'Die-cut handle')}
              </label>
            )}
            {mat.foldable && kind === 'box' && template.supportsVents && (
              <div className="vent-block" style={{ marginTop: 12 }}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={vents.on}
                    disabled={aiBusy}
                    onChange={(e) => setVents((v) => ({ ...v, on: e.target.checked }))}
                  />
                  {t('รูระบายอากาศ (ผลไม้/ผัก)', 'Vent holes (produce)')}
                </label>
                {vents.on && (
                  <div className="vent-opts">
                    <div className="vent-walls" role="group" aria-label={t('ผนังที่เจาะรู', 'Walls to vent')}>
                      {(
                        [
                          ['sides', t('ด้านกว้าง', 'Wide sides')],
                          ['ends', t('หัวท้าย', 'Ends')],
                          ['all', t('ทุกด้าน', 'All sides')],
                        ] as [VentWalls, string][]
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={vents.walls === id ? 'active' : ''}
                          aria-pressed={vents.walls === id}
                          disabled={aiBusy}
                          onClick={() => setVents((v) => ({ ...v, walls: id }))}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <DimField
                      label={t('⌀ ขนาดรู (mm)', '⌀ hole size (mm)')}
                      value={vents.dia}
                      min={VENT_DIA_MIN}
                      max={VENT_DIA_MAX}
                      disabled={aiBusy}
                      onChange={(n) => setVents((v) => ({ ...v, dia: n }))}
                    />
                    <DimField
                      label={t('แถว', 'Rows')}
                      value={vents.rows}
                      min={1}
                      max={VENT_ROWS_MAX}
                      disabled={aiBusy}
                      onChange={(n) => setVents((v) => ({ ...v, rows: n }))}
                    />
                    <DimField
                      label={t('คอลัมน์', 'Columns')}
                      value={vents.cols}
                      min={1}
                      max={VENT_COLS_MAX}
                      disabled={aiBusy}
                      onChange={(n) => setVents((v) => ({ ...v, cols: n }))}
                    />
                    <p className="hint">{t('เจาะเป็นกริดกลางผนัง — โชว์ในภาพ 3D และไฟล์ตัด (DXF/PDF)', 'Punched as a centered grid — shown in 3D and the cut files (DXF/PDF)')}</p>
                  </div>
                )}
              </div>
            )}
            {kind === 'pouch' && (
              <>
                {pouchStyle === 'spout' && (
                  // ถุงมีจุก: กลางขอบบน หรือจุกมุม (มุมบนตัดเฉียง จุกชี้ออก 45°)
                  <div className="field" style={{ marginTop: 12 }}>
                    <span className="field-head">{t('ตำแหน่งจุก', 'Spout position')}</span>
                    <div className="unit-toggle" role="group" aria-label={t('ตำแหน่งจุก', 'Spout position')}>
                      {(
                        [
                          ['left', t('ซ้ายบน', 'Top left')],
                          [undefined, t('กลาง', 'Centre')],
                          ['right', t('ขวาบน', 'Top right')],
                        ] as [SpoutCorner | undefined, string][]
                      ).map(([at, label]) => (
                        <button
                          key={at ?? 'center'}
                          type="button"
                          className={pouchAddons.spoutAt === at ? 'active' : ''}
                          aria-pressed={pouchAddons.spoutAt === at}
                          disabled={aiBusy}
                          onClick={() =>
                            setPouchAddons((a) => {
                              const { spoutAt: _old, ...rest } = a
                              return at ? { ...rest, spoutAt: at } : rest
                            })
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {pouchStyle === 'spout' ? (
                  // ถุงมีจุกเปิด-ปิดด้วยฝาจุก — ไม่มีออปชันเสริมของถุงอื่น (generatePouch ไม่ใช้ค่าที่เคยตั้งไว้)
                  <p className="hint" style={{ marginTop: 12 }}>
                    {t(
                      'ถุงมีจุกเปิด-ปิดด้วยฝาจุก จึงไม่มีซิปล็อก รอยฉีก รูแขวน วาล์วกาแฟ หรือที่รัดปาก',
                      'Spout pouches open and reclose with the spout cap, so they have no zip-lock, tear, hang hole, valve or tin-tie',
                    )}
                  </p>
                ) : (
                  <>
                  <label className="check" style={{ marginTop: 12 }}>
                    <input
                      type="checkbox"
                      checked={zipper}
                      disabled={aiBusy}
                      onChange={(e) => {
                        const on = e.target.checked
                        // แยกจากรอยฉีกแล้ว: คงรอยฉีกที่ใช้อยู่ไว้ตามเดิม (ค่าเริ่มต้นของรอยฉีกผูกกับซิป จึงตรึงค่าก่อนสลับ)
                        setPouchAddons((a) => (a.tear === undefined ? { ...a, tear: resolveTear(zipper, a, pouchStyle) } : a))
                        setZipper(on)
                      }}
                    />
                    {t('ซิปล็อก (เปิด-ปิดซ้ำได้)', 'Zip-lock (reclosable)')}
                  </label>
                  {zipper && pouch?.zipY !== undefined && (
                    <div className="zip-pos" style={{ margin: '6px 0 4px 24px' }}>
                      <DimField
                        lengthUnit={unit}
                        label={t('ซิปห่างขอบบน', 'Zipper from top')}
                        value={pouch.zipY}
                        min={pouch.frontRect.y + 1}
                        max={Math.min(ZIP_AT_MAX, pouch.frontRect.y + H - 1)}
                        disabled={aiBusy}
                        onChange={(v) => setPouchAddons((a) => ({ ...a, zipAt: v }))}
                      />
                    </div>
                  )}
                  {pouch && (
                    // รอยฉีกเปิดถุง — แยกจากซิป: บาก V ที่ซีลข้าง หรือขอบบนฟันปลา
                    <div className="field" style={{ marginTop: 10 }}>
                      <span className="field-head">{t('รอยฉีก', 'Tear opening')}</span>
                      <div className="unit-toggle" role="group" aria-label={t('รอยฉีก', 'Tear opening')}>
                        {(
                          [
                            ['none', t('ไม่มี', 'None')],
                            ['notch', t('บาก V', 'V-notch')],
                            ['zigzag', t('ฟันปลา', 'Zigzag edge')],
                          ] as [TearStyle, string][]
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            className={pouch.tear === id ? 'active' : ''}
                            aria-pressed={pouch.tear === id}
                            disabled={aiBusy}
                            onClick={() => {
                              // บาก V + รูแขวนบนซองหลังกลาง = หัวซองสูงขึ้น ลายจึงต้องตามแผ่น
                              const addons = { ...pouchAddons, tear: id }
                              endSizeEdit()
                              resizeArtworkForPouch({ W, D, H, handle }, addons)
                              setPouchAddons(addons)
                              endSizeEdit()
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {pouch?.tear === 'zigzag' && (
                    <p className="hint" style={{ margin: '4px 0 0 0' }}>
                      {pouchStyle === 'flat' || pouchStyle === 'pillow'
                        ? t(
                            'ขอบบนและขอบล่างไดคัทเป็นฟันปลาตลอดแนว — ฉีกเปิดได้ทุกจุดทั้งสองขอบ (ฟันละ 4 มม. ร่องลึกไม่เกินครึ่งซีล)',
                            'The top and bottom edges are die-cut as a zigzag — the bag tears open anywhere along either edge (4 mm teeth, no deeper than half the seal)',
                          )
                        : t(
                            'ขอบบนไดคัทเป็นฟันปลาตลอดแนว — ฉีกเปิดได้ทุกจุดตามขอบบน (ฟันละ 4 มม. ร่องลึกไม่เกินครึ่งซีลบน)',
                            'The top edge is die-cut as a zigzag — the bag tears open anywhere along the top (4 mm teeth, no deeper than half the top seal)',
                          )}
                    </p>
                  )}
                  {pouch?.tear === 'notch' && pouch.tearY !== undefined && (
                    <div className="zip-pos" style={{ margin: '6px 0 4px 24px' }}>
                      <label className="check" style={{ marginTop: 6 }}>
                        <input
                          type="checkbox"
                          checked={pouchAddons.tearAt === undefined}
                          disabled={aiBusy}
                          onChange={(e) =>
                            setPouchAddons((a) => {
                              const { tearAt: _old, ...rest } = a
                              return e.target.checked ? rest : { ...rest, tearAt: pouch.tearY }
                            })
                          }
                        />
                        {notchInTopSeal(pouchStyle)
                          ? t('วางรอยฉีกอัตโนมัติ (ในแนวซีลบน — ข้างถุงเป็นรอยพับ บากต่ำกว่าซีลจะรั่ว)', 'Place tear notch automatically (within the top seal — folded sides would leak below it)')
                          : zipper
                            ? t(`วางรอยฉีกอัตโนมัติ (เหนือซิป ${TEAR_GAP} มม.)`, `Place tear notch automatically (${TEAR_GAP} mm above zipper)`)
                            : t('วางรอยฉีกอัตโนมัติ (ใต้ซีลบน)', 'Place tear notch automatically (below the top seal)')}
                      </label>
                      {pouchAddons.tearAt !== undefined && (
                        <DimField
                          lengthUnit={unit}
                          label={t('รอยฉีกห่างขอบบน', 'Tear notch from top')}
                          value={pouch.tearY}
                          min={3}
                          max={Math.min(ZIP_AT_MAX, pouch.frontRect.y + H - 3)}
                          disabled={aiBusy}
                          onChange={(v) => setPouchAddons((a) => ({ ...a, tearAt: v }))}
                        />
                      )}
                    </div>
                  )}
                  {pouch && (zipper || pouch.tear === 'notch') && (
                    <div className="zip-pos" style={{ margin: '2px 0 4px 24px' }}>
                      {(pouchAddons.zipAt !== undefined || pouchAddons.tearAt !== undefined) && (
                        <button
                          type="button"
                          className="link-btn"
                          disabled={aiBusy}
                          onClick={() =>
                            setPouchAddons((a) => {
                              const { zipAt: _z, tearAt: _t, ...rest } = a
                              return rest
                            })
                          }
                        >
                          {t('คืนค่าตำแหน่งเริ่มต้น', 'Reset to default position')}
                        </button>
                      )}
                      <p className="hint">
                        {notchInTopSeal(pouchStyle) ? t(
                          `วัดจากขอบบนถุง: ซีลบน ${fmtMm(pouch.frontRect.y)} มม. — ถุงแบบนี้ข้างเป็นรอยพับ รอยฉีกจึงต้องอยู่ในแนวซีลบน${zipper ? ' ส่วนซิปอยู่ใต้ซีล ทั่วไป ~25–40 มม.' : ''} — ยืนยันกับโรงพิมพ์อีกครั้ง`,
                          `Measured from the top edge: top seal ${fmtMm(pouch.frontRect.y)} mm — this pouch has folded sides, so the tear notch must sit within the top seal${zipper ? '; the zipper goes below it, typically ~25–40 mm' : ''} — confirm with your converter`,
                        ) : t(
                          `วัดจากขอบบนถุง: ซีลบน ${fmtMm(pouch.frontRect.y)} มม. → รอยฉีก (ต้องพ้นซีล) → ซิป; ทั่วไปรอยฉีก ~12–20 มม. ซิป ~25–40 มม. (มีรูแขวน/ถุงใหญ่ลงได้ถึง ~50) — ยืนยันกับโรงพิมพ์อีกครั้ง`,
                          `Measured from the top edge: top seal ${fmtMm(pouch.frontRect.y)} mm → tear notch (below the seal) → zipper; typically notch ~12–20 mm, zipper ~25–40 mm (down to ~50 with a hang hole/large bags) — confirm with your converter`,
                        )}
                      </p>
                      <StickerIssues issues={zipIssues} okText={['ตำแหน่งซิป/รอยฉีกผ่านหลักการผลิต', 'Zipper/tear position meets production rules']} />
                    </div>
                  )}
                  <label className="check" style={{ marginTop: 8 }}>
                    <input
                      type="checkbox"
                      checked={pouchAddons.hangHole ?? false}
                      disabled={aiBusy}
                      onChange={(e) => {
                        const addons = { ...pouchAddons, hangHole: e.target.checked }
                        endSizeEdit()
                        resizeArtworkForPouch({ W, D, H, handle }, addons)
                        setPouchAddons(addons)
                        endSizeEdit()
                      }}
                    />
                    {t('รูแขวน (euro-hole)', 'Hang hole (euro-hole)')}
                  </label>
                  <label className="check" style={{ marginTop: 8 }}>
                    <input
                      type="checkbox"
                      checked={pouchAddons.valve ?? false}
                      disabled={aiBusy}
                      onChange={(e) => setPouchAddons((a) => ({ ...a, valve: e.target.checked }))}
                    />
                    {t('วาล์วกาแฟ (degassing valve)', 'Coffee degassing valve')}
                  </label>
                  <label className="check" style={{ marginTop: 8 }}>
                    <input
                      type="checkbox"
                      checked={pouchAddons.tinTie ?? false}
                      disabled={aiBusy}
                      onChange={(e) => setPouchAddons((a) => ({ ...a, tinTie: e.target.checked }))}
                    />
                    {t('ที่รัดปาก (tin-tie)', 'Tin-tie')}
                  </label>
                  <p className="hint">
                    {t(
                      'แนะนำการจับคู่: วาล์ว/ที่รัดปาก → ถุงกาแฟ (ข้างจีบ · ก้นแบน) · ซิปล็อก → ถุงตั้ง/ก้นแบน · รูแขวน → ได้ทุกแบบ (ผู้ใช้เลือกเองได้ตามต้องการ)',
                      'Pairing tips: valve/tin-tie → coffee bags (gusset · flat-bottom) · zip-lock → stand-up/flat-bottom · hang hole → any style (your choice)',
                    )}
                  </p>
                  </>
                )}
              </>
            )}
          </Group>,
            sizeFloatEl,
          )}

          {!v2Model && <div className="step-nav">
            <span className="step-saved">{t('✓ บันทึกงานอัตโนมัติ', '✓ Auto-saved')}</span>
            <div className="step-btns">
              <button className="step-next" onClick={() => goStep('artwork')}>
                {t('ไปต่อ: ตกแต่ง →', 'Next: Decorate →')}
              </button>
            </div>
          </div>}
          </>
          )}

          {!readOnly && sideTab === 'artwork' && (
          <>
              {bgFloatEl && createPortal(
              <Group title={isV2 ? t('รูปพื้นหลัง', 'Background image') : t('พื้นหลังแพ็กเกจ', 'Package background')} open={groups.bg} onToggle={() => toggleGroup('bg')}>
                <div className="fill-color-row" hidden={isV2}>
                  <ColorField
                    value={fillColor ?? '#2f8a99'}
                    onChange={setSolidFill}
                    palette={palette}
                    onSave={saveSwatch}
                    disabled={aiBusy}
                    label={t('สีพื้นแพ็กเกจ', 'Package base color')}
                  />
                  <button className="fill-none-btn" disabled={aiBusy || !fillColor} onClick={() => setSolidFill(null)}>
                    {t('ไม่มีสี', 'No colour')}
                  </button>
                </div>

                {/* รูปพื้น: คลุมทั้งแพ็กเกจแล้วครอปตามรูปทรง blueprint (V2: ปุ่มเพิ่ม/ลบอยู่ในแผงเติมสีพื้นหลัง เหลือแค่ส่วนครอป) */}
                {!isV2 && (
                <div className="fill-img-row">
                  <label className="file-pick inline">
                    <input
                      type="file"
                      accept={cloud ? 'image/png,image/jpeg' : 'image/*,.svg'}
                      disabled={aiBusy || (cloud !== undefined && !cloud.online)}
                      onChange={(e) => {
                        void addFillImage(e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                    <span className="ico-btn">
                      <IconImage /> {fillImage ? t('เปลี่ยนรูปพื้น', 'Change background image') : t('ใส่รูปพื้น', 'Add background image')}
                    </span>
                  </label>
                  {fillImage && (
                    <button className="fill-none-btn" disabled={aiBusy} onClick={() => setFillImage(null)}>
                      {t('ลบรูป', 'Remove image')}
                    </button>
                  )}
                </div>
                )}

                {fillImage && (
                  <div className="fill-crop">
                    <label className="crop-fit">
                      {t('การครอป', 'Crop')}
                      <select
                        value={fillImage.fit ?? 'cover'}
                        disabled={aiBusy}
                        onChange={(e) => patchFillImage({ fit: e.target.value as FillImage['fit'] })}
                      >
                        <option value="cover">{t('พอดี–เต็ม (ครอป)', 'Fill (crop)')}</option>
                        <option value="contain">{t('เห็นทั้งรูป', 'Fit whole image')}</option>
                        <option value="stretch">{t('ยืดเต็มกรอบ', 'Stretch to fill')}</option>
                      </select>
                    </label>
                    <label className="crop-slider">
                      <span>{t('ซูม', 'Zoom')}</span>
                      <input
                        type="range"
                        min={100}
                        max={300}
                        step={1}
                        disabled={aiBusy || fillImage.fit === 'stretch'}
                        value={Math.round((fillImage.zoom ?? 1) * 100)}
                        style={rangeFill(Math.round((fillImage.zoom ?? 1) * 100), 100, 300)}
                        onChange={(e) => patchFillImage({ zoom: Number(e.target.value) / 100 })}
                      />
                      <span className="crop-val">{Math.round((fillImage.zoom ?? 1) * 100)}%</span>
                    </label>
                    <label className="crop-slider">
                      <span>{t('เลื่อน ↔', 'Move ↔')}</span>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        step={1}
                        disabled={aiBusy || fillImage.fit === 'stretch'}
                        value={Math.round((fillImage.ox ?? 0) * 100)}
                        style={rangeFill(Math.round((fillImage.ox ?? 0) * 100), -100, 100)}
                        onChange={(e) => patchFillImage({ ox: Number(e.target.value) / 100 })}
                      />
                    </label>
                    <label className="crop-slider">
                      <span>{t('เลื่อน ↕', 'Move ↕')}</span>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        step={1}
                        disabled={aiBusy || fillImage.fit === 'stretch'}
                        value={Math.round((fillImage.oy ?? 0) * 100)}
                        style={rangeFill(Math.round((fillImage.oy ?? 0) * 100), -100, 100)}
                        onChange={(e) => patchFillImage({ oy: Number(e.target.value) / 100 })}
                      />
                    </label>
                    <label className="crop-slider">
                      <span>{t('หมุน', 'Rotate')}</span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        disabled={aiBusy}
                        value={Math.round(fillImage.rot ?? 0)}
                        style={rangeFill(Math.round(fillImage.rot ?? 0), -180, 180)}
                        onChange={(e) => patchFillImage({ rot: Number(e.target.value) })}
                      />
                      <span className="crop-val">{Math.round(fillImage.rot ?? 0)}°</span>
                    </label>
                    <label className="crop-slider">
                      <span>{t('ความทึบ', 'Opacity')}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        disabled={aiBusy}
                        value={Math.round((fillImage.opacity ?? 1) * 100)}
                        style={rangeFill(Math.round((fillImage.opacity ?? 1) * 100), 0, 100)}
                        onChange={(e) => patchFillImage({ opacity: Number(e.target.value) / 100 })}
                      />
                      <span className="crop-val">{Math.round((fillImage.opacity ?? 1) * 100)}%</span>
                    </label>
                    <button
                      className="crop-reset"
                      disabled={aiBusy}
                      onClick={() => patchFillImage({ zoom: 1, ox: 0, oy: 0, rot: 0 })}
                    >
                      {t('รีเซ็ตการครอป', 'Reset crop')}
                    </button>
                  </div>
                )}

                <p className="hint" hidden={isV2}>
                  {fillImage
                    ? t('รูปพื้นคลุมทั้งแพ็กเกจแล้วครอปตามรูปทรง blueprint — เข้าไฟล์ .svg/.pdf จริง (ไม่ใส่ .dxf); ปรับซูม/เลื่อนให้รูปเข้ากรอบพอดี', 'The background image covers the whole package, cropped to the blueprint shape — included in .svg/.pdf (not .dxf); adjust zoom/position to fit')
                    : kind === 'box'
                      ? t('ถมสีทั้งแผ่น (flood) เข้าไฟล์ .svg/.pdf จริง — ไม่ใส่ใน .dxf; “ไม่มีสี” = โชว์สีวัสดุ · หรือใส่รูปเป็นพื้นก็ได้', 'Flood colour over the whole sheet, included in .svg/.pdf — not in .dxf; “No colour” shows the material · or use an image as the background')
                      : kind === 'pouch'
                        ? t('ถมสีพื้นถุงทั้งแผ่น เข้าไฟล์ .svg/.pdf จริง; “ไม่มีสี” = ฟิล์มพื้นขาว · หรือใส่รูปเป็นพื้นก็ได้', 'Flood the pouch colour over the whole sheet, included in .svg/.pdf; “No colour” = white film · or use an image as the background')
                        : t('ถมสีพื้นฉลากทั้งแผ่น เข้าไฟล์ .svg/.pdf จริง; “ไม่มีสี” = ฉลากพื้นขาว · หรือใส่รูปเป็นพื้นก็ได้', 'Flood the label colour over the whole sheet, included in .svg/.pdf; “No colour” = white label · or use an image as the background')}
                </p>
                <div className="bleed-field" hidden={isV2}>
                  <DimField
                    label={t('ระยะตัดตก (Bleed)', 'Bleed')}
                    value={bleed}
                    min={BLEED_MIN}
                    max={BLEED_MAX}
                    step={0.5}
                    disabled={aiBusy}
                    lengthUnit={unit}
                    onChange={(v) => {
                      setBleed(clampBleed(v))
                      setShowGuides(true) // ให้เห็นเส้นตัดตกทันทีที่ปรับ
                    }}
                  />
                  <p className="hint">
                    {t(
                      `เส้นสีม่วงร่นเข้ามาจากเส้นรอบนอกของแผ่นทุกด้านเท่านี้ (${BLEED_MIN}–${BLEED_MAX} มม.) — อย่าวางกราฟิกหรือข้อมูลสำคัญเลยเส้นนี้ออกไป เครื่องตัดอาจตัดโดน`,
                      `The purple line sits this far inside the outer edge on every side (${BLEED_MIN}–${BLEED_MAX} mm) — keep graphics and key information inside it; the cutter may clip anything beyond`,
                    )}
                  </p>
                </div>
              </Group>,
                bgFloatEl,
              )}

              {!isV2 && !cloud && dieline && (
                <Group title={t('ออกแบบหน้าตาด้วย AI', 'Design artwork with AI')} open={groups.ai} onToggle={() => toggleGroup('ai')}>
                  <p className="hint" style={{ margin: 0 }}>
                    {t('พิมพ์บอก Copilot (ปุ่ม "สั่ง AI" บน header) แล้วเลือกโหมด "ออกแบบหน้าตาบนแบบนี้" แนบรูปอ้างอิงและโลโก้ได้', 'Open Copilot ("Ask AI" in the header) and choose "Design artwork on this box"; you can attach references and a logo')}
                  </p>
                  <button type="button" className="primary" style={{ marginTop: 8 }} disabled={aiBusy || projectBusy} onClick={() => setCopilotOpen(true)}>
                    {t('เปิด Copilot', 'Open Copilot')}
                  </button>
                </Group>
              )}

              {!isV2 && <Group title={t('เพิ่มองค์ประกอบ', 'Add element')} open={groups.add} onToggle={() => toggleGroup('add')}>
                <div className="art-actions">
                  <label className="file-pick inline">
                    <input
                      type="file"
                      accept={cloud ? 'image/png,image/jpeg' : 'image/*,.svg'}
                      disabled={aiBusy || projectBusy || (cloud !== undefined && !cloud.online)}
                      onChange={(e) => {
                        void addImage(e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                    <span className="ico-btn"><IconImage /> {t('รูปภาพ', 'Image')}</span>
                  </label>
                  <button className="ico-btn" disabled={aiBusy} onClick={() => addText()}>
                    <IconText /> {t('ข้อความ', 'Text')}
                  </button>
                </div>
                <div className="art-actions" style={{ marginTop: 8 }}>
                  <button className="ico-btn" disabled={aiBusy} title={t('สี่เหลี่ยม', 'Rectangle')} onClick={() => addShape('rect')}>
                    <IconRect /> {t('สี่เหลี่ยม', 'Rectangle')}
                  </button>
                  <button className="ico-btn" disabled={aiBusy} title={t('วงกลม/วงรี', 'Circle / ellipse')} onClick={() => addShape('ellipse')}>
                    <IconEllipse /> {t('วงกลม', 'Circle')}
                  </button>
                  <button className="ico-btn" disabled={aiBusy} title={t('เส้น', 'Line')} onClick={() => addShape('line')}>
                    <IconLine /> {t('เส้น', 'Line')}
                  </button>
                  <button className="ico-btn" disabled={aiBusy} title={t('สามเหลี่ยม', 'Triangle')} onClick={() => addShape('triangle')}>
                    <IconTriangle /> {t('สามเหลี่ยม', 'Triangle')}
                  </button>
                  <button className="ico-btn" disabled={aiBusy} title={t('หลายเหลี่ยม', 'Polygon')} onClick={() => addShape('polygon')}>
                    <IconPolygon /> {t('หลายเหลี่ยม', 'Polygon')}
                  </button>
                  <button className="ico-btn" disabled={aiBusy} title={t('ดาว', 'Star')} onClick={() => addShape('star')}>
                    <IconStar /> {t('ดาว', 'Star')}
                  </button>
                  {SHOW_PEN_TOOL && (
                    <button
                      className={`ico-btn${penMode ? ' active' : ''}`}
                      disabled={aiBusy}
                      title={t('ปากกา (P) — คลิกวางจุด/ลากสร้างโค้ง · Shift ล็อกแนว 45° · คลิกจุดแรกปิดรูป · ดับเบิลคลิก/Enter จบเส้น · Backspace ลบจุดล่าสุด · Esc ยกเลิก', 'Pen (P) — click to place points/drag for curves · Shift locks to 45° · click the first point to close · double-click/Enter to finish · Backspace removes the last point · Esc cancels')}
                      aria-pressed={penMode}
                      onClick={() => (penMode ? setPenMode(false) : startPen())}
                    >
                      <IconPen /> {t('ปากกา', 'Pen')}
                    </button>
                  )}
                </div>
                <div className="art-actions" style={{ marginTop: 8 }}>
                  <button className="ico-btn" disabled={aiBusy} title={t('ตารางข้อมูลโภชนาการ (อย.)', 'Nutrition facts table')} onClick={addNutrition}>
                    <IconNutrition /> {t('ตารางโภชนาการ (อย.)', 'Nutrition facts')}
                  </button>
                </div>
              </Group>}

              {(!isV2 || v2Tool === 'templates') && <Group title={t('ไลบรารีลาย', 'Pattern library')} open={groups.lib} onToggle={() => toggleGroup('lib')}>
                <div className="preset-lib">
                  {/* V2: แผงสีชุดเดียวกับสีรูปร่าง/พื้นหลัง (ทุกสีที่ใช้ + สีแนะนำ + ป๊อปอัปเลือกสีของแอป — ผู้ใช้ขอ 9 ธ.ค. 2026) */}
                  {isV2 ? <EditorColorPanel title={t('สีลาย', 'Graphic colour')} value={presetColor} onChange={setPresetColor}
                    palette={palette} onSave={saveSwatch} disabled={aiBusy} suggested={BG_SUGGESTED_COLORS} colors={usedColors} /> :
                  <div className="preset-head">
                    <span className="preset-title">{t('สีลาย', 'Graphic colour')}</span>
                    <ColorField
                      value={presetColor}
                      onChange={setPresetColor}
                      palette={palette}
                      onSave={saveSwatch}
                      disabled={aiBusy}
                      label={t('สีลาย', 'Graphic colour')}
                    />
                  </div>}
                  {PRESET_CATS.map((cat) => (
                    <div key={cat.id} className="preset-cat">
                      <span className="preset-cat-name">{t(cat.nameTh, cat.nameEn)}</span>
                      <div className="preset-grid">
                        {PRESETS.filter((p) => p.cat === cat.id).map((p) => (
                          <button
                            key={p.id}
                            className="preset-item"
                            title={t(p.nameTh, p.nameEn)}
                            aria-label={t(`เพิ่ม ${p.nameTh}`, `Add ${p.nameEn}`)}
                            disabled={aiBusy || (cloud !== undefined && !cloud.online)}
                            onClick={() => void addPreset(p)}
                          >
                            <img src={presetDataUrl(p.svg(presetColor))} alt={t(p.nameTh, p.nameEn)} />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Group>}

              {!isV2 && <Group title={t('เลเยอร์', 'Layers')} open={groups.layers} onToggle={() => toggleGroup('layers')} badge={decos.length}>
                {decos.length === 0 && <p className="hint">{t('ยังไม่มีองค์ประกอบ — เพิ่มได้จากกลุ่มด้านบน', 'No elements yet — add some from the groups above')}</p>}
                {decos.length > 0 && (
                  <ul className="deco-list">
                    {/* บนสุด = หน้าสุด (กลับลำดับ array ที่ท้าย = วาดทับ) */}
                    {layerRows(decos).map((row) => {
                      if (row.kind === 'head') {
                        const allSel = row.members.every((m) => isSelected(m.id))
                        return (
                          <li key={`grp-${row.groupId}`} className="deco-row group-head">
                            {renamingId === row.groupId ? <div className="deco-item renaming">
                              <span className="deco-tico group-ico" aria-hidden="true">▣</span>
                              <input className="deco-name-edit" aria-label={t('ชื่อกลุ่ม', 'Group name')} defaultValue={row.name ?? ''} maxLength={40} placeholder={t('กลุ่ม', 'Group')} autoFocus
                                onFocus={(e) => e.currentTarget.select()}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') { renameGroup(row.groupId, e.currentTarget.value); setRenamingId(null) }
                                  else if (e.key === 'Escape') setRenamingId(null)
                                }}
                                onBlur={(e) => { renameGroup(row.groupId, e.currentTarget.value); setRenamingId(null) }} />
                            </div> : <button
                              className={`deco-item${allSel ? ' active' : ''}`}
                              onClick={(e) => selectDeco(row.members[0].id, e.shiftKey || e.ctrlKey || e.metaKey)}
                              onDoubleClick={() => setRenamingId(row.groupId)}
                              title={t('กลุ่ม — คลิกเพื่อเลือกทั้งกลุ่ม · ดับเบิลคลิกเพื่อตั้งชื่อ', 'Group — click to select the whole group · double-click to rename')}
                            >
                              <span className="deco-tico group-ico" aria-hidden="true">▣</span>
                              <span className="deco-name">{row.name ? `${row.name} (${row.members.length})` : t(`กลุ่ม (${row.members.length} ชิ้น)`, `Group (${row.members.length} items)`)}</span>
                            </button>}
                            <button
                              className="deco-toggle"
                              title={t('แยกกลุ่ม', 'Ungroup')}
                              aria-label={t('แยกกลุ่มนี้', 'Ungroup this group')}
                              onClick={() => setDecos((ds) => ds.map((x) => (x.groupId === row.groupId ? { ...x, groupId: undefined, groupName: undefined } : x)))}
                            >
                              ⊟
                            </button>
                          </li>
                        )
                      }
                      const d = row.d
                      const thumb =
                        d.type === 'image' ? (
                          <img className="deco-thumb" src={d.src} alt="" />
                        ) : d.type === 'shape' ? (
                          <span
                            className={`deco-sw${d.shape === 'ellipse' ? ' round' : ''}`}
                            style={{
                              background: d.fill && d.fill !== 'none' ? d.fill : 'transparent',
                              borderColor: d.stroke && d.stroke !== 'none' ? d.stroke : d.fill,
                            }}
                          />
                        ) : d.type === 'nutrition' ? (
                          <span className="deco-tico" style={{ color: '#111' }}>
                            ▤
                          </span>
                        ) : d.type === 'path' ? (
                          <span
                            className="deco-sw"
                            style={{
                              background: d.closed && d.fill !== 'none' ? d.fill : 'transparent',
                              borderColor: d.stroke && d.stroke !== 'none' ? d.stroke : d.fill,
                            }}
                          />
                        ) : (
                          <span className="deco-tico" style={{ color: d.color }}>
                            T
                          </span>
                        )
                      return (
                      <li key={d.id} className={`deco-row${d.hidden ? ' is-hidden' : ''}${row.inGroup ? ' in-group' : ''}`}>
                        {renamingId === d.id ? (
                          <div className="deco-item renaming">
                            {thumb}
                            <input
                              className="deco-name-edit"
                              defaultValue={d.name ?? ''}
                              maxLength={40}
                              placeholder={decoLabel(d, lang)}
                              autoFocus
                              onFocus={(e) => e.currentTarget.select()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  renameDeco(d.id, e.currentTarget.value)
                                  setRenamingId(null)
                                } else if (e.key === 'Escape') {
                                  setRenamingId(null)
                                }
                              }}
                              onBlur={(e) => {
                                renameDeco(d.id, e.currentTarget.value)
                                setRenamingId(null)
                              }}
                            />
                          </div>
                        ) : (
                          <button
                            className={`deco-item${isSelected(d.id) ? ' active' : ''}`}
                            onClick={(e) => selectOnly(d.id, e.shiftKey || e.ctrlKey || e.metaKey)}
                            onDoubleClick={() => setRenamingId(d.id)}
                            title={t(`${decoLabel(d, lang)} — คลิกเลือก · ดับเบิลคลิกเพื่อตั้งชื่อ · Shift/Ctrl เลือกหลายชิ้น`, `${decoLabel(d, lang)} — click to select · double-click to rename · Shift/Ctrl to multi-select`)}
                          >
                            {thumb}
                            <span className="deco-name">{layerNames.get(d.id) ?? decoLabel(d, lang)}</span>
                          </button>
                        )}
                        <button
                          className="deco-toggle"
                          title={d.hidden ? t('แสดง', 'Show') : t('ซ่อน', 'Hide')}
                          aria-label={d.hidden ? t('แสดงชิ้นนี้', 'Show this item') : t('ซ่อนชิ้นนี้', 'Hide this item')}
                          aria-pressed={!d.hidden}
                          onClick={() => toggleHidden(d.id)}
                        >
                          {d.hidden ? '🙈' : '👁'}
                        </button>
                        <button
                          className="deco-toggle"
                          title={d.locked ? t('ปลดล็อก', 'Unlock') : t('ล็อก', 'Lock')}
                          aria-label={d.locked ? t('ปลดล็อกชิ้นนี้', 'Unlock this item') : t('ล็อกชิ้นนี้', 'Lock this item')}
                          aria-pressed={!!d.locked}
                          onClick={() => toggleLocked(d.id)}
                        >
                          {d.locked ? '🔒' : '🔓'}
                        </button>
                        <button
                          className="deco-toggle deco-del"
                          title={t('ลบชิ้นนี้','Delete this item')}
                          aria-label={t('ลบชิ้นนี้','Delete this item')}
                          onClick={() => removeDeco(d.id)}
                        >
                          <IconTrash size={15} />
                        </button>
                      </li>
                      )
                    })}
                  </ul>
                )}
                {selected && (
                  <div className="layer-quick">
                    {selected.type !== 'nutrition' && (
                      <label className="finish-field">
                        <span>{t('งานพิมพ์พิเศษ', 'Print finish')}</span>
                        <select
                          value={selected.finish ?? ''}
                          disabled={aiBusy}
                          aria-label={t('งานพิมพ์พิเศษ', 'Print finish')}
                          onChange={(e) => {
                            const v = e.target.value as FinishKind | ''
                            patchSelected((d) => ({ ...d, finish: v || undefined }))
                          }}
                        >
                          <option value="">{t('ไม่มี (พิมพ์สีปกติ)', 'None (regular print)')}</option>
                          {FINISHES.map((f) => (
                            <option key={f.id} value={f.id}>
                              {t(f.nameTh, f.nameEn)}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {selected.finish && (
                      <p className="finish-note">
                        {finishDef(selected.finish)?.foil
                          ? t(
                              'ฟอยล์ปั๊มแทนหมึก — ชิ้นนี้ไม่พิมพ์สี CMYK ใต้ฟอยล์ ไฟล์ส่งออกแยกเป็นเพลต ' + finishDef(selected.finish)?.spot,
                              'Foil replaces ink — this item is left out of the CMYK print and exported as plate ' + finishDef(selected.finish)?.spot,
                            )
                          : t(
                              'ทำบนงานที่พิมพ์แล้ว — ชิ้นนี้ยังพิมพ์สีตามปกติ + เพลต ' + finishDef(selected.finish)?.spot + ' ในไฟล์ส่งออก',
                              'Applied on top of the print — this item still prints normally, plus plate ' + finishDef(selected.finish)?.spot,
                            )}
                        {selected.type === 'text' && selected.size < FINISH_MIN_TEXT_MM[selected.finish] && (
                          <b className="finish-small">
                            {t(
                              ` ⚠ ตัวอักษรเล็กกว่า ${FINISH_MIN_TEXT_MM[selected.finish]} มม. อาจทำงานนี้ไม่ติด/ไม่คม`,
                              ` ⚠ Text under ${FINISH_MIN_TEXT_MM[selected.finish]} mm may not take this finish cleanly`,
                            )}
                          </b>
                        )}
                      </p>
                    )}
                    <DimField
                      label={t('ความทึบ (%)', 'Opacity (%)')}
                      value={Math.round((selected.opacity ?? 1) * 100)}
                      min={0}
                      max={100}
                      unit="%"
                      disabled={aiBusy}
                      onChange={(v) =>
                        patchSelected((d) => ({ ...d, opacity: Math.min(1, Math.max(0, v / 100)) }))
                      }
                    />
                    {decos.length > 1 && (
                      <div className="layer-row">
                        <span className="layer-label">
                          {t('เลเยอร์', 'Layer')} {selIdx + 1}/{decos.length}
                        </span>
                        <div className="layer-btns">
                          <button
                            title={t('ไปหลังสุด', 'Send to back')}
                            aria-label={t('ไปหลังสุด', 'Send to back')}
                            disabled={aiBusy || selIdx <= 0}
                            onClick={() => restackSelected(-1, true)}
                          >
                            ⤓
                          </button>
                          <button
                            title={t('ลงหลังหนึ่งชั้น', 'Send backward')}
                            aria-label={t('ลงหลัง', 'Send backward')}
                            disabled={aiBusy || selIdx <= 0}
                            onClick={() => restackSelected(-1)}
                          >
                            ▼
                          </button>
                          <button
                            title={t('ขึ้นหน้าหนึ่งชั้น', 'Bring forward')}
                            aria-label={t('ขึ้นหน้า', 'Bring forward')}
                            disabled={aiBusy || selIdx >= decos.length - 1}
                            onClick={() => restackSelected(1)}
                          >
                            ▲
                          </button>
                          <button
                            title={t('ไปหน้าสุด', 'Bring to front')}
                            aria-label={t('ไปหน้าสุด', 'Bring to front')}
                            disabled={aiBusy || selIdx >= decos.length - 1}
                            onClick={() => restackSelected(1, true)}
                          >
                            ⤒
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Group>}

              {!isV2 && !selected && !multi && (
                <Group title={t('ปรับแต่งที่เลือก', 'Selection')} open={groups.props} onToggle={() => toggleGroup('props')}>
                  <p className="hint">{t('เลือกชิ้นบนเลเยอร์หรือ blueprint เพื่อปรับแต่ง (แถบปรับแต่งจะโผล่ด้านบน)', 'Select an item in Layers or on the blueprint to edit it (the edit bar appears above)')}</p>
                </Group>
              )}
              {(selected || multi) && (!isV2 || v2Advanced) &&
                decoBar &&
                createPortal(
                  <TopBarCtx.Provider value={true}>
                  <div className={`deco-topbar card${decoMore ? ' more' : ''}`}>
                    <button
                      type="button"
                      className="deco-more-btn"
                      aria-pressed={decoMore}
                      title={t('เครื่องมือเพิ่มเติม (สร้างสำเนาเป็นตาราง ฯลฯ)', 'More tools (step & repeat, etc.)')}
                      aria-label={t('เครื่องมือเพิ่มเติม', 'More tools')}
                      onClick={() => setDecoMore((v) => !v)}
                    >
                      ⋯
                    </button>
                {multi && isV2 && tableSel ? (
                  // ตารางแบบปกติที่เลือกทั้งกลุ่ม: ตัวแก้ตาราง (ข้อความทุกช่อง + เพิ่ม/ลบแถว-คอลัมน์) แทนเครื่องมือจัดแนว (จัดแนวจะทำให้ตารางเพี้ยน)
                  <div className="deco-edit">
                    <TableEditor grid={tableSel} disabled={aiBusy || projectBusy}
                      onText={(r, c, text) => tableEdit((ds, g) => setTableText(ds, g, r, c, text))}
                      onAddRow={() => tableEdit((ds, g) => addTableRow(ds, g, tableLabels))}
                      onAddCol={() => tableEdit((ds, g) => addTableCol(ds, g, tableLabels))}
                      onRemoveRow={(r) => tableEdit((ds, g) => removeTableRow(ds, g, r))}
                      onRemoveCol={(c) => tableEdit((ds, g) => removeTableCol(ds, g, c))}
                      onColWidth={(c, w) => tableEdit((ds, g) => setTableColWidth(ds, g, c, w))}
                      onRowHeight={(r, h) => tableEdit((ds, g) => refitTable(setTableRowHeight(ds, g, r, h), g.groupId))}
                      onFill={(target, color) => tableEdit((ds, g) => setTableFill(ds, g, target, color))} />
                  </div>
                ) : multi && (
                  <div className="deco-edit">
                    <div className="multi-head">{t(`เลือก ${selectedIds.length} ชิ้น`, `${selectedIds.length} items selected`)}</div>
                    <div className="align-box">
                      <span className="align-title">{t('จัดแนวในกลุ่มที่เลือก', 'Align selection')}</span>
                      <div className="align-grid">
                        <span className="align-axis">↔</span>
                        <button title={t('ชิดซ้าย', 'Align left')} aria-label={t('ชิดซ้าย', 'Align left')} onClick={() => alignSelected('left')}>⭰</button>
                        <button title={t('กึ่งกลางแนวนอน', 'Centre horizontally')} aria-label={t('กึ่งกลางแนวนอน', 'Centre horizontally')} onClick={() => alignSelected('hcenter')}>⭤</button>
                        <button title={t('ชิดขวา', 'Align right')} aria-label={t('ชิดขวา', 'Align right')} onClick={() => alignSelected('right')}>⭲</button>
                        <span className="align-axis">↕</span>
                        <button title={t('ชิดบน', 'Align top')} aria-label={t('ชิดบน', 'Align top')} onClick={() => alignSelected('top')}>⭱</button>
                        <button title={t('กึ่งกลางแนวตั้ง', 'Centre vertically')} aria-label={t('กึ่งกลางแนวตั้ง', 'Centre vertically')} onClick={() => alignSelected('vcenter')}>⭥</button>
                        <button title={t('ชิดล่าง', 'Align bottom')} aria-label={t('ชิดล่าง', 'Align bottom')} onClick={() => alignSelected('bottom')}>⭳</button>
                      </div>
                    </div>
                    {selectedIds.length >= 3 && (
                      <div className="art-actions" style={{ marginTop: 8 }}>
                        <button className="tb-ic" title={t('กระจายแนวนอนเท่า ๆ กัน', 'Distribute horizontally')} aria-label={t('กระจายแนวนอน', 'Distribute horizontally')} onClick={() => distributeSelected('h')}>↔</button>
                        <button className="tb-ic" title={t('กระจายแนวตั้งเท่า ๆ กัน', 'Distribute vertically')} aria-label={t('กระจายแนวตั้ง', 'Distribute vertically')} onClick={() => distributeSelected('v')}>↕</button>
                      </div>
                    )}
                    <span className="tb-sep" />
                    <div className="art-actions" style={{ marginTop: 8 }}>
                      <button className="tb-ic" title={t('จัดกลุ่ม (Ctrl+G)', 'Group (Ctrl+G)')} aria-label={t('จัดกลุ่ม', 'Group')} onClick={groupSelected}>⊞</button>
                      <button className="tb-ic" title={t('แยกกลุ่ม', 'Ungroup')} aria-label={t('แยกกลุ่ม', 'Ungroup')} onClick={ungroupSelected}>⊟</button>
                    </div>
                    <span className="tb-sep" />
                    <div className="art-actions">
                      <button className="tb-ic" title={t('ทำสำเนา','Duplicate')} aria-label={t('ทำสำเนา','Duplicate')} onClick={duplicateSelected}>⧉</button>
                      <button className="tb-ic" title={t('ซ่อน/แสดง', 'Hide/show')} aria-label={t('ซ่อน/แสดง', 'Hide/show')} onClick={toggleHiddenSelected}>👁</button>
                      <button className="tb-ic" title={t('ล็อก/ปลดล็อก', 'Lock/unlock')} aria-label={t('ล็อก/ปลดล็อก', 'Lock/unlock')} onClick={toggleLockedSelected}>🔒</button>
                      <button className="tb-ic" title={t('ลบที่เลือก', 'Delete selection')} aria-label={t('ลบที่เลือก', 'Delete selection')} onClick={removeSelected}>🗑</button>
                    </div>
                    <p className="hint">{t('Shift/Ctrl คลิกเพื่อเพิ่ม-ลดชิ้น · ลากชิ้นใดชิ้นหนึ่งเพื่อย้ายทั้งชุด · Ctrl+G จัดกลุ่ม', 'Shift/Ctrl-click to add or remove items · drag any item to move the set · Ctrl+G to group')}</p>
                  </div>
                )}

                {selected && (
                  <div className="deco-edit">
                    {isV2 && (
                      <label className="finish-pick">
                        <span>{t('งานพิมพ์พิเศษ', 'Print finish')}</span>
                        <select value={selected.finish ?? ''} disabled={aiBusy || projectBusy || !!selected.locked}
                          onChange={(event) => {
                            const finish = event.target.value as FinishKind | ''
                            patchSelected((deco) => ({ ...deco, finish: finish || undefined }))
                          }}>
                          <option value="">{t('ไม่มี (พิมพ์สีปกติ)', 'None (regular print)')}</option>
                          {FINISHES.map((finish) => <option key={finish.id} value={finish.id}>{t(finish.nameTh, finish.nameEn)}</option>)}
                        </select>
                      </label>
                    )}
                    {selected.type === 'text' && (
                      <>
                        {/* แก้ข้อความด้วยการคลิกที่ข้อความบน blueprint แล้วพิมพ์ได้เลย (เลิกใช้กล่องในแถบ) */}
                        <div className="align-seg" role="group" aria-label={t('จัดชิดข้อความ', 'Text alignment')}>
                          {(
                            [
                              ['left', t('ชิดซ้าย', 'Align left'), <IconAlignLeft key="l" />],
                              ['center', t('กึ่งกลาง', 'Centre'), <IconAlignCenter key="c" />],
                              ['right', t('ชิดขวา', 'Align right'), <IconAlignRight key="r" />],
                            ] as const
                          ).map(([a, title, icon]) => (
                            <button
                              key={a}
                              aria-pressed={(selected.align ?? 'left') === a}
                              title={title}
                              aria-label={title}
                              disabled={aiBusy}
                              onClick={() =>
                                patchSelected((d) =>
                                  d.type === 'text' ? { ...d, align: a === 'left' ? undefined : a } : d,
                                )
                              }
                            >
                              {icon}
                            </button>
                          ))}
                        </div>
                        <div className="deco-color">
                          <span>{t('สี', 'Colour')}</span>
                          <ColorField
                            value={selected.color}
                            onChange={(hex) => patchSelected((d) => (d.type === 'text' ? { ...d, color: hex } : d))}
                            palette={palette}
                            onSave={saveSwatch}
                            disabled={aiBusy}
                            label={t('สีข้อความ', 'Text colour')}
                          />
                        </div>
                        <div className="font-row">
                          <select
                            value={selected.font ?? 'noto'}
                            disabled={aiBusy}
                            aria-label={t('ฟอนต์', 'Font')}
                            style={{ fontFamily: `${fontCss(selected.font)}, sans-serif` }}
                            onChange={(e) => patchSelected((d) => (d.type === 'text' ? withTextW({ ...d, font: e.target.value }) : d))}
                          >
                            {FONTS.map((f) => (
                              <option key={f.id} value={f.id} style={{ fontFamily: `${f.css}, sans-serif` }}>
                                {f.nameTh}
                              </option>
                            ))}
                          </select>
                          <button
                            className="bold-btn"
                            aria-pressed={selected.weight === 700}
                            title={t('ตัวหนา', 'Bold')}
                            disabled={aiBusy}
                            onClick={() => patchSelected((d) => (d.type === 'text' ? withTextW({ ...d, weight: d.weight === 700 ? 400 : 700 }) : d))}
                          >
                            B
                          </button>
                        </div>
                      </>
                    )}

                    {selected.type === 'shape' && selected.shape === 'line' && (
                      <>
                        <div className="deco-color">
                          <span>{t('สีเส้น', 'Line colour')}</span>
                          <ColorField
                            value={selected.stroke === 'none' ? '#222222' : selected.stroke}
                            onChange={(hex) => patchSelected((d) => (d.type === 'shape' ? { ...d, stroke: hex } : d))}
                            palette={palette}
                            onSave={saveSwatch}
                            disabled={aiBusy}
                            label={t('สีเส้น', 'Line colour')}
                          />
                        </div>
                        <DimField
                          label={t('ความยาว', 'Length')}
                          value={Math.round(selected.w * 10) / 10}
                          min={MIN_ITEM_MM}
                          max={Math.round(dieline.width)}
                          disabled={aiBusy}
                          onChange={(v) => patchSelected((d) => (d.type === 'shape' ? { ...d, w: v } : d))}
                        />
                        <DimField
                          label={t('ความหนา', 'Thickness')}
                          value={selected.strokeW}
                          min={0.5}
                          max={30}
                          disabled={aiBusy}
                          onChange={(v) => patchSelected((d) => (d.type === 'shape' ? { ...d, strokeW: v, h: v } : d))}
                        />
                      </>
                    )}

                    {((selected.type === 'shape' && selected.shape !== 'line') || selected.type === 'path') && (
                      <>
                        {/* สีพื้น/ไล่สี: เฉพาะรูปทรง หรือ path ที่ปิดรูป (เส้นเปิดไม่มีพื้น) */}
                        {(selected.type === 'shape' || (selected.type === 'path' && selected.closed)) && (
                          <>
                        <div className="art-actions">
                          <div className="deco-color" title={t('สีพื้น', 'Fill colour')}>
                            <span className="deco-ic" aria-hidden="true"><IconFill /></span>
                            <ColorField
                              value={selected.fill === 'none' ? '#2f8a99' : selected.fill}
                              onChange={(hex) => patchSelected((d) => (d.type === 'shape' || d.type === 'path' ? { ...d, fill: hex } : d))}
                              palette={palette}
                              onSave={saveSwatch}
                              disabled={aiBusy}
                              label={t('สีพื้น', 'Fill colour')}
                            />
                          </div>
                          <button
                            className="tb-ic"
                            title={t('ไม่มีพื้น (โปร่งใส)', 'No fill (transparent)')}
                            aria-label={t('ไม่มีพื้น', 'No fill')}
                            disabled={aiBusy || selected.fill === 'none'}
                            onClick={() => patchSelected((d) => (d.type === 'shape' || d.type === 'path' ? { ...d, fill: 'none', strokeW: d.strokeW > 0 ? d.strokeW : 2, stroke: d.stroke === 'none' ? '#222222' : d.stroke } : d))}
                          >
                            <IconNoFill />
                          </button>
                        </div>
                        <button
                          className="tb-ic"
                          title={t('ไล่สี (gradient)', 'Gradient')}
                          aria-label={t('ไล่สี (gradient)', 'Gradient')}
                          aria-pressed={!!selected.grad}
                          disabled={aiBusy}
                          onClick={() =>
                            patchSelected((d) =>
                              d.type === 'shape' || d.type === 'path'
                                ? {
                                    ...d,
                                    grad: !d.grad
                                      ? { from: d.fill !== 'none' ? d.fill : '#2f8a99', to: '#ffffff', angle: 90 }
                                      : undefined,
                                  }
                                : d,
                            )
                          }
                        >
                          <IconGradient />
                        </button>
                        {selected.grad && (
                          <>
                            <div className="deco-color" title={t('สีเริ่มไล่', 'Gradient start colour')}>
                              <span className="deco-ic" aria-hidden="true"><IconGradStart /></span>
                              <ColorField
                                value={selected.grad.from}
                                onChange={(hex) => patchSelected((d) => ((d.type === 'shape' || d.type === 'path') && d.grad ? { ...d, grad: { ...d.grad, from: hex } } : d))}
                                palette={palette}
                                onSave={saveSwatch}
                                disabled={aiBusy}
                                label={t('สีเริ่มไล่', 'Gradient start colour')}
                              />
                            </div>
                            <div className="deco-color" title={t('สีปลายไล่', 'Gradient end colour')}>
                              <span className="deco-ic" aria-hidden="true"><IconGradEnd /></span>
                              <ColorField
                                value={selected.grad.to}
                                onChange={(hex) => patchSelected((d) => ((d.type === 'shape' || d.type === 'path') && d.grad ? { ...d, grad: { ...d.grad, to: hex } } : d))}
                                palette={palette}
                                onSave={saveSwatch}
                                disabled={aiBusy}
                                label={t('สีปลายไล่', 'Gradient end colour')}
                              />
                            </div>
                            <button
                              className="tb-ic"
                              title={t('ไล่สีแบบวงกลม (radial)', 'Radial gradient')}
                              aria-label={t('ไล่สีแบบวงกลม (radial)', 'Radial gradient')}
                              aria-pressed={gradKind(selected.grad) === 'radial'}
                              disabled={aiBusy}
                              onClick={() => patchSelected((d) => ((d.type === 'shape' || d.type === 'path') && d.grad ? { ...d, grad: gradWithKind(d.grad, gradKind(d.grad) === 'radial' ? 'linear' : 'radial') } : d))}
                            >
                              <IconRadial />
                            </button>
                            {(gradKind(selected.grad) === 'linear' || gradKind(selected.grad) === 'angular') && (
                              <DimField
                                label={t('มุมไล่สี (องศา)', 'Gradient angle (°)')}
                                icon={<IconAngle />}
                                value={selected.grad.angle}
                                min={0}
                                max={360}
                                disabled={aiBusy}
                                onChange={(v) => patchSelected((d) => ((d.type === 'shape' || d.type === 'path') && d.grad ? { ...d, grad: { ...d.grad, angle: v } } : d))}
                              />
                            )}
                          </>
                        )}
                          </>
                        )}
                        <div className="deco-color" title={t('สีเส้นขอบ', 'Outline colour')}>
                          <span className="deco-ic" aria-hidden="true"><IconStroke /></span>
                          <ColorField
                            value={selected.stroke === 'none' ? '#222222' : selected.stroke}
                            onChange={(hex) => patchSelected((d) => (d.type === 'shape' || d.type === 'path' ? { ...d, stroke: hex, strokeW: d.strokeW > 0 ? d.strokeW : 2 } : d))}
                            palette={palette}
                            onSave={saveSwatch}
                            disabled={aiBusy}
                            label={t('สีเส้นขอบ', 'Outline colour')}
                          />
                        </div>
                        <DimField
                          label={t('เส้นขอบหนา (0=ไม่มี)', 'Outline width (0 = none)')}
                          icon={<IconStroke />}
                          value={selected.strokeW}
                          min={0}
                          max={20}
                          disabled={aiBusy}
                          onChange={(v) => patchSelected((d) => (d.type === 'shape' || d.type === 'path' ? { ...d, strokeW: v, stroke: v > 0 && d.stroke === 'none' ? '#222222' : d.stroke } : d))}
                        />
                        {selected.strokeW > 0 && (
                          <button
                            className="tb-ic"
                            title={t('เส้นขอบประ (dashed)', 'Dashed outline')}
                            aria-label={t('เส้นขอบประ (dashed)', 'Dashed outline')}
                            aria-pressed={!!selected.dash}
                            disabled={aiBusy}
                            onClick={() => patchSelected((d) => (d.type === 'shape' || d.type === 'path' ? { ...d, dash: !d.dash || undefined } : d))}
                          >
                            <IconDash />
                          </button>
                        )}
                        {selected.type === 'shape' && (selected.shape === 'polygon' || selected.shape === 'star') && (
                          <DimField
                            label={selected.shape === 'star' ? t('จำนวนแฉก', 'Points') : t('จำนวนด้าน', 'Sides')}
                            icon={selected.shape === 'star' ? <IconStar /> : <IconPolygon />}
                            value={selected.sides ?? (selected.shape === 'star' ? 5 : 6)}
                            min={3}
                            max={12}
                            disabled={aiBusy}
                            onChange={(v) => patchSelected((d) => (d.type === 'shape' ? { ...d, sides: Math.round(v) } : d))}
                          />
                        )}
                        <DimField
                          label={t('กว้าง', 'Width')}
                          icon={<IconWidth />}
                          value={Math.round(selected.w * 10) / 10}
                          min={MIN_ITEM_MM}
                          max={Math.round(dieline.width)}
                          disabled={aiBusy}
                          onChange={(v) => patchSelected((d) => (d.type === 'shape' || d.type === 'path' ? { ...d, w: v } : d))}
                        />
                        <DimField
                          label={t('สูง', 'Height')}
                          icon={<IconHeight />}
                          value={Math.round(selected.h * 10) / 10}
                          min={MIN_ITEM_MM}
                          max={Math.round(dieline.height)}
                          disabled={aiBusy}
                          onChange={(v) => patchSelected((d) => (d.type === 'shape' || d.type === 'path' ? { ...d, h: v } : d))}
                        />
                      </>
                    )}

                    {selected.type === 'text' && (
                      <>
                        <DimField
                          label={t('ขนาดตัวอักษร', 'Font size')}
                          icon={<IconFontSize />}
                          value={selected.size}
                          min={TEXT_SIZE_RANGE[0]}
                          max={TEXT_SIZE_RANGE[1]}
                          disabled={aiBusy}
                          onChange={(v) => patchSelected((d) => (d.type === 'text' ? withTextW({ ...d, size: v }) : d))}
                        />
                        <ToolPopover icon={<IconEffects />} title={t('เอฟเฟกต์ข้อความ (เงา/เรืองแสง/ไล่สี/ระยะตัวอักษร/เส้นขอบ/โค้ง)', 'Text effects (shadow/glow/gradient/spacing/outline/curve)')}>
                          {/* ในป็อปโอเวอร์มีที่ → ปิดโหมด pop ให้ DimField เป็นสไลเดอร์เต็ม */}
                          <TopBarCtx.Provider value={false}>
                            <div className="pop-title">{t('เอฟเฟกต์', 'Effect')}</div>
                            <TextFxControls
                              el={selected}
                              disabled={aiBusy}
                              palette={palette}
                              onSave={saveSwatch}
                              patch={(fn) => patchSelected((d) => (d.type === 'text' ? fn(d) : d))}
                            />
                            <div className="pop-title">{t('ระยะบรรทัด', 'Line spacing')}</div>
                            <DimField
                              label={t('ระยะบรรทัด', 'Line spacing')}
                              value={Math.round((selected.lh ?? 1.25) * 100) / 100}
                              min={0.8}
                              max={3}
                              step={0.05}
                              unit="×"
                              disabled={aiBusy}
                              onChange={(v) => patchSelected((d) => (d.type === 'text' ? { ...d, lh: v === 1.25 ? undefined : v } : d))}
                            />
                            <DimField
                              label={t('ระยะห่างตัวอักษร', 'Letter spacing')}
                              value={selected.ls ?? 0}
                              min={LETTER_SPACING_RANGE[0]}
                              max={LETTER_SPACING_RANGE[1]}
                              step={1}
                              unit="%"
                              disabled={aiBusy}
                              onChange={(v) => patchSelected((d) => (d.type === 'text' ? withTextW({ ...d, ls: v || undefined }) : d))}
                            />
                            <div className="pop-title">{t('ไล่สีตัวอักษร', 'Gradient fill')}</div>
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={!!selected.grad}
                                disabled={aiBusy}
                                onChange={(e) => {
                                  const on = e.target.checked
                                  patchSelected((d) =>
                                    d.type === 'text'
                                      ? { ...d, grad: on ? { from: d.color, to: lightenHex(d.color, 0.55), angle: 90 } : undefined }
                                      : d,
                                  )
                                }}
                              />
                              {t('ไล่สีในตัวอักษร', 'Fill letters with a gradient')}
                            </label>
                            {selected.grad && (
                              <>
                                <div className="deco-color">
                                  <span>{t('สีเริ่ม', 'From')}</span>
                                  <ColorField
                                    value={selected.grad.from}
                                    onChange={(hex) => patchSelected((d) => (d.type === 'text' && d.grad ? { ...d, grad: { ...d.grad, from: hex } } : d))}
                                    palette={palette}
                                    onSave={saveSwatch}
                                    disabled={aiBusy}
                                    label={t('สีเริ่มไล่', 'Gradient start')}
                                  />
                                </div>
                                <div className="deco-color">
                                  <span>{t('สีปลาย', 'To')}</span>
                                  <ColorField
                                    value={selected.grad.to}
                                    onChange={(hex) => patchSelected((d) => (d.type === 'text' && d.grad ? { ...d, grad: { ...d.grad, to: hex } } : d))}
                                    palette={palette}
                                    onSave={saveSwatch}
                                    disabled={aiBusy}
                                    label={t('สีปลายไล่', 'Gradient end')}
                                  />
                                </div>
                                <label className="check">
                                  <input
                                    type="checkbox"
                                    checked={gradKind(selected.grad) === 'radial'}
                                    disabled={aiBusy}
                                    onChange={(e) => {
                                      const radial = e.target.checked
                                      patchSelected((d) => (d.type === 'text' && d.grad ? { ...d, grad: gradWithKind(d.grad, radial ? 'radial' : 'linear') } : d))
                                    }}
                                  />
                                  {t('แบบวงกลม (จากกลางออก)', 'Radial (from the centre)')}
                                </label>
                                {(gradKind(selected.grad) === 'linear' || gradKind(selected.grad) === 'angular') && (
                                  <DimField
                                    label={t('มุมไล่สี', 'Angle')}
                                    value={selected.grad.angle}
                                    min={0}
                                    max={360}
                                    step={1}
                                    unit="°"
                                    disabled={aiBusy}
                                    onChange={(v) => patchSelected((d) => (d.type === 'text' && d.grad ? { ...d, grad: { ...d.grad, angle: v } } : d))}
                                  />
                                )}
                              </>
                            )}
                            {/* กลวง/ซ้อนเหลื่อม/ขอบสองชั้น กำหนดเส้นขอบเอง → ซ่อนเส้นขอบแยก (ไม่ถูกใช้) */}
                            {!['hollow', 'splice', 'double'].includes(resolveTextFx(selected)?.kind ?? '') && (
                              <>
                              <div className="pop-title">{t('เส้นขอบตัวอักษร', 'Text outline')}</div>
                              <div className="deco-color">
                                <span>{t('สี', 'Colour')}</span>
                                <ColorField
                                  value={selected.strokeColor ?? '#ffffff'}
                                  onChange={(hex) => patchSelected((d) => (d.type === 'text' ? { ...d, strokeColor: hex, strokeW: d.strokeW && d.strokeW > 0 ? d.strokeW : 0.8 } : d))}
                                  palette={palette}
                                  onSave={saveSwatch}
                                  disabled={aiBusy}
                                  label={t('สีเส้นขอบตัวอักษร', 'Text outline colour')}
                                />
                              </div>
                              <DimField
                                label={t('ความหนา (0=ไม่มี)', 'Width (0 = none)')}
                                value={selected.strokeW ?? 0}
                                min={0}
                                max={5}
                                disabled={aiBusy}
                                onChange={(v) => patchSelected((d) => (d.type === 'text' ? { ...d, strokeW: v || undefined, strokeColor: v > 0 ? d.strokeColor ?? '#ffffff' : d.strokeColor } : d))}
                              />
                              </>
                            )}
                            <div className="pop-title">{t('ดัดโค้ง', 'Curve')}</div>
                            <DimField
                              label={t('โค้ง (0=ตรง, +ขึ้น −ลง)', 'Curve (0 = straight, + up, − down)')}
                              value={selected.curve ?? 0}
                              min={-300}
                              max={300}
                              unit="°"
                              disabled={aiBusy}
                              onChange={(v) => patchSelected((d) => (d.type === 'text' ? { ...d, curve: Math.abs(v) >= 1 ? v : undefined } : d))}
                            />
                          </TopBarCtx.Provider>
                        </ToolPopover>
                      </>
                    )}
                    {selected.type === 'nutrition' && (
                      <>
                        <DimField
                          label={t('กว้างตาราง', 'Table width')}
                          value={Math.round(selected.w * 10) / 10}
                          min={30}
                          max={Math.round(dieline.width)}
                          disabled={aiBusy}
                          onChange={(v) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, w: v } : d))}
                        />
                        <DimField
                          label={t('ขนาดตัวอักษร', 'Font size')}
                          icon={<IconFontSize />}
                          value={selected.scale ?? 1}
                          min={0.5}
                          max={2}
                          step={0.05}
                          unit="×"
                          disabled={aiBusy}
                          onChange={(v) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, scale: v !== 1 ? v : undefined } : d))}
                        />
                        <div className="deco-color">
                          <span>{t('สีตัวอักษร', 'Text colour')}</span>
                          <ColorField
                            value={selected.ink ?? '#111111'}
                            onChange={(hex) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, ink: hex } : d))}
                            palette={palette}
                            onSave={saveSwatch}
                            disabled={aiBusy}
                            label={t('สีตัวอักษรตาราง', 'Table text colour')}
                          />
                        </div>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={selected.paper !== false}
                            disabled={aiBusy}
                            onChange={(e) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, paper: e.target.checked ? undefined : false } : d))}
                          />
                          {t('พื้นขาว', 'White background')}
                        </label>
                        {isV2 ? (
                          <NutritionEditor el={selected} disabled={aiBusy}
                            onPatch={(patch) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, ...patch } : d))}
                            onRow={patchNutriRow} onMove={moveNutriRow} onRemove={removeNutriRow} onAdd={addNutriRow} />
                        ) : (<>
                        <label className="fld">
                          <span>{t('หนึ่งหน่วยบริโภค', 'Serving size')}</span>
                          <input
                            className="txt-in"
                            value={selected.serving}
                            disabled={aiBusy}
                            onChange={(e) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, serving: e.target.value } : d))}
                          />
                        </label>
                        <label className="fld">
                          <span>{t('จำนวนหน่วยบริโภคต่อภาชนะ', 'Servings per container')}</span>
                          <input
                            className="txt-in"
                            value={selected.servings}
                            disabled={aiBusy}
                            onChange={(e) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, servings: e.target.value } : d))}
                          />
                        </label>
                        <div className="art-actions">
                          <label className="fld" style={{ flex: 1 }}>
                            <span>{t('พลังงาน (kcal)', 'Energy (kcal)')}</span>
                            <input
                              className="txt-in"
                              value={selected.energy}
                              disabled={aiBusy}
                              onChange={(e) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, energy: e.target.value } : d))}
                            />
                          </label>
                          <label className="fld" style={{ flex: 1 }}>
                            <span>{t('จากไขมัน', 'From fat')}</span>
                            <input
                              className="txt-in"
                              value={selected.energyFat ?? ''}
                              disabled={aiBusy}
                              onChange={(e) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, energyFat: e.target.value || undefined } : d))}
                            />
                          </label>
                        </div>
                        <div className="nutri-head">
                          <span>{t('สารอาหาร', 'Nutrient')}</span>
                          <span className="nutri-cols">{t('ปริมาณ · %', 'Amount · %')}</span>
                        </div>
                        {selected.rows.map((r, i) => (
                          <div className="nrow" key={`r${i}`}>
                            <button
                              className={`nmini${r.indent ? ' on' : ''}`}
                              title={t('ย่อหน้า (สารอาหารย่อย)', 'Indent (sub-nutrient)')}
                              disabled={aiBusy}
                              onClick={() => patchNutriRow('rows', i, { indent: !r.indent || undefined })}
                            >
                              ↳
                            </button>
                            <input
                              className="txt-in lbl"
                              value={r.label}
                              placeholder={t('ชื่อสารอาหาร', 'Nutrient name')}
                              disabled={aiBusy}
                              onChange={(e) => patchNutriRow('rows', i, { label: e.target.value })}
                            />
                            <input
                              className="txt-in val"
                              value={r.value}
                              placeholder={t('3 ก.', '3 g')}
                              disabled={aiBusy}
                              onChange={(e) => patchNutriRow('rows', i, { value: e.target.value })}
                            />
                            <input
                              className="txt-in rdi"
                              value={r.rdi ?? ''}
                              placeholder="%"
                              disabled={aiBusy}
                              onChange={(e) => patchNutriRow('rows', i, { rdi: e.target.value || undefined })}
                            />
                            <button className={`nmini${r.bold ? ' on' : ''}`} title={t('ตัวหนา', 'Bold')} disabled={aiBusy} onClick={() => patchNutriRow('rows', i, { bold: !r.bold || undefined })}>
                              <b>B</b>
                            </button>
                            <button className="nmini" title={t('เลื่อนขึ้น', 'Move up')} disabled={aiBusy || i === 0} onClick={() => moveNutriRow('rows', i, -1)}>
                              ▲
                            </button>
                            <button className="nmini" title={t('เลื่อนลง', 'Move down')} disabled={aiBusy || i === selected.rows.length - 1} onClick={() => moveNutriRow('rows', i, 1)}>
                              ▼
                            </button>
                            <button className="nmini del" title={t('ลบแถว', 'Delete row')} disabled={aiBusy} onClick={() => removeNutriRow('rows', i)}>
                              ✕
                            </button>
                          </div>
                        ))}
                        <button className="add-row" disabled={aiBusy} onClick={() => addNutriRow('rows')}>
                          {t('＋ เพิ่มแถวสารอาหาร', '＋ Add nutrient row')}
                        </button>

                        <div className="nutri-head">
                          <span>{t('วิตามิน / แร่ธาตุ', 'Vitamins / minerals')}</span>
                          <span className="nutri-cols">%</span>
                        </div>
                        {selected.vitamins.map((v, i) => (
                          <div className="nrow" key={`v${i}`}>
                            <input
                              className="txt-in lbl"
                              value={v.label}
                              placeholder={t('ชื่อวิตามิน', 'Vitamin name')}
                              disabled={aiBusy}
                              onChange={(e) => patchNutriRow('vitamins', i, { label: e.target.value })}
                            />
                            <input
                              className="txt-in rdi"
                              value={v.rdi ?? ''}
                              placeholder="%"
                              disabled={aiBusy}
                              onChange={(e) => patchNutriRow('vitamins', i, { rdi: e.target.value || undefined })}
                            />
                            <button className="nmini" title={t('เลื่อนขึ้น', 'Move up')} disabled={aiBusy || i === 0} onClick={() => moveNutriRow('vitamins', i, -1)}>
                              ▲
                            </button>
                            <button className="nmini" title={t('เลื่อนลง', 'Move down')} disabled={aiBusy || i === selected.vitamins.length - 1} onClick={() => moveNutriRow('vitamins', i, 1)}>
                              ▼
                            </button>
                            <button className="nmini del" title={t('ลบแถว', 'Delete row')} disabled={aiBusy} onClick={() => removeNutriRow('vitamins', i)}>
                              ✕
                            </button>
                          </div>
                        ))}
                        <button className="add-row" disabled={aiBusy} onClick={() => addNutriRow('vitamins')}>
                          {t('＋ เพิ่มวิตามิน/แร่ธาตุ', '＋ Add vitamin/mineral')}
                        </button>

                        <label className="fld" style={{ marginTop: 8 }}>
                          <span>{t('หมายเหตุท้ายตาราง', 'Table footnote')}</span>
                          <textarea
                            className="txt-in"
                            rows={2}
                            key={`fn-${selected.id}`}
                            defaultValue={selected.footnote}
                            disabled={aiBusy}
                            onBlur={(e) => patchSelected((d) => (d.type === 'nutrition' ? { ...d, footnote: e.target.value } : d))}
                          />
                        </label>
                        </>)}
                      </>
                    )}
                    {selected.type === 'image' && selected.preset && (
                      <div className="deco-color">
                        <span>{t('สีลาย', 'Graphic colour')}</span>
                        <ColorField
                          value={selected.presetColor ?? '#2f8a99'}
                          onChange={(hex) => void changePresetColor(selected.id, selected.preset!, hex)}
                          palette={palette}
                          onSave={saveSwatch}
                          disabled={aiBusy || (cloud !== undefined && !cloud.online)}
                          label={t('สีลาย', 'Graphic colour')}
                        />
                      </div>
                    )}
                    {selected.type === 'image' && (
                      <>
                        <DimField
                          label={t('กรอบ กว้าง', 'Frame width')}
                          icon={<IconWidth />}
                          value={Math.round(selected.w * 10) / 10}
                          min={MIN_ITEM_MM}
                          max={Math.round(dieline.width)}
                          disabled={aiBusy}
                          onChange={(v) =>
                            patchSelected((d) =>
                              d.type === 'image'
                                ? {
                                    ...d,
                                    w: v,
                                    ...(lockAspect
                                      ? { h: Math.round(clamp(v / d.aspect, 5, dieline.height) * 10) / 10 }
                                      : {}),
                                  }
                                : d,
                            )
                          }
                        />
                        <DimField
                          label={t('กรอบ สูง', 'Frame height')}
                          icon={<IconHeight />}
                          value={Math.round(selected.h * 10) / 10}
                          min={MIN_ITEM_MM}
                          max={Math.round(dieline.height)}
                          disabled={aiBusy}
                          onChange={(v) =>
                            patchSelected((d) =>
                              d.type === 'image'
                                ? {
                                    ...d,
                                    h: v,
                                    ...(lockAspect
                                      ? { w: Math.round(clamp(v * d.aspect, 5, dieline.width) * 10) / 10 }
                                      : {}),
                                  }
                                : d,
                            )
                          }
                        />
                        <button
                          className="tb-ic"
                          aria-pressed={lockAspect}
                          aria-label={t('ล็อกสัดส่วนรูป', 'Lock image proportions')}
                          title={lockAspect ? t('กำลังล็อกสัดส่วน — ปรับกว้าง/สูงพร้อมกัน', 'Proportions locked — width and height change together') : t('ล็อกสัดส่วนรูป', 'Lock image proportions')}
                          disabled={aiBusy}
                          onClick={() => {
                            const next = !lockAspect
                            setLockAspect(next)
                            // เปิดล็อก = ปรับกรอบให้ตรงสัดส่วนรูปทันที (อิงความกว้างปัจจุบัน)
                            if (next)
                              patchSelected((d) =>
                                d.type === 'image'
                                  ? { ...d, h: Math.round(clamp(d.w / d.aspect, 5, dieline.height) * 10) / 10 }
                                  : d,
                              )
                          }}
                        >
                          {lockAspect ? <IconLock /> : <IconUnlock />}
                        </button>
                        <div className="font-row">
                          <select
                            value={selected.fit ?? 'cover'}
                            disabled={aiBusy}
                            aria-label={t('วิธีวางรูปในกรอบ', 'How the image fits the frame')}
                            onChange={(e) => patchSelected((d) => (d.type === 'image' ? { ...d, fit: e.target.value as 'cover' | 'contain' | 'stretch' } : d))}
                          >
                            <option value="cover">{t('เต็มกรอบ (ครอป)', 'Fill frame (crop)')}</option>
                            <option value="contain">{t('พอดีทั้งรูป', 'Fit whole image')}</option>
                            <option value="stretch">{t('ยืดเต็มกรอบ', 'Stretch to fill')}</option>
                          </select>
                          <button
                            className="ratio-btn"
                            title={t('คืนสัดส่วนเดิมของรูป', 'Restore original proportions')}
                            disabled={aiBusy}
                            onClick={() => patchSelected((d) => (d.type === 'image' ? { ...d, h: Math.round((d.w / d.aspect) * 10) / 10 } : d))}
                          >
                            {/* กว้างเท่ากันทั้งสองภาษา: คำของอีกภาษาซ้อนในช่องเดียวกันแบบมองไม่เห็น ปุ่มจึงกว้างเท่าคำที่ยาวกว่าเสมอ (ผู้ใช้ขอ 7 ธ.ค. 2026) */}
                            <span className="same-w">
                              <span>{t('สัดส่วนเดิม', 'Original ratio')}</span>
                              <span className="same-w-ghost" aria-hidden="true">{t('Original ratio', 'สัดส่วนเดิม')}</span>
                            </span>
                          </button>
                          {!isV2 && bgRemovable(selected) && (
                            // ลบพื้นหลังสีเรียบ (ไม้กายสิทธิ์) — V1 เท่านั้น; V2 ใช้คีย์ลัด I (ผู้ใช้ขอ 19 ธ.ค. 2026)
                            <button
                              type="button"
                              className="tb-ic bg-remove-btn"
                              title={t('ลบพื้นหลัง (I) — คลิกที่สีพื้นเพื่อลบสีที่ใกล้เคียง', 'Remove background (I) — click the background colour to remove similar colours')}
                              aria-label={t('ลบพื้นหลัง', 'Remove background')}
                              disabled={aiBusy || projectBusy || !canEditImages}
                              onClick={() => { setPenMode(false); setBgRemoveId(selected.id) }}
                            >
                              <IconBgRemove size={18} />
                            </button>
                          )}
                        </div>
                        {imgDpi.dpiById.has(selected.id) &&
                          (() => {
                            const dpi = imgDpi.dpiById.get(selected.id)!
                            const lvl = dpi < LOW_DPI ? 'low' : dpi < GOOD_DPI ? 'ok' : 'good'
                            return (
                              <div className={`dpi-note ${lvl}`}>
                                {t('ความละเอียดที่ขนาดนี้', 'Resolution at this size')} ≈ {dpi} dpi
                                {lvl === 'good'
                                  ? t(' · คมพอสำหรับพิมพ์', ' · sharp enough to print')
                                  : lvl === 'ok'
                                    ? t(' · พอใช้ (แนะนำ ≥ 300)', ' · acceptable (≥ 300 recommended)')
                                    : t(` · ต่ำ อาจแตกเมื่อพิมพ์ — ใช้รูปกว้าง ≥ ${pixelsNeeded(imageDrawMm(selected).w)} px หรือย่อรูปลง`,
                                      ` · low, may look pixelated — use an image ≥ ${pixelsNeeded(imageDrawMm(selected).w)} px wide or make it smaller`)}
                              </div>
                            )
                          })()}
                        <DimField
                          label={t('มุมโค้ง (มม.)', 'Corner radius (mm)')}
                          icon={<IconCorner />}
                          value={selected.radius ?? 0}
                          min={0}
                          max={Math.round(Math.min(selected.w, selected.h) / 2)}
                          disabled={aiBusy || !!selected.circle || !!selected.maskShape || (!!selected.frame && selected.frame !== 'none')}
                          onChange={(v) => patchSelected((d) => (d.type === 'image' ? { ...d, radius: v || undefined, maskShape: undefined, circle: undefined, frame: undefined } : d))}
                        />
                        <ToolPopover
                          title={t('กรอบรูป (crop)', 'Image frame (crop)')}
                          icon={
                            selected.frame && selected.frame !== 'none' ? (
                              <svg width="18" height="18" viewBox="-1 -1 22 22" aria-hidden="true">
                                <path d={framePath(selected.frame, 20, 20)} fill="currentColor" />
                              </svg>
                            ) : (
                              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2" />
                              </svg>
                            )
                          }
                        >
                          <div className="pop-title">{t('กรอบครอปรูป', 'Crop frame')}</div>
                          <div className="frame-grid">
                            {FRAMES.map((f) => {
                              const active = (selected.frame ?? 'none') === f.id
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  className={`frame-opt${active ? ' active' : ''}`}
                                  aria-label={`${t('กรอบ','Frame')} ${t(f.nameTh, f.nameEn)}`}
                                  aria-pressed={active}
                                  disabled={aiBusy}
                                  onClick={() =>
                                    patchSelected((d) =>
                                      d.type === 'image'
                                        ? {
                                            ...d,
                                            frame: f.id === 'none' ? undefined : f.id,
                                            circle: undefined,
                                            maskShape: undefined,
                                            maskSides: undefined,
                                            radius: undefined,
                                          }
                                        : d,
                                    )
                                  }
                                >
                                  {f.id === 'none' ? (
                                    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                                      <rect x="3" y="3" width="14" height="14" rx="2" strokeDasharray="2.5 2.5" />
                                      <path d="M5 15 15 5" />
                                    </svg>
                                  ) : (
                                    <svg viewBox="-1 -1 22 22" aria-hidden="true">
                                      <path d={framePath(f.id, 20, 20)} fill="currentColor" />
                                    </svg>
                                  )}
                                  <span>{t(f.nameTh, f.nameEn)}</span>
                                </button>
                              )
                            })}
                          </div>
                        </ToolPopover>
                      </>
                    )}
                    <DimField
                      label={t('หมุน (องศา)', 'Rotation (°)')}
                      icon={
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                          <path d="M20 4v5h-5" />
                        </svg>
                      }
                      value={selected.rot}
                      min={-180}
                      max={180}
                      unit="°"
                      disabled={aiBusy}
                      onChange={(deg) => patchSelected((d) => ({ ...d, rot: deg }))}
                    />
                    <div className="xy-row">
                      <label>
                        X
                        <input
                          type="number"
                          step={0.5}
                          value={Math.round(selectedBox.x0 * 10) / 10}
                          disabled={aiBusy}
                          aria-label={t('ตำแหน่ง X (มม.)', 'X position (mm)')}
                          onChange={(e) => patchSelected((d) => ({ ...d, x: d.x + (Number(e.target.value) || 0) - selectedBox.x0 }))}
                        />
                        {t('มม.', 'mm')}
                      </label>
                      <label>
                        Y
                        <input
                          type="number"
                          step={0.5}
                          value={Math.round(selectedBox.y0 * 10) / 10}
                          disabled={aiBusy}
                          aria-label={t('ตำแหน่ง Y (มม.)', 'Y position (mm)')}
                          onChange={(e) => patchSelected((d) => ({ ...d, y: d.y + (Number(e.target.value) || 0) - selectedBox.y0 }))}
                        />
                        {t('มม.', 'mm')}
                      </label>
                    </div>
                    {offSheetSel && <span className="off-sheet" role="alert">
                      {t('อยู่นอกแผ่น', 'Off the sheet')}
                      <button type="button" disabled={aiBusy || !!selected.locked} onClick={() => nudgeSelected(offSheetSel.dx, offSheetSel.dy)}>{t('นำกลับเข้าแผ่น', 'Bring back')}</button>
                    </span>}
                    <span className="tb-sep" />
                    <ToolPopover icon={<IconPosition />} title={t('จัดตำแหน่ง / พลิก', 'Position / flip')}>
                      <div className="pop-title">{t('จัดแนวในด้านที่ชิ้นอยู่', 'Align on this panel')}</div>
                      <div className="align-grid">
                        <span className="align-axis">↔</span>
                        <button title={t('ชิดซ้าย', 'Align left')} aria-label={t('ชิดซ้าย', 'Align left')} onClick={() => alignSelected('left')}>⭰</button>
                        <button title={t('กึ่งกลางแนวนอน', 'Centre horizontally')} aria-label={t('กึ่งกลางแนวนอน', 'Centre horizontally')} onClick={() => alignSelected('hcenter')}>⭤</button>
                        <button title={t('ชิดขวา', 'Align right')} aria-label={t('ชิดขวา', 'Align right')} onClick={() => alignSelected('right')}>⭲</button>
                        <span className="align-axis">↕</span>
                        <button title={t('ชิดบน', 'Align top')} aria-label={t('ชิดบน', 'Align top')} onClick={() => alignSelected('top')}>⭱</button>
                        <button title={t('กึ่งกลางแนวตั้ง', 'Centre vertically')} aria-label={t('กึ่งกลางแนวตั้ง', 'Centre vertically')} onClick={() => alignSelected('vcenter')}>⭥</button>
                        <button title={t('ชิดล่าง', 'Align bottom')} aria-label={t('ชิดล่าง', 'Align bottom')} onClick={() => alignSelected('bottom')}>⭳</button>
                      </div>
                      <div className="pop-title">{t('พลิก / จัดกลาง', 'Flip / centre')}</div>
                      <div className="pop-row">
                        <button
                          className="tb-ic"
                          aria-pressed={!!selected.flipX}
                          title={t('พลิกแนวนอน', 'Flip horizontally')}
                          aria-label={t('พลิกแนวนอน', 'Flip horizontally')}
                          onClick={() => patchSelected((d) => ({ ...d, flipX: !d.flipX }))}
                        >
                          ⇋
                        </button>
                        <button
                          className="tb-ic"
                          aria-pressed={!!selected.flipY}
                          title={t('พลิกแนวตั้ง', 'Flip vertically')}
                          aria-label={t('พลิกแนวตั้ง', 'Flip vertically')}
                          onClick={() => patchSelected((d) => ({ ...d, flipY: !d.flipY }))}
                        >
                          ⥯
                        </button>
                        <button className="tb-ic" title={t('วางกลางด้านที่ชิ้นอยู่', 'Centre on this panel')} aria-label={t('วางกลางด้านที่ชิ้นอยู่', 'Centre on this panel')} onClick={recenterSelected}>
                          ⊕
                        </button>
                      </div>
                    </ToolPopover>
                    <button className="tb-ic" title={t('ลบชิ้นนี้', 'Delete this item')} aria-label={t('ลบชิ้นนี้', 'Delete this item')} onClick={removeSelected}>
                      🗑
                    </button>
                    <p className="hint">{t('ลาก/หมุนบน blueprint ได้ (จุดวงกลม = หมุน) · เลเยอร์สูง = อยู่หน้า', 'Drag/rotate on the blueprint (round handle = rotate) · higher layers sit in front')}</p>
                  </div>
                )}

                {selectedIds.length >= 1 && (
                  <div className="sr-box">
                    <span className="align-title">{t('ทำซ้ำเป็นแพตเทิร์น (step & repeat)', 'Repeat as a pattern (step & repeat)')}</span>
                    <div className="sr-grid">
                      <label>
                        {t('คอลัมน์', 'Columns')}
                        <input type="number" min={1} max={40} value={sr.cols} disabled={aiBusy} aria-label={t('จำนวนคอลัมน์', 'Number of columns')}
                          onChange={(e) => setSr((s) => ({ ...s, cols: clamp(Math.round(Number(e.target.value)) || 1, 1, 40) }))} />
                      </label>
                      <label>
                        {t('แถว', 'Rows')}
                        <input type="number" min={1} max={40} value={sr.rows} disabled={aiBusy} aria-label={t('จำนวนแถว', 'Number of rows')}
                          onChange={(e) => setSr((s) => ({ ...s, rows: clamp(Math.round(Number(e.target.value)) || 1, 1, 40) }))} />
                      </label>
                      <label>
                        {t('ระยะ X', 'Spacing X')}
                        <input type="number" min={0} value={sr.dx} disabled={aiBusy} aria-label={t('ระยะห่าง X (มม.)', 'Spacing X (mm)')}
                          onChange={(e) => setSr((s) => ({ ...s, dx: Number(e.target.value) || 0 }))} />
                      </label>
                      <label>
                        {t('ระยะ Y', 'Spacing Y')}
                        <input type="number" min={0} value={sr.dy} disabled={aiBusy} aria-label={t('ระยะห่าง Y (มม.)', 'Spacing Y (mm)')}
                          onChange={(e) => setSr((s) => ({ ...s, dy: Number(e.target.value) || 0 }))} />
                      </label>
                    </div>
                    <label className="check">
                      <input type="checkbox" checked={sr.brick} disabled={aiBusy}
                        onChange={(e) => setSr((s) => ({ ...s, brick: e.target.checked }))} />
                      {t('สลับฟันปลา (แถวคี่เยื้องครึ่งระยะ)', 'Stagger (odd rows offset by half)')}
                    </label>
                    <button
                      className="primary"
                      disabled={aiBusy || sr.cols * sr.rows <= 1}
                      onClick={applyStepRepeat}
                    >
                      {t(`สร้าง ${(sr.cols * sr.rows - 1) * selectedIds.length} สำเนา`, `Create ${(sr.cols * sr.rows - 1) * selectedIds.length} copies`)}
                    </button>
                  </div>
                )}
                  </div>
                  </TopBarCtx.Provider>,
                  decoBar,
                )}

              {!isV2 && <>
              <p className="hint">
                {t(`ลายจะถูกใส่ลงไฟล์ .svg (vector) และ .pdf (${exportDpiPref} dpi) แล้ว — ไม่ใส่ใน .dxf เพราะเป็นไฟล์มีดตัด`, `Artwork goes into the .svg (vector) and .pdf (${exportDpiPref} dpi) — not the .dxf, which is the cutting-die file`)}
              </p>

              <div className="step-nav">
                <span className="step-saved">{t('✓ บันทึกงานอัตโนมัติ', '✓ Auto-saved')}</span>
                <div className="step-btns">
                  <button className="step-back" onClick={() => goStep('design')}>
                    {t('← ออกแบบ','← Design')}
                  </button>
                  <button className="step-next" onClick={() => goStep('export')}>
                    {t('ไปต่อ: ส่งออก →','Next: Export →')}
                  </button>
                </div>
              </div>
              </>}
          </>
          )}

          {sideTab === 'export' && (
          <>
              <Group title={t('ดาวน์โหลดไฟล์', 'Download files')} open={groups.exp} onToggle={() => toggleGroup('exp')}>
                {isBanner ? (
                  // แบนเนอร์โซเชียลมีเดีย: ภาพตามพิกเซลเท่านั้น (ไม่มีเส้นตัด/เพลต/ใบสเปก)
                  <>
                    {exportOffline && <p className="hint export-offline" role="status">{exportOfflineMessage}</p>}
                    <div className="export-list">
                      <button className="export-item primary" disabled={exportOffline} onClick={() => void gatedDownload(() => downloadBannerImage('png'))}>
                        <span className="export-badge">PNG</span>
                        <span className="export-body">
                          <span className="export-name">{t('ภาพสำหรับโพสต์ · คมชัด', 'Image for posting · sharp')}</span>
                          <span className="export-desc">{t('ไม่บีบอัด ตัวอักษร/กราฟิกคม — เหมาะกับงานที่มีข้อความ', 'Lossless, crisp text and graphics — best for designs with text')}</span>
                        </span>
                        {exportLock}
                      </button>
                      <button className="export-item" disabled={exportOffline} onClick={() => void gatedDownload(() => downloadBannerImage('jpeg'))}>
                        <span className="export-badge">JPG</span>
                        <span className="export-body">
                          <span className="export-name">{t('ภาพขนาดไฟล์เล็ก', 'Smaller image file')}</span>
                          <span className="export-desc">{t('ไฟล์เล็ก อัปโหลดเร็ว — เหมาะกับภาพถ่าย', 'Small file, quick upload — best for photos')}</span>
                        </span>
                        {exportLock}
                      </button>
                    </div>
                    <p className="hint">
                      {t(`ขนาดภาพ ${bannerPx(dieline.width)} × ${bannerPx(dieline.height)} px พอดีกับขนาดแบนเนอร์`, `Image size ${bannerPx(dieline.width)} × ${bannerPx(dieline.height)} px, exactly the banner size`)}
                    </p>
                  </>
                ) : (
                <>
                <div className="export-opts">
                  <span className="grp-sub">{t('ใส่ในแบบ', 'Include in file')}</span>
                  <label className="check">
                    <input type="checkbox" checked={showDims} onChange={(e) => setShowDims(e.target.checked)} />
                    {t('เส้นบอกขนาด (มม.)', 'Dimension lines (mm)')}
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={showGuides} onChange={(e) => setShowGuides(e.target.checked)} />
                    {t('เส้นเผื่อตัด / ปลอดภัย', 'Bleed / safe-area lines')}
                  </label>
                </div>
                {isSticker && <StickerIssues issues={stickerIssues} actions={{ edge: edgeAction }} />}
                {kind === 'pouch' && zipIssues.length > 0 && <StickerIssues issues={zipIssues} />}
                {isSticker && mat.underbase && (
                  <p className="hint">
                    {t(
                      `PDF/SVG มีเลเยอร์ "${WHITE_SPOT}" (หมึกขาวรอง) ให้อัตโนมัติ — ${fillColor || fillImage ? 'เต็มรูปทรงดวง เพราะมีสีพื้น' : 'ตามรูปทรงลาย เว้นรูในตัวอักษรให้ใส'}; PDF ใช้สี spot ชื่อ ${WHITE_SPOT} (แสดงเป็นฟ้าอ่อนบนจอ)`,
                      `PDF/SVG include a "${WHITE_SPOT}" layer (white underbase) automatically — ${fillColor || fillImage ? 'covering the whole sticker because of the background colour' : 'following the artwork, leaving letter counters clear'}; the PDF uses a spot colour named ${WHITE_SPOT} (shown light blue on screen)`,
                    )}
                  </p>
                )}
                {isSticker && mat.clear && !mat.underbase && (
                  <p className="hint">
                    {t(
                      'ฟิล์มใสไม่มีหมึกขาว — ส่วนที่เป็นสีขาวในงานจะใส และสีอ่อนจะจาง (ดูตัวอย่างได้ในมุมมอง 3D)',
                      'Clear film without white ink — white areas print transparent and light colours fade (see the 3D view)',
                    )}
                  </p>
                )}
                {sheetOut && (
                  <p className="hint">
                    {t(
                      `ไฟล์ที่ดาวน์โหลดเป็นแผ่น ${sheetOut.layout.sheet.nameTh} (${sheetOut.layout.sheet.w}×${sheetOut.layout.sheet.h} มม.) เรียง ${sheetOut.layout.count} ดวง`,
                      `Downloads contain the whole ${sheetOut.layout.sheet.nameTh} sheet (${sheetOut.layout.sheet.w}×${sheetOut.layout.sheet.h} mm) with ${sheetOut.layout.count} stickers`,
                    )}
                  </p>
                )}
                {finishGroups(decos).length > 0 && (
                  <div className="finish-summary">
                    <b>{t('งานพิมพ์พิเศษในไฟล์ PDF / AI / SVG', 'Print finishes in the PDF / AI / SVG files')}</b>
                    <ul>
                      {finishGroups(decos).map((g) => (
                        <li key={g.def.id}>
                          <span className="finish-swatch" style={{ background: g.def.display }} aria-hidden="true" />
                          {t(g.def.nameTh, g.def.nameEn)} · {g.items.length} {t('ชิ้น', 'item(s)')} →{' '}
                          {t('เลเยอร์/สี spot', 'layer/spot')} <code>{g.def.spot}</code>
                        </li>
                      ))}
                    </ul>
                    <span className="hint">
                      {t(
                        'เพลตทึบ 100% ตั้ง overprint · ฟอยล์ไม่อยู่ในภาพลาย CMYK · DXF มีแต่เส้นตัด/พับ',
                        'Plates are 100% solid, set to overprint · foil is left out of the CMYK artwork · DXF has cut/crease only',
                      )}
                    </span>
                    {finishSmallText(decos).length > 0 && (
                      <span className="finish-small">
                        {t(
                          `⚠ ข้อความเล็กเกินสำหรับงานพิเศษ ${finishSmallText(decos).length} ชิ้น: `,
                          `⚠ ${finishSmallText(decos).length} text item(s) too small for their finish: `,
                        )}
                        {finishSmallText(decos)
                          .map((d) => `${decoLabel(d, lang)} (${Math.round((d as TextEl).size * 10) / 10} / ≥${FINISH_MIN_TEXT_MM[d.finish as FinishKind]} ${t('มม.', 'mm')})`)
                          .join(', ')}
                      </span>
                    )}
                  </div>
                )}
                {imgDpi.low.length > 0 && (
                  <div className="lowres-warn" role="alert">
                    <b>{t(`⚠ รูปความละเอียดต่ำ ${imgDpi.low.length} ชิ้น`, `⚠ ${imgDpi.low.length} low-resolution image(s)`)}</b> {t(`— พิมพ์ออกมาอาจแตก/เบลอ (แนะนำ ≥ ${GOOD_DPI} dpi)`, `— may print pixelated/blurry (≥ ${GOOD_DPI} dpi recommended)`)}
                    <ul>
                      {imgDpi.low.map((l) => (
                        <li key={l.id}>
                          {l.label}: {l.dpi} dpi → {t(`ใช้รูปกว้าง ≥ ${l.wantPx} px หรือย่อรูปลง`, `use an image ≥ ${l.wantPx} px wide or make it smaller`)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {exportOffline && (
                  <p className="hint export-offline" role="status">{exportOfflineMessage}</p>
                )}
                {(() => {
                  // ความละเอียดลายใน PDF/AI (ผู้ใช้ขอ 9 ธ.ค. 2026) — SVG/DXF/ใบสเปกไม่ใช้ค่านี้
                  const mm = exportSheetMm()
                  const dpi = exportArtDpi()
                  const px = mm ? exportPixels(dpi, mm.w, mm.h) : null
                  return <div className="export-dpi">
                    <label className="export-dpi-head">
                      <span>{t('ความละเอียด', 'Resolution')}</span>
                      <span className="export-dpi-field">
                        <DpiInput value={exportDpiPref} onCommit={chooseExportDpi} label={t('ความละเอียดลายใน PDF / AI (dpi)', 'Artwork resolution in PDF / AI (dpi)')} />
                        <span className="export-dpi-unit">DPI</span>
                      </span>
                    </label>
                    {px && <p className="hint">
                      {t(`ลายใน PDF / AI ≈ ${px.w.toLocaleString()} × ${px.h.toLocaleString()} px`, `PDF / AI artwork ≈ ${px.w.toLocaleString()} × ${px.h.toLocaleString()} px`)}
                      {dpi < exportDpiPref && <> · <b>{t(`แผ่นนี้ส่งออกได้สูงสุด ${dpi} dpi`, `This sheet exports at most ${dpi} dpi`)}</b></>}
                      {dpi < 150 && <> · {t('ต่ำกว่า 150 dpi งานพิมพ์อาจไม่คม (แนะนำ 300)', 'Below 150 dpi print may look soft (300 recommended)')}</>}
                      {dpi > 300 && <> · {t('ไฟล์ใหญ่และสร้างช้ากว่า 300 dpi', 'Larger file, slower to build than 300 dpi')}</>}
                    </p>}
                  </div>
                })()}
                <div className="export-list">
                  {/* ไฟล์ผลิตทั้งหมดผ่าน gatedDownload (cloud: server ตัดสินสิทธิ์ก่อนสร้างไฟล์) — ป้ายราคาเมื่อยังไม่มีสิทธิ์;
                      ออฟไลน์ขอสิทธิ์ไม่ได้จึงกดไม่ได้ (.genpkg.json สำรองงานยังส่งออกได้) */}
                  <button className="export-item primary" disabled={exportOffline} onClick={() => void gatedDownload(downloadSpecSheet)}>
                    <span className="export-badge">PDF</span>
                    <span className="export-body">
                      <span className="export-name">{t('ใบสเปกขอราคา', 'Quote spec sheet')}</span>
                      <span className="export-desc">{t('สรุปขนาด/วัสดุ/จำนวน/ข้อสันนิษฐาน + แบบย่อ — ส่งโรงงานขอราคาได้เลย', 'Summary of size/material/quantity/assumptions + thumbnail — ready to send for a quote')}</span>
                    </span>
                    {exportLock}
                  </button>
                  <button className="export-item" disabled={exportOffline} onClick={() => void gatedDownload(downloadDXF)}>
                    <span className="export-badge">DXF</span>
                    <span className="export-body">
                      <span className="export-name">{t('ไฟล์ผลิต · ส่งโรงไดคัท', 'Production file · for the die-cutter')}</span>
                      <span className="export-desc">{t('เลเยอร์ CUT/CREASE แยก · หน่วย มม. · ไม่มีเส้นบอกขนาด', 'Separate CUT/CREASE layers · mm units · no dimension lines')}</span>
                    </span>
                    {exportLock}
                  </button>
                  <button className="export-item" disabled={exportOffline} onClick={() => void gatedDownload(downloadPDF)}>
                    <span className="export-badge">PDF</span>
                    <span className="export-body">
                      <span className="export-name">{t('แบบพิมพ์ 1:1', 'Print-ready 1:1')}</span>
                      <span className="export-desc">{t(`ลายพิมพ์ฝัง ${exportArtDpi()} dpi · เลเยอร์ artwork/cut/crease/dims ปิด-เปิดได้ใน Acrobat`, `Artwork embedded at ${exportArtDpi()} dpi · artwork/cut/crease/dims layers toggle in Acrobat`)}</span>
                    </span>
                    {exportLock}
                  </button>
                  {/* ไฟล์เวกเตอร์แก้ต่อได้ (SVG/AI) เฉพาะ Pro — server ตอบ PRO_REQUIRED ถ้าไม่ใช่ Pro แม้ซื้อรายแบบแล้ว */}
                  <button className="export-item" disabled={exportOffline} onClick={() => void gatedDownload(downloadSVG, 'svg')}>
                    <span className="export-badge">SVG</span>
                    <span className="export-body">
                      <span className="export-name">{t('dieline เวกเตอร์', 'Vector dieline')}</span>
                      <span className="export-desc">{t('เปิด/แก้ต่อใน Illustrator, CorelDRAW, Inkscape', 'Open/edit in Illustrator, CorelDRAW, Inkscape')}</span>
                    </span>
                    {proLock}
                  </button>
                  <button className="export-item" disabled={exportOffline} onClick={() => void gatedDownload(downloadAI, 'ai')}>
                    <span className="export-badge">AI</span>
                    <span className="export-body">
                      <span className="export-name">{t('ไฟล์ Adobe Illustrator', 'Adobe Illustrator file')}</span>
                      <span className="export-desc">{t('เปิดใน Illustrator ได้ทันที · เลเยอร์ artwork/cut/crease แยก · สเกล 1:1', 'Opens directly in Illustrator · separate artwork/cut/crease layers · 1:1 scale')}</span>
                    </span>
                    {proLock}
                  </button>
                </div>
                <p className="hint">
                  {t(
                    `ขนาดแผ่น ${Math.ceil(dieline.width)} × ${Math.ceil(dieline.height)} มม. · สเกลจริง 1:1 · ตัวเลขบนแบบรวมเผื่อความหนา ${mat.thickness} มม.แล้ว จึงใหญ่กว่าขนาดด้านในเล็กน้อย`,
                    `Sheet ${Math.ceil(dieline.width)} × ${Math.ceil(dieline.height)} mm · true 1:1 scale · numbers on the drawing include the ${mat.thickness} mm material allowance, so they are slightly larger than the inside size`,
                  )}
                </p>
                </>
                )}
              </Group>

              {!readOnly && !isBanner && <Group title={t('จำนวน & จำนวนต่อแผ่น', 'Quantity & yield')} open={groups.qty} onToggle={() => toggleGroup('qty')}>
                <div className="field">
                  <span className="field-head">
                    {t('จำนวนที่จะสั่ง', 'Order quantity')}
                    <span className="field-num">
                      <QtyField value={qty} disabled={aiBusy} onChange={setQty} />
                      {t('ใบ', 'pcs')}
                    </span>
                  </span>
                </div>
                <p className="hint">{t('ใช้ตอนขอราคาจากโรงงาน — ไม่มีผลกับรูปกล่องหรือไฟล์ไดคัท', 'Used for factory quotes — does not affect the box or the die-cut file')}</p>
                <div className="grp-sub">{t('จำนวนต่อแผ่น (imposition)', 'Pieces per sheet (imposition)')}</div>
                {stickerSheet && sheetLayout ? (
                  // แผ่นสติกเกอร์: จำนวนตามแผ่นที่ตั้งไว้ในหน้าออกแบบ — ไม่ใช่แผ่นพิมพ์ใหญ่ (T9)
                  sheetLayout.count > 0 ? (
                    <>
                      <StickerSheetPreview layout={sheetLayout} sheetDieline={exportDieline} piece={dieline} thumb={stickerThumb} fillColor={fillImage ? null : fillColor} watermark={watermark} />
                      <div className="imp-result">
                        <div>
                          <b>{sheetLayout.count}</b> {t('ดวง/แผ่น', 'per sheet')} · {stickerSheet.id === 'custom' ? t('แผ่นกำหนดเอง', 'Custom sheet') : stickerSheet.nameTh} ({stickerSheet.w}×{stickerSheet.h} {t('มม.', 'mm')})
                        </div>
                        <div className="imp-need">
                          {t(`ผลิต ${qty.toLocaleString('th-TH')} ดวง → ใช้`, `${qty.toLocaleString('en-US')} pcs →`)}{' '}
                          <b>{sheetsNeeded(qty, sheetLayout.count).toLocaleString(t('th-TH', 'en-US'))}</b> {t('แผ่น', 'sheets')}
                        </div>
                      </div>
                    </>
                  ) : <p className="hint warn">{t('ดวงใหญ่กว่าแผ่นนี้ — เลือกแผ่นใหญ่ขึ้นหรือลดขนาดดวง', 'The sticker is bigger than this sheet — try a larger sheet or a smaller sticker')}</p>
                ) : <>
                <select
                  value={sheetId}
                  disabled={aiBusy}
                  aria-label={t('ขนาดแผ่นใหญ่', 'Press sheet size')}
                  onChange={(e) => setSheetId(e.target.value)}
                >
                  {SHEET_PRESETS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t(s.nameTh, s.nameEn)}
                    </option>
                  ))}
                  <option value="custom">{t('กำหนดขนาดเอง…', 'Custom size…')}</option>
                </select>

                {sheetId === 'custom' && (
                  <div className="imp-custom">
                    <label>
                      {t('กว้าง', 'Width')}
                      <input
                        type="number"
                        min={50}
                        max={2000}
                        value={customSheet.w}
                        aria-label={t('ความกว้างแผ่น (มม.)', 'Sheet width (mm)')}
                        onChange={(e) =>
                          setCustomSheet((s) => ({ ...s, w: clamp(Number(e.target.value) || 0, 50, 2000) }))
                        }
                      />
                      {t('มม.', 'mm')}
                    </label>
                    <label>
                      {t('ยาว', 'Length')}
                      <input
                        type="number"
                        min={50}
                        max={2000}
                        value={customSheet.h}
                        aria-label={t('ความยาวแผ่น (มม.)', 'Sheet length (mm)')}
                        onChange={(e) =>
                          setCustomSheet((s) => ({ ...s, h: clamp(Number(e.target.value) || 0, 50, 2000) }))
                        }
                      />
                      {t('มม.', 'mm')}
                    </label>
                  </div>
                )}

                <div className="field">
                  <span className="field-head">
                    {t('ร่องระหว่างชิ้น', 'Gap between pieces')}
                    <span className="field-num">
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step={0.5}
                        value={gutter}
                        disabled={aiBusy}
                        aria-label={t('ร่องระหว่างชิ้น (มม.)', 'Gap between pieces (mm)')}
                        onChange={(e) => setGutter(clamp(Number(e.target.value) || 0, 0, 30))}
                      />
                      {t('มม.', 'mm')}
                    </span>
                  </span>
                </div>

                {imposition &&
                  (imposition.count > 0 ? (
                    <>
                      <ImpositionDiagram
                        sheet={sheet}
                        dieline={dieline}
                        layout={imposition}
                        margin={DEFAULT_OPT.margin}
                        gutter={gutter}
                      />
                      <div className="imp-result">
                        <div>
                          <b>{imposition.count}</b> {t('ชิ้น/แผ่น', 'per sheet')} ({imposition.cols}×{imposition.rows}
                          {imposition.rotated ? t(' · หมุน 90°', ' · rotated 90°') : ''})
                        </div>
                        <div>
                          {t(`ใช้พื้นที่ ${Math.round(imposition.usedFrac * 100)}% · เศษเหลือ ${Math.round((1 - imposition.usedFrac) * 100)}%`,
                            `${Math.round(imposition.usedFrac * 100)}% used · ${Math.round((1 - imposition.usedFrac) * 100)}% waste`)}
                        </div>
                        <div className="imp-need">
                          {t(`ผลิต ${qty.toLocaleString('th-TH')} ใบ → ใช้ประมาณ`, `${qty.toLocaleString('en-US')} pcs → about`)}{' '}
                          <b>{sheetsNeeded(qty, imposition.count).toLocaleString(t('th-TH', 'en-US'))}</b> {t('แผ่น', 'sheets')}
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="hint warn">
                      {t(
                        `กล่องแผ่นคลี่ (${Math.ceil(dieline.width)}×${Math.ceil(dieline.height)} มม.) ใหญ่กว่าพื้นที่วางบนแผ่นนี้ — ลองแผ่นใหญ่ขึ้น ลดร่อง หรือลดขนาดกล่อง`,
                        `The flat dieline (${Math.ceil(dieline.width)}×${Math.ceil(dieline.height)} mm) is bigger than the usable area of this sheet — try a larger sheet, a smaller gap or a smaller box`,
                      )}
                    </p>
                  ))}
                <p className="hint">
                  {t(
                    `ขอบแผ่น ${DEFAULT_OPT.margin} มม.รอบด้าน · เทียบวางตั้ง/หมุน 90° เลือกที่ได้มากสุด — ประมาณการเบื้องต้น ยังไม่รวมการวางสลับทิศในแผ่นเดียว`,
                    `${DEFAULT_OPT.margin} mm sheet margin all round · compares upright vs 90° and keeps the higher count — a rough estimate that doesn’t mix orientations on one sheet`,
                  )}
                </p>
                </>}
              </Group>}

              <Group title={t('สำรอง / ย้ายงาน', 'Backup / transfer')} open={groups.backup} onToggle={() => toggleGroup('backup')}>
                <div className="art-actions">
                  <button disabled={aiBusy} onClick={exportProject}>
                    {t('⬇ ส่งออกงานนี้', '⬇ Export this project')}
                  </button>
                  {!readOnly && <label className="file-pick inline">
                    <input
                      type="file"
                      accept=".json,application/json"
                      disabled={aiBusy || projectBusy || (cloud !== undefined && !cloud.online)}
                      onChange={(e) => {
                        void importProject(e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                    <span>{t('⬆ นำเข้างาน', '⬆ Import project')}</span>
                  </label>}
                </div>
                {!readOnly && <p className="hint">
                  {t(
                    'เก็บทั้งงาน (รูปแบบ/วัสดุ/ขนาด/สี/โลโก้-ข้อความ/ประวัติเวอร์ชัน) เป็นไฟล์เดียว — สำรองไว้ ย้ายไปเครื่องอื่น หรือส่งให้ลูกค้า/โรงงานเปิดต่อได้ นำเข้าแล้วเพิ่มเป็นงานใหม่ ไม่ทับงานเดิม',
                    'Saves the whole project (style/material/size/colour/logo & text/version history) as one file — keep a backup, move it to another computer or send it to a client/factory. Importing adds it as a new project without overwriting anything.',
                  )}
                </p>}
              </Group>

              {!readOnly && <div className="step-nav">
                <span className="step-saved">{t('✓ บันทึกงานอัตโนมัติ', '✓ Auto-saved')} · {t('ครบทุกขั้นตอนแล้ว', 'all steps done')}</span>
                <div className="step-btns">
                  <button className="step-back" onClick={() => goStep('artwork')}>
                    {t('← ตกแต่ง','← Decorate')}
                  </button>
                </div>
              </div>}
            </>
          )}
        </aside>

        <main>
          {!readOnly && !isV2 && history.length > 0 && (
            <div className="versions card" aria-label={t('ประวัติเวอร์ชัน', 'Version history')}>
              <button
                className="ver-nav"
                aria-label={t('ย้อนเวอร์ชัน', 'Previous version')}
                aria-disabled={histIdx <= 0 || aiBusy}
                onClick={() => restoreVersion(histIdx - 1)}
              >
                {t('↶ ย้อน', '↶ Back')}
              </button>
              <button
                className="ver-nav"
                aria-label={t('ไปเวอร์ชันถัดไป', 'Next version')}
                aria-disabled={histIdx >= history.length - 1 || aiBusy}
                onClick={() => restoreVersion(histIdx + 1)}
              >
                {t('ไปหน้า ↷', 'Forward ↷')}
              </button>
              <div className="ver-list">
                {history.map((v, i) => (
                  <button
                    key={i}
                    className={`ver-chip${i === histIdx ? ' active' : ''}`}
                    aria-disabled={aiBusy}
                    aria-current={i === histIdx ? 'true' : undefined}
                    title={v.label}
                    onClick={() => restoreVersion(i)}
                  >
                    v{i + 1} · {v.label}
                  </button>
                ))}
              </div>
              <span className="ver-saved hint">{t('บันทึกอัตโนมัติ', 'Auto-saved')}</span>
              <button className="ver-nav" aria-disabled={aiBusy} onClick={clearHistory}>
                {t('ล้างประวัติ', 'Clear history')}
              </button>
            </div>
          )}
          {!isV2 && currentAi && (
            <div className="assume card" aria-label={t('สิ่งที่ AI สันนิษฐาน', 'AI assumptions')}>
              <span className="hint">{t('สิ่งที่ AI สันนิษฐานในเวอร์ชันนี้ (ตรวจ/แก้ก่อนส่งโรงงาน):', 'What the AI assumed in this version (check/fix before sending to the factory):')}</span>
              <ul>
                {currentAi.assumptions.map((a, i) => (
                  <li
                    key={i}
                    className={
                      a.startsWith('ข้อจำกัด') ? 'limit' : a.startsWith('จากรูป') ? 'fromimg' : undefined
                    }
                  >
                    {a}
                  </li>
                ))}
                {currentAi.layoutNote && currentAi.layoutNote !== '-' && (
                  <li className="layout">{t('การจัดวาง', 'Layout')}: {currentAi.layoutNote}</li>
                )}
              </ul>
              {currentAi.reasoning && <p className="assume-reason">{currentAi.reasoning}</p>}
            </div>
          )}
          <div className={`panels${design3D ? ' show3d' : ''}`}>
            <FileDropZone disabled={readOnly || !dieline || aiBusy || projectBusy || dropBusy || showingLegacyArtworkPreview} busy={dropBusy}
              onFiles={(files, at) => void dropImages(files, at)} />
            {design3D ? (
              /* แท็บออกแบบ: จอหลักเป็น 3D ของแพ็กเกจที่เลือก (พร้อมแถบพับ) + โมดูลขนาดลอยขวา */
              <>
                <div className="viewer-main card">
                  {foldBar}
                  <div className="viewer-3d">{viewer3D}</div>
                </div>
                {!readOnly && !isV2 && <FloatModule kind="size" hostRef={setSizeFloatEl} />}
              </>
            ) : (
            <>
            {/* host แถบเครื่องมือ (Canva) — ลอยทับบน dieline (portal มาลงที่นี่เมื่อเลือกชิ้น) */}
            {!readOnly && isV2 && sideTab === 'artwork' && <EditorToolbar selection={decos.filter((d) => selectedIds.includes(d.id))} backgroundColor={fillColor} backgroundGrad={fillGrad} onColor={openV2Color} selected={selected ?? undefined} count={selectedIds.length} disabled={aiBusy || projectBusy} advanced={v2Advanced} onAdvanced={() => { setV2Advanced(v => !v); if (!selectedIds.length) chooseV2Tool('layers') }}
              onStyle={() => { setV2Advanced(false); setV2StyleTab(selected?.type === 'text' || (selectedIds.length > 0 && decos.every((d) => !selectedIds.includes(d.id) || d.type === 'shape' || d.type === 'path' || d.type === 'image')) ? 'style' : 'print'); chooseV2Tool('style') }} onFont={changeFont} onPatch={patchSelected} onDuplicate={duplicateSelected} onLock={toggleLockedSelected} onDelete={removeSelected} onLayers={() => chooseV2Tool('layers')} multiMode={multiMode} onMultiMode={() => setMultiMode('pick')} onMultiConfirm={confirmMultiMode} onMultiDone={finishMultiMode} onAlign={alignSelected} grouped={isWholeGroup(decos, selectedIds)} onGroup={groupSelected} onUngroup={ungroupSelected} />}
            {isV2 && sideTab === 'artwork' && softProof && <span className="v2-print-mode" role="status">{/* ป้ายเดียวกันทั้งสองภาษา (ผู้ใช้เลือก 9 ธ.ค. 2026) */}Print Mode · CMYK</span>}
            <div className="deco-topbar-host" ref={setDecoBar} />
            <div className="blueprint card">
              <DielineSVG
                studio={isV2}
                guideKey={activeId}
                sheetViewRef={sheetViewRef}
                darkMarks={isV2 && dark}
                dieline={shownDieline}
                showDims={showDims}
                decos={proofed.decos}
                guides={guides}
                fillColor={proofed.fillColor}
                fillGrad={proofed.fillGrad}
                fillImage={proofed.fillImage}
                previewControls={readOnly}
                {...(!readOnly && {
                  selectedIds,
                  onSelect: selectDeco,
                  onSelectOnly: (id: string) => selectOnly(id),
                  onSelectMany: (ids: string[], additive: boolean) => { leaveBackgroundPanel(ids, additive); selectMany(ids, additive) },
                  onPress: (id: string, additive: boolean) => leaveBackgroundPanel([id], additive),
                  onGroupTransform: transformGroupSel,
                  multiSelect: multiMode === 'pick',
                  multiSelectOn: !!multiMode,
                  onMultiSelectToggle: () => setMultiMode((v) => (v ? false : 'pick')),
                  onMove: moveDeco,
                  onRotate: rotateDeco,
                  onLineEnds: lineEndsDeco,
                  cutouts: cutoutStatus,
                  onResize: resizeDeco,
                  resizeAspect,
                  penMode,
                  onAddPath: addPath,
                  onExtendPath: extendPath,
                  onPenExit: () => setPenMode(false),
                  onEditPath: editPath,
                  onCrop: cropDeco,
                  onRemove: removeDeco,
                  onText: (id: string, text: string) =>
                    setDecos((ds) => {
                      const cellOf = ds.find((d) => d.id === id && d.cell && d.groupId)
                      // ข้อความในช่องตาราง: ตัดบรรทัดในช่อง + กึ่งกลาง + แถวสูงขึ้นเองถ้าล้น (tableOps)
                      if (cellOf) return refitTable(ds.map((d) => (d.id === id && d.type === 'text' ? { ...d, text } : d)), cellOf.groupId!)
                      return ds.map((d) => {
                        if (d.id !== id || d.type !== 'text') return d
                        // พิมพ์แก้แล้วความกว้างเปลี่ยน: จัดกลาง = คงกึ่งกลาง, ชิดขวา = คงขอบขวา (ช่องตารางไม่เลื่อนหลุดกลาง)
                        return reflowText(d.id === freshText.current ? dieline : null, d, withTextW({ ...d, text }))
                      })
                    }),
                  onUndo: undo,
                  onRedo: redo,
                  canUndo: !aiBusy && undoStack.length > 0,
                  canRedo: !aiBusy && redoStack.length > 0,
                })}
                lengthUnit={unit}
                toolsExtra={isV2 ? <button type="button" className="v2-proof" title={t('ดูสีแบบพิมพ์ CMYK', 'Print color preview')} aria-label={t('ดูสีแบบพิมพ์ CMYK', 'Print color preview')} aria-pressed={softProof} onClick={() => setSoftProof(v => !v)}><img src={softProof ? studioAssets.imgProof1Active : dark ? studioAssets.imgProofDark : studioAssets.imgProperty1Default} alt="" /></button> : proofToggle}
                lowResDpi={lowResMap}
                fillLowDpi={fillLowDpi}
                clearFilm={isSticker && !!mat.clear}
                stock={stockShown ? stockLook : undefined}
                watermark={watermark}
              />
              <span className="bp-legend">
                <i className="sw-cut" /> {t('เส้นตัด', 'Cut line')}
                <i className="sw-crease" />{' '}
                {kind === 'box' ? t('เส้นพับ', 'Fold line') : kind === 'pouch' ? t('รอยพับ/ซีล', 'Fold/seal') : isTube ? t('เขตห้ามพิมพ์/สันพับ', 'No-print zone/fold') : t('แนวทับกาว', 'Glue overlap')}
                {/* ตัวเลขบนแบบ = ระยะเส้นพับจริง (ด้านใน + เผื่อความหนา) จึงมากกว่าขนาดที่ตั้ง/ที่ 3D แสดงเล็กน้อย */}
                {kind === 'box' && showDims && (
                  <span className="bp-legend-note">
                    {t('· ตัวเลข = ระยะเส้นพับ (ด้านใน + ความหนา)', '· numbers = fold-line distances (inside + thickness)')}
                  </span>
                )}
              </span>
            </div>
            {expand3d && <div className="viewer-backdrop" onClick={() => setExpand3d(false)} />}
            {/* ย่อเหลือปุ่มกลม — กดเพื่อโชว์จอเล็กกลับมา */}
            {pip3dMin && !expand3d && (
              <button className="pip-restore card" title={t('แสดงมุมมอง 3D', 'Show 3D view')} aria-label={t('แสดงมุมมอง 3D', 'Show 3D view')} onClick={() => setPip3dMin(false)}>
                3D
              </button>
            )}
            {/* มุมมอง 3D = จอเล็กซ้อนมุม blueprint (PiP) จางไว้ ชี้เมาส์ค่อยชัด กดขยายเป็น popup ใหญ่ */}
            {!(pip3dMin && !expand3d) && (
            <div className={`viewer-pip card${expand3d ? ' expanded' : ''}`}>
              <div className="pip-bar">
                <span className="pip-title">{isV2 ? t('มุมมอง 3 มิติ', '3D preview') : t('มุมมอง 3D', '3D view')}</span>
                <span className="pip-actions">
                  {!expand3d && (
                    <button className="pip-expand" title={t('ซ่อนมุมมอง', 'Hide view')} aria-label={t('ซ่อนมุมมอง 3D', 'Hide 3D view')} onClick={() => setPip3dMin(true)}>
                      {isV2 ? <img src={studioAssets.imgIconButton19} alt="" /> : '–'}
                    </button>
                  )}
                  <button
                    className="pip-expand"
                    title={expand3d ? t('ย่อมุมมอง', 'Shrink view') : t('ขยายมุมมอง', 'Expand view')}
                    aria-label={expand3d ? t('ย่อมุมมอง 3D', 'Shrink 3D view') : t('ขยายมุมมอง 3D', 'Expand 3D view')}
                    onClick={() => setExpand3d((v) => !v)}
                  >
                    {expand3d ? '✕' : isV2 ? <img src={studioAssets.imgIconButton20} alt="" /> : '⤢'}
                  </button>
                </span>
              </div>
              {expand3d && foldBar}
              <div className="viewer-3d">{viewer3D}</div>
            </div>
            )}
            {/* โมดูลพื้นหลังแพ็กเกจ ลอยขวา (เฉพาะแท็บตกแต่ง) */}
            {!readOnly && sideTab === 'artwork' && !isV2 && <FloatModule kind="bg" hostRef={setBgFloatEl} />}
            </>
            )}
          </div>
        </main>
        {/* V1: Copilot เป็นแผงด้านขวา; V2 อยู่ในแผงซ้าย (ดู aside) */}
        {copilotOpen && !isV2 && renderCopilot('drawer')}
        {bgRemoveId && (() => {
          const target = decos.find((d) => d.id === bgRemoveId)
          if (!target || target.type !== 'image') return null
          return (
            <BgRemoveModal
              key={bgRemoveId}
              src={target.src}
              onClose={() => setBgRemoveId(null)}
              onApply={(src) => {
                // แทนรูปในชิ้นเดิมก้าวเดียว (undo กลับรูปเดิมได้) — ขนาด/ครอป/มาสก์คงเดิม
                editDecos((ds) => ds.map((d) => (d.id === bgRemoveId && d.type === 'image' ? { ...d, src } : d)))
                setBgRemoveId(null)
              }}
            />
          )
        })()}
        {switchGuard && (
          <SwitchGuardModal variant={isV2 ? 'v2-switch' : 'v1'}
            onConfirm={() => startNewWork(switchGuard)}
            onReplace={isV2 ? () => replaceModel(switchGuard) : undefined}
            onCancel={() => setSwitchGuard(null)} />
        )}
        {countAsk && (
          <StickerResizeModal isV2={isV2} count={countAsk.n} before={sizeText(W, H)} after={sizeText(countAsk.w, countAsk.h)}
            percent={Math.round(countAsk.scale * 100)} onConfirm={applyCount} onCancel={() => setCountAsk(null)} />
        )}
        {confirmNewProject && (
          <SwitchGuardModal variant="v2-start" onCancel={() => setConfirmNewProject(false)} onConfirm={() => {
            setConfirmNewProject(false)
            promptNewProject()
          }} />
        )}
        {stageOpen && (
          <CopilotStage onClose={() => setStageOpen(false)} viewer={viewer3D} snapshots={artSnapshots} currentId={artCurrentId} onPick={pickArtSnapshot} />
        )}
        {isV2 && exportOpen && dieline && (() => {
          const formats: ExportFormatOption[] = isBanner ? [
            { id: 'png', badge: 'PNG', name: t('ภาพสำหรับโพสต์', 'Image for posting'), desc: t('ไม่บีบอัด ตัวอักษร/กราฟิกคม', 'Lossless, crisp text and graphics'), recommended: true, lock: exportLock, run: () => gatedDownload(() => downloadBannerImage('png')) },
            { id: 'jpg', badge: 'JPG', name: t('ภาพขนาดไฟล์เล็ก', 'Smaller image file'), desc: t('ไฟล์เล็ก อัปโหลดเร็ว เหมาะกับภาพถ่าย', 'Small file, quick upload — best for photos'), lock: exportLock, run: () => gatedDownload(() => downloadBannerImage('jpeg')) },
          ] : [
            { id: 'spec', badge: 'PDF', name: t('ใบสเปกขอราคา', 'Quote spec sheet'), desc: t('สรุปขนาด วัสดุ จำนวน\nและรายละเอียดงาน สำหรับประเมินราคา', 'Size, material, quantity\nand job details for a quote'), recommended: true, lock: exportLock, run: () => gatedDownload(downloadSpecSheet) },
            { id: 'pdf', badge: 'PDF', name: t('แบบพิมพ์ 1 : 1', 'Print-ready 1 : 1'), desc: t('แยกเลเยอร์เส้นตัดและเส้นพับ รองรับเครื่องตัดและไดคัท', 'Separate cut/crease layers, ready for cutters and die-cutting'), lock: exportLock, run: () => gatedDownload(downloadPDF) },
            { id: 'dxf', badge: 'DXF', name: t('ไฟล์ผลิต', 'Production file'), desc: t('แยกเลเยอร์เส้นตัดและเส้นพับ รองรับเครื่องตัดและไดคัท', 'Separate cut/crease layers, ready for cutters and die-cutting'), lock: exportLock, run: () => gatedDownload(downloadDXF) },
            { id: 'svg', badge: 'SVG', name: t('ไฟล์ไดไลน์', 'Dieline file'), desc: t('ไฟล์เวกเตอร์\nแก้เส้นตัดและเส้นพับได้ในโปรแกรมออกแบบ', 'Vector file —\nedit cut and crease lines in design apps'), lock: proLock, run: () => gatedDownload(downloadSVG, 'svg') },
            { id: 'ai', badge: 'AI', name: t('ไฟล์ต้นฉบับ', 'Source file'), desc: t('ไฟล์ Illustrator แก้ Artwork และเลเยอร์การผลิตได้', 'Illustrator file — edit artwork and production layers'), lock: proLock, run: () => gatedDownload(downloadAI, 'ai') },
          ]
          return <ExportModal
            preview={viewer3D}
            dielinePreview={isBanner ? undefined : <DielineSVG dieline={shownDieline} showDims={showDims} decos={decos} guides={guides}
              fillColor={fillColor} fillGrad={fillGrad} fillImage={fillImage} lengthUnit={unit} darkMarks={dark} cutouts={cutoutStatus}
              clearFilm={isSticker && !!mat.clear} stock={stockShown ? stockLook : undefined} watermark={watermark} />}
            name={activeName}
            onRename={(n) => setProjects((prev) => prev.map((p) => (p.id === activeId ? { ...p, name: n } : p)))}
            formats={formats}
            defaultFormat={isBanner ? 'png' : 'spec'}
            disabled={exportOffline || aiBusy}
            onClose={() => setExportOpen(false)}
            dpi={isBanner ? undefined : <div className="export-dpi">
              <label className="export-dpi-head">
                <span>{t('ตั้งค่าความละเอียด', 'Resolution')}</span>
                <span className="export-dpi-field">
                  <DpiInput value={exportDpiPref} onCommit={chooseExportDpi} label={t('ความละเอียดลายใน PDF / AI (dpi)', 'Artwork resolution in PDF / AI (dpi)')} />
                  <span className="export-dpi-unit">DPI</span>
                </span>
              </label>
            </div>}
            showDims={showDims}
            onShowDims={isBanner ? undefined : setShowDims}
            showBleed={showGuides}
            onShowBleed={isBanner ? undefined : setShowGuides}
            backup={<div className="v2x-row"><span>{t('ไฟล์งาน (.genpkg.json)', 'Project file (.genpkg.json)')}</span><button type="button" className="v2x-link" disabled={aiBusy} onClick={exportProject}>{t('ส่งออกงานนี้', 'Export this project')}</button></div>}
            production={isBanner || readOnly ? undefined : stickerSheet && sheetLayout ? {
              // แผ่นสติกเกอร์หลายดวง: ค่าแผ่น/ระยะห่างชุดเดียวกับหน้าโมเดลและไฟล์ที่ส่งออก (T9 รายงาน ai-pilot รอบ 3)
              qty, onQty: setQty, gutter: sheetGap, gutterRange: [SHEET_GAP, SHEET_GAP_MAX],
              onGutter: (v) => updateSheet({ sheetGap: v === SHEET_GAP ? undefined : v }),
              sheets: STICKER_SHEETS.map((s) => ({ id: s.id, label: `${s.nameTh} (${s.w} x ${s.h})` })),
              sheetId: stickerSheet.id, onSheet: (id) => updateSheet({ sheet: id as StickerCut['sheet'] }),
              custom: { w: stickerSheet.w, h: stickerSheet.h }, customRange: [CUSTOM_SHEET_MIN, CUSTOM_SHEET_MAX],
              onCustom: (c) => updateSheet({ sheetW: clamp(c.w, CUSTOM_SHEET_MIN, CUSTOM_SHEET_MAX), sheetH: clamp(c.h, CUSTOM_SHEET_MIN, CUSTOM_SHEET_MAX) }),
              material: t(mat.nameTh, mat.nameEn),
              diagram: sheetLayout.count > 0
                ? <StickerSheetPreview layout={sheetLayout} sheetDieline={exportDieline} piece={dieline} thumb={stickerThumb} fillColor={fillImage ? null : fillColor} watermark={watermark} />
                : <p className="hint warn">{t('ดวงใหญ่กว่าแผ่นนี้ — เลือกแผ่นใหญ่ขึ้นหรือลดขนาดดวง', 'The sticker is bigger than this sheet — try a larger sheet or a smaller sticker')}</p>,
              perSheet: sheetLayout.count,
              sheetsNeeded: sheetsNeeded(qty, sheetLayout.count),
            } : {
              qty, onQty: setQty, gutter, onGutter: setGutter,
              sheets: SHEET_PRESETS.filter((s) => s.id !== '24x35in').map((s, i) => ({ id: s.id, label: t(s.nameTh.replace(/ \(.*\)$/, '').replace('×', ' x '), s.nameEn.replace(/ \(.*\)$/, '').replace('×', ' x ')), recommended: i === 0 })),
              sheetId, onSheet: setSheetId,
              materialLabel: showNeck ? vesselMatLabel : undefined, // แผ่นนี้คือฉลาก — ยังเลือกวัสดุฉลากไม่ได้ (T8 รายงานขวด)
              custom: customSheet, onCustom: (c) => setCustomSheet({ w: clamp(c.w, 50, 2000), h: clamp(c.h, 50, 2000) }),
              material: t(mat.nameTh, mat.nameEn),
              diagram: imposition && imposition.count > 0
                ? <ImpositionDiagram sheet={sheet} dieline={dieline} layout={imposition} margin={DEFAULT_OPT.margin} gutter={gutter} />
                : <p className="hint warn">{t(`ชิ้นงาน (${Math.ceil(dieline.width)}×${Math.ceil(dieline.height)} มม.) ใหญ่กว่าแผ่นนี้ — ลองแผ่นใหญ่ขึ้นหรือลดระยะห่าง`, `The piece (${Math.ceil(dieline.width)}×${Math.ceil(dieline.height)} mm) is bigger than this sheet — try a larger sheet or a smaller gap`)}</p>,
              perSheet: imposition?.count ?? 0,
              sheetsNeeded: imposition && imposition.count > 0 ? sheetsNeeded(qty, imposition.count) : 0,
            }}
            warnings={exportOffline ? <p className="hint export-offline" role="status">{exportOfflineMessage}</p> : undefined}
          />
        })()}
      </div>
      {thumbnailStage}
      {showingLegacyArtworkPreview && legacyArtworkPreview && (
        <LegacyArtworkMatchDialog dieline={dieline} decos={decos} fillColor={fillColor} fillImage={fillImage} watermark={watermark}
          matches={legacyArtworkPreview.matches} onConfirm={confirmLegacyArtworkMatches} onCancel={() => setLegacyArtworkPreview(null)} />
      )}
      {nameModal && (
        <NameModal
          title={nameModal.title}
          initial={nameModal.value}
          onOk={(n) => {
            nameModal.onOk(n)
            setNameModal(null)
          }}
          onCancel={() => setNameModal(null)}
        />
      )}
      {/* หน้าแพ็กเกจ (cloud) — อยู่ใต้ paywall (z-index ต่ำกว่า) เพื่อให้กดซื้อแล้ว modal ซ้อนขึ้นมาได้ */}
      {cloud && pricingOpen && (
        <PricingPage
          viewer={{
            kind: 'member',
            plan: gatePlan,
            proUntilLabel,
            credits: gateCredits,
            projectName: activeName,
            activeLicensed: licensed.has(activeId),
            openAccess,
          }}
          catalog={entitlements?.catalog ?? null}
          purchasesEnabled={purchasesEnabled}
          escapeDisabled={paywall !== null}
          onClose={() => setPricingOpen(false)}
          onChoose={(kind) => {
            if (kind === 'free') setPricingOpen(false)
            else if (purchasesEnabled) setPaywall({ kind })
          }}
        />
      )}
      {/* paywall (cloud): ซื้อรายแบบ/สมัคร Pro — หลังชำระ (จำลอง) ทำ action ที่ค้างต่อผ่านด่านสิทธิ์อีกครั้ง */}
      {cloud && paywall && (
        <PaywallModal
          key={paywall.kind}
          kind={paywall.kind}
          proOnly={paywall.proOnly}
          entitlements={cloud.entitlements}
          projectName={activeName}
          busy={paywallBusy}
          onClose={() => {
            if (!paywallBusy) setPaywall(null)
          }}
          onPurchase={async (kind) => {
            try {
              return await cloud.createOrder(kind, kind === 'design' ? activeId : undefined)
            } catch (e) {
              // server ปิดการขายหลังเราโหลดสิทธิ์ (503) — โหลดใหม่ให้ modal/หน้าแพ็กเกจสลับเป็น "ยังไม่เปิดขาย"
              if (e instanceof ApiClientError && e.code === 'PURCHASE_UNAVAILABLE') void cloud.refreshEntitlements()
              throw e
            }
          }}
          onShowPlans={pricingOpen ? undefined : () => {
            setPaywall(null)
            setPricingOpen(true)
          }}
          onDevFulfil={async (orderId) => {
            setPaywallBusy(true)
            try {
              await cloud.devFulfilOrder(orderId)
            } finally {
              setPaywallBusy(false)
            }
            const after = paywall.after
            setPaywall(null)
            if (after) await gatedDownload(after)
          }}
          onAlreadyLicensed={() => {
            const after = paywall.after
            setPaywall(null)
            void cloud.refreshEntitlements().then(() => {
              if (after) void gatedDownload(after)
            })
          }}
        />
      )}
    </div>
    </LangCtx.Provider>
  )
}
