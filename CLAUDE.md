# gen-package

## แผน Marketplace สำหรับทีม A และ B

เมื่อผู้ใช้มอบหมายงานแยก Editor, Marketplace หรือ Admin ตามแผนทีม ให้อ่าน [AGENTS.md](AGENTS.md) และ [จุดเริ่มต้นแผน](docs/marketplace/README.md) แล้วใช้ HANDOFF ของบทบาทที่ได้รับมอบหมาย พร้อมตรวจ PROGRESS ของทั้งสองฝ่าย แผนไม่ใช่สถานะ implementation และไม่ใช่คำสั่งให้เริ่มทุกเฟสเอง คำสั่งล่าสุดของผู้ใช้เป็นหลัก

- Routes ฝั่ง cloud (Phase 1, `docs/marketplace/ROUTES-PHASE-1.md`): `src/CloudRoot.tsx` = react-router data router + auth/bootstrap; หน้าเบาใน `src/app/`
  (`ProjectsPage` ห้าม import Editor/core engine/three; `EditorRoute` = chunk ที่ดึง `CloudWorkspace` → App) — โหลดหน้าด้วย `React.lazy`
  ใน element ไม่ใช้ route `lazy` (router โหลด lazy ของทุก route ที่ match ก่อน guard); ห้าม preload Editor จากหน้า login;
  CSS ของหน้าเบาอยู่ `src/shell.css` (entry) ส่วน Editor อยู่ `src/app.css` + ฟอนต์ออกแบบ `src/editorFonts.ts` (import จาก App);
  `/editor/new` = create intent (IndexedDB `packit-editor-intents`) และทุกทางออกของ Editor ผ่าน `leaveEditor`;
  ตรวจ browser ด้วย fixture: `scripts/marketplace/cloud-fixture.mjs` (session ปลอม + API จำลองจาก `docs/marketplace/fixtures/phase-1.json` — ไม่ใช่ integration)
- ความเร็วเปิดหน้ารายการงาน (4 ธ.ค. 2026, การ์ดแรก ~1.65 → ~1.18 วิ ที่ RTT 60 มส./API 250 มส.): (1) plugin `preloadCloudRoot` ใน vite.config
  (build ที่ `VITE_APP_MODE=cloud` เท่านั้น) ใส่ modulepreload ของ chunk CloudRoot + CSS ลง index.html; (2) `preloadableLazy` (`src/preloadableLazy.tsx`)
  แทน `React.lazy` ที่ CloudRoot (main.tsx รอ chunk ≤ 800 มส. ก่อน render แรก) และ ProjectsPage (preload ตอนมี session ค้าง) — React ค้าง fallback
  ของ Suspense ≥ 300 มส. แม้ chunk มาแล้ว จึงห้ามผ่าน Suspense เมื่อโหลดล่วงหน้าไว้; (3) `CloudSessionValue.listWorkspaceId` ให้รายการงาน/ภาพย่อ
  ยิงพร้อม /me (workspace ที่จำไว้ — server ตรวจสิทธิ์เอง) ส่วนสิทธิ์แก้ไข/ลบ/บทบาทยังรอ /me
