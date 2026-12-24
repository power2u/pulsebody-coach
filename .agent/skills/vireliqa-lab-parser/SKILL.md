---
name: vireliqa-lab-parser
description: Rules and invariants for Vireliqa PDF biomarker extraction, lipid panel specificity, ratio exclusion, dual Standard & Lab reference ranges, and re-crawl/reconfirm workflows.
---

# Vireliqa Lab PDF & Clinical Parsing Skill

1. **Spatial PDF Line Reconstruction (`src/utils/labParser.ts`)**:
   - Always sort `pdfjs-dist` text items per page by `(Y descending, X ascending)` within a `4px` row tolerance so multi-column diagnostic tables stay on the same line.
   - Use `new Uint8Array(rawBuffer.slice(0))` before passing to `pdfjsLib.getDocument` and fall back to `disableWorker: true` on worker timeout/failure.

2. **Lipid & Biomarker Specificity Ordering**:
   - Order `Non-HDL Cholesterol`, `VLDL Cholesterol`, `LDL Cholesterol`, `HDL Cholesterol`, `Triglycerides`, `ApoB`, and `Lp(a)` **before** `Total Cholesterol`, and exclude `LDL`/`HDL`/`VLDL`/`Non-HDL` from `Total Cholesterol`.
   - Always exclude ratio/index lines (`AST/ALT`, `LDL/HDL`, `TC/HDL`, `TG/HDL`, `BUN/Creatinine`, `A/G`) from individual marker matching.

3. **Value Extraction & Plausibility**:
   - Slice from the matched biomarker keyword onward before extracting numbers.
   - Strip dates, times, and reference ranges, prioritize unit-tagged numbers (including Indian units like `gm/dL`, `cells/cumm`, `/cumm`, `lakhs/cumm`), and look ahead up to 2 lines when results wrap.
   - Enforce `minPlausible` / `maxPlausible` bounds so footnote/serial/page numbers (`1`, `7`, `2021`) are never saved as lab results.

4. **Dual Ranges & PDF Safety Backup**:
   - Extract `labMin`/`labMax` alongside clinical `min`/`max` (`WHO`, `ATA`, `ACC/AHA`, `ADA`, `KDIGO`) and display both rows in `BiomarkerPanel.tsx`.
   - Store extracted `rawText` + `sourceFileName` in Firestore (`pulsebody-db`) and the original binary PDF in IndexedDB (`src/utils/pdfStorage.ts`) for **Re-crawl / Reconfirm** (`ReportSourceModal.tsx`).