- หน้ารายการงาน (`.studio-shell-compact` ใน studioShell.css + projects.css) สไตล์เดียวกับ Editor V2 (ผู้ใช้ขอ 4 ธ.ค. 2026): token `--v2-*`
  (canvas #f3f4f7 / การ์ดขาวมน 20 ไม่มีเส้นขอบ เงา `--v2-card-shadow` / ink #154049 / ปุ่มหลักแคปซูล `--v2-pill`) + โหมดมืดชุดสี V2 ตาม
  `packit-theme` (ปุ่มสลับธีม `ThemeToggle` บนแถบบน ใช้ localStorage/data-theme เดียวกับ Editor); โลโก้แถบบน = `assets/editor-v2/06d2b.svg`; แถบบน `.studio-compact-header` สูง 62px ทุกขนาดจอ เท่าแถบบน Editor V2 (ผู้ใช้กำหนด 9 ธ.ค. 2026); แถบบนชิดบน/ซ้าย/ขวา มุมเหลี่ยม + เส้นคั่นล่าง (ต่างจากแถบบน Editor ที่มนล่าง — ผู้ใช้แจ้งดูลอย 4 ธ.ค. 2026)

Web app สร้างบรรจุภัณฑ์แบบ parametric: ผู้ใช้เลือกวัสดุ+ขนาด (หรือพิมพ์ prompt ให้ AI ตั้งค่าให้) → ระบบ gen dieline (blueprint การพับ, SVG หน่วย mm สเกล 1:1) พร้อมพับเป็น 3D ให้ดู UI เป็นภาษาไทย

## คำสั่ง

- ผู้ใช้ใหม่เริ่มที่ `README.md`: Node 24/npm 11, `npm ci` แล้ว `npm run dev:local` โดยไม่ต้องมี env/Docker; local-demo mode ไม่อ่าน env เดิมและใช้ mock AI หากไม่ได้กรอกคีย์ใน UI
- `npm run setup:cloud` — สร้าง `.env.local` จาก `.env.cloud.example` เฉพาะเมื่อยังไม่มีไฟล์ ไม่ทับหรือพิมพ์คีย์
- `npm run dev` — dev server ที่ port 5173 (strict)
- `npm run build:local` / `npm run preview:local` — build/preview โหมด local แบบไม่ใช้ env Cloud (preview port 5173)
- `npm run build` — typecheck (`tsc --noEmit`) + vite build
- `npx tsc --noEmit` — typecheck อย่างเดียว
- `npm test` — vitest (unit test ใน `src/**/*.test.ts`) — เทสต์เรขาคณิตเป็นเชิงตัวเลขล้วน:
  ไฟล์ export ตรวจ byte/โครงสร้างจริง (xref offset, เลเยอร์), การพับตรวจตำแหน่ง 3D ของแผง
  ผ่าน `computeMatrices` แทนการดูภาพ — เพิ่ม template/รูปแบบไฟล์ใหม่ให้เพิ่มเทสต์แนวเดียวกัน
  (ดู `fefco0427.test.ts` เป็นแบบ) config อยู่ `vitest.config.ts` แยกจาก vite.config.ts
  โดยเจตนา เพื่อไม่โหลด middleware /api/box-spec ตอนรันเทสต์
- `scripts/showcase/` — เครื่องมือพิสูจน์ไฟล์งาน `.genpkg.json` ผ่านแอปจริง (ใช้ตอนให้ agent ออกแบบงานเป็นไฟล์): `bundle-core.mjs` รวม core ด้วย esbuild เป็น `tmp/showcase/core.mjs` สำหรับ Node → `validate.mjs <file> [--write]` (แปลง `file:<svg>`/`preset:<id>:<#สี>` เป็น data URL แล้ว parse ด้วย `parseProjectFile` รายงาน problems/dropped) · `layout.mjs <file>` (กรอบแต่ละแผงเป็น มม. + element ที่อยู่นอกแผง) · `render.mjs <file…>` (Playwright + Chrome: ยัดงานเข้า localStorage ของ dev server โหมด local-demo ถ่าย 3D/กลางทางพับ/แผ่นคลี่ แล้วกดปุ่มส่งออก PDF/SVG จริง; env `SHOWCASE_BASE_URL` ค่าเริ่มต้น http://localhost:5175, `PACKIT_E2E_CHROME`, `SHOWCASE_OUT`); ผลลัพธ์อยู่ใต้ `tmp/` ซึ่ง ignore ไว้

## โครงสร้าง

- `src/core/types.ts` — Dieline, Panel (outline + hinge + stage + zOffset), Material, DimMark
- `src/core/project.ts` — โมเดล Project (งานหนึ่งชิ้น) + ตัว parse/validate ที่ localStorage และการนำเข้าไฟล์ใช้ร่วมกัน (ย้ายออกจาก App.tsx เพื่อไม่ให้ App เป็น dependency ของ projectFile)
- `src/core/projectFile.ts` — ส่งออก/นำเข้างานเป็น `.genpkg.json` (envelope: app/schemaVersion/exportedAt); นำเข้าแล้ว id ใหม่เสมอ (กันชน) + เตือนเมื่อ parse ซ่อมค่า (clamp ขนาด/ตัด history); schema ใหม่กว่า → ปฏิเสธ; เพิ่มฟิลด์ที่เก็บต้องขึ้น PROJECT_FILE_VERSION
- `src/components/editor-v2/` — หน้าตา V2 ตาม Figma Example Responsive (269:2125; desktop 257:1491; iPad 277:3437), assets อ่าน/ดาวน์โหลดจาก Figma เท่านั้น — ยกเว้นภาพการ์ดประเภทบรรจุภัณฑ์ที่ Figma ไม่มี (ผู้ใช้เลือก 1 ธ.ค. 2026) = เรนเดอร์จาก 3D ของแอปเอง `src/assets/editor-v2/previews/<id ตัวเลือก>.webp` ด้วย `node scripts/showcase/bundle-core.mjs && node scripts/model-previews/render.mjs [id…]` (dev server local-demo :5175; template ใหม่รันสคริปต์ให้ได้ภาพ, `modelPreviewAssets` glob เอง; นามบัตร = แผ่นขาวบาง จึงลากหมุนกล้อง `orbit` (CARD_DX/CARD_DY) + ขอบ ink รอบเงาชิ้น `edge` ไม่งั้นกลืนพื้นขาว — ผู้ใช้ขอ 4 ธ.ค. 2026); CSS scope `.editor-v2`, สลับใน App โดยไม่ remount หรือแยกข้อมูลชิ้นงาน, จำด้วย `packit-editor-version` (default V1). TextEl.italic/underline รองรับ SVG/canvas/parser/cloud validation และ PROJECT_FILE_VERSION 25 (ขีดเส้นใต้ + ระยะห่างตัวอักษร: อักษรวางทีละ grapheme เส้นใต้ทีละตัวจะขาดตามระยะ → `spacedUnderlines` แถบเดียวต่อบรรทัดเต็มความกว้างบรรทัด ใช้ทั้ง SVG (rect แทน text-decoration) และ canvas — ผู้ใช้แจ้ง 8 ธ.ค. 2026); `editorElements.ts` สร้างหัวใจ/กากบาท/ลูกศรเป็น PathEl เดิม (หัวใจ = เบซิเยร์ 10 จุดบนเส้นโค้งหัวใจพาราเมตริก `heartAnchors` แขน Hermite — เดิมเส้นตรง 64 ช่วงขยายแล้วเป็นเหลี่ยม ผู้ใช้แจ้ง 7 ธ.ค. 2026); รูปทรงใหม่ทุกชนิดเริ่มในกรอบจัตุรัส 1:1 ขนาด min(40% กว้าง, 60% สูง) ของหน้าโชว์ (`makeShapeEl`; ริบบิ้น 2.5:1)
- สองภาษา (`src/i18n.tsx`: `useT()` → `t('ไทย', 'English')`, ภาษาใน `packit-lang`): ข้อความ UI ของ Editor ทุกจุดผ่าน `t` (รวม alert/confirm/title/aria-label); ปุ่มที่ต้องกว้างเท่ากันทุกภาษา (เช่น "สัดส่วนเดิม" `.ratio-btn`) ใช้ `.same-w` (app.css): ซ้อนคำของอีกภาษาแบบมองไม่เห็น `.same-w-ghost` ในช่อง grid เดียวกัน — ผู้ใช้ขอ 7 ธ.ค. 2026;
  registry ใน core มีคู่ `nameTh`/`nameEn` (+ `detailEn`/`processEn`/`noteEn` ของวัสดุ, template, รูปแบบถุง/ฉลาก/ฝา, preset, แผ่น imposition) — เพิ่มรายการใหม่ต้องใส่ทั้งคู่;
  ป้ายบอกขนาด/captions ที่ generator สร้างเป็นไทย แปลตอนแสดง/ส่งออกด้วย `localizeDieline` (`src/core/dimLabelI18n.ts`, แทนทีละคำ —
  เพิ่มป้ายใหม่ต้องเพิ่มคำใน `TERMS`, เทสต์ตรวจว่าไม่เหลืออักษรไทย); ฟังก์ชัน core ที่คืนข้อความรับ `lang` (decoLabel/formatCapacity/fmtDim/storageQuotaHint/
  parseProjectFile/specSheetPDFBytes); หน้า cloud นอก Editor (`src/app`, `src/features`) ยังเป็นไทยล้วน
- `src/core/materials.ts` — material registry: ความหนา t, foldable, สี — วัสดุกำหนดระยะเผื่อใน dieline ไม่ใช่แค่หน้าตา
- `src/core/templates/index.ts` — template registry (BoxTemplate: defaults, tilt, supportsHandle, foldDepth, generate) — เพิ่มแบบกล่องใหม่ที่นี่
- feature รูหิ้ว: `Panel.holes` (polygon rings → THREE.Shape.holes) + `obroundPts/obroundPath` ใน shared.ts; เพิ่ม feature ใหม่ต้องอัปเดต "ความสามารถของระบบ" ใน system prompt ของ server/boxSpec.ts ด้วย ไม่งั้น AI จะอ้างว่าทำได้ทั้งที่ engine ไม่มี
- `src/core/templates/tuckEnd.ts` — ตัวสร้างเดียวสามผัง (`buildTuckBox` layout): `tuck-end` (straight: ฝาบน+ล่างที่แผงหลัง), `reverse-tuck` (ปีกกาว|หลัง|ข้างซ้าย|หน้า|ข้างขวา ฝาบนที่หลัง ฝาล่างที่หน้า — แยก template เพราะเปลี่ยนตำแหน่งแผงบนแผ่นคลี่ งาน tuck-end เดิมลายจะตกผิดแผง)
  และ `display-box` (window: ผังเดียวกับ reverse ฝาบน+ล่างที่แผงหน้า + หน้าต่างมุมมน `windowRect` กลางแผงหน้า, ไหล่ล็อกลิ้นกันฝุ่นฝั่งผนังหลัง;
  แผงรากเป็น `back` เพราะ viewer หันแผงตรงข้ามรากเข้ากล้อง หน้าต่างจึงหันหากล้อง — เปลี่ยนจากกล่องฝาข้างเดิม 17 พ.ย. 2026);
  ลิ้นใช้ร่วมกับคอมไพเลอร์ภาษาแผงผ่าน `dustFlap`/`tongueFlap` (shared.ts): ลิ้นกันฝุ่นมุมมน + ไหล่ล็อกฝั่งผนังที่ลิ้นเสียบสอดลง, ลิ้นเสียบ `tongueDepth` 10–15 มม. + ร่องล็อก `tuckSlit` ที่ปลายรอยพับ
- `src/core/templates/mailer.ts` / `sleeve.ts` / `bottleCarrier.ts` / `tray.ts` / `gable.ts` — generators: รับ W/D/H "ด้านใน" แปลงเป็นระยะ score +2t ต่อแกน, ระยะหลบ flap สเกลตาม t, ผลิตทั้ง segments (SVG มี Q curve) และ panels (3D, polygonized) จาก geometry เดียวกัน; mailer/tray/gable ใช้ tilt หมุนโมเดลให้ฐานลงพื้นตามจังหวะพับ (tray = ถาดเปิดบนผนังทบ roll end — `rollEndLayout(…, { lid: false })` โครงเดียวกับ FEFCO 0427 ไม่มีฝา; gable = กล่องหูหิ้ว carry box ตาม dieline มาตรฐาน: ท่อทากาวข้าง (กาว|หน้า|ข้าง|หลัง|ข้าง) + ก้น snap-lock + ฝาแบนผ่าร่องกลาง + หูหิ้วสองชั้น + แผงปิดบนสองซีกจากผนังข้างพับทับฝา (zOffset −layer) ลิ้นปลายงอรอก่อน (stage 4) แล้วลงร่องกลาง — เส้นตัด/รอยพับสร้างจากแผงด้วย `autoSegments` (shared.ts))
- `src/core/fold.ts` — fold engine: panel หมุนรอบ crease ในพิกัดแผ่นคลี่ คูณ matrix แม่เป็นลูกโซ่; ด้านในกล่อง = +z; stage 0-3 (ลำตัว→ลิ้นกันฝุ่น→ฝาเสียบ→ลิ้น); zOffset ดันชั้นวัสดุที่ซ้อนกันกัน z-fighting
- `src/components/Viewer3D.tsx` — R3F viewer + FitCamera (วัดจากส่วนแผ่นที่ยื่นไกลสุดจากแผงหน้า ไม่ใช่ครึ่งแผ่น)
- `VesselViewer3D`/`PouchViewer3D` จัดกล้องด้วย `FitViewerCamera` + `src/components/viewerCamera.ts` (pure): prop `camera` ของ `<Canvas>`
  มีผลแค่ตอน mount — สลับขวด↔หลอด/รูปแบบถุงใช้ Canvas เดิม กล้องจึงค้างระยะของทรงก่อน (หลอดดูเล็ก ข้อความเหมือนถูกตัด จนกว่าจะสลับแท็บ);
  จัดใหม่เมื่อทรงเปลี่ยนหรือระยะต่าง ≥ `REFIT_RATIO` 18% (กฎเดียวกับ FitCamera) — ปรับขนาดเล็กน้อยไม่ดึงมุมที่ผู้ใช้หมุนไว้;
  มุมเริ่มต่อรูปทรงอยู่ใน `vesselCameraFit`/`pouchCameraFit` (ถุงตั้ง/ก้น K หน้าตรง) ตั้งที่นั่นที่เดียว
- `src/components/DielineSVG.tsx` — blueprint preview + เส้นบอกขนาด (toggle ได้) + ลาก/หมุน/ลบ artwork (กรอบเลือก+มือจับวาดเป็นชั้นบนสุด `g.deco-handles[data-id]` แยกจากตัวชิ้น — ชิ้นเลเยอร์บนไม่บังมือจับ; ลากย้ายเลื่อนตามผ่าน dragPreview; ผู้ใช้แจ้ง 5 ธ.ค. 2026); การลากมี snap; ซูม/แพน (Ctrl+ล้อ), กริด, ไม้บรรทัด, เส้นไกด์ลากเอง (state ใน component; guideLines ≠ prop `guides` ที่เป็น bleed/safe; เก็บเป็นแกนของแผ่น — ปุ่มเพิ่มไกด์ตั้ง/นอนและเคอร์เซอร์ตามแนวบนจอหลังหมุนมุมมอง); เส้นไกด์เข้า snapTargets ตอนลาก; ลบ = ลากเส้นออกนอกแผ่น (พิกัดแผ่น ±2 มม. — ถูกทุกมุมหมุน): ระหว่างลากมีถังขยะ `guideBin` นอกกรอบแผ่นบนจอ (`sheetBoxRef` ในชั้นที่หมุน) ฝั่งที่เส้นอยู่ใกล้ พ้นแผ่นแล้วถัง+เส้นแดง ปล่อย = ลบ (ผู้ใช้ขอกลับเป็นแบบนี้ 2 ธ.ค. 2026; ไม่มีถังตอนชี้/แตะ) — ซูมจนขอบแผ่นพ้นจอ ถังถูกดันเข้าขอบกล่องเนื้อหา SVG และลากไปชนถัง (≤34px) หรือออกนอกพื้นที่ภาพก็ลบ (`guideHot`); ตัวเส้นไกด์สี #154049 (`GUIDE_LINE`; ลอง #E7F4F7 แล้วผู้ใช้ให้กลับ) เส้นเดี่ยว 0.7px; ตัวเลขระยะ #154049 (`GUIDE_COLOR`) + เงา #E7F4F7 (`GUIDE_GLOW`, filter `guideGlowId`) (ลองกลับสีตามพื้นด้วย mix-blend-mode difference แล้ว ผู้ใช้ให้คืนสีเดิม 2 ธ.ค. 2026 — หนา/สีเพี้ยน); เส้นไกด์+สวิตช์ซ่อนจำใน localStorage `packit-guides:<id งาน>` (prop `guideKey`) รีเฟรชไม่หาย — ไม่ใช่ข้อมูลงาน;
  โหมดมืด V2: พื้นที่วางแบบ #15282f และ prop `darkMarks` (App: `isV2 && dark`) ให้ทุกชั้นเส้นของแบบ (เส้นตัด/พับ เผื่อตัด/ปลอดภัย กริด ป้ายขนาด ไม้บรรทัด ป้ายด้าน/captions ภาพอ้างอิง เส้นไกด์) ผ่าน filter `marksInvertId` กลับความสว่างคงเฉดสี (feColorMatrix = invert + hue-rotate 180°) — ลาย/สีพื้นแพ็กเกจ/กระดาษไม่กลับ (ผู้ใช้ขอ 2 ธ.ค. 2026); ชั้นเส้นใหม่ต้องครอบ `filter={markFilter}` ด้วย;
  V2 แถบเครื่องมือรูปทรง/รูป (`.v2-shape-toolbar`) = สีพื้นแพ็กเกจ | สีชิ้น · เส้นขอบ · ความทึบ · (ขอบมน) · (เลือกหลายรายการ เฉพาะทัช) · เลเยอร์ · สไตล์ | ทำสำเนา · ล็อก · ลบ · ••• ระยะเท่ากัน 12px รวมสองข้างเส้นกั้น; ปุ่มตัวอักษร เลเยอร์/สไตล์ กว้างคงที่ทั้งสองภาษา (`.v2-tb-layers` 43 / `.v2-tb-style` 33px = คำอังกฤษที่ยาวกว่า — ผู้ใช้ขอ 7 ธ.ค. 2026); `.v2-toolbar-divider` สี ink 28% (ดีไซน์ผู้ใช้ 4 ธ.ค. 2026);
  V2 แถวบนสุดของพื้นที่วางแบบสูง 40 ทุกชิ้น (ผู้ใช้กำหนด 4 ธ.ค. 2026): แถบเครื่องมือหลัก `.v2-toolbar` ทุกสถานะ (ข้อความ/รูปทรง/เลือกหลายรายการ; กางแถบปรับแต่งหรือจอแคบมากที่ขึ้นบรรทัดใหม่สูงตามเนื้อหา) + ย้อน/ทำซ้ำ + ดูสีแบบพิมพ์ + ปุ่มเครื่องมือมุมมอง — ตำแหน่ง deco-topbar/แถบบนจอแคบผูกกับความสูงนี้;
  V2 รวมเครื่องมือมุมมองเป็นแท่งแนวตั้ง `.v2-view-tools` (state `viewToolsOpen` ไม่ใช่ `<details>` เพื่อให้รายการจางตอนปิดได้; แอนิเมชันเฉพาะตอนคลิก ไม่มี hover (ผู้ใช้กำหนด 2 ธ.ค. 2026): เปิด = ไอคอนหมุนคว่ำ 180° + พื้นปุ่มค่อย ๆ เป็นเขียวเข้ม + รายการค่อย ๆ ปรากฏ, ปิด = ย้อนกลับ, ปิดตาม prefers-reduced-motion; ไอคอน lucide: ป้ายด้าน/หมุน | เลือกหลายรายการ (`SquareDashed`, prop `onMultiSelectToggle` สลับ `multiMode` — ทุกอุปกรณ์ คอม/มือถือ/iPad ต่างจาก `.v2-multi-start` ที่ทัชเท่านั้น; ผู้ใช้ขอ 4 ธ.ค. 2026) | กริด/ไม้บรรทัด | เพิ่มไกด์ตั้ง/นอน + สวิตช์ `guidesVisible` ซ่อนเส้นไกด์ทั้งภาพและ snap)
- ป้ายด้าน (ปุ่ม "แสดงป้ายด้าน" บน blueprint, พรีวิวเท่านั้น): แผ่นที่มี `captions` (หลอด/นามบัตร) ปุ่มคุม captions แทน;
  แผงเดียวที่มีหลายด้าน (ฟิล์มถุงข้างจีบ/ก้นแบน/หลังกลาง, ฉลากพันรอบ) generator ส่ง `Dieline.faces` เอง; ที่เหลือเดาจาก id แผงด้วย
  `faceLabel` (`src/core/faceLabel.ts` รู้จัก prefix กล่องสองชิ้น b-/l-/d-/s-) — template/id แผงใหม่ต้องให้ `faceLabel.test` ยังเจอป้าย
- มุมมนรูปทรง `ShapeEl.radius` (มม.; rect/triangle/polygon/star = `hasCorners`, PROJECT_FILE_VERSION 30 + schema cloud `radius`): เส้นรอบรูปชุดเดียว `traceRoundedShape` (ตัดมุมตามขอบ ≤ ครึ่งขอบ + เบซิเยร์ประมาณวงกลม) → `roundedShapeD` (blueprint/ไฟล์ SVG) และ canvas (`drawShape2D` → 3D/PDF/contour/เพลต) — เทสต์ `shapeRadius.test`; V2 แถบเครื่องมือรูปทรงที่มีมุมมีปุ่มขอบมน `.v2-radius-btn` (แถบเลื่อน 0..`shapeRadiusMax` = ครึ่งด้านสั้น) และสวอทช์แรกเป็นสี่เหลี่ยม; วงรี/เส้นไม่มีปุ่ม (ดีไซน์ผู้ใช้ 3 ธ.ค. 2026); แถบเลื่อนใน popover ของแถบเครื่องมือ (มุมมน/ความทึบ) ใช้ `SmoothRange` (EditorToolbar.tsx): ปุ่มเลื่อนตามค่า draft ใน component ทันที ส่วนการแก้งานรวบเหลือครั้งละเฟรม (rAF) ผ่าน `startTransition` แล้ว flush ตอนปล่อย — ทุก patch วาด blueprint+texture 3D ใหม่ ~60 มส. ถ้าส่งทุก input ปุ่มกระตุก (ผู้ใช้แจ้ง 3 ธ.ค. 2026); การ์ดแถบเลื่อน `.v2-slider-pop` 273×71 (`SLIDER_CARD_W`) ใต้แถบเครื่องมือ กึ่งกลางการ์ดตรงกึ่งกลางปุ่มที่กดเปิด (`togglePop` จำกึ่งกลางปุ่ม + useLayoutEffect วัดความกว้างการ์ดจริง ไม่ล้นจอ — ใช้กับทุกการ์ดที่ดรอปจากแถบ); แถบข้อความ V2 (`.v2-text-toolbar` กว้างตามเนื้อหา กึ่งกลางพื้นที่วางแบบ ปุ่มห่างกัน 12px เท่าแถบรูปทรง/รูปภาพ (ผู้ใช้ขอ 7 ธ.ค. 2026; เดิม 10) — ไม่ใช้ space-between เต็มความกว้าง ผู้ใช้แจ้งห่างเกิน 4 ธ.ค. 2026) ตามดีไซน์ผู้ใช้ 3 ธ.ค. 2026: ฟอนต์ · ขนาด | A สีตัวอักษร (ไอคอน `TextColorIcon` A เส้นบางตามดีไซน์ 4 ธ.ค. 2026 + ขีดล่าง = สีตัวอักษรจริง/สีแรกของไล่สี) · B → การ์ดตัวหนา/เอียง/ขีดเส้นใต้ · AA → แถบปรับแต่งเดิม (`onAdvanced`) · จัดชิด → การ์ด ซ้าย/กลาง/ขวา | ย่อหน้า (em space ×2) / รายการ (`• `) ใส่-เอาออกคำนำหน้าทุกบรรทัด (`toggleLinePrefix`) · T↔ (`SpacingIcon` = T มีเชิงเหนือลูกศร |←→|; B/AA/จัดชิดเป็นไอคอน Figma) → การ์ดระยะห่างตัวอักษร (`ls`; แถบลากได้ −30..100 ตาม `LETTER_SPACING_RANGE` (ผู้ใช้ขอขยายจาก −20 เป็น −30 8 ธ.ค. 2026) — `SmoothRange` ช่วงคร่อม 0 เติมสีจาก 0 ถึงค่า + ขีด 0 ใต้ราง ไม่ดูดเข้า 0 เพื่อให้ลูกศรขยับทีละ 1 ได้ — ผู้ใช้ขอ 7 ธ.ค. 2026) / ระยะบรรทัด (แสดงเป็นส่วนเพิ่มจาก 1.25 ×100, แถบและช่องตัวเลข `NumberBox` ติดลบได้ถึง −45 = 0.8 เท่า `LINE_EXTRA_MIN` — ผู้ใช้ขอ 7 ธ.ค. 2026) + ตำแหน่งกล่องข้อความ = `onAlign` bottom/vcenter/top ของด้าน (การ์ดนี้อยู่ใต้ T↔ ไม่ใช่ AA — ผู้ใช้ย้ำ 4 ธ.ค. 2026) · ความทึบ · เลเยอร์ · สไตล์ — แถบข้อความไม่มีสีพื้นบรรจุภัณฑ์/สีเส้นขอบ/ปุ่มเลือกหลายรายการ (สีเส้นขอบตัวอักษรอยู่แถบ •••) หัว = ชื่อ (ความทึบแสง/ขอบมน) ซ้าย + ค่า % ขวา แถบเลื่อนเต็มกว้างด้านล่าง — ขอบมนแสดงเป็นตัวเลข 0–100 (สัดส่วนของ `shapeRadiusMax`, ไม่มีเครื่องหมาย % — ผู้ใช้ขอ 7 ธ.ค. 2026) แต่เก็บเป็นมม. (ดีไซน์ผู้ใช้ 3 ธ.ค. 2026)
- ตัวกรอกตารางโภชนาการ V2 (`NutritionEditor` + nutrition-editor.css ในแถบ •••; V1 ยังเป็นแบบเดิม — ผู้ใช้ขอให้เป็นระเบียบ กรอกง่าย 9 ธ.ค. 2026): การ์ด ข้อมูลต่อหนึ่งหน่วยบริโภค (2×2 + หน่วย kcal + หมายเหตุ) · สารอาหาร (หัวคอลัมน์ ย่อย/ชื่อ/ปริมาณ/%RDI/หนา + ขึ้น/ลง/ลบ แถวละบรรทัด grid ชุดเดียว) · วิตามินและแร่ธาตุ; จัดตามความกว้างจริงด้วย container query (< 700 คอลัมน์เดียว, ≥ 700 สองคอลัมน์ สารอาหารขวา, ≥ 1150 สามคอลัมน์); Enter = ช่องเดียวกันแถวถัดไป แถวสุดท้ายเพิ่มแถวแล้วโฟกัส+เลือกชื่อ
- เส้นตรง (`ShapeEl` shape 'line' = x/y/w ยาว/h = ความหนา + rot หมุนรอบกึ่งกลาง) เลือกแล้วมีมือจับแค่จุดปลายสองจุด (`g.deco-handles.line-ends`; ไม่มีกรอบ/ก้านหมุน/มุมย่อขยาย/กากบาทลบ — ผู้ใช้ขอ 8 ธ.ค. 2026): ลากจุดปลาย = ปลายอีกข้างตรึง ตั้ง x/y/w/rot พร้อมกันผ่าน prop `onLineEnds` (App `lineEndsDeco`, ความหนาคงเดิม), ทิศเส้นคงซ้าย→ขวาไม่พลิกเมื่อลากข้ามกัน, Shift = มุมทีละ 15°; คลิกเลือกง่ายด้วยเส้นใส `.line-hit` หนา `LINE_HIT_PX` 14px บนจอทับตัวเส้น (เส้นตรง + path ที่ไม่มีพื้น/เส้นเปิด + รูปทรงที่ไม่มีสีพื้น `ShapeOutlineHit` ตามเส้นรอบรูป; รูปทรงและ path ปิดที่ไม่มีพื้นมีพื้นใส `fill=transparent` ด้วย — คลิกกลางรูปก็เลือกได้แบบ Canva ผู้ใช้ขอ 8 ธ.ค. 2026; อยู่ใน g.deco นอก DecoBody จึงไม่เข้า mask ฟอยล์/ไฟล์ส่งออก)
- เครื่องมือปากกา (Pen, วาด `PathEl` ใน DielineSVG `penMode`): ไม่มีปุ่มบนจอ (`SHOW_PEN_TOOL = false` ใน App) — เข้า/ออกด้วยคีย์ลัด **P** (`e.code === 'KeyP'` ได้ทั้งแป้นไทย) เฉพาะตอน blueprint อยู่บนจอ (ไม่ใช่แท็บออกแบบ 3D) ไม่ได้พิมพ์ในช่อง และ AI ไม่ทำงาน; ออกด้วย P ซ้ำหรือ **V** (เครื่องมือเลือกแบบ Figma) ระหว่างวาด = เก็บที่วาดไว้เป็นเส้นเปิด (effect ใน DielineSVG เมื่อ penMode ปิดจากภายนอก — ไม่งั้นจุดค้างโผล่ตอนเข้าโหมดใหม่); สลับไปแท็บออกแบบ = ออกจากโหมด; ระหว่างวาด Enter จบเส้น Esc ยกเลิก (ทิ้ง) คลิกจุดแรกปิดรูป — ผู้ใช้ขอ 8 ธ.ค. 2026
- คัดลอก/ตัด/วางชิ้นงาน Ctrl+C/X/V (ผู้ใช้แจ้ง 8 ธ.ค. 2026; เดิมมีแค่ Ctrl+D): App ฟังเหตุการณ์ `copy`/`cut`/`paste` ของ document (ไม่ใช่ keydown — เขียน/อ่านคลิปบอร์ดระบบได้ไม่ต้องขอสิทธิ์) ข้ามเมื่อโฟกัสอยู่ในช่อง/textarea แก้ข้อความ/มีตัวอักษรถูกเลือกบนหน้า;
  `src/core/decoClipboard.ts` pure: คัดลอก = text/plain ข้อความของชิ้นตัวอักษร (วางในแอปอื่นได้) + `DECO_CLIP_MIME` JSON (วางข้ามแท็บ ผ่าน `parseDecos`) + ชุดในหน่วยความจำ `clipRef` (sig ตรง = ใช้ชุดนี้), วางซ้ำเยื้อง `PASTE_STEP` 5 มม.×ครั้ง (`pasteCopies` กลุ่มใหม่ร่วมกัน — Ctrl+D ใช้ตัวเดียวกัน), ตัดแล้ววาง = ที่เดิม;
  คลิปบอร์ดเป็นรูป → `addImage`, ข้อความธรรมดา → กล่องข้อความใหม่ — เทสต์ `decoClipboard.test`
- เลือกหลายชิ้น/กลุ่ม (`groupId`): เมาส์ลากพื้นที่ว่าง = ลากคลุมเลือก (`decosInRect` แตะกรอบหลังหมุน; Shift = เพิ่ม) — เลื่อนมุมมองด้วย Space+ลาก/ปุ่มกลาง/ล้อเลื่อน (ตอนซูม), ทัชยังลากเลื่อนจอ;
  เลือก ≥ 2 ชิ้นมีกรอบรวม (`rotatedSelectionBounds`) ย่อขยาย/หมุนทั้งชุดผ่าน `transformSelection` เทียบลายตอนเริ่มลากเสมอ (`groupBase` ใน App); Ctrl+G จัดกลุ่ม / Ctrl+Shift+G แยกกลุ่ม; ลากย้ายชุดหลายชิ้นเลื่อน `g.group-box` ไปพร้อม `dragPreview`;
  เลเยอร์แสดงหัวกลุ่ม + สมาชิกย่อหน้า (`layerRows`); แผงเลเยอร์ V2 ลากจัดลำดับที่ปุ่ม ⠿ ด้วย pointer events (ไม่ใช่ HTML5 drag — ผู้ใช้แจ้ง 7 ธ.ค. 2026 การ์ดไม่ขยับตามจนปล่อย): `startSort` ใน EditorLayersPanel แบ่งแถวเป็นก้อน (กลุ่ม = หัว+สมาชิก) ตั้ง transform ที่ DOM ตรง ๆ ระหว่างลาก + เลื่อนแผงเองใกล้ขอบ, ปล่อย = `flushSync(reorder)` แล้วค่อยล้าง transform (ไม่กระพริบ), Esc ยกเลิก; ปุ่มลูกศรขึ้น/ลงบน ⠿ ยังย้ายทีละขั้น; V2 มีโหมดเลือกหลายรายการ (ปุ่มไอคอน `.v2-multi-start` ตอนยังไม่เลือกชิ้น และปุ่มข้อความ `.v2-multi-enter` ในแถบเครื่องมือ โชว์เฉพาะอุปกรณ์ทัช มือถือ/iPad — ซ่อนเมื่อ `(hover: hover) and (pointer: fine)` (ผู้ใช้กำหนด 4 ธ.ค. 2026); + ไอคอนในแท่งเครื่องมือมุมมองทุกอุปกรณ์) flow ผู้ใช้ 5 ธ.ค. 2026: `multiMode` 'pick' (prop `multiSelect`: แตะ/คลิก = เพิ่ม/เอาออก, ที่ว่างไม่ออก/ไม่ล้าง, ขยับ/ย่อ/หมุน/ลูกศรไม่ได้ — ไม่มีมือจับ แต่มีกรอบรวม `rect.pick-box` ครอบทุกชิ้นที่เลือกเมื่อ ≥ 2 ชิ้น (ดูอย่างเดียว — ผู้ใช้ขอ 8 ธ.ค. 2026) + การ์ดคำแนะนำ `.bp-multi-hint` "กดยืนยันเพื่อขยับชิ้นส่วน" กึ่งกลางล่างพื้นที่วางแบบแนวเดียวกับแถบซูม (พิกัดจอใน .bp-canvas ไม่ซูมตาม; พื้นที่แคบ svg < 640px = `.narrow` กึ่งกลางช่องว่างซ้ายของแถบซูม ไม่ชนแถบซูม/การ์ด 3D; โผล่ = เด้งขึ้นจากขอบล่าง, หาย = เลื่อนลง+จาง (`.leaving` ค้างไว้ `HINT_OUT_MS` ก่อนถอด) — ผู้ใช้ขอ 8 ธ.ค. 2026)) → การ์ด `.v2-multi-card` กึ่งกลางใต้แถบเครื่องมือ "เลือกหลายรายการ N ชิ้น | ยืนยัน" (เส้นคั่น + ปุ่มมุมมน 10; ปุ่มไอคอนในแท่งมุมมองตอนอยู่ในโหมดพื้นเข้มกว่าปุ่มอื่น `.v2-view-tools-multi` — ผู้ใช้ขอ 5 ธ.ค. 2026) → 'edit' (ย้าย/ย่อ/หมุนทั้งชุด การ์ด "N องค์ประกอบ · จัดกลุ่ม/แยกกลุ่ม (lucide Group/Ungroup) · เสร็จสิ้น") → เสร็จสิ้น/คลิกที่ว่าง/เลือกชิ้นเดียวนอกชุด = โหมดปกติ + ล้างการเลือก (`finishMultiMode`); Esc ขั้นเลือก = ออกคงชุด; แถบเครื่องมือปกติยังอยู่ด้านบน (ลบ/ทำสำเนา/ล็อกทั้งชุด; จัดแนวหลายชิ้นอยู่แถบ •••)
- รวม/หักลบ/ซ้อนทับ/ตัดส่วนซ้อนรูปร่าง (Union/Difference/Intersection 7 ธ.ค. 2026 + Exclude = `polygonClipping.xor` ผู้ใช้ขอ 8 ธ.ค. 2026 — ซ้อนคี่ชั้นยังเก็บแบบ Figma; แผงเป็นช่อง 80×80 สามคอลัมน์ (`.v2-ts-grid`); ไอคอน exclude = สองรูปเติม evenodd ตรงกลางโปร่ง + เส้นรอบรูปทั้งสองชิ้น): `src/core/shapeBoolean.ts` (pure, ไลบรารี `polygon-clipping`) — รูปทรงที่มีพื้นที่ (ไม่ใช่ line) + path ปิด → เส้นรอบรูปพิกัดแผ่น (พลิกแล้วหมุนแบบ transform SVG, โค้ง/วงรีแบ่งช่วงตรง, ปัดเข้าตาราง 0.001 มม. กันวงบางจิ๋วเมื่อรวมซ้ำ) → `PathEl` ชิ้นเดียวแทนที่ ณ เลเยอร์ของชิ้นล่างสุด ใช้สี/เส้น/ไล่สี/ความทึบ/finish ของชิ้นล่างสุด; หักลบ = ชิ้นล่างสุดลบชิ้นด้านบน; ไม่เหลือพื้นที่ = alert ไม่แตะงาน;
  ผลหลายวง (รู/หลายเกาะ) เก็บใน `PathEl.subpaths` (PROJECT_FILE_VERSION 34 + schema cloud `subpaths`) เติม evenodd ทุกตัววาด (`pathDataString`/`pathSVG` fill-rule, `drawPath2D` fill('evenodd')) และนำผลมารวมซ้ำได้ (xor วงของ path เดิม = ความหมาย evenodd);
  `pathPointEditable` ซ่อนมือจับแก้จุด/ดับเบิลคลิกเพิ่มจุดเมื่อหลายวง/เกิน 48 จุด/จุดถี่จากโค้ง (ไม่งั้นมือจับทับเป็นแถบหนา); แก้จุดเป็นโหมดแยกแบบ Figma (`pointEdit` ใน DielineSVG; ผู้ใช้แจ้ง 9 ธ.ค. 2026 จุดที่มุมทับมือจับย่อขยาย): เลือก = มือจับย่อขยาย/หมุน/ลบอย่างเดียว, ดับเบิลคลิก = โหมดแก้จุด (มือจับจุด+แขนแทน + ป้ายคำแนะนำ), ในโหมดดับเบิลคลิก = เพิ่มจุด, Esc/Enter/คลิกที่ว่าง/เปลี่ยนการเลือก = ออก — ดับเบิลคลิกตรวจเองใน `startMove` (กดซ้ำชิ้นเดิม < 400 มส. ขยับ < 6 px `lastDown`) เพราะ pointer capture ตอนลากทำให้เบราว์เซอร์ไม่ส่ง click/dblclick; UI = แผงสไตล์ V2 เมื่อเลือกรูปร่าง: หัว "สไตล์รูปร่าง" (ข้อความ = สไตล์ตัวอักษร, รูป = สไตล์รูปภาพ), ปุ่มสไตล์บนแถบเปิดแท็บสไตล์เมื่อเลือกแต่รูปร่าง, หัวข้อ "การรวมรูปร่าง" สี่ช่อง ไอคอน `ShapeBooleanIcon` (ออกแบบเอง: สี่เหลี่ยม+วงกลม ส่วนที่ได้ = พื้นเขียว ขอบเข้ม ส่วนที่หาย = เส้นประ) ใช้ได้เมื่อ `canShapeBoolean` (≥ 2 ชิ้น รูปร่างทั้งหมด ไม่ล็อก) — เทสต์ `shapeBoolean.test`
- สไตล์เส้นขอบ `ShapeEl.dash`/`PathEl.dash` = `StrokeDash` (true ประยาว = ค่าเดิมของงานเก่า / 'short' ประสั้น / 'dot' จุด = ขีด 0 + ปลายมน; PROJECT_FILE_VERSION 37 + schema cloud `dash` boolean|short|dot; ผู้ใช้ขอ 8 ธ.ค. 2026): ระยะประจาก `dashNums` ชุดเดียว (SVG `dashAttr` / canvas `setCanvasDash` / blueprint `dashArray`) — ตัววาดใหม่ห้ามคำนวณเอง; UI = แถว "สไตล์" บนสุดของแผงสีเส้นขอบ V2 (`StrokeStyleRow` ผ่าน prop `topControls` ของ EditorColorPanel; ไม่มี/ทึบ/ประยาว/ประสั้น/จุด — เส้นตรงไม่มีปุ่มไม่มี; เลือกเส้นตอนยังไม่มีขอบ = ดำ 1 มม.; ความหนาเส้นขอบรูปทรง/เส้น/เส้นวาดในแผงนี้ต่ำสุดและเริ่มที่ `SHAPE_STROKE_MIN` 1 มม. (ขอบตัวอักษรยังเริ่ม 0) — ระยะประ/จุดปรับให้ถี่ขึ้นตามผู้ใช้ 8 ธ.ค. 2026)
- ขอบตรา `ShapeEl.edge` {kind scallop ลอน/zigzag ฟันเลื่อย/wave คลื่น, n จำนวน 6–80, depth % 10–100} (PROJECT_FILE_VERSION 35 + schema cloud `edge`; ผู้ใช้ขอ 8 ธ.ค. 2026 — ตรา "ใหม่!"/"ลด 20%"): `src/core/shapeEdge.ts` pure (ห้าม import artwork — artwork เรียกตอนวาด) `edgeRing` แบ่งเส้นรอบรูปฐานเป็นช่วงระหว่างมุม (หักเลี้ยว > 35°) ฟันจำนวนเต็มต่อช่วงจึงจบที่มุมพอดี แล้วดันออกตามแนวตั้งฉาก d·profile(t) (0 ที่ปลายฟันทุกชนิด → ต่อเนื่อง); `edgedShapeRing` (artwork) หดฐาน (`shapeBaseRing`) เข้า d ก่อน ยอดฟันจึงแตะกรอบ w×h เดิม (กรอบเลือก/snap ไม่เปลี่ยน); ตัววาดทุกทางใช้จุดชุดนี้: `edgedShapeD` (blueprint/ไฟล์ SVG/พื้นที่คลิก) · `drawShape2D` (canvas 3D/PDF/contour/เพลต) · `localRings` ของรวมรูปร่าง; UI = แผงสไตล์รูปร่าง V2 หัวข้อ "ขอบตรา" (ใต้การรวมรูปร่าง, รูปทรงชิ้นเดียวที่ไม่ใช่เส้น) ช่อง ไม่มี/ลอน/ฟันเลื่อย/คลื่น + แถบ จำนวนลอน/ความลึก; ไอคอน `ShapeEdgeIcon` = ตราวงกลมสร้างจาก `edgedShapeD` เดียวกัน (ค่าไอคอนต่อชนิด ให้ลอน/คลื่นต่างกันชัด) — เทสต์ `shapeEdge.test`
- เงา/เรืองแสงของรูปทรงและเส้นวาดเอง `ShapeEl.fx` / `PathEl.fx` = `ShapeFx` {kind drop/glow, color, dist/blur มม., angle องศา, alpha %} (`src/core/shapeFx.ts` pure; PROJECT_FILE_VERSION 38 + schema cloud `shapeFxSchema`; ผู้ใช้ขอ 9 ธ.ค. 2026 ข้อ 2 ของตารางสไตล์รูปทรง): ระยะเป็นมม. ไม่ใช่ % (รูปทรงมีทั้งชิ้นเล็กและพื้นหลังเต็มแผง), glow สี '' = ตามสีชิ้น (`shapeFxAutoColor`), ชิ้นที่มี `finish` ไม่วาดเงา (เพลตตาม alpha ทั้งชิ้น) — ค่าที่วาดจริงผ่าน `resolveShapeFx` ที่เดียว;
  ชั้นเงา = silhouette สีเดียวของชิ้น (`fxSilhouette`) เยื้อง/เบลอ/ทึบ อยู่ใต้ตัวชิ้น: SVG `shapeFxSVG` (filter `sfx-<id>` userSpaceOnUse เผื่อ `shapeFxReach`) ใช้ทั้ง `shapeSVG`/`pathSVG` (ไฟล์) และ blueprint (`decoInner` innerHTML สตริงเดียวกัน), canvas `drawShapeFx2D` ใน `drawShape2D`/`drawPath2D` (เบลอด้วยเงา canvas แบบวาดต้นแบบนอกภาพเหมือนเงาข้อความ → 3D/PDF/contour/เพลต);
  soft-proof แปลงสีเงา, designPalette นับสีเงา, รวมรูปร่างพก fx ของชิ้นล่างสุด; UI = แผงสไตล์รูปร่าง V2 หัวข้อ "เงาและแสง" (ใต้ขอบตรา ชิ้นเดียวที่ไม่ใช่รูเจาะ) ไม่มี/เงา/เรืองแสง ไอคอน `ShapeFxIcon` + สี · ระยะเยื้อง X/Y (เงา) · ความฟุ้ง · ความทึบ — เทสต์ `shapeFx.test`
- ขอบนอกแบบสติกเกอร์ `ShapeEl.outline` / `PathEl.outline` = `ShapeOutline` {width มม., color, width2?/color2? = สองชั้น} (shapeFx.ts; PROJECT_FILE_VERSION 39 + schema cloud `shapeOutlineSchema`; ผู้ใช้ขอ 9 ธ.ค. 2026 ข้อ 3 ของตารางสไตล์รูปทรง): `outlineRings` = วงที่วาด นอกสุดก่อน (extent นับจากขอบนอกของชิ้นรวมเส้นขอบ), ชิ้นที่มี `finish` ไม่วาด;
  วาดเป็น `silhouette(e, สี, extent)` (artwork.ts — ชุดเดียวกับชั้นเงา: เส้นหนาขึ้น 2×extent ทึบไม่ประ ข้อต่อมน = ระยะเท่ากันรอบรูปแบบขอบขาวสติกเกอร์) ใต้ตัวชิ้น: SVG `shapeOutlineSVG` (`shapeUnderSVG` = เงา+ขอบนอก ใช้ทั้ง shapeSVG/pathSVG และ blueprint) · canvas `drawOutline2D`; ลำดับ เงา → ขอบนอก → ตัวชิ้น และเงาคิดจากขอบนอกสุด (`outlineExtent` ทั้งรูปเงาและขอบเขต filter);
  ใช้ได้ทุกรูปทรงรวมเส้นตรง (เส้นหนาขึ้น ปลายมน) และเส้นวาดเอง ยกเว้นรูเจาะ; UI = หัวข้อ "ขอบนอก" ในแผงสไตล์รูปร่าง V2 (ใต้เงาและแสง) ไม่มี/ขอบเดียว/สองชั้น ไอคอน `ShapeOutlineIcon` + สี/ความหนาต่อชั้น 0.5–10 มม.; ขอบเดียวเริ่มขาว 2 มม. ยกเว้นพื้นแพ็กเกจสว่าง/ไม่มีสี (prop `paperColor`, `hexLuma` > 0.82) = เทาเข้ม, สองชั้นเริ่ม ขาว 2 + ink 1 — เทสต์ `shapeFx.test`
- ลายพื้นในรูปทรง `ShapeEl.pattern` / `PathEl.pattern` = `ShapePattern` {kind dots/stripes/grid/checker, color, size ระยะซ้ำ มม. 2–40, angle −90..90} (shapeFx.ts; PROJECT_FILE_VERSION 40 + schema cloud `shapePatternSchema`; ผู้ใช้ขอ 9 ธ.ค. 2026 ข้อ 5 ของตารางสไตล์รูปทรง): ใช้กับรูปทรงที่ไม่ใช่เส้น/path ปิด ไม่ใช่รูเจาะ (`hasPattern`);
  แผ่นลายจาก `patternTile` ชุดเดียว (มม.) → SVG `shapePatternDefSVG` (`<pattern>` userSpaceOnUse ยึดมุมซ้ายบนกรอบชิ้น translate+rotate — ใช้ทั้งไฟล์ blueprint ไอคอน) / canvas `canvasShapePattern` (แผ่นลายความละเอียดตามสเกล ctx ≤ 48 px/มม. + `CanvasPattern.setTransform`); ลำดับวาด สีพื้น/ไล่สี → ลาย → เส้นขอบ (`patternedSVG` / `drawPatterned2D` ผ่าน param `paint` ของ drawShapeBody/drawPathBody) ลายไม่ทับครึ่งในของเส้น;
  ชิ้นไม่มีสีพื้นมีแต่ลาย = ช่องระหว่างลายโปร่ง เงา/ขอบนอกคิดจากเส้นขอบเหมือนชิ้นไม่มีพื้น; blueprint วาดชิ้นที่มีลายด้วยสตริง `shapeSVG` เดียวกับไฟล์; soft-proof/designPalette/รวมรูปร่างพกสีลาย; UI = หัวข้อ "ลายพื้น" ในแผงสไตล์รูปร่าง V2 (ใต้ขอบนอก) ไม่มี/จุด/ริ้ว/ตาราง/หมากรุก ไอคอน `ShapePatternIcon` (วาดจาก shapePatternDefSVG) + สีลาย · ขนาดลาย · มุมลาย (zeroMark); สีเริ่มตัดกับพื้นชิ้น `patternDefaultColor`, ริ้วเริ่ม 45° — เทสต์ `shapeFx.test`
- รูปทรงเจาะทะลุ/หน้าต่างไดคัท `ShapeEl.cutout` / `PathEl.cutout` (รูปทรงที่ไม่ใช่เส้น + path ปิด; PROJECT_FILE_VERSION 36 + schema cloud `cutout`; ผู้ใช้ขอ 8 ธ.ค. 2026): `src/core/cutouts.ts` pure — `applyCutouts(dieline, decos)` post-process แบบ `applyVents`: เส้นรอบรูปจาก `decoRings` (วงนอกสุดเท่านั้น) → `Panel.holes` (3D เป็นรู) + segment 'cut' (blueprint/PDF/DXF/SVG) เฉพาะเมื่อผลิตได้: ทั้งรูในแผงเดียว (`cross`), ห่างเส้นรอบแผง (ขอบตัด+รอยพับ) และรูอื่น ≥ `CUTOUT_MARGIN` 3 มม. (`edge`/`overlap`), ด้านสั้น ≥ `CUTOUT_MIN` 3 มม. (`small`) — ไม่ผ่าน = ไม่ตัด คืนสถานะให้ UI;
  App: `baseDieline` → `dieline` ผ่าน applyCutouts เฉพาะกล่อง/นามบัตร (`cutoutAllowed` = box ไม่ใช่สติกเกอร์) memo ตาม JSON ของชิ้นที่เจาะเท่านั้น; ชิ้นเจาะไม่พิมพ์หมึก — ตัววาดลายทุกทางกรองด้วย `isInked` (artwork.ts: ไม่ซ่อน + ไม่เจาะ) รวม 3D texture/finish maps/designPalette/ใบสเปก/`printsCmyk` — ตัววาดใหม่ต้องใช้ `isInked` ด้วย;
  blueprint: แผงวาดเป็น path + รู evenodd (`panelD` — สีพื้น/กระดาษ/ฟิล์มใส/clip รูปพื้นเว้นรูจริง รวมช่องระบาย/หน้าต่าง display-box), ชิ้นเจาะ = `CutoutBody` (เจาะได้ = พื้นที่คลิกใส, ไม่ได้ = เส้นประแดง) + ชั้น `g.cutout-holes` ลายทแยงทับลายใต้รู (prop `cutouts` = สถานะจาก App);
  UI = แผงสไตล์รูปร่าง V2 หัวข้อ "ไดคัท" พิมพ์/เจาะทะลุ (ไอคอน `CutoutIcon` แผงเขียว + หัวใจหมึก/หัวใจรูลายทแยงขอบประ) + ข้อความสถานะ; เลือกเจาะ = ล้าง `finish` — เทสต์ `cutouts.test`
- V2 แผงสไตล์ (`V2StylePanel` ใน App, EditorTool `'style'`, ปุ่ม "สไตล์" บนแถบเครื่องมือ → `onStyle`; ✕ กลับแถบตกแต่ง — ดีไซน์ผู้ใช้ 3 ธ.ค. 2026): แท็บ สไตล์ = ช่องเอฟเฟกต์ `TEXT_FX_KINDS` (ตัวอย่าง `V2FxPreview` ขนาดเท่ากัน; ตาราง `.v2-ts-grid` ช่อง 80×80 คงที่ทุกภาษา (ผู้ใช้ขอ 9 ธ.ค. 2026; space-between ช่อง/แถวห่าง 4.5 ในแผง 249px — แผงสไตล์รูปร่างใช้ช่องชุดเดียวกัน) + ป้ายอังกฤษสั้น `V2_TILE_EN` ให้อยู่บรรทัดเดียว ~66px ชื่อเต็มใน title/aria-label — ภาษาอังกฤษเคยดันช่องจนแผงล้น ผู้ใช้แจ้ง 7 ธ.ค. 2026) + ค่าตามชนิด (ระยะเยื้องโชว์เป็น X/Y แปลงกลับเป็น dist/angle) + ตัวอักษรโค้ง (ความโค้ง = curve/300 ×100 แสดงเป็นตัวเลขไม่มี % (ผู้ใช้ขอ 4 ธ.ค. 2026); แถบ −100..100 มีขีด+เลข 0 ตรงกลาง และดูดเข้า 0 ภายใน ±2% — `V2Slider` prop `zeroMark`, ผู้ใช้ขอ 4 ธ.ค. 2026; `V2Slider` ทุกตัวหน้าตาเดียวกับแถบความทึบแสงของแผงสี (ราง 4 ปุ่ม 12 เติมสี `--from`..`--to` — ช่วงคร่อม 0 แบบ zeroMark เติมจาก 0; ผู้ใช้ขอ 9 ธ.ค. 2026) และลื่นด้วย `useSmoothSlider` หลักเดียวกับ `SmoothRange` — ค่าร่างทันที แก้งานเฟรมละครั้ง ส่งค่าสุดท้ายตอนปล่อย pointerup/keyup/blur); แท็บ การพิมพ์ = `BaseEl.finish` ปั๊มนูน/จม (+สีชิ้น) · ฟอยล์โรสโกลด์/ทอง/เงิน · Spot UV (กดซ้ำ = ยกเลิก) + หมายเหตุเพลต/ตัวอักษรเล็ก; ปุ่ม AA/••• ยังเปิดแถบปรับแต่งเดิม (`v2Advanced`); แผงเลเยอร์ V2 มีหัว "เลเยอร์" + ✕ กลับแถบตกแต่งเช่นกัน (`EditorLayersPanel` prop `onClose`); แผงสี V2 (`v2Tool` color) = สีรูปร่าง/สีตัวอักษร/สีเส้นขอบ: หัว + ✕ → ความทึบแสง → ความหนา (เส้นขอบ, มม., prop `controls`) → หัวข้อ `swatchTitle` → สีรุ้ง+ · ไม่มีสี · ดูดสี (วงเทาอ่อน + ขอบเทาบาง ไอคอน lucide `Pipette` สี ink ตามดีไซน์ 9 ธ.ค. 2026) + **ทุกสีที่ใช้อยู่บนแบบ** (prop `colors` = `usedColors` จาก `designPalette(…, sort: 'order')` ไม่รวมสีฝา, ลำดับคงที่: สีพื้นแพ็กเกจ แล้วชิ้นตามลำดับที่ใส่ — ใบสเปกยังเรียงใช้บ่อยก่อน — ผู้ใช้ขอ 4 ธ.ค. 2026; แผงเติมสีพื้นหลังเช่นกัน; ไล่สีที่ใช้อยู่เป็นวงไล่สีในแถวเดียวกันตามลำดับที่พบ = `designPalette(...).paints` (string | GradientDef, ไล่สีเทียบซ้ำด้วย `gradKey`, จุดสีของไล่สีไม่แยกเป็นวงทึบ, ไล่สีพื้นแพ็กเกจแทนวงสีพื้น) กดแล้วใช้ไล่สีชุดนั้นผ่าน `onGradientChange` — แผงไม่มี onGradientChange (สีเส้นขอบ) ซ่อนวงไล่สี) → สีแนะนำ `BG_SUGGESTED_COLORS` (พับเหลือ 4 แถวบน `SUGGESTED_COLLAPSED` 20 สี หัว "สีแนะนำ" เป็นปุ่มลูกศรกาง/พับ ไม่จำข้ามรอบ — ผู้ใช้ขอ 9 ธ.ค. 2026); แถบความทึบ/ความหนาสไตล์เดียวกับ `.v2-slider-pop` (ราง 4px + `--fill`)
- ไล่สีหลายจุด `GradientDef.stops` {color, at 0..1, alpha?} (PROJECT_FILE_VERSION 31 + schema cloud `stops` 2–8; ผู้ใช้ขอ 4 ธ.ค. 2026): ไม่มี stops = from@0→to@1 ทึบแบบเดิม;
  ปลายสองข้างยึด from/to เสมอ (`gradStops` เขียนทับสีจุดแรก/สุดท้าย — V1/AI/fx ที่แก้ from/to ตรง ๆ ไม่หลุด), `gradWithStops` เรียง+ตั้ง from/to และเก็บแบบไม่มี stops เมื่อเหลือสองจุด 0/1 ทึบ;
  ตัววาดทุกทางใช้ helper ชุดเดียว `gradStopsSVG` (stop-opacity) / `addGradStops` (rgba) / `gradCss` (ตัวอย่าง UI) — ห้ามเขียน stop เอง; soft-proof/designPalette ไล่ทุกจุด;
  การ์ดไล่สี V2 (EditorColorPanel): แถบลายหมากรุก + จุดสีสี่เหลี่ยมลากได้ (คลิกแถบ = เพิ่มจุดสีกลางทาง `gradColorAt`, ลูกศร/Delete) → Gradient + (เพิ่มกลางช่วงกว้างสุด) → แถวจุด สี·HEX·ความทึบ %·− (เหลือ 2 จุดลบไม่ได้) → Style 4 ไทล์ภาพตัวอย่างคงที่เขียว→ขาวตามดีไซน์ (ไม่ใช่สีของงาน; ที่เลือก = วงกรอบเขียวห่างรอบไทล์) → มุม (linear) / มุมเริ่ม (angular)
  ชนิดไล่สี `GradientDef.kind` 'angular' | 'diamond' (PROJECT_FILE_VERSION 32 + schema cloud `kind`; `gradKind`/`gradWithKind` — linear/radial ยังเก็บแบบเดิมไม่มี kind; ผู้ใช้ขอ 4 ธ.ค. 2026):
  วาดจาก "กรอบหน่วย" [0,1]² ของชิ้น (ยืดตามสัดส่วนชิ้นแบบ objectBoundingBox) ด้วยสูตรเดียว `gradBoxT` (angular = ตามเข็มจากด้านบนเริ่มที่ angle, diamond = |x|+|y| แตะกึ่งกลางขอบที่ t=1);
  SVG (blueprint/ไฟล์) = `<pattern>` เวกเตอร์ `gradBoxContentSVG`: diamond สี่ส่วน linearGradient (ตรงเป๊ะ), angular ลิ่มสีทึบ 144 ชิ้น — ทั้งคู่ shape-rendering crispEdges กันรอยต่อ antialias;
  canvas (3D/PDF/contour/เพลต) = ภาพ 512² แคช → `gradBoxPattern` (CanvasPattern.setTransform); ข้อความใช้กรอบ `textGradBox` (+ `runAffine` สำหรับอักษรโค้ง) — Affine แบบ DOMMatrix, `affMul`
  ไล่สีพื้นแพ็กเกจ `Project.fillGrad` (PROJECT_FILE_VERSION 33 + schema cloud `fillGrad` + `CloudProjectDocumentV1`; ผู้ใช้ขอ 4 ธ.ค. 2026): แผงเติมสีพื้นหลัง V2 ใช้การ์ดไล่สีเดียวกับสีรูปทรง (`gradient`/`onGradientChange` → `changeFillGrad`);
  มีค่า = `fillColor` เป็นสีต้นทาง (from) เสมอ — ทางที่รู้จักแค่สีเดียว (ซีลถุง, ไวต์อิงก์, ภาพย่อแผ่นสติกเกอร์) ยังได้สีใกล้เคียง; เลือกสีทึบ/ไม่มีสี/AI ตั้งสี-รูปพื้น = ล้างไล่สี (`setSolidFill`);
  คลุม "กรอบทุกแผง" `panelsBBox` ทั้งแผ่นแบบรูปพื้น (ไม่ใช่ต่อแผง; ภาชนะ/ถุง = ทั้งแผ่นฉลาก) ทุกชนิดแบบ objectBoundingBox: SVG `fillGradSVGDef` (gradientTransform/patternTransform — blueprint + `fillSVGLayer` ของไฟล์),
  canvas `fillGradPaint` (ภาพกรอบหน่วยชุดเดียวกับ angular/diamond — `gradBoxT` รองรับ linear/radial ด้วย) ใน `drawFill`/`renderArtworkCanvas` base/texture ภาชนะ-ถุง;
  PDF: ไล่สีพื้นอยู่ในภาพลาย 300 dpi (renderArtworkCanvas วาดแม้ไม่มีลาย) และไม่ส่งเลเยอร์สีพื้นเวกเตอร์ทึบ; thread แบบ fillImage ทุกจุด (snapshot/sameSnap/sync/flushInto/openProject/soft-proof/designPalette/ใบสเปก)
  ไลบรารีลาย (แผงเทมเพลต) V2 ตั้ง "สีลาย" ด้วย `EditorColorPanel` ชุดเดียวกัน (ทุกสีที่ใช้ + สีแนะนำ + ป๊อปอัปเลือกสี; V1 ยัง ColorField — ผู้ใช้ขอ 9 ธ.ค. 2026);
  ตัวเลือกสีทึบ `SolidColorBody` + การวาง/ปิดป๊อปอัป `usePopoverPlacement` (EditorColorPanel.tsx) ใช้ร่วมแผงสีและ `ColorDotPicker` = จุดสีในแผงสไตล์ (`V2ColorDot`: สีเงา/ขอบนอก/fx ข้อความ — แท็บ "สี" อย่างเดียว ไม่ใช่ input color ของเบราว์เซอร์; ผู้ใช้ขอ 9 ธ.ค. 2026);
  ป๊อปอัปเลือกสี `.v2-color-popover` portal ไปที่ body (ไม่อยู่ใต้ `.editor-v2` จึงไม่ได้ตัวแปร `--v2-*`) — โหมดมืดเขียนสีตรงใน `[data-theme='dark'] .v2-color-popover` ท้าย editor-color-panel.css (ผู้ใช้ขอ 4 ธ.ค. 2026)
- เอฟเฟกต์ข้อความ `TextEl.fx` (`src/core/textFx.ts`, pure): drop/background/hollow/splice/double/echo/glow/long — `textFxPlan` แปลงเป็นชั้น
  (กล่องพื้นหลัง → ชั้นใต้ตัวอักษร เยื้อง/เบลอ/ทึบ → ตัวอักษร) แล้วตัววาดทุกทางวาดตามรายการเดียว: `textInnerSVG` (artwork.ts)
  ใช้ทั้ง blueprint (DielineSVG ผ่าน innerHTML) และไฟล์ SVG; `drawText2D` (canvas → 3D/PDF/ไดคัทตามรูป/หมึกขาว) เบลอด้วยเงา canvas
  แบบวาดต้นแบบนอกภาพ (ไม่ใช้ ctx.filter) — เพิ่มเอฟเฟกต์ใหม่ = เพิ่มเคสใน `textFxPlan` เท่านั้น อย่าเขียนแยกต่อตัววาด;
  ค่าเก็บเป็น % ขนาดฟอนต์, เส้นไม่บางกว่า `MIN_PRINT_LINE_MM`; `shadow: true` เดิม parse เป็น `{ kind: 'drop' }`;
  สีของ fx ต้องผ่าน soft-proof (`proofTextFx`) และ schema cloud (`textFxSchema`); fx.color '' = อัตโนมัติจากสีตัวอักษร (`textFxAutoColor`)
  ตำแหน่งตัวอักษรมาจาก `textRuns` ชุดเดียว (ตรง = ทีละบรรทัด, เว้นระยะ `TextEl.ls` หรือโค้ง = ทีละ grapheme ผ่าน Intl.Segmenter
  ให้สระ/วรรณยุกต์ไทยไม่หลุดจากพยัญชนะ); ไล่สีตัวอักษร `TextEl.grad` = `TEXT_GRAD_PAINT` ในแผน → ตัววาดแทนเป็น gradient
  (ชั้นเบลอใช้สีแรก เพราะเงา canvas เป็นสีเดียว); อักษรโค้งมี transform ต่ออักษร → ไล่สีต่ออักษรผ่าน `runGradGeom`
  (ทั้ง SVG userSpaceOnUse และ canvas ตีความ gradient ตาม transform ของตัวที่วาด); PROJECT_FILE_VERSION 18
- งานพิมพ์พิเศษต่อชิ้น `BaseEl.finish` (`src/core/finish.ts`, pure: `FINISHES` ฟอยล์ทอง/เงิน/โรสโกลด์, Spot UV, ปั๊มนูน/จม):
  ไฟล์ส่งออกได้เพลตสี spot แยกต่อชนิด (ชื่อ `def.spot` เช่น Foil_Gold/Spot_UV) — PDF: `dielinePDFBytes` อาร์กิวเมนต์ `spots`
  (Separation + OCG ชื่อเดียวกัน + ExtGState `/GSop` overprint, อยู่เหนือลายใต้เส้นตัด), SVG: เลเยอร์ต่อชนิด; เส้นเพลต trace จาก alpha
  ของชิ้น (`renderArtworkAlpha` → `traceWhiteInk(m, 0)`, `finishPlatesForExport` ใน App, แผ่นสติกเกอร์วางซ้ำผ่าน `placePoint`);
  **ฟอยล์ไม่พิมพ์ CMYK** (`printsCmyk`) → `renderArtworkCanvas(..., 'print')` และเลเยอร์ artwork ของ SVG ข้ามชิ้นฟอยล์;
  พรีวิว: blueprint `FinishLook` (DielineSVG: ฟอยล์ = mask alpha + ไล่แสงโลหะ, UV = แถบเงา, ปั๊ม = ฟิลเตอร์ไฮไลต์/เงา —
  สี่เหลี่ยมที่มี mask ต้อง pointerEvents none เพราะ mask ไม่ตัดพื้นที่คลิก; ปั๊มนูน/จม = bevel ด้านในเส้นรอบรูป (เส้นเงา/ไฮไลต์บางชิดขอบ
  ไม่ลอยห่างตัว; นูนมีเงาแคบชิดขอบนอกขวาล่าง, จมมีเงาสะท้อนจางบนพื้นแอ่ง) ความกว้างจำกัดเป็นมม. ไม่ขยายตามขนาดชิ้น;
  3D `reliefDepth` ไหล่/ผนังลาดจากขอบเข้าด้านในทั้งนูนและจม (นูน ~0.2, จม ~0.15 มม.) + พื้นแอ่งปั๊มจมด้านน้อยลงผ่าน ORM), canvas `drawDecoPreview`/`drawSilhouette`
  (ฟอยล์ = รูปทรงสีโลหะ; ใบสเปก/ภาพย่อ/texture 3D), 3D `useFinishMaps` → roughness/metalness map (G/B) + แผนที่ความสูง
  ที่แปลงเป็น normal map บน CPU (`heightToNormal` — bumpMap ของ three คำนวณความชันจากพิกเซลจอ เส้นนูนบางมองเฉียงเป็นขั้นบันได/จุด)
  พิกัดเดียวกับ texture ลาย (configure flipY/repeat ต้องตรงกัน; flipY กลับเครื่องหมายแกน v) ใช้ใน Viewer3D/VesselViewer3D/PouchViewer3D
  ผ่าน `finishMaterialProps`; option `relief` วาดรอยนูนของตัวบรรจุภัณฑ์เองลงแผนที่เดียวกัน (ซิปล็อกถุง `zipRelief`);
  PROJECT_FILE_VERSION 19
- ระยะตัดตก `Project.bleed` (มม. 3–10 ครึ่งมม., `clampBleed`; ไม่ใส่ = `BLEED_MM` 3, เก็บเฉพาะเมื่อ ≠ 3; PROJECT_FILE_VERSION 29 + schema cloud `bleed`):
  นิยามตามผู้ใช้ (26 พ.ย. 2026) = **เส้นรอบชั้นใน** ร่นจากเส้นรอบนอกของแผ่น (เส้นตัดขอบนอก) เข้ามา bleed มม. ทุกด้าน — เขตที่เครื่องตัดอาจตัดโดน
  ไม่ควรวางกราฟิก/ข้อมูลสำคัญ; **ไม่ขยายขนาดแผ่น/ไฟล์** และสีพื้น/รูปพื้นยังเต็มแผงถึงเส้นตัดตามเดิม (รุ่นแรกที่ขยายสีพื้นออกนอกเส้นตัดถูกถอนแล้ว);
  เป็นเส้นไกด์บน blueprint/ไฟล์ SVG เท่านั้น (`computeGuides(d, bleed)` → `offsetPolyline(chain, −bleed)` แล้ว `trimBleed` เก็บจุดในเนื้อที่ห่างขอบนอกทุกเส้น ≥ bleed —
  ลิ้น/แผงแคบกว่า 2·bleed จึงไม่มีเส้น); ช่องตั้งค่าท้ายโมดูลพื้นหลังแพ็กเกจ (V1 แท็บตกแต่ง / V2 แผง "เติมสีพื้นหลัง" ตามดีไซน์ผู้ใช้ 2 ธ.ค. 2026: ✕ กลับแถบตกแต่ง (`EditorColorPanel` prop `onClose`), สีที่บันทึก ≤4 + สีแนะนำ `BG_SUGGESTED_COLORS`, สวิตช์แสดงพื้นที่ระยะตัดตก = `showGuides`, ระยะตัดตก −/+ ทีละ 0.5 + พิมพ์ค่าได้ (`BleedInput` ใน App: ยืนยันเมื่อ Enter/ออกจากช่อง ผ่าน `clampBleed` ปัดครึ่งมม. ในช่วง 3–10, Esc/ไม่ใช่ตัวเลข = คืนค่าเดิม, ลูกศรขึ้น-ลง ±0.5; ผู้ใช้ขอ 4 ธ.ค. 2026), ปุ่มเพิ่ม/เปลี่ยนรูปพื้นหลัง — มีรูปแล้วแผงครอปเดิมโผล่ใต้แผงผ่าน `bgFloatEl`; ปรับแล้วเปิดเส้นไกด์ให้);
  เส้นไกด์ (`showGuides`) เปิดเป็นค่าเริ่มต้นทุกบรรจุภัณฑ์ — ปิดแล้วจำในเบราว์เซอร์ `packit-show-guides` (ไม่ใช่ค่าของงาน)
- `src/core/guides.ts` — `computeGuides(dieline)`: safe = inset ต่อแผง; bleed = polyline ต่อเนื่องร่นเข้าจาก "เส้นตัดขอบนอก" จริง (segments kind cut → ทดสอบฝั่งเนื้อวัสดุด้วย outline แผง, ร่องผ่าที่มีเนื้อสองฝั่งตกไป) ไม่ใช่ offset ทีละแผง (แบบเดิมได้เส้นซ้อนกลางแผ่น/หยุดที่รอยต่อกาว)
- `src/core/softProof.ts` + `src/components/useSoftProof.ts` — soft-proof CMYK บน blueprint (ปุ่ม "ดูสีแบบพิมพ์" ท้ายแถบเครื่องมือซ้ายบน ผ่าน prop `toolsExtra`, state ไม่จำข้ามรอบโดยเจตนา; V2 ปุ่ม `.v2-proof` ตอนเปิดสลับเป็นไอคอนพื้นเขียว `proof-active.svg` — ผู้ใช้ขอ 9 ธ.ค. 2026; โหมดมืด (state `dark` ของ App) ใช้ `proof-dark.svg` พื้น/ขอบจุด #203840 = --v2-paper มืด เพราะไฟล์ Figma พื้นขาวทึบ; ชิปเครดิตแถบบน `.v2-credit-chip` โหมดมืดพื้น --v2-paper — ผู้ใช้แจ้ง 9 ธ.ค. 2026): ส่ง "สำเนา" ลาย/สีพื้น/รูปที่แปลงสีแล้วเข้า DielineSVG เท่านั้น — callback ของ blueprint อ้าง id/ค่าตัวเลข จึงแก้ไขระหว่างพรีวิวได้โดยสีจำลองไม่หลุดลงงาน/ไฟล์ส่งออก; รูปแปลงผ่าน canvas แบบ async + แคช. ใช้ 3D LUT 17³ ใน `src/core/cmykProofLut.ts` = **ไฟล์ที่ถูก generate** โดย `scripts/build-cmyk-lut.py` (Pillow/LittleCMS: sRGB→CMYK→sRGB relative+BPC แล้วแก้ gray balance ให้เทา/ขาว/ดำคงเดิม) — อย่าแก้ตรง ๆ; เปลี่ยน profile โรงพิมพ์ได้ด้วย `python scripts/build-cmyk-lut.py path.icc` (ค่าเริ่มต้น RSWOP.icm ของ Windows). สูตร RGB→CMYK ตรง ๆ ใน pdf.ts ใช้จำลองไม่ได้เพราะแปลงกลับได้ค่าเดิมเป๊ะ
- ความละเอียดลายใน PDF/AI เลือกตอนส่งออก (ผู้ใช้ขอ 9 ธ.ค. 2026): `src/core/exportDpi.ts` pure — พิมพ์ค่าเองได้ `EXPORT_DPI_MIN`..`EXPORT_DPI_MAX` 72..1200 (`clampExportDpi` ปัดจำนวนเต็ม) ค่าเริ่มต้น 150 (ผู้ใช้เปลี่ยนจาก 300 9 ธ.ค. 2026) จำในเบราว์เซอร์ `packit-export-dpi-v2` (เปลี่ยนคีย์ตอนเปลี่ยนค่าเริ่มต้น ให้เริ่มที่ 150 ทุกคน) (ไม่ใช่ค่าของงาน ไม่ขึ้น PROJECT_FILE_VERSION); `effectiveExportDpi` ลดเองเมื่อภาพเกินเพดาน canvas (`MAX_CANVAS_SIDE` 16384 / `MAX_CANVAS_AREA` 100M px — คิดจากแผ่นสติกเกอร์ทั้งแผ่นเมื่อมี); UI `.export-dpi` เหนือรายการไฟล์ในแผงส่งออก (V1/V2 ชุดเดียว) ตามดีไซน์ผู้ใช้: ป้าย "ความละเอียด" ซ้าย + ช่อง `DpiInput` (Enter/ออกจากช่อง = ยืนยัน, Esc คืนค่าเดิม, ลูกศร ±10 / Shift ±100) + "DPI" ขวา + ขนาดภาพ px และข้อความเมื่อถูกลด/ต่ำกว่า 150/เกิน 300; `downloadPDF` (PDF + .ai) ใช้ `exportArtDpi()` — SVG/DXF/ใบสเปกไม่ใช้ค่านี้
- `src/core/imageDpi.ts` + `src/components/useImageDpi.ts` — เตือนรูปความละเอียดต่ำ: dpi = พิกเซลจริงของรูป ÷ ขนาดที่วาดจริง (สูตรเดียวกับ `drawImageFit`: cover×cropZoom/contain/stretch; รูปพื้นใช้ `fillImageRect`) — <150 dpi = ป้ายแดงบนรูปใน blueprint (`LowResBadge` สูงคงที่ ~11px บนจอ, ไม่ไปถึงไฟล์ส่งออก) + สรุปในแท็บส่งออก; รูปที่เลือกโชว์ dpi ในแผง (เขียว ≥300 / เหลือง / แดง); ข้าม SVG (เวกเตอร์) และลายจากไลบรารี (preset)
- รูปทรงสติกเกอร์พื้นฐาน (`StickerBasicShape`: rect มุมมน (ค่าเริ่มต้น)/square/ellipse/hexagon/star/heart) — `stickerOutline` ใน templates/sticker.ts
  พอดีกรอบ W×H (ปรับกว้าง/สูงจากช่องขนาด) มุมทุกมุมมนด้วย `fillet` ส่วนโค้งวงกลมจริง ≥1 มม. (โค้งกำลังสองที่จุดยอดได้รัศมียอดแค่ ~0.1×ระยะขา
  → ตัวตรวจไดคัทจับเป็นมุมหักศอก); ดาว/หกเหลี่ยมมนแล้วยืดกลับเต็มกรอบ; หัวใจ = สองวงพู + เส้นสัมผัสลงปลาย มนปลาย/ร่องด้วยวงแตะ
  (รัศมีเผื่อการยืดสองแกน); App เลือก `generateSticker(box, shape)` ตาม `stickerCut.shape` (contour ที่ยังไม่เสร็จ = rect); PROJECT_FILE_VERSION 15
- `src/core/stickerContour.ts` + `stickerPreflight.ts` (pure) — สติกเกอร์ 'ไดคัทตามรูป' + ตรวจไฟล์ตามข้อจำกัดผลิต
  (อิงเงื่อนไขโรงพิมพ์สติกเกอร์ไดคัท เช่น Lalapix: `STICKER_RULES` ห่างเส้นตัด/เผื่อสี ≥1 มม., ระหว่างเส้นตัด ≥2, ช่องเจาะ ≥2, รัศมีโค้ง ≥0.5):
  alpha ของลาย (`renderArtworkAlpha`, ไม่รวมสีพื้น) → อุดรู → ขยาย (มีขอบขาว) หรือหดเข้าเนื้อ 1 มม. (ไม่มีขอบขาว = สีเลยเส้นตัดเอง)
  → closing/opening ลบมุม → อุดรูอีกรอบ (ลบมุมเชื่อมช่องแคบปิดเป็นโพรง) → เบลอแล้วเดินเส้นที่ 0.5 (marching squares) → ลดจุด + Chaikin; ห้ามเดินเส้นบน mask ขาวดำตรง ๆ
  (ได้ขั้นบันไดพิกเซลที่ตัวตรวจเองจับเป็นมุมหักศอก — เทสต์ `contour ที่ N px/มม. ผ่านกติกามุมโค้ง` กันไว้)
  คำนวณใน Web Worker (`stickerContour.worker.ts` ผ่าน `useStickerContour`) เพราะ distance transform หนักหลายร้อย ms;
  ตั้งค่า `Project.stickerCut` เก็บเฉพาะเมื่อ ≠ ค่าเริ่มต้น (`storedStickerCut`; thread แบบเดียวกับ `vents`, PROJECT_FILE_VERSION 9)
- `src/core/stickerSheet.ts` (pure) — แผ่นสติกเกอร์หลายดวง A6/A5/A4/A3/กำหนดเอง (`stickerCut.sheet` + `sheetW/sheetH`, ขอบแผ่น `sheetMargin` ค่าเริ่มต้น 5; `resolveStickerSheet` — memo ใน App เพราะแผ่นกำหนดเองสร้าง object ใหม่ทุกครั้ง): ออกแบบดวงเดียว แล้ว
  `layoutStickerSheet` เรียงซ้ำจากกรอบเส้นตัด (`cutBox`, ไม่ใช่แผ่นออกแบบ) เว้นระยะห่างระหว่างดวง `stickerCut.sheetGap` (ค่าเริ่มต้นและขั้นต่ำ
  `SHEET_GAP` 2 มม. ตามโรงพิมพ์ ถึง `SHEET_GAP_MAX`; PROJECT_FILE_VERSION 20)/ขอบ 5 มม. หมุน 90° ถ้าได้มากกว่า;
  `placePoint`/`placePath`/`placementSVG` = transform ชุดเดียวกันทุกที่ (พรีวิว/SVG/PDF/DXF) → `sheetDieline` ใช้ส่งออก;
  ลายต่อดวงคลิป `artClipBox` (กรอบเส้นตัด + ครึ่งของ SHEET_GAP = เผื่อสี 1 มม. คงที่ ไม่ขยายตามระยะห่างที่ตั้ง); blueprint ยังแก้ไขดวงเดียว
  โหมดกำหนดจำนวน (`stickerCut.perSheet`): `fitScaleForCount` binary search ตัวคูณขนาดใหญ่สุดที่ได้ ≥ n ดวง
  (ลาย×k + 2·ขอบขาว — ขอบขาวไม่ย่อตาม; ตามรูปเผื่อ 0.6 มม. เพราะ trace เส้นใหม่คลาดได้) แล้ว `scaleDecos` + ตั้ง W/H
  (ล็อกช่อง W/H); แก้ลายทีหลังไม่ย่อเองอัตโนมัติ — โชว์ "ได้ X จาก N" + ปุ่มจัดขนาดใหม่. สติกเกอร์เล็กสุด 10 มม.
  (`parseSpec` clamp ตาม template) — กล่องยัง 30
- วัสดุสติกเกอร์ฟิล์มใส (`Material.clear`, `Material.underbase`: sticker-pp-clear / sticker-pp-clear-white):
  3D วาด texture โปร่งใส + `inkOnClearFilm` (ไม่รองขาว: ความทึบหมึกตามความเข้ม ขาว≈ใส; รองขาว: ทึบตามลาย) + แผ่นรองสีเข้มด้านหลัง;
  blueprint ลายหมากรุกใต้แผง (`clearFilm`); ไฟล์ส่งออกของรองขาวมีเลเยอร์ White (`whiteInk.ts`: trace จาก alpha ลาย
  เก็บรูในตัวอักษร หดเข้า 0.1 มม., มีสีพื้น → เต็มรูปทรงดวง) — PDF เป็นสี spot Separation ชื่อ White (`dielinePDFBytes` อาร์กิวเมนต์ white),
  SVG เป็นเลเยอร์ White fill-rule evenodd; ตรวจไฟล์เตือนลายสีอ่อนบนใสไม่รองขาว (`clear-light`, `lightRatio` จาก `renderArtworkAlpha`)
  หมายเหตุ: ข้อความ SVG (`dominant-baseline=central`) กับ canvas (`textBaseline=middle`) ต่างกัน ~0.03em —
  ชั้น White ใน SVG จึงเหลื่อมข้อความเล็กน้อย; PDF ตรงเป๊ะเพราะลายกับขาว raster จาก canvas เดียวกัน
- กระดาษนามบัตร `card-*` (อาร์ตการ์ดด้าน/เงา, คอตตอน 600, ลินิน, มุก, ดำ — `isCardMat`, `CARD_STOCK_IDS` = card-* + กระดาษกล่องเดิม,
  ค่าเริ่มต้น `DEFAULT_CARD_MAT`; โชว์เฉพาะงานนามบัตร ไม่ปนวัสดุกล่อง; boxSpec sanitize บังคับคู่ card↔card-*) + สติกเกอร์อาร์ตมัน/คราฟท์/
  เท็กซ์เจอร์/เมทัลลิกเงิน/โฮโลแกรม: `Material.surface` (felt/linen/kraft/holo/pearl, `src/core/paperSurface.ts` pure) → 3D
  `paperGrain` นูนต่ำบนแผนที่เดียวกับปั๊ม (`useFinishMaps` option `grain`; ปั๊มจมอัดเนื้อในแอ่งให้เรียบ), holo/pearl = `paintHolo` เป็นพื้น
  texture; `Material.inkMultiply` (ดำ/คราฟท์ ไม่มีหมึกขาว) วาดหมึกแบบ multiply ยกเว้นฟอยล์; blueprint `StockUnderlay` (prop `stock`)
  สีกระดาษ + ลาย pattern ใต้แผง (พรีวิวเท่านั้น); SceneLighting มีแผงสะท้อนหน้า-ล่าง-ซ้ายให้แผ่นแบนหันหน้ากล้อง (ฟอยล์/เงิน) ไม่ดำ
  (environment มีแค่แผงไฟ — เอียงแผ่นจนสะท้อนพ้นแผง ผิวโลหะยังมืดลงได้)
- แบนเนอร์/โปสเตอร์ในหมวดนามบัตร (ผู้ใช้ขอ 9 ธ.ค. 2026): template `banner`/`poster` (`src/core/templates/printMedia.ts`, แผงเดียว id ตามชื่อ ไม่มีพับ) — App: `isCard` = นามบัตร+แบนเนอร์+โปสเตอร์ (แผ่นพิมพ์แบนบนกระดาษ card-*, ไม่มีพับ/ความจุ/ช่อง D), `isBusinessCard` = นามบัตรเท่านั้น, `mediaId`/`isBanner`;
  **แบนเนอร์ = โซเชียลมีเดีย** ขนาดเป็นพิกเซล: เรขาคณิตยังเป็นมม. `BANNER_PX_PER_MM` 4 (1 px = 0.25 มม.), ช่องกว้าง/สูงแสดง px, ป้ายขนาด `W 1080 px` (`convertLabelNumbers` ข้ามป้ายที่ลงท้าย " px"), ไม่มีวัสดุ/หน่วย/จำนวนต่อแผ่น/กระดาษใต้แผง, แผงส่งออกมีแค่ PNG/JPG (`downloadBannerImage` ที่ `BANNER_DPI` = พิกเซลพอดี ลายแบบพรีวิว); ขนาดสำเร็จรูป `BANNER_PRESETS` (โพสต์ 1080², 4:5, สตอรี่, แนวนอน 1200×630, YouTube, ปกเพจ/X);
  **โปสเตอร์ = งานพิมพ์** มม. `POSTER_PRESETS` A4–A1 + แนวตั้ง/นอน (`changeSize` ตั้งกว้าง+สูงพร้อมกัน), กระดาษ card-* ส่งออกชุดเดียวกับนามบัตร (PDF/DXF/SVG/AI/ใบสเปก);
  ช่วงขนาดต่อ template `templateSizeRange` (กล่อง 30..250×30..300, สติกเกอร์ ≥10, แบนเนอร์ 200–2560 px, โปสเตอร์ 100–900 มม.) ใช้ที่ parseSpec/setSpec/applySpec/ช่องขนาด/schema cloud (`W_MAX_ANY`/`H_MAX_ANY` 900 + superRefine ต่อ template); AI สเปกกล่อง (boxSpec) ไม่เห็นสอง template นี้; ภาพการ์ดเรนเดอร์ด้วยสคริปต์ model-previews (`FLAT` = card/banner/poster); FitCamera แผ่นแบนแผงเดียวเผื่อขอบ 1.75 (แผ่นใหญ่เคยล้นจอ)
- แผ่นแบนไม่มีรอยพับ (สติกเกอร์) ใน Viewer3D หมุน 180° รอบแกนตั้ง ให้ด้านพิมพ์หันหากล้อง (ก่อนหน้าเห็นด้านหลังเปล่า)
- `src/core/standardSize.ts` — ขนาดมาตรฐานตามตลาด: `VESSEL_STANDARD` ต่อวัสดุ (PET 500 มล. 65×205 คอ 28 / แก้ว 750 มล. 76×300 /
  กระป๋อง 330 มล. 66×115 ฝา ⌀53 / หลอด 50 มล. 30×130) และ `POUCH_STANDARD` ต่อรูปแบบถุง (doypack 250 ก. 140×215+80, ซองแบน 100×150,
  ข้างจีบกาแฟ 250 ก. 80×210+60, ก้นแบน 125×195+65, ซองขนม 150×220, มีจุก 250 มล. 100×160+50) — ความจุเทียบด้วยสูตร capacity.ts
  ใน standardSize.test; ตั้งให้ตอนยังไม่เริ่มงาน (`isFreshWork`: ไม่มีลาย/รูปพื้น) เมื่อสลับประเภทงาน (`resetKindSize`), สลับวัสดุภาชนะ
  (`changeMaterial`) หรือสลับรูปแบบถุง (`changePouchStyle`) + ล้าง neckH/shoulderH/labelBox (`applyStdSize`); มีลายแล้วคงขนาดเดิม
  (หลอดตั้งค่ามาตรฐานเสมอ; ถุงตั้งก้น K 250 ก. 130×195+70); กล่องใช้ defaults ของ template (กล่องไปรษณีย์ไทย: mailer/0427 = เบอร์ A 20×14×6, rollover = B 25×17×9,
  RSC = C 30×20×11 ซม.; นามบัตร 90×55)
- สลับประเภทงาน/รูปแบบบรรจุภัณฑ์/รูปแบบถุงเมื่อมีงานตกแต่งแล้ว (`hasDesignWork` ใน `src/core/designWork.ts` = มีลาย/รูปพื้น/สีพื้น
  แม้อย่างเดียว): `guardedSwitch(target, apply)` ใน App เปิด `SwitchGuardModal` "เริ่มชิ้นงานใหม่" (โฟกัสเริ่มที่ยกเลิก) — ไม่ลบงานเดิม:
  ยืนยัน = `startNewWork` บันทึกงานนี้ไว้ตามเดิม (flushInto / cloud capture) แล้วเปิดงานใหม่จาก `freshProjectFor(n, target)`
  (`src/core/newWork.ts` pure: freshProject + template/วัสดุ/รูปแบบถุงที่เลือก + ขนาดมาตรฐาน — ไม่มีการตั้งค่า/การตกแต่งของงานเก่า);
  cloud ส่งเป็น `seed` ของ `createProject(current, name, seed)`; ยังไม่มีงานตกแต่ง → `apply` สลับในงานนี้ทันทีตามเดิม;
  กดรายการที่เลือกอยู่แล้ว/สลับวัสดุในประเภทเดิม/สเปกจาก AI ไม่ผ่านด่านนี้
- V2 มุมมอง 3D ที่ขยายจากจอเล็ก (`expand3d`) ใช้แถบพับ `.v2-model-fold` (ปุ่ม "เริ่มการพับ"; แถบสูง 38 ปุ่ม 30 ทุกขนาดจอ — ผู้ใช้กำหนด 5 ธ.ค. 2026) + การ์ดขนาด/แสง `.v2-model-view-tools` (แสง 3 จุด/สตูดิโอ; ทุกปุ่ม 48×48 ผู้ใช้กำหนด 4 ธ.ค. 2026) ชุดเดียวกับแท็บโมเดล — ฉาก 3D โปร่งใสบนพื้น `--v2-canvas` (ดีไซน์ผู้ใช้ 4 ธ.ค. 2026); V2 ทุกจอ 3D (รวมจอเล็ก PiP) `transparentBackground={isV2}` ให้พื้นตามธีม — โหมดมืด: ไอคอนขนาด/แสงกลับสีด้วย filter, ป้ายขนาด `.dim3d-label` สว่าง+เงาเข้ม, เส้นวัดสว่างผ่าน `useV2DarkScene` ใน DimBadge3D (ตามฉากที่อยู่ใน `.editor-v2` + data-theme สด; V1 ฉากขาวเสมอ) — ผู้ใช้แจ้ง 5 ธ.ค. 2026; V1 ยังเป็นปุ่ม ขนาด/แสงสด เดิม
- V2 แถบบน Editor (`.editor-v2 > header`) สูง 62px พอดี (flex-basis + min-height; ผู้ใช้กำหนด 9 ธ.ค. 2026 — เดิม 64)
- V2 แถบซ้าย (`EditorRail` ใน EditorSidebar.tsx): ไอคอนเครื่องมือหลัก + Copilot เป็น `RailIcon` (span mask + `currentColor` ไม่ใช่ `<img>`) — ไฟล์ Figma ของโมเดลเป็นเขียว/Copilot เทาอ่อน ดูเหมือนถูกเลือกตลอด; สีตามสถานะ: ปกติ `--v2-ink` (มืด = สว่างเอง), เลือก/เปิดแผงอยู่ = `--accent`; ปุ่ม Copilot มีคำ "Copilot" ใต้ไอคอนเฉพาะตอนเปิดแผง เหมือนเครื่องมืออื่นที่ถูกเลือก (ผู้ใช้ขอ 8 ธ.ค. 2026); ไอคอนทุกตัว 24px อยู่กึ่งกลางปุ่มเสมอ ชื่อเครื่องมือที่เลือกลอย (absolute) ใต้ไอคอน — ไม่ดันไอคอนขึ้น ระยะระหว่างไอคอนเท่ากันทุกสถานะ (ผู้ใช้แจ้ง 8 ธ.ค. 2026); ไอคอนตกแต่ง = lucide palette `src/assets/editor-v2/palette.svg` (`imgRailPalette`; ผู้ใช้เลือกแทนกล่องซ้อนของ Figma 8 ธ.ค. 2026)
- แถบเลื่อน (input range) ทุกแผง V2 ใช้ CSS ชุดเดียวท้าย editor-v2.css (ผู้ใช้กำหนด 9 ธ.ค. 2026): ราง 4px ปุ่มกลม 12×12 #004D5C, ส่วนที่ผ่านแล้ว #02C39A ส่วนที่ยังไม่ถึง #DEDEDE (มืด: ปุ่ม #e7f4f7 รางจาง) — ช่วงเติมสีจาก `--from/--to` (V2Slider คร่อม 0) · `--fill-a/--fill-b` (การ์ดระยะห่าง) · `--fill` (`rangeFill(value,min,max)` ใน editor-v2/rangeFill.ts); แถบเลื่อนใหม่ในแผงต้องตั้งตัวแปรนี้ ไม่งั้นรางเทาทั้งเส้น; แถบพับ 3D (`fold-range`) และแถบในป๊อปอัปสี (เฉดสี/ความทึบ) ไม่อยู่ในชุดนี้
- V2 แถบเลื่อนแผงซ้าย (`aside.v2-panel`, คลังองค์ประกอบ `.v2-library-scroll`) = ::-webkit-scrollbar กว้าง 2px ราง เว้นบน-ล่าง 20 เท่ามุมแผง (ผู้ใช้ขอ 9 ธ.ค. 2026; เดิม 6) ไม่มีปุ่มลูกศร (ท้าย @supports ใน editor-v2.css; thin ของ Chrome Windows ยังหนา+มีลูกศร — ผู้ใช้แจ้ง 7 ธ.ค. 2026); คลังองค์ประกอบไม่มีแถบแนวนอน (`overflow-x: hidden`); หมวดในคลัง (`ElementGroup`) ปกติโชว์ 2 แถวแรก (8 ช่อง — CSS `:nth-child(n + 9)` ซ่อน) ลูกศรหัวหมวดกางดูทั้งหมด/พับกลับ (หมุน 180°), หมวดที่มี ≤ 8 ชิ้นไม่มีลูกศร, ระหว่างค้นหาหรือเลือกหมวดเดียวโชว์ครบ (ผู้ใช้ขอ 9 ธ.ค. 2026); หมวดตารางมีตารางแบบปกติ 2×3/3×4/4×5 (`TABLE_PRESETS`, `makeTableGroup` = ช่อง rect เส้น ink + ข้อความจัดกลางทุกช่อง (แถวหัวพื้น `TABLE_HEAD_FILL` ตัวหนา) รวม groupId เดียว กว้าง 80% หน้าโชว์ — ใช้ชิ้นเดิมจึงวาด/ส่งออกได้ทันที; ทุกช่องจำตำแหน่ง `BaseEl.cell` {r, c} (PROJECT_FILE_VERSION 42 + schema cloud `cell`) → `src/core/tableOps.ts` pure (`tableGrid`/`selectedTable`/`addTableRow`/`addTableCol`/`removeTableRow`/`removeTableCol`/`setTableText`/`setTableColWidth`/`setTableRowHeight` (ความกว้างคอลัมน์ `TABLE_COL_MIN`..`MAX` มม. ขอบซ้ายคงที่ คอลัมน์ขวาเลื่อนตาม / ความสูงแถว `TABLE_ROW_MIN`..`MAX` ขอบบนคงที่ แถวล่างเลื่อนตาม — `SizeInput` ใต้ชื่อคอลัมน์และคอลัมน์ "สูงแถว" ท้ายแถว Enter/ออกช่อง ยืนยัน ลูกศร ±0.5/Shift ±5) เลื่อนชิ้นตามแกนตารางจากมุม rot จึงถูกแม้หมุน — เทสต์ `tableOps.test`); เลือกทั้งตารางแล้วกด ••• = `TableEditor` (ช่องกรอกเรียงแบบตาราง พิมพ์ทุกช่อง + เพิ่มแถว/คอลัมน์ + ✕ ลบ, Enter แถวถัดไป/เพิ่มแถว) แทนเครื่องมือจัดแนว; ไอคอน `LibraryShapeIcon grid` แถวหัวพื้นจาง) + ตารางโภชนาการ (ผู้ใช้ขอ 9 ธ.ค. 2026); ดับเบิลคลิกชิ้นในกลุ่มที่เลือกอยู่ = เลือกชิ้นนั้นเดี่ยว (prop `onSelectOnly`) และข้อความเข้าโหมดพิมพ์เลย; พิมพ์แก้ข้อความจัดกลาง/ขวาคงกึ่งกลาง/ขอบขวา (`onText` ใน App); หมวดริบบิ้นมีริบบิ้นเดิม + แถบปลายบาก/ป้ายธงปลายแหลม/หางนก (มุมเหลี่ยม/มุมบนมน/กว้าง) 6 แบบ (`ribbonShape` คืนจุดกรอบหน่วย + สัดส่วน; ผู้ใช้ขอ 9 ธ.ค. 2026); รูปร่างอิสระมีเมฆ 5 แบบ (`cloudShape`: ฟูรอบตัว = `cloudBubble` ไม่มีหาง; ก้นแบน 4 แบบ = `flatCloud` ส่วนบนของวงกลมเรียงบนเส้นก้น ต่อกันที่จุดตัดบน วงปลายจม 3% ให้มุมก้นมน วงโค้งแบ่งทุก 90° ให้จุดสุดขอบเป็น anchor; ผู้ใช้ขอ 9 ธ.ค. 2026) และกล่องคำพูด 5 แบบ เหลี่ยม/วงรี/ความคิด(เมฆ)/มุมมน/มนมาก (`bubbleAnchors` ใน editorElements: สร้างในพิกัดกว้าง `BUBBLE_ASPECT` 1.25 สูง 1 วงโค้งจึงกลมจริง แล้วหารเป็นกรอบหน่วย; เมฆ = ลอนรอบวงรี ยอดลอนเป็น anchor ให้กรอบชิ้นพอดีรูป; หางชี้ลงซ้าย) → `PathEl` ผ่าน `makeLibraryShape` ไอคอนวาดจากจุดชุดเดียวกัน (ผู้ใช้ขอ 9 ธ.ค. 2026); รูปร่างเรขาคณิตต่อท้ายด้วยรูปแบบเส้น 14 แบบ บวก/ป้ายนูน/ตั๋วมุมเว้า/สี่เหลี่ยมด้านขนาน×2/คางหมู×2/ทรงยู/ทรงโค้ง/สามเหลี่ยมมุมฉาก/ครึ่ง-เสี้ยววงกลม/เสี้ยว-ครึ่งวงแหวน (`geoShape` + `UnitPathBuilder` เส้นตรง+วงโค้งวงกลมแบ่งทุก 90°; PathEl ผ่าน `onFreeShape`; ผู้ใช้ขอ 9 ธ.ค. 2026); รูปร่างเรขาคณิตมีหลายเหลี่ยม ห้า/หก/หกแนวนอน/เจ็ด/แปด/สิบเหลี่ยม = ShapeEl polygon + `sides` + `ShapeEl.flat` (หมุนจุดยอดครึ่งช่วงให้ด้านแบนอยู่บน ใน `shapeVertices`; PROJECT_FILE_VERSION 41 + schema cloud `flat`; ผู้ใช้ขอ 9 ธ.ค. 2026) — ใช้มุมมน/ขอบตรา/สไตล์ได้เหมือนหกเหลี่ยมเดิม; ไอคอนรูปทรงทุกหมวด (เรขาคณิต/อิสระ/ตาราง/ริบบิ้น) = `LibraryShapeIcon` วาดเองจากจุดชุดเดียวกับชิ้นที่ได้ (`shapeVertices`, `heartAnchors`/`LIBRARY_POLYGONS` ใน editorElements) เต็มกรอบ 44 ในช่อง 50 บนตาราง `.v2-shape-grid` สี่คอลัมน์ชุดเดียว (ช่องห่าง ~14 ทั้งสองแนว; `.v2-library-scroll` มี `scrollbar-gutter: stable` ความกว้างจึงเท่ากันทุกหมวด ทั้ง All ที่มีแถบเลื่อนและหมวดเดียวที่ไม่มี) — แทนภาพ Figma คนละขนาดที่ขอบบน/ล่างและระยะห่างไม่ตรงกัน (ผู้ใช้แจ้ง 9 ธ.ค. 2026)
- V2 แผงโมเดล แท็บประเภท: แถบหมวด `.v2-model-filters` (ModelPanel.tsx) = ทั้งหมด · กล่อง · ถุง · ขวด · หลอด · นามบัตร · สติกเกอร์ (`ModelFilter`; App ตั้ง `category` ต่อตัวเลือก; แยกถุงออกจากหลอด + ไอคอนถุง `pouch-filter.svg` วาดตามที่ผู้ใช้แนบ 7 ธ.ค. 2026) เลื่อนซ้าย-ขวาได้ เห็นทีละ 4 ช่อง, ล้อเมาส์แนวตั้งเลื่อนแนวนอน, เมาส์ลากเลื่อนได้เหมือนนิ้ว (ลากเกิน 4 px ไม่นับเป็นคลิก) — ซ่อน scrollbar ของเบราว์เซอร์ ใช้แถบบอกตำแหน่งวาดเองสูง 3 px `.v2-model-filters-bar` (Chrome Windows หนา/มือถือไม่แสดง; ผู้ใช้ขอ 4 ธ.ค. 2026)
- ภาพย่อ 3D ในแกลเลอรีงาน (`ProjectGallery` การ์ด): App ถ่ายงานที่เปิดอยู่หลังหยุดแก้ `THUMB_IDLE_MS` 4 วิ (ภาพย่อยังไม่ทัน `thumbIsFresh`)
  ด้วย viewer ซ่อนนอกจอ `.thumb-stage` (พับเสร็จ fold=1 ไม่มีเส้นขนาด มุมกล้องเริ่มต้น + ลายน้ำเดียวกับพรีวิว) ผ่าน prop `extra` ใน `<Canvas>` ของทั้ง 3 viewer
  → `ThumbnailCapture` รอฟอนต์/รูป + SETTLE แล้ว render พื้นโปร่งใส ตัดขอบตาม alpha (`alphaBounds`/`thumbPlacement` ใน core/thumbnail.ts)
  วางบนพื้นโปร่งใส 480×300 → WebP มี alpha (Safari → JPEG รองพื้นเทา #f3f4f7) ≤ 64 KiB — การ์ดหน้ารายการงานพื้นเทาเรียบ `--v2-canvas` ไม่มีพื้นขาว (ผู้ใช้ขอ 9 ธ.ค. 2026; ภาพย่อเก่าที่ถ่ายบนพื้นขาวกลืนด้วย mix-blend-mode multiply ในโหมดสว่าง); แคชเบราว์เซอร์ `ThumbnailCache` (IndexedDB `packit-thumbnails` แยกจากข้อมูลงาน,
  scope 'local' / workspaceId); cloud: `PUT /api/v1/projects/:id/thumbnail` (base64 JSON, ตรวจ magic bytes) เก็บในตาราง
  `app_private.project_thumbnails` (migration `20261024000800_project_thumbnails.sql` — ในฐานข้อมูลตรง ๆ ไม่ผ่าน asset pipeline/bucket
  เพราะเขียนทับบ่อยและไม่ไหลเข้าไฟล์ผลิต; FK cascade ตาม projects) + รายการงานติด `ProjectSummary.thumbnail` {version, kind, label}
  จาก RPC แยก `list_project_thumbnail_meta` (ไม่แก้ list_projects — server/DB ต่างรุ่นกันระหว่าง deploy ยังทำงาน; meta ล้ม = รายการปกติ)
  → แกลเลอรีขอตัวรูปเฉพาะการ์ดที่แสดงและ version ไม่ตรงแคช (`thumbNeedsFetch`) ผ่าน `POST /api/v1/projects/thumbnails` ≤ 24 ต่อครั้ง;
  งานเก่าได้ภาพย่อเมื่อเปิดครั้งแรก; ไม่มีภาพย่อ = ไอคอนตามชนิดงาน (cloud ใช้ kind/label จาก meta แทน "โปรเจกต์")
- ชุดสีในใบสเปกขอราคา: `src/core/designColors.ts` (pure) `designPalette({ decos, fillColor, fillImage, capColor })` รวมทุกสีที่พิมพ์
  (สีพื้น · ข้อความ ตัว/ขอบ/ไล่สี/เอฟเฟกต์ผ่าน `resolveTextFx` · รูปทรง · เส้นวาดเอง · ตารางโภชนาการ · `presetColor` · สีใน SVG data URL
  ของลาย/รูปที่ AI วาด · สีฝาภาชนะ) → HEX/RGB/CMYK + ใช้ที่ไหน; ชิ้นฟอยล์แยกเป็นรายการ (ไม่พิมพ์หมึก), รูป raster นับจำนวน;
  `hexToCmyk` = สูตรเดียวที่ `pdf.ts` ใช้ทำไฟล์ผลิต (import จากที่นี่); `specSheetPDFBytes` prop `palette` → หน้า 2+ ตารางรหัสสี
  เฉพาะช่องสี/HEX/RGB/CMYK ไม่มีคำอธิบายหรือ "ใช้ที่" (ผู้ใช้ขอ 24 พ.ย. 2026 — `uses`/ฟอยล์/รูปยังอยู่ใน palette แต่ไม่พิมพ์) (`assemblePDF` หลายหน้า), `wrap` ตัดบรรทัดที่ขอบคำด้วย Intl.Segmenter — เพิ่มชนิดลาย/ช่องสีใหม่ต้องเพิ่มใน `designPalette` ด้วย
- `src/core/imposition.ts` — คำนวณ yield ต่อแผ่น (pure): `computeImposition` วางกริด step&repeat เทียบชิ้นตั้ง/หมุน 90° เลือกจำนวนมากสุด + `sheetsNeeded` (ปัดขึ้น) + `SHEET_PRESETS` แผ่นมาตรฐานไทย; UI อยู่แท็บ "ส่งออก" ผูกกับช่องจำนวน (state ephemeral ไม่เก็บลง project)
- `src/core/snap.ts` — logic ดูด artwork เข้าแนวขณะลาก (pure): `snapTargets` สร้างเส้นเป้าหมายจากกึ่งกลางแผ่น/ขอบ-กึ่งกลางแผง/ขอบ-กึ่งกลางชิ้นอื่น, `applySnap` ดูดขอบ-กึ่งกลางชิ้นเข้าเส้นใกล้สุดในระยะ threshold (แปลงจาก 6px ตามซูม); กด Alt ค้างระหว่างลาก = ปิด snap
- `src/components/PromptBar.tsx` + `src/core/ai.ts` — AI layer ฝั่ง client; แนบรูปอ้างอิงได้ (ย่อเป็น JPEG ≤1024px ฝั่ง client → base64; backend api ส่งเป็น image block, backend cli เขียนไฟล์ tmp ให้ Claude เปิดอ่านเองแล้วลบทิ้ง)
- `server/boxSpec.ts` — endpoint /api/box-spec (Vite middleware): Claude structured outputs (`output_config.format`) → JSON spec; ไม่มี ANTHROPIC_API_KEY → โหมดจำลอง (mockSpec); export ตัวหลัก (askClaude/mockSpec/parseCurrent/parseImage) ใช้ร่วมกับ serverless
  — ห้ามกลับไปใช้ `tool_choice` แบบ tool/any (Opus 5.5 / Sonnet 5.5 ตอบ 400); ตัวเลือกตามรุ่นอยู่ `boxSpecModelOptions` (ตระกูล 5: `effort: low`, Opus/Sonnet 5.5: `fallbacks: "default"`)
  และ `stop_reason` refusal / max_tokens / ไม่มี JSON → `BoxSpecResponseError` (cloud คืนเครดิต); ช่องคำอธิบายที่ให้โมเดลกรอกชื่อ `explanation`
  แล้วแปลงกลับเป็น `reasoning` — ห้ามตั้งช่อง JSON ชื่อ reasoning/thinking (กระตุ้น refusal `reasoning_extraction` ที่คิดเงินและไม่มี fallback);
  prompt ของ claude CLI ยังเป็นข้อความเดิม (`systemPrompt(answer, why)` สร้างทั้งสองแบบ); ตัวเลือกรุ่น/ข้อแลกเปลี่ยน: docs/billing-freemium-pro.md §6
- `server/handler.ts` — ต้นทาง (source) ของ Vercel serverless `/api/box-spec` (import ตัวหลักจาก `./boxSpec`) — บน Vercel ไม่มี claude CLI จึงใช้แค่ backend api/mock; ตั้ง ANTHROPIC_API_KEY ใน Vercel env. Dev ใช้ Vite middleware, prod (Vercel) ใช้เส้นนี้ — client เรียก path `/api/box-spec` เดียวกัน
- `api/box-spec.js` — **ไฟล์ที่ถูก generate** (esbuild bundle จาก `server/handler.ts` ผ่าน `scripts/build-api.mjs`, สคริปต์ `build:api` ซึ่งอยู่ในคำสั่ง `build`) — อย่าแก้ตรง ๆ ให้แก้ที่ `server/handler.ts` แล้วรัน `npm run build:api`. ต้อง bundle เพราะ Vercel รันฟังก์ชันแบบ native ESM และไม่ bundle import ข้ามโฟลเดอร์ (`../src`, `../server`) ให้ → ถ้าปล่อยไว้จะ `ERR_MODULE_NOT_FOUND` ตอนรัน; commit ไฟล์นี้ไว้เพื่อให้ Vercel ตรวจเจอฟังก์ชัน (เนื้อหาถูก regenerate สดทุก build อยู่แล้ว)

## AI ประกอบโครงสร้างกล่อง (ภาษาแผง — ทดลอง, local dev เท่านั้น)

- `src/core/structure/` — grammar.ts (`BoxStructure` + `STRUCTURE_SCHEMA` + `parseStructure`), compile.ts (`compileStructure` → Dieline ปกติ: วางแผงตามต้นไม้ attach (fold 90/180/-90 ออกนอก/0 ต่อตรง), ลิ้นจากคลัง dust/tuck/tab, รูเจาะ hand-hole/window → `Panel.holes`, วัดช่องเปิดด้วย ray, zOffset จากคู่ที่นอนแนบกัน, **ลำดับพับเดาด้วยการจำลองพับจริง** แล้วเลื่อนจังหวะแผงที่ถูกกวาดทะลุ), validate.ts (ตัวตรวจ pure: ซ้อนทับ 2D / `checkFoldSweep` ตรรกะเดียวกับ foldOrder.test / `coverageByFace`), examples.ts — เอกสาร `docs/ai-panel-grammar.md`
- หลัก: AI เขียนแค่ "แผงอะไรต่อกับแผงไหนที่ขอบไหน ลึกเท่าไร มีลิ้นชนิดไหน" ระยะเผื่อความหนา/รูปร่างลิ้น/ลำดับพับเป็นของคอมไพเลอร์ → ผลิตได้โดยโครงสร้าง; `compile.test.ts` บังคับว่าภาษาแผงทำซ้ำ `generateTuckEndBox`/`generateSleeve` ได้ตรงทุกแผง (เครื่องหมายมุมพับ top/right + bottom/left − พิสูจน์จากเทสต์นี้ — เปลี่ยน convention ของ fold engine ต้องแก้ที่ `edgeFrame`)
- `server/boxStructure.ts` — วงรอบ `designStructure` (AI → parse → compile → ส่ง error ภาษาไทยกลับให้แก้ทั้งฉบับ ≤ 3 รอบ) + `/api/box-structure` (เปิดเฉพาะ `isLegacyAiRouteEnabled`; backend api/cli/mock เหมือน legacy); หน้าทดลอง `/tests/browser/structure.html` บน dev server; เช็คสด `PACKIT_LIVE_STRUCTURE=1 npx vitest run server/boxStructure.live.test.ts` (ใช้ claude CLI ถ้าไม่มีคีย์)
- ยังไม่ผูก Project/cloud/billing — ถ้าจะผูก ดูหัวข้อ "ขั้นถัดไป" ในเอกสาร

## AI ออกแบบหน้าตาบน template ที่มี (แผนงานศิลป์ — local dev เท่านั้น)

- หลักเดียวกับภาษาแผง: AI เขียน "เจตนา" เป็น JSON ตาม `ARTWORK_SCHEMA` (`src/core/aiArtwork.ts`) ไม่ได้วาดลงแผ่นคลี่เอง —
  ทุกชิ้นอ้าง `panel` id + x,y มม. จากมุมซ้ายบนของกรอบแผง (`panelBoxes(dieline)` + บทบาทจาก `panelRole(id)` เดาจาก convention ชื่อแผง:
  glue = ห้ามพิมพ์); `compileArtworkPlan(plan, panels, { measure, assets })` แปลงเป็น Deco จริง: วัดความกว้างข้อความ (client ส่ง `measureText`
  จริง, server ใช้ `estimateTextWidth`), ตัดบรรทัดที่ขอบคำด้วย `Intl.Segmenter` แล้วค่อยลดขนาด (`fitText`, ไม่ต่ำกว่า `ART_MIN_TEXT_MM` 2.5),
  ดันเข้ากรอบ/ย่อชิ้นที่ล้นแผง (เว้นขอบ `ART_SAFE_MM` 3 ยกเว้น shape/path ชนขอบได้), ตัดชิ้นบนปีกกาว, ตัด `curve` ออกจากข้อความไทย
- ภาชนะทรงกระบอกอ่านตรงได้แค่ ~1/3 รอบ (±60°): `labelFrontZone(panels, W)` (ฉลากพันรอบ = กึ่งกลางเส้นรอบวง เพราะ UV เริ่มกลางหลัง,
  ฉลากแผ่นหน้า = กึ่งกลางแผ่น) — CopilotDrawer ส่งเป็น `front` ไปกับคำขอ (server เขียนช่วง/ความกว้างลง prompt; ค่าผิดถูกเมิน) และให้ compile:
  ข้อความที่กึ่งกลางอยู่ในช่วงแต่กว้างเกิน → `fitFrontText` ย่อทั้งบล็อกคงบรรทัดเดิมก่อน (ถึง `FRONT_SHRINK_MIN` 60% — Intl.Segmenter
  หั่นชื่อแบรนด์ "ลมหาย" เป็น "ลม|หาย") ไม่งั้นตัดบรรทัดได้แค่ในที่ว่างถึงชิ้นเนื้อหาถัดลงไป (ข้อความ/รูป/โภชนาการ เว้น `FRONT_GAP_MM`;
  รูปทรง/เส้นเป็นพื้นหลัง ทับได้) — ตัดบรรทัดที่ขนาดเดิมทำให้บล็อกสูงจนทับชิ้นด้านล่าง; ไม่ได้ทั้งคู่ = คงเดิม + เตือน `front-fit`;
  รูปกว้างเกินย่อเท่าช่วง, รูปทรง/เส้นไม่จำกัด (แถบสีพันรอบได้)
- รูปของ AI ใช้ `motif:<id>:<#พื้น>:<#สีภาพ>:<#สีเส้น>` สำหรับภาพละเอียดที่ประกอบจากสีและลายที่โมเดลเลือก
  (`server/artworkMotifs.ts` สร้าง SVG ก่อนตรวจแผน) หรือ `preset:<id>:<#สี>` (ไลบรารี), `asset:<id>` (รูปที่ผู้ใช้อัปโหลด),
  `svg:<markup>` ที่ AI วาดเอง → `sanitizeSvg` (allowlist แท็ก/แอตทริบิวต์, ไม่มี script/style/image/use/ลิงก์ภายนอก, `url(#id)` เท่านั้น,
  ≤ 60k ตัวอักษร/รูป) → data URL เหมือน preset; `background` = SVG รูปพื้นทั้งแผ่น → `FillImage`
- `server/aiArtwork.ts` — route `/api/ai-artwork` (Vite middleware, เปิดเฉพาะ `isLegacyAiRouteEnabled`): คำขอจาก client มี prompt + panels
  (client คำนวณ) + รูปแนบ ≤ 4 ({ role: reference|logo, assetId }) → วงรอบ `designArtwork` (parse → ตรวจแผงที่ไม่มี → feedback ≤ 2 รอบ;
  ชิ้นที่ผิดถูกตัดตอน parse ถ้ายังเหลือ ≥ 4 ชิ้นไม่เสียรอบแก้) backend api/cli/mock เหมือน box-structure (cli เขียนรูปเป็นไฟล์ tmp ให้เปิดอ่าน);
  เวลารวม 220 วิ, รอบแรกไม่เกิน 130 วิ, ถ้าหมดเวลาหรือ API ตัดคำตอบ ให้ลองอีกครั้งแบบกระชับไม่เกิน 80 วิ
  (API `max_tokens` 10k รอบแรก / 5k รอบกระชับ); CLI จำกัดเครื่องมือตามรูปที่แนบและส่งข้อความผ่าน stdin
- **cloud** = `POST /api/v1/ai/artwork` (router.ts: ซอง workspace/operation ตรวจด้วย `aiArtworkRequestSchema` แล้ว payload ด้วย `parseArtworkRequest`
  → `chargedAiCall` จอง/settle เครดิตชุดเดียวกับ box-spec 1 เครดิต/แบบ → `AnthropicAiService.generateArtwork` ใช้ `apiAskWithUsage` (สะสม usage ทุกรอบ)
  ภายใต้งบ 220 วิ `CLOUD_ARTWORK_LIMITS` ใต้ `maxDuration` 300 ของ `api/backend.js` ใน vercel.json เพื่อเหลือเวลาบันทึกผล/คืนเครดิต
  รอบแก้ที่หมดเวลา → คืนแบบรอบก่อนถ้ามีแผงที่ใช้ได้; หมดเวลาและไม่มีแบบ → ตอบ 504 และคืนเครดิต
  refusal หรือคำตอบถูกตัดแล้วยังไม่มีแบบ → 502 และคืนเครดิต; คำตอบที่ไม่มี JSON → raw null + รอบแก้ (เล่นข้อความเดิมซ้ำ);
  **schema งานศิลป์ส่งเป็นข้อความใน system prompt (`JSON_INSTRUCTION`, cache ได้) ไม่ใช่ `output_config.format`** — มีช่อง union ~75 ช่อง
  เกินเพดาน structured outputs (union ≤ 16, optional ≤ 24 รวมทุก schema ในคำขอ; เกิน = 400 ทันที — พังบน staging วันแรกเพราะ local ใช้ CLI
  ซึ่งส่ง schema เป็นข้อความอยู่แล้ว); schema ที่ยังส่งผ่าน structured outputs (box-spec, ภาษาแผง) ถูกนับใน `server/structuredOutputs.test.ts`;
  client เรียกผ่าน `cloud.requestAiArtwork`
  **รูปของ AI บน cloud ต้องเป็น PNG/JPEG**: cloud เก็บรูปเป็น asset และ `cloudProjectCodec` ปฏิเสธ SVG (ทั้งงานบันทึกไม่ได้ — ขึ้น "บันทึกไม่สำเร็จ")
  แต่ทุกรูปจาก `compileArtworkPlan` เป็น SVG data URL → `CopilotArtworkContext.prepareImages` = `rasterizeArtworkImages`
  (`src/services/projects/artworkRasterizer.ts`) แปลงตอนวางลงงาน: preset สร้างใหม่ด้วย `rasterizeTrustedPreset` (คง preset/presetColor),
  SVG ที่ AI วาด/รูปพื้น → `sanitizeSvg` ซ้ำ + ตั้ง width/height พิกเซลที่ราก → `svgToRasterDataUrl` (svgRaster.ts ใช้ร่วมกับ preset) 12 px/มม.
  (ชิ้น ≤ 2048, รูปพื้น ≤ 3072 รองสีพื้นเป็น JPEG); ชิ้นที่แปลงไม่ได้ถูกตัดพร้อมคำเตือน; โลโก้ SVG ใน Copilot ถูกปฏิเสธบน cloud
  (ไม่แปลงตอนบันทึก — ตัวบันทึกตั้งใจไม่เรนเดอร์ SVG ที่มาจาก draft)
  (`src/services/api/ai.ts` `requestCloudArtwork` ส่ง AbortSignal ได้) — ยกเลิกฝั่ง client ไม่คืนเครดิตเพราะ server ยังทำต่อ
- UI = **Copilot** (`src/components/CopilotDrawer.tsx`, แทน PromptBar popover เดิมที่ถูกลบ): V2 เปิดจากปุ่ม Copilot ในแถบซ้าย (`EditorRail` prop `onCopilot`) และแถบบน V2 = สถานะบันทึก · เครดิต/Upgrade · ปุ่ม Export (→ แผงส่งออก) · ภาษา · ธีม · ออกจากระบบ ตามดีไซน์ผู้ใช้ 2 ธ.ค. 2026 (สวิตช์ V1/V2 ย้ายไปแผง "พื้นที่ทำงาน"); V2 Copilot แสดงในแผงซ้าย `aside.v2-panel.copilot-on` แทนเนื้อหาเครื่องมือ (`CopilotDrawer variant="panel"` → `renderPanel`, ดีไซน์ผู้ใช้ 3 ธ.ค. 2026: หัว ‹/อวาตาร์/เครดิต/เมนู ⋮ (มีแค่ประวัติ AI — ไม่มี historySource ซ่อนปุ่ม ⋮; เวที 3D เปิดจากการ์ดผลลัพธ์; แนบโลโก้ = ปุ่มตราประทับข้างปุ่มแนบรูปในช่องพิมพ์ (กดซ้ำ = เปลี่ยน, เอาออกที่ × บนชิป); API key ใช้แผง V1 — ผู้ใช้ขอ 4 ธ.ค. 2026), Basic/Quality/Detailed = Haiku/Sonnet/Opus 5.5 โชว์เมื่อ `modelChoice` (ค่าเริ่มต้น Basic `DEFAULT_MODEL_CHOICE` เมื่อยังไม่เคยเลือก — ผู้ใช้ขอ 8 ธ.ค. 2026), การ์ดโหมด + สร้างแพคเกจใหม่ Coming Soon, ชิปสไตล์, แถวขอบเขตกดแล้วกางการ์ดสามตัวเลือก ปรับแต่งทั้งแพคเกจ (แทนที่) / ออกแบบต่อจากเดิม (เพิ่มต่อ ต้องมีลายแล้ว) / สร้างแพคเกจใหม่ (Coming Soon) + ค่า 1 เครดิตจริง — การ์ด `.cpp-scope-list` ลอยทับชิปสไตล์ (absolute ยึดขอบล่างแถว `.cpp-scope-wrap` กางขึ้น ไม่ดันช่องพิมพ์ — ผู้ใช้ขอ 5 ธ.ค. 2026), ช่องพิมพ์+แนบรูป+ส่ง; ดีไซน์แนวตั้ง: มี job → หน้าเริ่มก่อนเสมอ การ์ด "ออกแบบแพคเกจบนพื้นที่นี้" + ชื่อ/ขนาด/วัสดุให้ยืนยันว่าเป็นงานนี้ กดแล้ว (`confirmedJob` จำตาม kind+ชื่อ; หน้าเริ่มมีแค่หัวข้อ + การ์ดโหมด — ชิปสไตล์/แถวขอบเขต/ช่องพิมพ์ (`form.cpp-composer` hidden เมื่อ `startScreen`) โผล่หลังกดการ์ด; ก้อนหัวข้อ+การ์ดอยู่กึ่งกลางพอดีระหว่างเส้นใต้หัวแผงกับขอบล่างแผง — `.cpp-list.start` ดึงขึ้นทับแถวรุ่น `.cpp-tiers` ด้วย margin ลบ (แถวรุ่น z-index 1 ยังกดได้) (ดีไซน์ผู้ใช้ 8 ธ.ค. 2026; เดิมพิมพ์ลงช่องเลย = ยอมรับงาน `acceptJob` ยังอยู่สำหรับทางอื่น)) จึงทักทายสรุปงานด้วยชื่อที่คนอ่าน prop `job` (`copilotJob` ใน App: ชื่อแบบเดียวกับการ์ดแผงเลือกแบบ/ขนาด/วัสดุ) + การ์ดตัวอย่างคำสั่งต่อชนิดงาน `copilotExample` กดแล้วเติมช่องพิมพ์ — ไม่มี job/artwork ใช้หน้าเริ่มเดิม) เลือกเครื่องมืออื่นในแถบซ้าย = ปิด Copilot (`chooseV2Tool`); ปุ่ม ⋯ ล่างสุดของแถบซ้ายใช้สลับไป V1 ชั่วคราว (`EditorRail` prop `onSwitchVersion`, ผู้ใช้ขอ 3 ธ.ค. 2026 — ส่งออกใช้ปุ่ม Export บนแถบบน); V1 ยังมีปุ่ม "สั่ง AI" บน header (`AiTrigger`,
  คง markup เครดิต/blocked เดิม) เปิดแผงด้านขวา 420px ใน `.body` (flex row ถัดจาก `main`) เป็นบทสนทนา 2 โหมดในช่องเดียว —
  `spec` (box-spec เดิม/cloud `requestAiSpec` — **ปิดอยู่ พร้อมป้าย Coming soon** ด้วย `SPEC_MODE_COMING_SOON` (22 ต.ค. 2026) จนกว่าภาษาแผงจะพร้อม;
  แผงเปิดที่ artwork เสมอ โค้ด spec ยังอยู่ครบ) และ `artwork` (local ผ่าน `/api/ai-artwork` + BYOK, cloud ผ่าน `cloud.requestAiArtwork`) — prompt + รูปอ้างอิง ≤ 3 +
  โลโก้ 1 (ส่ง JPEG ย่อให้ AI ดู แต่วางรูปจริงจาก `loadImageFile` ผ่าน `asset:logo`) + แทนที่/เพิ่มต่อลายเดิม + ชิปสไตล์ + ปรับเร็ว;
  ผลทุกแบบ "วางลงงานทันที" (undo ก้าวเดียว) แล้วเป็นการ์ดในบทสนทนา (ช่อง `[กรอก…]` ดึงมาเตือนด้วย `placeholderFields`); ระหว่างรอ artwork
  โชว์ลำดับงานตามเวลา (โดยประมาณ — server ไม่สตรีม) + ยกเลิกด้วย AbortController; ผล artwork แต่ละรอบเก็บเป็น `ArtworkSnapshot` ใน App
  (`artSnapshots`) ให้ **เวที 3D** (`CopilotStage.tsx` โอเวอร์เลย์ z 290 ใช้ `viewer3D` JSX ชุดเดียวกับหน้าหลัก) สลับดู/เลือกแบบ (`pickArtSnapshot`);
  `src/components/refImage.ts` = ตัวย่อรูปอ้างอิง
- **ประวัติ AI** ใน Copilot ดึงรายการตามบัญชีและ workspace ปัจจุบันผ่าน `GET /api/v1/ai/history` แบบแบ่งหน้า
  โดยอ่าน `ai_requests` ผ่าน migration `20261112003000` รายการแสดงประเภท เวลา สถานะ และเครดิต ไม่มี prompt หรือผลงาน AI ในข้อมูลประวัติ
- ทดสอบเทียบรุ่นช่วงพัฒนา (27 ต.ค. 2026): Copilot มีตัวเลือก Opus/Sonnet/Haiku 5.5 (`AI_MODEL_CHOICES` + ราคาใน `shared/contracts/aiModels.ts`
  ที่เดียว, จำรุ่นใน localStorage `packit-ai-model`) ส่งเป็น `model` ในคำขอ artwork → server คิดค่าใช้จ่ายต่อคำขอตามรุ่นที่ตอบจริง
  (`apiAskWithUsage` → `report()` / `addAiUsage`) ส่งกลับเป็น `usage` → การ์ดผลลัพธ์ + ไทล์เวที 3D แสดงโทเคน/ค่าใช้จ่าย/เวลา (`src/core/aiUsage.ts`);
  cloud เปิดตาม `Entitlements.aiModelChoice` (`isAiModelChoiceEnabled` = appEnv ≠ production — production เมิน `model` และไม่ส่งค่าใช้จ่าย),
  local เปิดเสมอ (มีข้อมูลโทเคนเฉพาะเมื่อใส่คีย์ = backend api); เครดิตยัง 1 ต่อคำขอทุกรุ่น — docs/billing-freemium-pro.md §6
- เทสต์: `src/core/aiArtwork.test.ts` (schema keyword ban, parse, sanitizer, compile), `server/aiArtwork.test.ts` (วงรอบด้วย ask ปลอม, mock)

## Env / AI backend

ลำดับอัตโนมัติ: มี `ANTHROPIC_API_KEY` → Claude API; ไม่มี → `claude` CLI ในเครื่อง (ใช้ login ของ Claude Code, ต้อง login แล้ว); ไม่มีทั้งคู่ → โหมดจำลอง. บังคับด้วย `BOX_SPEC_BACKEND=api|cli|mock`. `BOX_SPEC_MODEL`: backend api default claude-opus-5-5 (`DEFAULT_AI_MODEL` ใน server/config.ts; รองรับ claude-sonnet-5-5 / claude-haiku-5-5 / claude-opus-4-8 ด้วย — ดู docs/billing-freemium-pro.md §6; รุ่นตระกูล 5 ห้ามบังคับ tool_choice และปิด thinking ไม่ได้ จึงใช้ structured outputs), backend cli default โมเดลที่ตั้งใน Claude Code (ใส่ alias haiku/sonnet ได้เพื่อความเร็ว). ดู `.env.example`; เช็คสดทุกรุ่น (เสียเงินจริง): `PACKIT_LIVE_AI=1 ANTHROPIC_API_KEY=… npx vitest run server/boxSpec.live.test.ts`

หมายเหตุ CLI: server ล้าง env `ANTHROPIC_*`/`CLAUDE*` ก่อน spawn เสมอ (กัน base URL/token ของ session อื่น shadow login ปกติ) และปิด stdin ทันที — อย่าเอาออก ไม่งั้นพังเมื่อรันจากใน Claude Code

ลำดับ api/cli/mock ข้างบนใช้กับ legacy `/api/box-spec` ของ local demo เท่านั้น — Cloud (`/api/v1/ai/box-spec`) ใช้ `ANTHROPIC_API_KEY` อย่างเดียว ไม่มี CLI/mock (ดูหัวข้อแพ็กเกจ)

## แพ็กเกจ / billing

- กติกา/ตาราง/RPC/route ทั้งหมดอยู่ใน `docs/billing-freemium-pro.md` (เอกสารหลัก แทนตัวเลขเดิมใน backend-implementation-spec §10–12): Freemium (AI 0 เครดิต, ดาวน์โหลดไฟล์ผลิตไม่ได้, พรีวิวมีลายน้ำ) / ซื้อรายแบบ 149 บาท ต่อ project id (สำเนา/นำเข้าได้ id ใหม่ = ไม่ได้สิทธิ์ตาม) / Pro 399 บาท/เดือน; ยังไม่เลือก payment provider → `orders.provider = 'none'`, `checkoutUrl = null`, จำลองจ่ายได้เฉพาะ `APP_ENV` development/test ผ่าน `POST /api/v1/billing/orders/:id/dev-fulfil`
- ข้อมูลอยู่ใน `app_private` (migration `20261013000600_billing.sql`): `plan_catalog` (ราคา/เครดิต — ปรับตัวเลขที่ตารางนี้ ไม่ต้องแก้โค้ด), `orders`, `subscriptions`, `design_licenses`, `credit_balances`, `credit_ledger`, `ai_requests`; RPC `get_entitlements` / `authorize_export` / `reserve_ai_credit` / `settle_ai_request` / `create_order` / `fulfil_order` (raise รหัสคงที่ P0001 → server map เป็น HTTP) ผ่าน `server/adapters/supabase/billingRepository.ts` + `server/modules/billing/billingService.ts`
- ยังไม่เปิดขาย (ตัดสินใจ 13 ต.ค. 2026): `Entitlements.purchasesEnabled` = false บน staging/production → client ซ่อนปุ่มซื้อ/ต่ออายุทุกจุด และ `POST /billing/orders` ตอบ 503 `PURCHASE_UNAVAILABLE`; ตอนนี้ true เฉพาะ development/test (`billingFlags`/`isPurchaseEnabled` ใน `server/http/router.ts`) — มีผู้ให้บริการชำระเงินเมื่อไรให้แก้เงื่อนไขที่นั่น
- ช่วงเปิดใช้ฟรี (open access, ตัดสินใจ 15 ต.ค. 2026): `isOpenAccess` = `!isPurchaseEnabled` (`server/http/router.ts`) → staging/production ทุก workspace ได้ "รอบ Pro ฟรี" (subscriptions `order_id` null ยาวตาม catalog `pro` ต่อเองเมื่อหมด, เครดิตเติมให้ถึงโควตา `pro` ไม่บวกสะสม) ผ่าน RPC `ensure_open_access`/`authorize_open_access_export` (migration `20261015000700_open_access.sql`) — ดาวน์โหลดได้ทุกแบบ **ไม่ออก `design_licenses`**, ไม่มีลายน้ำ/ป้ายราคา, ชิป "Pro · ใช้ฟรีช่วงนี้" (`Entitlements.openAccess`); development/test ปิดไว้ให้เทสต์ paywall/E2E ยังตรวจกติกาปกติ; เปิดขายเมื่อไร open access ปิดเอง; ลายน้ำตัดสินที่ `previewWatermarked` (`src/core/watermark.ts`) — ติดเฉพาะเมื่อโหลดสิทธิ์สำเร็จแล้วรู้แน่ว่ายังไม่มีสิทธิ์ (ระหว่างโหลด/โหลดไม่ได้ไม่ติด)
- ไฟล์เวกเตอร์ SVG / AI เฉพาะ Pro (ตัดสินใจ 16 ต.ค. 2026; ซื้อรายแบบได้แค่ ใบสเปก/DXF/PDF): client ส่ง `{ format }` ไปกับ
  `POST /projects/:id/export-authorizations` (`ExportFormat`, `isProOnlyExport` ใน shared/contracts/billing.ts) → `BillingService.authorizeExport`
  ผ่านด่านสิทธิ์ปกติก่อน แล้ว plan ≠ pro → 402 `PRO_REQUIRED` (`details.price` = catalog.pro); UI ป้าย "Pro" บนปุ่ม SVG/AI, กดแล้วเปิด
  PaywallModal kind pro + `proOnly` (ไม่เสนอซื้อรายแบบ); ไฟล์ .ai = เนื้อหา PDF ชุดเดียวกับ "แบบพิมพ์ 1:1" (Illustrator เปิดแบบ PDF-compatible)
- โควตาพื้นที่เก็บงานบน cloud (ตัดสินใจ 23 ต.ค. 2026: Freemium 20 MB / Pro 1 GB ต่อ workspace) — **ทำไว้รอแต่ยังไม่เปิดใช้ทุก environment**:
  `isStorageQuotaEnabled` (`server/http/router.ts`) คืน false → `ProjectService`/`AssetService` ไม่ได้รับ `StorageQuota` (null = ทำงานเหมือนเดิม);
  เปิดแล้ว `StorageQuota.assert` (`server/modules/billing/storageQuota.ts`) เรียก RPC `check_storage_quota` ก่อน create/save/import งาน
  และก่อนออกตั๋วอัปโหลดรูป → ไม่ผ่าน = 402 `STORAGE_QUOTA_EXCEEDED` (migration `20261027000900_storage_quota.sql`: ตาราง `storage_quotas`
  ปรับตัวเลขได้, `projects.document_bytes` จาก trigger); นับเอกสารงานที่ไม่ถูกลบ + รูปที่งานอ้าง (รูปซ้ำนับครั้งเดียว) ลบงานแล้วคืนทันที;
  บันทึกที่ไม่เพิ่มพื้นที่ผ่านเสมอ (Pro หมดอายุแล้วเกินโควตาก็ยังแก้/ลดงานได้); client ขึ้น "พื้นที่เก็บงานเต็ม" (`src/core/storageQuota.ts`);
  ก่อนเปิด: apply migration ก่อน (เปิดก่อนมี RPC = บันทึกงานล้มทั้งหมด) + ยกเพดานเดิม `storage_usage.quota_bytes` 250 MB
  (นับรูปที่เคยอัปโหลดทั้งหมด ไม่ลดเมื่อลบ) — รายการเต็มใน docs/billing-freemium-pro.md §1
- 402 สองรหัส: `PAYMENT_REQUIRED` (`POST /projects/:id/export-authorizations` ของแบบที่ยังไม่ซื้อและไม่ใช่ Pro, `details.price`) และ `AI_CREDITS_EXHAUSTED` (AI route, `details.credits/plan`); 409 `ALREADY_LICENSED` / `AI_REQUEST_IN_PROGRESS` / `ORDER_NOT_PAYABLE`; ปุ่มดาวน์โหลดบน cloud ต้องขอ authorization จาก server ก่อนสร้างไฟล์ทุกครั้ง (server ตัดสินสิทธิ์ ไม่ใช่ client)
- AI บน cloud ใช้คีย์ของระบบ `ANTHROPIC_API_KEY` (+ `BOX_SPEC_MODEL`) ฝั่ง server เท่านั้น — client ไม่ส่งคีย์ (header BYOK `x-packit-anthropic-api-key` และ `AI_API_KEY_*` ถูกถอดแล้ว); ไม่มีคีย์ → 503 `CONFIGURATION_ERROR`; เครดิต 1 ต่อคำขอ ทั้ง box-spec และ artwork (`ai_requests.reserved_units` ล็อก 1 ด้วย constraint — คิดแพงกว่านี้ต้องมี migration) หักตอนจอง (`reserve_ai_credit`) คืนเมื่อ provider ล้ม (`settle failed`) ผลกลับมาแล้วไม่คืน; คำขอค้าง `reserved` ต่อ workspace ได้ไม่เกิน 2 (เกิน → 429 `AI_RATE_LIMITED`); settle เก็บ model/โทเคน/แนบรูปใน `ai_requests` — ดูต้นทุนด้วย `npm run ops:ai-usage:report` (cloud ผ่าน env `PACKIT_REPORT_DATABASE_URL`, ราคาส่งเป็น flag เอง); log server เป็น JSON บรรทัดเดียวผ่าน `server/logging.ts` (ตัดคีย์/token/อีเมลเสมอ — ห้าม `console.*` ข้อมูลดิบในเส้นทาง billing/AI)
- โหมด local-demo (`dev:local`) ไม่มี paywall/ลายน้ำ (App ไม่ได้รับ prop `cloud` → `watermarkOn = false` และ `gatedDownload` ข้าม `authorizeExport`) และยังใช้ BYOK กับ legacy `/api/box-spec` ได้
- ลายน้ำ (`src/core/watermark.ts` pure) อยู่บนพรีวิวเท่านั้น: DielineSVG prop `watermark`, texture 3D ผ่าน `useArtTexture`, overlay ของ StickerSheetPreview — **ห้าม** ทำเป็น Deco เพราะ Deco ไหลเข้า snap/DPI/contour/ไฟล์ส่งออก (ไฟล์ใช้ `dielineSVGString` คนละทางจึงไม่มีลายน้ำ)
- หน้าแพ็กเกจและราคา `src/components/PricingPage.tsx` (เต็มจอ z-index 260 ใต้ modal 300): ในแอปเปิดจากชิปแพ็กเกจบน header/ลิงก์ "เปรียบเทียบแพ็กเกจทั้งหมด" ใน PaywallModal — ปุ่มซื้อเปิด PaywallModal ซ้อนด้านบน (Esc ปิด modal ก่อนผ่าน `escapeDisabled`); หน้าเข้าสู่ระบบ cloud มีลิงก์ "ดูแพ็กเกจและราคา" (โหมดผู้เยี่ยมชม: ไม่มี catalog เพราะ endpoint ต้อง login → ใช้ราคาสำรองของ PaywallModal และไม่แสดงจำนวนเครดิต) — ข้อความเปรียบเทียบ/FAQ ต้องตรงกติกาใน docs/billing-freemium-pro.md §1
- client: สิทธิ์โหลดซ้ำเมื่อกลับมาออนไลน์/focus (≥30 วินาที)/เปิดหน้าแพ็กเกจ (`entitlementsStatus` loading/ready/error, error → ชิป "ลองใหม่"); เครดิต 0 เปิด Copilot ดูประวัติหรือกดดูแพ็กเกจจากในแผงได้ ปุ่มส่งคำขอจะปิดเมื่อสิทธิ์พร้อมและเครดิตหมด; ออฟไลน์ → ปุ่มดาวน์โหลดไฟล์ผลิตปิด; fetch ล้ม → `ApiClientError` `NETWORK_ERROR` (durable save queue ถือเป็น retry); เตือนก่อนลบ/ทำสำเนางานที่ซื้อแล้วผ่าน `src/core/designLicense.ts`
- ตรวจ UI ด้วยตา: `npm run dev:local` แล้วเปิด `/tests/browser/paywall.html` (mount App ด้วย fake CloudProjectBridge สลับ free / ซื้อแล้ว / Pro / Pro หมดเครดิต + ปุ่ม purchases off / offline / plan error ไม่ต้องมี Supabase); เทสต์ที่ต้องมี Docker: pgTAP `0006_billing.test.sql`, `tests/integration/billing.lifecycle.test.ts`, `test:http:local` (AI 401/503/422 + billing smoke), `test:e2e:local` (มีขั้น paywall → จำลองชำระ → ไฟล์ไม่มีลายน้ำ; บน macOS ตั้ง `PACKIT_E2E_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`) — ผ่านครบเมื่อ 14 ต.ค. 2026
- cleanup ของสคริปต์ local/เทสต์ integration ต้องลบตาราง billing ก่อน `projects` (orders/design_licenses อ้าง projects แบบ restrict; subscriptions อ้าง orders) — เพิ่มตารางใหม่ต้องเพิ่มในทุก cleanup block

## Gotchas

- three ต้อง >= 0.185 — r175 มีบั๊ก ExtrudeGeometry ไม่สร้างฝาหน้า-หลังเมื่อ bevelEnabled:false (กล่องกลายเป็น wireframe)
- เปลี่ยนเวอร์ชัน dependency แล้วต้องลบ `node_modules/.vite` แล้วรีสตาร์ท dev server ไม่งั้น pre-bundle เก่าค้าง
- พิกัดแผ่นคลี่: x ขวา y ลง หน่วย mm; แปลงเป็น 3D ที่ (x, -y, 0)
- ฟอนต์ไทย self-host ผ่าน `@fontsource/*` (import ใน main.tsx, ไม่พึ่ง Google CDN); ข้อความเลือกได้หลายฟอนต์ (registry `FONTS` ใน artwork.ts: noto/sarabun/prompt/kanit) + น้ำหนัก 400/700 — เพิ่มฟอนต์ใหม่ต้องทำ 3 จุด: import css ใน main.tsx, เพิ่มใน `FONTS`, และ `ensureThaiFont` โหลดให้; ก่อน rasterize ลง canvas (renderArtworkCanvas/ใบสเปก) ต้อง `await ensureThaiFont()` เพราะ fontsource โหลด subset ต่อน้ำหนักแบบ lazy — ถ้าไม่รอ canvas จะ fallback ทำให้ไทยในไฟล์ export เพี้ยน;
  texture 3D (`useArtTexture`) วาดทันทีไม่รอ แล้ววาดซ้ำเมื่อฟอนต์ของข้อความโหลดเสร็จ (`textFontsKey`/`fontsReady` ใน artwork.ts → `fontTick`)
  ไม่งั้นข้อความใน 3D ค้างเป็นฟอนต์สำรองจนกว่าจะแก้งาน
- regex กรองตัวอักษรไทยต้องรวม `\p{M}` — สระบน/ล่างและวรรณยุกต์เป็นเครื่องหมายกำกับ ไม่ใช่ `\p{L}` (mock งานศิลป์เคยได้ "คร" แทน "ครีม")
- PDF (`dielinePDFBytes`) ใช้ Helvetica (ASCII เท่านั้น): ป้ายบอกขนาดภาษาไทย (ฉลาก/ถุง) ต้องส่ง `dimMasks` = ภาพ 1 บิตจาก
  `renderDimTextMasks` (src/core/pdfDimText.ts, canvas 600 dpi + Noto Sans Thai) → ImageMask + RunLengthDecode ในเลเยอร์ dims
  (ไม่ส่ง = ตัดอักษรนอก ASCII ทิ้ง ไม่ขึ้น ?); ภาพลายใน PDF เป็น JPEG ทึบ → สีพื้นต้อง bake ลง raster ด้วย
  (`renderArtworkCanvas` base.fillColor) ไม่งั้นพื้นขาวของภาพทับเลเยอร์สีพื้นเวกเตอร์จนหาย
- ขนาดตัวอักษรป้ายบอกขนาด = `dimTextSize` (ตามขนาดแผ่น 3.5–6 มม.) ใช้ร่วม SVG/PDF — อย่าใส่ fontSize ตายตัวในไฟล์ (แผ่นเล็กตัวเลขล้น);
  blueprint บนจอใช้ขนาดคงที่ทุกระดับซูมแทน — ป้ายขนาดและตัวเลขไม้บรรทัด 16px สีฟ้า `DIM_COLOR` + เงาเขียวบางรอบตัวอักษร (`DIM_TEXT_PX`/`RULER_TEXT_PX`, filter `dim-glow`; ผู้ใช้ขอ 1 ธ.ค. 2026); ตำแหน่งเส้นบนจอผ่าน `layoutDims` (`src/core/dimLayout.ts`, pure: เส้นนอกกรอบแผ่นจัดเป็นชั้นต่อด้าน ชั้นแรก 28px ห่างกันชั้นละ 30px คงที่ทุกซูม, เส้นที่ช่วง+ป้ายซ้อนกันได้คนละชั้น, มีเส้นต่อจางจากขอบแผ่น — ไฟล์ส่งออกใช้ตำแหน่งเดิมของ generator; ผู้ใช้แจ้งเส้นชิด/ทับกัน 2 ธ.ค. 2026); ตัวเลขบอกขนาดอยู่ฝั่งนอกเส้น (ห่างกึ่งกลางแผ่น) ไม้บรรทัดถัดออกไปจากป้าย (เปิดไม้บรรทัด = กริดยาวออกไปถึงขอบในของตัวเลขไม้บรรทัดซ้าย/ล่าง และยื่นด้านบน/ขวาระยะเดียวกันเลยป้ายฝั่งนั้น — ไม่มีไม้บรรทัดบน/ขวา) และ `pad` ของ viewBox คำนวณจากขนาดตัวอักษรเป็นมม. ที่ซูมพอดีจอ — แยกต่อด้าน (`padSides`, หมุนตามมุมมอง): เผื่อที่ป้ายขนาด+ไม้บรรทัดไว้เสมอแม้ปิดอยู่ (เปิด-ปิดแล้วแผ่นไม่ย่อ-ขยาย, ผู้ใช้แจ้ง 2 ธ.ค. 2026) แต่ไม้บรรทัดกินแค่ซ้าย/ล่าง บน/ขวาเว้นแค่ป้าย + ป้ายที่ยาวเกินเส้นตัวเอง; หมุนมุมมอง (`rot`) แล้วตัวอักษรต้องอ่านได้: ไม้บรรทัด/ป้ายไกด์/ป้ายด้านถอดการหมุนต่อตัว (ตั้งตรง), ป้ายขนาดขนานเส้นแต่พลิก 180° เมื่อจะกลับหัว (`readableAngle`) — วางจากจุดกึ่งกลางข้อความ (dominant-baseline central) ตำแหน่งจึงไม่ย้ายฝั่ง; พิกเซล→มม. วัดจากกล่องเนื้อหาของ SVG (ไม่รวม padding); V2 พื้นที่วางแบบเต็มกรอบ ไม่มี padding (ผู้ใช้ขอ 7 ธ.ค. 2026): `.dieline-svg` ดึงขึ้นชนขอบล่าง header ด้วย margin ลบเท่า `--v2-body-top` และซ้ายชิดขอบแผงซ้ายเท่า `--v2-body-gap` (ช่องห่างของ .body) ลงถึงขอบล่างแถบซูม แถบเครื่องมือ/ย้อน-ทำซ้ำ/ดูสีแบบพิมพ์/เครื่องมือมุมมอง/เลเยอร์ลอยทับ — ช่องที่ "พอดีจอ" เว้นให้แถบเป็นตัวแปร CSS px ล้วน `--bp-fit-t/r/b/l` (82/12/42/12; จอแคบ 140/164) อ่านโดย `fitInsets` (บวกส่วนที่ margin ลบดึงออกนอกกรอบเอง) → `fitSides` จัด viewBox/กึ่งกลาง, `visRect` (ป้ายระยะไกด์) และถังขยะไกด์ใช้ช่องนี้; padSides (ขอบป้ายขนาด/ไม้บรรทัด) ไม่รวมช่องแถบ
- ตัวเลขบน blueprint คือระยะ score จริง (บวกเผื่อความหนาแล้ว) จึงใหญ่กว่าค่าที่ผู้ใช้ตั้งเล็กน้อย — ตั้งใจ ไม่ใช่บั๊ก
- แผนเฟสเดิม (FEFCO 0427, sleeve, export PDF/DXF, โลโก้/ข้อความ, ขวด revolve + ฉลาก) เสร็จครบแล้ว
- ชนิดงาน (packKind ใน materials.ts) แยก 3 path จากวัสดุ: `box` (foldable) / `vessel` (revolve) /
  `pouch` (form==='pouch') — App เลือก generator + viewer + label UI ตาม kind ไม่ใช่ `mat.foldable` ตรง ๆ
  แล้ว (ถุงกับภาชนะต่างเป็น !foldable ทั้งคู่); เพิ่มชนิดงานใหม่ต้องเพิ่ม kind + แตะจุดที่เช็ค kind ใน App
- วัสดุพับไม่ได้ (pet-bottle/glass/aluminum) → เส้นทางภาชนะใน `src/core/vessel.ts`:
  โปรไฟล์ revolve ต่อชนิดวัสดุ (LatheGeometry ใน VesselViewer3D) + dieline "ฉลาก" พันรอบตัว
  — ฉลากเป็น Dieline ธรรมดา ระบบ artwork/export/guides/ใบสเปกเดิมจึงใช้ได้หมด
  ความหมายขนาด: W = ⌀ตัว, D = ⌀ปาก/คอ, H = สูงรวม (template ถูกละเลย); `isVessel` = !foldable && form≠pouch
  ขวด/โหล/กระป๋อง แยกสูงตัว/คอ: `Project.neckH` (ไม่ใส่ = `defaultNeckH` สัดส่วนเดิมตามวัสดุ, clamp ด้วย `resolveNeckH`)
  ตัว = ก้นถึงปลายไหล่ (H − คอ) สัดส่วนลำตัว/ไหล่/ช่วงฉลากอิงความสูงตัว; UI โชว์ สูงตัว/สูงคอ + สูงรวม — ปรับตัวจะตรึงคอ,
  ปรับคอตัวคงเดิม (H เปลี่ยนตาม); thread แบบ labelStyle + schema cloud; หลอดครีมไม่ใช้
  ไหล่ (รอยต่อตัว→คอ): `Project.shoulderH` (มม. อยู่ในความสูงตัว ไม่เพิ่มสูงรวม; ไม่ใส่ = `defaultShoulderH`, clamp `resolveShoulderH`)
  + `shoulderStyle` round/slope/flat (`shoulderPts`: โค้ง Q / เส้นตรงกรวย / มุมมนรัศมี≈สูงไหล่แล้วบ่าแบน) — สัดส่วนต่อวัสดุใน `SHAPES`;
  ฉลากมาตรฐานขอบบนอยู่ใต้ไหล่เสมอ; `generateVessel(box, mat, labelStyle, { neckH, shoulderH, shoulderStyle, label })`
  ฉลากกำหนดเอง `Project.labelBox` {y ขอบล่างจากก้น, h สูง, w ยาวรอบตัว} (เก็บเฉพาะคีย์ที่ตั้ง; เลือกรูปแบบฉลาก = ล้าง y/h):
  clamp บนลำตัวตรง (`Vessel.labelRange`); w ≥ เส้นรอบวง = พันรอบ+ทับกาว, น้อยกว่า = ฉลากแผ่นหน้าแผงเดียวไม่มีกาว →
  `Vessel.labelArc` (มุมหุ้ม) ให้ viewer สร้าง Cylinder ส่วนโค้งกึ่งกลางด้านหน้า; `labelBox.rot` องศา (0 หน้า, 180 หลัง → `Vessel.labelRot`
  หมุน mesh ฉลาก — **ถอด UI ออกแล้ว** 23 ต.ค. 2026 และ App ตัดค่าที่เคยเก็บทิ้งก่อน generate (`labelNoRot`) ฉลากอยู่ด้านหน้าเสมอ; engine ยังรองรับ); หลอดครีมไม่ใช้. ช่วงลำตัวตรงมาจาก `profileFor().straight` (ไม่ใช้เกณฑ์รัศมี — ขอบปากอาจกว้างเกือบเท่าตัว)
  ปากขวดทุกชนิด (PET/แก้ว/อะลูมิเนียม) มีขอบปากวงแหวน (`SHAPES.ring`, สูง `mouthLip`) → `Vessel.mouth`; ฝาขวดเลือกได้
  `Project.capStyle` none/screw/flip/pump/cork/foil/crown (crown = ฝาจีบโลหะสูง ≤9 มม. จีบ 21; เลือกแล้วปากเป็น crown finish วงแหวนเตี้ย 2.5–5 มม. ผ่าน `VesselShape.capStyle` → `mouthLip` ฝาจึงครอบลงใต้วงแหวน; foil = แคปซูลฟอยล์หุ้มหัวจุก+คอ ไม่เลยโคนคอ + ก้านจุก `inner`; จุกก๊อกเสียบในคอ ลึกไม่เลย `mouth.neckY`, สีเริ่ม `defaultCapColor`) + `capColor` — `capShape(style, mouth)` (pure) คืน lathe + ชิ้นกล่องเล็ก, ภาพ 3D เท่านั้น
  (ไม่อยู่ใน dieline), ครอบลงต่ำกว่าวงแหวน; PROJECT_FILE_VERSION 14
  ขวดเหลี่ยม (แก้ว/PET เท่านั้น `canRectBottle`): `Project.rectDepth` = ลึกลำตัว (มีค่า = เหลี่ยม; W = กว้าง) → `Vessel.rect` (`RectSection`)
  หน้าตัดสี่เหลี่ยมผืนผ้ามุมมน (`RECT_CORNER`·ด้านสั้น) ไล่เป็นวงกลมที่คอด้วย `rectSectionAt(rs, r)` ตามรัศมีของโปรไฟล์ขวดกลมชุดเดิม
  (ใช้ร่วม 3D `rectBodyGeometry` + ความจุ `vesselVolumeMl(profile, rect)`); `circ` = เส้นรอบรูปจริง, `labelR` = circ/2π จึงใช้สูตรฉลากเดิมได้;
  ฉลากเลือกพันรอบ (รอยต่อกลางหลัง) / หน้าเดียว (`labelBox.w` ≈ 90% หน้าแบน) → `rectLabelGeometry` แถบตามเส้นรอบรูปเริ่มกึ่งกลางหน้า
  (ฉลากลอย 0.3 มม. → เดินตามสัดส่วนเส้นรอบรูปที่ลอย ไม่งั้นพันรอบเหลือช่องที่รอยต่อ; FrontSide ไม่ให้ด้านในโผล่ผ่านแก้วใส);
  คอ/ขอบปาก/ปากกลมเสมอตั้งแต่โคนคอ `RectSection.yn` (= `mouth.neckY`; ส่ง y ให้ `rectSectionAt` — ขอบปากวงแหวนกว้างกว่าคอ ถ้าตัดสินจากรัศมีอย่างเดียวปากจะเหลี่ยมนิด ๆ); `roundedRectPoint` ที่ r = 0 ต้องคืน (0,0) — NaN ทำ normal ทั้งก้นเพี้ยนเป็นแถบดำ; สลับวัสดุอื่นล้าง rectDepth; PROJECT_FILE_VERSION 22
- หลอดครีม (tube-laminate, path ภาชนะ): W = ⌀ท่อ — ลำตัวสร้างจาก `tubeSection` (pure, vessel.ts) หน้าตัดวงรีเส้นรอบวงคงที่ πW
  (กลมที่ไหล่ → แบนกว้าง πW/2 ที่ซีล, ด้านข้างหัวกระสุน 1−v^`TUBE_BULLET`) ใช้ร่วม 3D + ความจุ (`tubeVolumeMl`); ตั้งบนฝา flip-top
  กว้างเกือบเท่าท่อ (`tubeCapR`), ซีลบน `TUBE_SEAL` มีลอนกด; dieline = แผ่นพิมพ์ (printing area) แบบโรงพิมพ์หลอดลามิเนต (`tubeSheet` ใน vessel.ts): กว้างเท่ารอบวง πW
  รอยต่ออยู่ขอบซ้าย/ขวา (= สันข้างซ้ายของหลอดมองจากหน้า) ไม่มีปีกทับกาว, สูง = ยาวท่อ (โคนไหล่ → ปลายซีล); กลางหน้า `TUBE_FRONT_U` ¼ (`Dieline.frontX`)
  · สันพับ ½ (crease) · กลางหลัง ¾; ห้ามพิมพ์ แถบซีล 5 มม. + `TUBE_BOTTOM_NO_PRINT` 3 มม. เหนือไหล่ (crease) แผง label = พื้นที่พิมพ์ได้สูงสุด;
  เส้นกลางหน้า/หลัง (ประแดง) ลอนซีล ไหล่/คอใต้เส้นกลางเป็น `Dieline.refs` (พรีวิวเท่านั้น); 3D พันรอบเริ่มที่รอยต่อ θ = π, v จากตำแหน่งจริงบนแผ่น
  (`Vessel.tubeSheet`: y แผ่น = H − y); ขวด/โหลยังเป็นฉลากพันรอบ (รอยต่อกลางหลัง)
  ฝาหลอด (กลุ่ม "ฝาหลอด", ใช้ `Project.capStyle`): ไม่ใช่ 'oval' = ฝาฟลิปท็อปกลม (เดิม); 'oval' = ฝาเหลี่ยม — ฝาเกลียวหน้าตัดสเตเดียม
  สูง `TUBE_OVAL_CAP_FRAC`·H (`ovalFlipCapGeometry` ใน components/tubeCapGeometry.ts: ฝาพับช่วงล่าง `TUBE_LID_FRAC` ขอบมน = รอยต่อ + ร่องงัดรูปซุ้มลึกจริงบนหน้าแบนด้านหน้า) + ลำตัวโคนวงรีแบน `tubeOvalSection` (ลึก = `TUBE_OVAL_ASPECT`×กว้าง ที่เส้นรอบวง 2πR
  → `TubeShape.oval` ให้ `tubeSection` ไล่จากหน้าตัดฝา → วงรีโคน → ซีลแบน); `capColor` ใช้กับฝาหลอดด้วย; ขวดที่ได้ 'oval' ไม่มีฝา; PROJECT_FILE_VERSION 16
- วัสดุถุงฟิล์ม (pouch-foil/pouch-kraft/pouch-clear, form==='pouch') → `src/core/pouch.ts`:
  ถุงฟิล์ม — (1) dieline แผ่นฟิล์มแบน (ข้างจีบ/ก้นแบน: [หน้า][หลัง][ลิ้นกาว]; pillow: [ครีบ][หลังซ้าย][หน้า][หลังขวา][ครีบ];
  ซองแบน 3 ด้าน: แผงหน้า+หลังแยก ซีล ⊔ (ซ้าย-ล่าง-ขวา `FLAT_SEAL` 3 มม.; มีรูแขวน → ซีลบนเป็นหัวซอง `FLAT_HANG_HEADER`) ปากบนเปิดไว้บรรจุ — 3D `flatZ`/`flatAt` ซีลแบนรอบ 4 ด้าน กลางพองบาง,
  ความจุซองแบนใช้สูตรปริมาตรซองแบนตอนบรรจุเต็ม (ไม่ใช่ความหนาที่แสดงใน 3D);
  doypack: แผงหน้า+หลังแยก ดูด้านล่าง) เป็น
  Dieline ปกติ ไหลผ่าน artwork/export/CMYK/ใบสเปกได้เลย (2) ทรง 3D ใน PouchViewer3D = พื้นผิว loft
  หน้าตัดวงรีเปลี่ยนตามความสูง (`pouchWidthFactor`/`pouchDepthFactor` เป็น pure ทดสอบได้: ก้นแบนตั้งได้
  พุงกลางป่อง ปากซีลแบน) + UV แม็พ frontRect/backRect ให้ลายอ่านไม่กลับด้านเมื่อมองจาก +Z (texture flipY=false)
  ความหมายขนาด: W = กว้างถุง, D = ลึกก้น (clamp ≤ W, ≥10; ซองแบนไม่ใช้ D), H = สูงลำตัว (template ถูกละเลย)
  รูปแบบถุง `pouchStyle` (`POUCH_STYLES`) 7 แบบ: 'stand' doypack ก้นตั้ง / 'kseal' ถุงตั้งก้น K (stand up pouch: เหมือน doypack ทุกอย่าง
  แต่แนวพับก้นตรง + ซีลมุมก้นทแยงรูป K `KSEAL_REACH` บน dieline (อยู่ในครึ่งก้นที่พับเป็นฐาน), 3D ข้างตรงดิ่งเต็มกว้างถึงพื้น
  มุมก้นเหลี่ยม ไม่หักเข้า (ไม่มี `doypackCorner` / `DOYPACK_PULL`) + ฐานพิมพ์ลายแบบถุงตั้ง; PROJECT_FILE_VERSION 21) / 'flat' ซองแบน 3 ด้าน (ไม่ใช้ D) /
  'gusset' ซองข้างจีบ brick (front+จีบ+back+จีบ, ทรงแท่ง) / 'box' ก้นแบนตั้งเหลี่ยม (จีบข้าง+ก้น gusset, ตั้งได้) /
  'pillow' ซองหลังกลาง (ไม่ใช้ D, fin seal กลางหลัง, พองนุ่ม) / 'spout' ถุงมีจุก (ก้นตั้งเหมือน stand + จุก 3D + marker บน dieline)
  — dieline คุมด้วย sideGusset (gusset/box) + bottomGusset (stand/box/spout) + sb (flat/gusset/pillow);
  โปรไฟล์ 3D ผ่าน `pouchDepthFactor(v, style)` + `pouchWidthFactor(v, style)` + `pouchSection(θ, style)`
  (gusset/box ใช้ superellipse = ทรงเหลี่ยม) + `Pouch.depth3D`/`stands`/`spout`; `generatePouch(box, mat, { style, zipper })`
  ยกเว้น 3D ของ gusset (แบบถุงกาแฟซิปล็อก) ใช้ `brickShape`/`brickRows`/`brickAt` (pure): หน้า-หลังกว้างเต็มถึงขอบบน (ไม่มีไหล่หลังคา)
  ก้นแบน จีบข้างเปิดเต็มที่ก้นแล้วเรียวปิดขึ้นหาปาก — ด้านข้างทรงหัวกระสุน b = 1−u^`BRICK_BULLET` (ความลึกครึ่งจีบคงที่ → รอยจีบพับเข้าเอง),
  ความสูงผนังหาโดย bisection ให้ความยาวโค้งผิวหน้า = ฟิล์ม (`samples` สะสมความยาว ใช้ทั้งแถว/`brickAt`) → ผนัง+ช่วงแบน+ก้นพับ (`baseL`) = H,
  ซีลบน = แถบซีลบน มุมมน `BRICK_CORNER_R` (แถวบนสุดหดครึ่งกว้างตาม `BrickRow.cut`); สันข้างใน viewer ใช้จุดซ้ำ (normal ไม่เฉลี่ยข้ามสันพับ)
  และจีบที่พับแบนในซีลถูกบีบเข้าแกนกลาง (`boxSectionPt` b<1.5) กัน z-fighting เป็นรอยดำที่ขอบ
  — ก้นแบนแม็พฟิล์มปลายแผงช่วง baseL อยู่กลุ่มลาย (เดิมเป็นสีพื้น → เห็นแถบขาวใต้ถุง)
  มีซิป → `BrickShape.flatL` = ช่วงคอแบนใต้ซีลบนลงถึงใต้แถบซิป (ซิปหนีบหน้า-หลังติดกัน) ผนังเรียวจบใต้ช่วงนี้; ซีลก้นยาวเกินฐาน
  (จีบแคบ) พับขึ้นแนบผนังหลังด้านนอก
  — `src/components/pouchGeometry.test.ts` ตรวจทุกจุดของ mesh ไม่พ้นทรงถุง
  → UV ตรง dieline; ซิป/วาล์ว/tin-tie ของ gusset วางตามระยะบน dieline ผ่าน `brickAt` (ไม่ใช่ v×H)
  ถุงตั้ง/มีจุก (stand/spout) = doypack แบบงานพิมพ์จริง: dieline เป็นแผงหน้า [0,W] + หลัง [W,2W] แยกด้วยเส้นตัด แต่ละแผงมี
  ซีลข้าง `DOYPACK_SEAL` 3 มม. สองด้านตลอดความสูง + ซีลบน `DOYPACK_TOP_SEAL` 5 มม. (มีรูแขวน → หัวถุง 12) + ครึ่งก้น D/2 (ถุงมีจุกยังใช้ซีล 6/10 เพราะมุมมนต้องตัดในเนื้อซีล; `Pouch.sideSeal` บอกค่าที่ใช้จริง) ใต้ลำตัวที่ซีลโค้ง (`DOYPACK_BOTTOM_SAG`, Q curve)
  ไม่มีลิ้นกาว/รอยต่อหลัง (`backSeam` ใช้กับ pillow เท่านั้น); รูแขวน/รอยบากเจาะทั้งสองแผง
  3D ใช้ `doypackRows`/`doypackAt`/`doypackZ` (pure): ผิวหน้าแม็พแผงช่วงซีลบน → แนวพับก้น `doypackFold` (ถุงตั้ง/ก้น K/ถุงมีจุก: ครึ่งก้นใต้แนวพับ
  เป็นฐานเลนส์พิมพ์ลาย จากขอบฐานเข้าหาแนวพับกลางก้น — แถบซีลก้น `doypackRimH` (ช่วงฟิล์ม `DOYPACK_RIM_T`) ห้อยดิ่งจากขอบล่างผิวหน้า
  ถึงพื้น (ผิวหน้ายกขึ้นเท่า rim; มองหน้าเป็นแถบตามขอบล่างต่อจากซีลข้างเป็นมุมเหลี่ยม) แล้วก้นโก่งเป็นโดม `doypackBaseLift`
  (`doypackBasePoint`) → สูง 3D = แถบซีลก้น + ลำตัว + ซีลบน;
  ไม่มีก้น gusset = แม็พทั้งแผงลงผิวหน้า ฐานไม่พิมพ์) ซีลข้าง/ซีลบนแบนที่ ±`DOYPACK_FIN`,
  ช่วงพองหน้าตัดเลนส์ `lensZ`; ด้านข้างทรงหัวกระสุน 1−v^`DOYPACK_BULLET` (หนาสุดที่ก้น) จากพื้นถึงปลายแหลมใต้ปีกซิป (ซิปหนีบปากแบน)
  ซีลข้างตรงเกือบดิ่ง (ดึงเข้าแค่ `DOYPACK_PULL`) มุมก้นเหลี่ยม (ไม่มีมุมมน) — ห้ามหดความกว้างตามความยาวโค้งเต็มที่ (ทำแล้วถุงเรียวผิดทรง);
  ทั้งถุงเรียวเข้าหาก้น: ขอบข้าง (ซีลข้างพร้อมช่วงพอง) ร่นเข้า `doypackTaper` 0 ใต้ซิป → `DOYPACK_WEDGE`·W ที่พื้น (ซีลเอียงตามถุง);
  mesh สมมาตรซ้าย-ขวา (เส้นทแยงของ quad สะท้อนกันสองครึ่ง) และ viewer เปิดถุงตั้ง/ก้น K มาหน้าตรง (ถุงอื่นมุมเฉียงเดิม);
  ขอบซีล (หนา 2·FIN) + ฐานเลนส์ = material 1; ซิป/วาล์ว/tin-tie/จุกวางผ่าน `doypackAt`
  ถุงมีจุก (spout) ต่อยอด doypack: แผงไดคัทมุมมน `SPOUT_CORNER_R` (≤ ซีลข้าง) ตัดแยกสองชิ้น + แนวเชื่อม "เรือ" จุกกลางขอบบนทั้งสองแผง
  (`spoutMarker` r/bw/bh ใช้ร่วม dieline/3D/ตรวจซิป); 3D ใช้ `spoutRows`: ปากไม่บีบแบนเพราะเรือค้ำ — ช่วงไหล่ `SPOUT_SHOULDER` รวบเข้าหาเรือ
  (ฟิล์มเหลือเป็นแผ่นแบน `flat` + หน้าตัดขอบลาด `sectionZ`), ก้นพับเป็นฐานพิมพ์ลายแบบถุงตั้ง (แถบซีลก้น + โดม, ซีลข้างแบนตลอด ไม่แยก Λ),
  มุมมนตัดฟิล์มเฉพาะแถวบน (`cut`, UV 1:1 ไม่บีบลาย — มุมล่างอยู่ในฐาน), ลอนเกลียวเรือใต้ฟิล์ม (`rib`); ฝา = คอ+เกลียว+ปีกรอง+ฝาหยัก
  จุกมุม `pouchAddons.spoutAt` 'left'/'right' (มองจากหน้า; ไม่ใส่ = กลาง; PROJECT_FILE_VERSION 23): มุมบนตัดเฉียง 45° ขา `spoutChamfer`
  (เรือกว้าง bw + `SPOUT_CHAMFER_MARGIN` สองข้าง) ปลายขอบเฉียงมน `SPOUT_CHAMFER_FILLET` (`filletPoly`), เรือตั้งฉากกลางขอบเฉียง,
  ซีลข้าง/บนฝั่งจุกเริ่มที่แนวซีลขนานขอบเฉียง; แผงหลังมุมสะท้อน (หน้า-ซ้าย = หลัง-ขวาบนแผ่นคลี่) → `Pouch.spoutCorner {side, c}`;
  3D ใช้ทรง doypack ปกติ (`doypackRows` แถวละเอียด `DOYPACK_CORNER_ROWS`, ไม่ใช่ `spoutRows`) + ฟิล์มนูนคลุมเรือ `spoutCornerBulge`
  (max กับผิวเดิม) + มุมที่ตัดทิ้ง `Pouch.trims` เจาะด้วย mask เดียวกับรอยบาก (ขอบบนหนา 2·FIN จึงแม็พ UV ตามขอบบนจริง) + เรือหน้าตัดวงรี
  และจุกเอียง 45° ที่กลางขอบเฉียง
  ถุงมีจุกเปิด-ปิดด้วยฝาจุก: **ไม่มีซิป/รอยฉีก/รูแขวน/วาล์ว/ที่รัดปาก** — `generatePouch` ใช้แค่ `spoutAt` จาก addons (ค่าที่เคยเก็บไว้คงอยู่ในงาน
  เผื่อสลับกลับรูปแบบอื่น แต่ไม่ถูกใช้), UI ซ่อนออปชันเหล่านี้แล้วโชว์คำอธิบายแทน; จึงไม่มีกติกาซิปทับจุกใน pouchPreflight
  ซองหลังกลาง (pillow): ลิ้นครีบ `POUCH_FIN_SEAL` สองปลายแผ่นประกบกันเป็นครีบกลางหลัง; 3D ใช้ `pillowRows` (pure) หน้าตัดวงรีที่
  เส้นรอบรูป = 2W (ฟิล์มไม่ยืด → ข้างเว้าเข้าตรงที่พอง เหมือนซองขนม), ด้านข้างแหลมหาซีล 1−|2v−1|^`PILLOW_BULLET`, ซีลบน/ล่างแบน,
  ครีบซีลเป็นแถบแนบหลัง (UV = ลิ้นครีบขวา) — สันข้างเป็นรอยพับมน ไม่ใช่ซีล
  ซองข้างจีบใช้ `BRICK_SEAL` 20 มม. ทั้งบน/ล่าง; ครีบบนตั้งตรง ส่วนซีลล่างพับเป็นชั้นบางไปด้านหลังใต้ฐาน
  และแม็พ UV ไปยังแถบซีลล่างเต็มความยาว. รูปแบบถุงอื่นยังใช้ `POUCH_TOP_SEAL` 10 มม.
  ออปชันเสริม `PouchAddons` = { hangHole (รูแขวน euro-hole, ตัดจริง), valve (วาล์วกาแฟ marker บน dieline; 3D = รอยนูนบนฟิล์มเอง `valveReliefProfile` วงแหวน+แผ่นกลาง+ปุ่ม 4 จุด
  ที่ `Pouch.valveAt` รวมกับซิปใน `pouchRelief` → สี/ลายตามถุง ไม่ใช่จานสีแยก),
  tinTie (ที่รัดปาก แถบ 3D) } — ตำแหน่งใช้ค่าคงที่ร่วม dieline/3D (`VALVE_V`/`TINTIE_INSET`/`valveR`)
  ตำแหน่งซิป/รอยบาก: `pouchAddons.zipAt`/`tearAt` (มม. จากขอบบน, ไม่ใส่ = ซิป 18 มม. ใต้ซีล + รอยบากอัตโนมัติเหนือซิป `TEAR_GAP`)
  ซิปใน 3D = รอยปั๊มนูนบนฟิล์มเอง (`zipReliefProfile` แถบนูน+สันคู่ ข้ามทั้งแผ่นที่แนว zipY ผ่าน `useFinishMaps` relief) ไม่ใช่แถบสีแยก
  → สี/ลาย/texture ตามถุงเสมอ; สันซิปต้องกว้างพอ (σ ≥ ~0.75 มม.) ไม่งั้นมองเฉียงเป็นจุดหยัก
  ผ่าน `pouchZipLayout` ชุดเดียวทั้ง dieline/3D; หลักผลิตตรวจใน `pouchPreflight.ts` (รอยบากพ้นซีล → เหนือซิป → ซิปไม่ทับวาล์ว/จุก/ก้นจีบ)
  ซิปล็อกกับรอยฉีกเป็นออปชันแยกกัน: `Project.zipper` = ซิปอย่างเดียว, `pouchAddons.tear` 'none'/'notch'/'zigzag' (`resolveTear`: ไม่ใส่ = มีซิป→notch
  แบบเดิมของ "ซิปล็อก + รอยฉีก", ไม่มีซิป→none; ถุงมีจุกไม่มี zigzag; App ตรึงค่า tear ก่อนสลับซิปให้รอยฉีกไม่เปลี่ยนตาม; PROJECT_FILE_VERSION 24);
  รอยบากไม่มีซิปอยู่ใต้ซีลบน `tearAtDefault`; ขอบฟันปลา = เส้นตัดขอบบนเป็นคลื่นสามเหลี่ยม (`ZIGZAG_PITCH` 4, ลึก `zigzagDepth` ≤ 2 และ ≤ ครึ่งซีลบน,
  เว้นรูแขวน) คำนวณจาก **ตำแหน่งจริงในถุงที่ขึ้นรูป** (`zigzagEdge` + `ZigRegion`: หลังกลับด้าน, จีบพับแบนในซีล, หลังสองซีกของ pillow, ลิ้นกาว)
  ให้ฟันทุกชั้นทับกันเหมือนไดคัทตัดทะลุทีเดียว — แบ่งฟันอิสระต่อช่วงฟิล์มแล้วชั้นซ้อนเหลื่อมกันเป็นขอบมั่วใน 3D (เทสต์ `pouchTear.test`);
  ร่องเข้า `Pouch.trims` → 3D เจาะด้วย mask; brick มุมบนเหลี่ยมเมื่อเป็นฟันปลา (มุมมนทำโดยหดแถวบน → ฟันเลื่อน);
  ซองแบน 3 ด้าน/ซองหลังกลางฟันปลาทั้งขอบบนและล่าง (`zigBottom`: คลื่นชุดเดียวกันสะท้อนลงขอบล่าง ลึก ≤ ครึ่งซีลล่าง `sb`) ถุงอื่นเฉพาะขอบบน
  รอยบาก V ใช้แผนที่ตำแหน่งจริงชุดเดียวกัน (`foldRegions`): บากที่ขอบข้างจริง X = 0/W ทุกชั้นที่ไปจบที่ขอบ (แผงแยก 4 บาก; ซองข้างจีบ 9 = หน้า/จีบสองชั้น/หลัง/ลิ้นกาว;
  ซองหลังกลางที่สันพับ ไม่ใช่ปลายครีบ) — บากชั้นเดียวชั้นหลังปิดรอยไว้จนมองไม่เห็นใน 3D; ข้างพับไม่มีซีลข้าง (`notchInTopSeal`: gusset/pillow)
  → บากในแนวซีลบน `tearInSealAt` (ใต้ซีลจะตัดทะลุเข้าถุง รั่ว — preflight `tear-fold`); ขอบซีลหนาของซองแบนแม็พ UV ตามขอบแผ่นคลี่ให้ mask เจาะ
  รอยบากฉีก V ลึก `tearNotchDepth` (70% ของซีลข้าง ≤ 4 มม. — จบในแถบซีล ไม่ตัดเข้าช่วงบรรจุ) เก็บเป็น `Pouch.tearNotches` (สามเหลี่ยมพิกัดแผ่นคลี่)
  → dieline ตัดตามนี้ และ 3D เจาะผิวด้วย alpha mask พิกัดแผ่นคลี่ (`pouchCutMaskCanvas` → alphaMap + alphaTest ทั้งสองวัสดุ) ใช้ได้ทุกรูปแบบถุง;
  รูแขวน `Pouch.hangHoles` ใช้ mask เดียวกัน (`cut` = ตัดบน dieline; ถุงฟิล์มม้วนเพิ่มรูชั้นอื่นสำหรับ 3D เท่านั้น เพราะเจาะหลังขึ้นรูป —
  หาจาก `foldRegions` ที่ X = W/2: ซองหลังกลางกลางหลังคือรอยต่อ → รูคร่อมปลายฟิล์มสองข้าง (หลัง+ครีบที่พับไปทางเดียวกัน) ไม่งั้นชั้นหลังปิดรู);
  ขอบซีลหนาของ doypack ได้ UV ตามขอบแผ่นคลี่ให้โดน mask ด้วย
  — schema cloud (`server/modules/projects/validation.ts`) เป็น strict: เพิ่มฟิลด์ที่เก็บต้องเพิ่มที่นั่นด้วย ไม่งั้นบันทึกขึ้น cloud ไม่ผ่าน
  ออปชันระดับ Project ของถุง (`pouchStyle`, `zipper`, `pouchAddons`) thread แบบเดียวกับ `labelStyle` ทุกจุด
  (snapshot/sameSnap/sync/openProject/parseProject/projectFile) — เก็บเฉพาะเมื่อ ≠ ค่าเริ่มต้น (addons เก็บเฉพาะคีย์ true);
  เพิ่มฟิลด์ที่เก็บจึงขึ้น PROJECT_FILE_VERSION (ปัจจุบัน 24); ตั้งผ่าน UI หน้าออกแบบ ไม่ผ่าน AI
- รอยพับ 180° ได้สันโค้งจาก `rollBeads` ใน fold.ts (ทรงกระบอกบาง รัศมี = ครึ่งระยะสองชั้น) — ตอนนี้ไม่มี template ใช้แล้ว
- FEFCO 0427 ตามผัง dieline มาตรฐาน: ผนังข้างทบเป็นรอยพับคู่ (ผนัง → สัน กว้าง sp = 3t+0.2 = ผนัง+หู+ชั้นทบ → ชั้นทบ)
  ลิ้นปลายชั้นทบลงช่องบนฐานที่ sp − t/2; ฝาแคบกว่ากล่องข้างละ sp มีปีกข้างคางหมูพับลงด้านในชั้นทบ (stage 4 ก่อนฝาปิด 5),
  ลิ้นหน้ามุมโค้งใหญ่, หูมุมสี่เหลี่ยม, ผนังหน้าเตี้ยกว่า t. `fefco0427Layout` = ผังพับ (เทสต์เรขาคณิตใช้ผังนี้) แล้ว
  `rotateDieline90` ให้ฝาเปิดไปทางขวาแบบมาตรฐาน — template ตั้ง `spin` (−π/2) ให้ Viewer3D หมุนแผ่นกลับ (Euler z ก่อน tilt)
  ผนังหน้าจึงหันหากล้องเหมือนเดิม; เทสต์ท้าย fefco0427.test จำลอง transform ของ viewer ยืนยันว่าตำแหน่งทุกแผงตรงกัน
  โครงเดียวกันใช้ซ้ำ: `rollEndLayout(box, mat, { lid, flap })` — tray = lid:false, rollover mailer = lid:true + flap:'long'
  + front:'wide' (ปีกข้างฝายาวเกือบเต็มฝา มุมฝั่งลิ้นหน้ามน ฝั่งบานพับเฉียง, ผังไม่หมุน ฝาอยู่บน; ลิ้นหน้ากว้างเต็มแผ่น
  = ลิ้นเสียบ (tuck) ด้านในผนังหน้า + หูสองปลายเก็บด้านในปีกข้างฝา → ปิดแล้วเรียบไม่เห็นหู — ลำดับ ทบ 3 → จังหวะสุดท้าย 4:
  ฝา (`Panel.within` LID_LAG เริ่มช้ากว่าเล็กน้อย) + ปีกข้างฝาและหูลิ้นพับทบ 180° แนบในลิ้นพร้อมกัน (within EARLY) → หูกางกลับ 90°
  เข้าในผนังข้าง 5 (`Panel.refold`; ชุดจังหวะ WINDOWS_6) — ปีกต้องพับเกือบเสร็จก่อนฝาหมุนจริง ไม่งั้นมุมปีกฝั่งบานพับลงต่ำกว่าขอบผนังข้าง
  ขณะยังกางนอกกล่อง (foldOrder จับ); หูตั้งฉากระหว่างลิ้นไถลจะโผล่ทะลุฝา จึงทบแนบลิ้นไว้ก่อน (tuckAngle ใช้ within ของฝาด้วย))
  ชั้นทบทุกแบบ roll end สั้นกว่าผนังเท่าความยาวลิ้นล็อก (`rollW = Hp − tabL`) ปลายลิ้นจึงเสมอผิวล่างฐาน ไม่โผล่ใต้กล่อง
- กล่องฝาครอบ FEFCO 0300 (`lidBox.ts`): ถาดฐาน + ถาดฝาลึกเท่ากัน (ฝากว้าง/ยาวกว่า = ด้านนอกฐาน + `LID_CLEAR`) ลิ้นมุม
  สี่เหลี่ยมเต็ม (`buildTrayPiece` opts `squareCorners`, มีร่องหลบ) — 3D พลิกฝา 180° มาวางครอบฐาน: `l-base` เป็นลูกของ `b-base`
  แกนหมุนกึ่งกลางระหว่างศูนย์กลางสองชิ้น + zOffset ยกขึ้นจนขอบฝาวางบนขอบฐาน (stage 4) แล้ว `Panel.slide` สวมลงจนมิดฐาน (stage 5;
  พลิกต้องเสร็จก่อนสวม ไม่งั้นผนังฝากวาดทะลุผนังฐาน), `Panel.assemble` = ประกอบชิ้น ไม่ใช่รอยพับ (rollBeads ข้าม)
- กล่องไปรษณีย์ฝาพับ (mailer ≈0426): ปีกข้างฝาเก็บ "ด้านใน" ผนังข้าง — รอยพับปีกร่นจากขอบนอก `sideIn` = ชั้นวัสดุ (ฝาแคบกว่าผนังหลังข้างละเท่านั้น)
  ปีกพับตั้งฉากกับฝาก่อน (`within` EARLY) แล้วฝาค่อยปิด (LID_LAG) ปีกจึงลงในระนาบด้านในผนังไม่กวาดผ่านขอบบน; `lipIns` = 2t+1 หลบลิ้นกันฝุ่น/ลิ้นหน้า;
  มีรูหิ้ว → ปีกเจาะรูตรงกับผนัง — ตรวจใน `templates/mailer.test.ts`
- ลิ้นเสียบที่ต่อจากฝา (tuck-end/0215/mailer/rollover/0427) ตั้ง `Panel.tuck: true` — มุมพับของลิ้น
  ผูกกับมุมฝาใน `tuckAngle` (fold.ts) ให้ลิ้นงอเข้าระหว่างฝาลงแล้วไถลตามผนังด้านใน; ถ้าใช้จังหวะ stage
  ธรรมดา (ฝาปิดก่อนแล้วค่อยพับลิ้น 90°) ปลายลิ้นจะกวาดทะลุผนังหน้า ~ความยาวลิ้น. template ใหม่ที่มีฝา+ลิ้น
  ให้ตั้ง tuck แล้วเพิ่มเคสใน `src/core/tuck.test.ts`
- ลำดับ stage ต้องเป็นแบบพับจริง: แผงที่จบลง "ใน" ผนังอื่น (ลิ้นกันฝุ่น/ลิ้นมุม/หูมุม) ต้องพับเสร็จก่อนผนังนั้นตั้ง
  (เช่น mailer/trayPiece: ผนังข้าง 0 → ลิ้นมุม 1 → ผนังหน้า-หลัง 2; tray/0427: ผนังหน้า-หลัง 0 → หูมุม 1 → ผนังข้าง 2 → ทบ 3) และ zOffset: พับก่อน = ลึกกว่า (ค่ามากกว่า)
  ไม่งั้นลิ้นกวาดอยู่นอกผนังที่ตั้งแล้วทะลุเข้าไปตอนท้าย — `src/core/foldOrder.test.ts` ไล่ตรวจทุก template อัตโนมัติ
- FEFCO 0215 (`fefco0215.ts`): ผัง ปีกกาว|หลัง|ข้างซ้าย|หน้า|ข้างขวา (เหมือน reverse-tuck — เปลี่ยนจากผังเดิม 17 พ.ย. 2026 ลายงานเก่าจึงตกผิดแผง)
  ฝาเสียบบนที่แผงหลัง ลิ้นกันฝุ่นตรงฝั่งหลัง เฉียงฝั่งหน้า; ก้นล็อก 1-2-3 ตามลำดับพับจริง: (1) ลิ้นหลังลึก Dp/2+tabL มีช่องบากกลาง ~Wp/3
  (stage 1, ในสุด 3·layer) → (2) ลิ้นข้างขอบเฉียงถึงมุมในช่องบาก (u = Dp/2, v = ขอบช่องบาก) แล้วเป็นร่อง + ฟันของอนไปทางหลังเลยขอบใน
  (ร่องคร่อมขอบช่องบาก ฟันอยู่ในช่องบาก — เทสต์ตรวจตำแหน่ง 3D; stage 2, 2·layer) → (3) ลิ้นหน้าคางหมูคอ Wp/3
  (นอกสุด) + ลิ้นปลาย `base-tab` (ลูกมีบานพับที่คอ — viewer ไม่วาดเส้นบานพับจึงดูชิ้นเดียวงอ) งอขึ้นลอดร่องไปพักบนผิวในลิ้นหลัง
  (foldOrder อนุญาต `base-tab→base-back`); จังหวะ WINDOWS_7 ตามที่ผู้ใช้กำหนด: 1 ลิ้นหลังพับเลยระนาบก้น → 2 ลิ้นข้างพับเลย 30°
  → 3 ทั้งคู่ `refold` คืนระนาบพร้อมกัน → 4 ลิ้นหน้าปิด + ลิ้นปลายงอ → 5–6 ปากบน (ลิ้นกันฝุ่น/ฝา/ลิ้นเสียบ หลังก้นเสร็จ);
  ลิ้นหลังเลยมากกว่า (`overBack` จาก max v/u ของลิ้นข้าง เผื่อ 25% ≤ 70°) ให้ลิ้นข้างอยู่ใต้ลิ้นหลังตลอด — กล่องกว้างกว่าลึกมาก (≈5:1) ยังเฉียดตอนคืน;
  ปลายลิ้นก้นทั้ง 4 จบแนวเดียวกัน — tabL เลือกให้ Dp/2+tabL = ความลึกลิ้นข้าง ในช่วงที่ลิ้นปลายสมส่วน
  (กล่องลึกกว่ากว้างมาก ลิ้นข้างสั้นกว่า เพราะยาวเกินกลางก้นไม่ได้)
  ลึก D ได้ถึง 200 (`BoxTemplate.maxD` → `templateMaxD(id, foldable)`; template อื่น/ภาชนะ/ถุง = `D_MAX` 150) — ใช้ที่ parseSpec, App (ช่อง D/setSpec/applySpec + ตัด D ลงเมื่อเพดานลด), boxSpec sanitize;
  schema cloud ใช้เพดานรวม `D_MAX_ANY` 200
- FEFCO 0217 (กล่องหูหิ้วทรงจั่ว): ฝาหน้า-หลังพับแบนที่ปาก หูหิ้วสองชั้นตั้งกลาง แล้วหน้าจั่วเอนเข้า (stage สุดท้าย)
  ให้หูมนที่ปลายหูหิ้วโผล่ทะลุร่องหน้าจั่ว — ขอบร่องบากฝั่งแผงหูหิ้วเอียงตามมุมเอนของหน้าจั่ว;
  การสอดผ่านร่องตรวจใน `fefco0217.test.ts` (หูหิ้วข้ามเนื้อหน้าจั่วได้เฉพาะในรู ทุกจังหวะพับ)
- หน้าต่างเวลาการพับใน `fold.ts` เลือกชุดตามจำนวน stage ที่ template ใช้ (`WINDOWS_4`/`WINDOWS_5`/`WINDOWS_6`/`WINDOWS_7`)
  (ตอนนี้ยังไม่มี template ใช้ WINDOWS_7) + `Panel.within` = พับในช่วงย่อยของหน้าต่าง stage ตัวเอง (จังหวะพร้อมกันแต่เหลื่อมกันได้)
  — เพิ่ม template ที่ต้องการจังหวะมากกว่า 7 ให้เพิ่มชุดใหม่ อย่าแก้ชุดเดิม เพราะจะไปเปลี่ยน
  จังหวะพับของ template ที่จูนไว้แล้ว
