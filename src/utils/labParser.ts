import * as pdfjsLib from 'pdfjs-dist';
import type { BodySystem, Biomarker, SystemId } from '../types/health';
import { SYSTEM_TEMPLATES } from '../data/clients';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export async function extractTextFromPdf(file: File): Promise<string> {
  const rawBuffer = await file.arrayBuffer();

  const loadPdf = async (useWorker: boolean) => {
    const bytes = new Uint8Array(rawBuffer.slice(0));
    const loadingTask = pdfjsLib.getDocument({
      data: bytes,
      ...(useWorker ? {} : { disableWorker: true }),
    } as Parameters<typeof pdfjsLib.getDocument>[0]);

    const timeoutMs = useWorker ? 12000 : 15000;
    return await Promise.race([
      loadingTask.promise,
      new Promise<never>((_, reject) =>
        setTimeout(() => {
          void loadingTask.destroy();
          reject(new Error('PDF loading timed out'));
        }, timeoutMs)
      ),
    ]);
  };

  let pdf;
  try {
    pdf = await loadPdf(true);
  } catch (err: unknown) {
    const name = (err as { name?: string })?.name || '';
    if (name === 'PasswordException') {
      throw err;
    }
    // Retry in-thread without Web Worker in case mobile browser blocked/stalled worker
    pdf = await loadPdf(false);
  }

  const pages: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const items: { str: string; x: number; y: number }[] = [];

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const text = item.str.trim();
      if (!text) continue;
      const x = Array.isArray(item.transform) ? item.transform[4] : 0;
      const y = Array.isArray(item.transform) ? item.transform[5] : 0;
      items.push({ str: text, x, y });
    }

    // Sort top-to-bottom (Y descending), then left-to-right (X ascending)
    items.sort((a, b) => {
      if (Math.abs(b.y - a.y) > 4) return b.y - a.y;
      return a.x - b.x;
    });

    const lines: string[] = [];
    let currentLine: string[] = [];
    let lastY: number | null = null;

    for (const it of items) {
      if (lastY !== null && Math.abs(it.y - lastY) > 4) {
        if (currentLine.length > 0) {
          lines.push(currentLine.join(' '));
          currentLine = [];
        }
      }
      currentLine.push(it.str);
      lastY = it.y;
    }
    if (currentLine.length > 0) {
      lines.push(currentLine.join(' '));
    }

    pages.push(lines.join('\n'));
  }

  return pages.join('\n');
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function formatIsoDate(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2035 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDateSnippet(text: string): string | null {
  // 1. YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  const isoMatch = text.match(/\b(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    return formatIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // 2. DD MMM YYYY / DD-MMM-YYYY / DD/MMM/YYYY / DD MMMM, YYYY (or 2-digit year)
  const dmyWordMatch = text.match(
    /\b(0?[1-9]|[12]\d|3[01])[\s,/-]+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[,\s/-]+(20\d{2}|\d{2})\b/i
  );
  if (dmyWordMatch) {
    const day = Number(dmyWordMatch[1]);
    const month = MONTH_MAP[dmyWordMatch[2].toLowerCase()];
    const rawYear = Number(dmyWordMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (month) return formatIsoDate(year, month, day);
  }

  // 3. MMM DD, YYYY
  const mdyWordMatch = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(0?[1-9]|[12]\d|3[01])(?:st|nd|rd|th)?[,\s]+(20\d{2}|\d{2})\b/i
  );
  if (mdyWordMatch) {
    const month = MONTH_MAP[mdyWordMatch[1].toLowerCase()];
    const day = Number(mdyWordMatch[2]);
    const rawYear = Number(mdyWordMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (month) return formatIsoDate(year, month, day);
  }

  // 4. DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (and 2-digit year)
  const numericMatch = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2}|\d{2})\b/);
  if (numericMatch) {
    const a = Number(numericMatch[1]);
    const b = Number(numericMatch[2]);
    const rawYear = Number(numericMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    // Prefer DD/MM/YYYY; fall back to MM/DD/YYYY if b > 12 and a <= 12
    if (b > 12 && a <= 12) {
      return formatIsoDate(year, a, b);
    }
    return formatIsoDate(year, b, a);
  }

  return null;
}

/**
 * Extracts a likely report/collection date (YYYY-MM-DD) from lab PDF or pasted text,
 * prioritizing labeled date fields while ignoring DOB / birth dates.
 */
export function extractReportDateFromText(rawText: string): string | null {
  if (!rawText.trim()) return null;

  // Strip DOB / Date of Birth segments so they are never mistaken for report date
  const withoutDob = rawText.replace(
    /(?:d\.?o\.?b\.?|date\s*of\s*birth|birth\s*date)\s*[:\-]?\s*[^\n,;]{0,30}/gi,
    ' '
  );

  const labeledRx =
    /(?:report(?:ed)?\s*(?:date|on|time)|sample\s*(?:collected|drawn|date)(?:\s*on)?|collection\s*(?:date|on)|collected\s*(?:on|at)|registered\s*(?:on|date)|reg\.?\s*date|receiving\s*date|received\s*(?:on|at)|visit\s*date|order\s*date|test\s*date|bill\s*date|printed\s*(?:on|date)|date\s*of\s*report|date)\s*[:\-]?\s*([\s\S]{4,60})/gi;

  let match: RegExpExecArray | null;
  while ((match = labeledRx.exec(withoutDob)) !== null) {
    const snippet = match[1].split('\n').slice(0, 2).join(' ');
    const parsed = parseDateSnippet(snippet);
    if (parsed) return parsed;
  }

  return parseDateSnippet(withoutDob);
}

interface UnitConversion {
  pattern: RegExp;
  convert: (val: number) => number;
}

interface MarkerRule {
  systemId: SystemId;
  name: string;
  patterns: RegExp[];
  excludePatterns?: RegExp[];
  unit: string;
  min: number;
  max: number;
  maleMin?: number;
  maleMax?: number;
  minPlausible?: number;
  maxPlausible?: number;
  guideline?: string;
  conversions?: UnitConversion[];
}

export const MARKER_RULES: MarkerRule[] = [
  // Thyroid
  { systemId: 'thyroid', name: 'TSH', patterns: [/\btsh\b/i, /thyroid\s*stimulating/i], unit: 'µIU/mL', min: 0.4, max: 4.2, minPlausible: 0.01, maxPlausible: 200, guideline: 'ATA / Endocrine Society' },
  {
    systemId: 'thyroid', name: 'Free T4', patterns: [/\bfree\s*t4\b/i, /\bft4\b/i], unit: 'ng/dL', min: 0.8, max: 1.8, minPlausible: 0.1, maxPlausible: 20, guideline: 'ATA',
    conversions: [
      { pattern: /pmol\s*\/\s*l/i, convert: (v) => v / 12.87 },
      { pattern: /ng\s*\/\s*ml/i, convert: (v) => v * 100 },
      { pattern: /pg\s*\/\s*ml/i, convert: (v) => v * 0.1 }
    ]
  },
  {
    systemId: 'thyroid', name: 'T4', patterns: [/\bt4\b/i, /thyroxine/i], unit: 'µg/dL', min: 4.8, max: 11.7, minPlausible: 0.5, maxPlausible: 50, guideline: 'ATA',
    conversions: [
      { pattern: /nmol\s*\/\s*l/i, convert: (v) => v / 12.87 },
      { pattern: /ng\s*\/\s*dl/i, convert: (v) => v / 1000 },
      { pattern: /ng\s*\/\s*ml/i, convert: (v) => v / 10 }
    ]
  },
  {
    systemId: 'thyroid', name: 'Free T3', patterns: [/\bfree\s*t3\b/i, /\bft3\b/i], unit: 'pg/mL', min: 2.0, max: 4.4, minPlausible: 0.2, maxPlausible: 30, guideline: 'ATA',
    conversions: [
      { pattern: /pmol\s*\/\s*l/i, convert: (v) => v / 1.536 },
      { pattern: /ng\s*\/\s*dl/i, convert: (v) => v * 10 }
    ]
  },
  {
    systemId: 'thyroid', name: 'T3', patterns: [/\bt3\b/i, /triiodothyronine/i], unit: 'ng/dL', min: 80, max: 200, minPlausible: 10, maxPlausible: 600, guideline: 'ATA',
    conversions: [
      { pattern: /nmol\s*\/\s*l/i, convert: (v) => v * 65.1 },
      { pattern: /ng\s*\/\s*ml/i, convert: (v) => v * 100 },
      { pattern: /pg\s*\/\s*ml/i, convert: (v) => v * 0.1 }
    ]
  },
  { systemId: 'thyroid', name: 'Anti-TPO', patterns: [/anti[\s-]*tpo/i, /thyroid\s*peroxidase/i], unit: 'IU/mL', min: 0, max: 34, minPlausible: 0, maxPlausible: 5000, guideline: 'ATA' },

  // Cholesterol & Heart (Most specific first so LDL/HDL/VLDL/Non-HDL are never stolen by Total Cholesterol)
  {
    systemId: 'cholesterol', name: 'Non-HDL Cholesterol', patterns: [/non[\s-]*hdl/i], unit: 'mg/dL', min: 0, max: 130, minPlausible: 20, maxPlausible: 600, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },
  {
    systemId: 'cholesterol', name: 'VLDL Cholesterol', patterns: [/\bvldl[\s.-]*(?:c|cholesterol)?\b/i, /\bv\.l\.d\.l\b/i], unit: 'mg/dL', min: 5, max: 30, minPlausible: 2, maxPlausible: 250, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },
  {
    systemId: 'cholesterol', name: 'LDL Cholesterol', patterns: [/\bldl[\s.-]*(?:c|cholesterol)?\b/i, /\bl\.d\.l\b/i, /direct\s*ldl/i, /low\s*density\s*lipoprotein/i], excludePatterns: [/\/\s*hdl/i, /hdl\s*\//i], unit: 'mg/dL', min: 0, max: 130, minPlausible: 15, maxPlausible: 500, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },
  {
    systemId: 'cholesterol', name: 'HDL Cholesterol', patterns: [/\bhdl[\s.-]*(?:c|cholesterol)?\b/i, /\bh\.d\.l\b/i, /high\s*density\s*lipoprotein/i], excludePatterns: [/non[\s-]*hdl/i, /\/\s*hdl/i, /hdl\s*\//i], unit: 'mg/dL', min: 40, max: 90, minPlausible: 10, maxPlausible: 160, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },
  {
    systemId: 'cholesterol', name: 'Triglycerides', patterns: [/triglyceride/i, /\btgl\b/i, /\btg\b/i], excludePatterns: [/\/\s*hdl/i], unit: 'mg/dL', min: 0, max: 150, minPlausible: 15, maxPlausible: 3000, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 88.57 }]
  },
  {
    systemId: 'cholesterol', name: 'ApoB', patterns: [/\bapob\b/i, /\bapo[\s-]*b\b/i, /apolipoprotein\s*b/i], unit: 'mg/dL', min: 40, max: 100, minPlausible: 15, maxPlausible: 350, guideline: 'ESC/EAS',
    conversions: [{ pattern: /g\s*\/\s*l/i, convert: (v) => v * 100 }]
  },
  {
    systemId: 'cholesterol', name: 'Lp(a)', patterns: [/\blp\s*\(?\s*a\s*\)?\b/i, /lipoprotein\s*\(?\s*a\s*\)?/i, /\blpa\b/i], unit: 'mg/dL', min: 0, max: 30, minPlausible: 0.5, maxPlausible: 400, guideline: 'ESC/EAS',
    conversions: [{ pattern: /nmol\s*\/\s*l/i, convert: (v) => v * 0.4 }]
  },
  {
    systemId: 'cholesterol', name: 'Total Cholesterol', patterns: [/total\s*cholesterol/i, /serum\s*cholesterol/i, /\bcholesterol\b/i], excludePatterns: [/\bldl\b/i, /\bhdl\b/i, /\bvldl\b/i, /non[\s-]*hdl/i, /\/\s*hdl/i], unit: 'mg/dL', min: 120, max: 200, minPlausible: 50, maxPlausible: 700, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },

  // Blood & Iron
  {
    systemId: 'blood', name: 'Haemoglobin', patterns: [/ha?emoglobin/i, /\bhb\b/i], excludePatterns: [/a1c/i, /glycosylated/i], unit: 'g/dL', min: 12.0, max: 15.0, maleMin: 13.5, maleMax: 17.5, minPlausible: 3.0, maxPlausible: 25.0, guideline: 'WHO',
    conversions: [
      { pattern: /g\s*\/\s*l/i, convert: (v) => v / 10 },
      { pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 1.611 }
    ]
  },
  { systemId: 'blood', name: 'PCV', patterns: [/\bpcv\b/i, /hematocrit/i, /haematocrit/i], unit: '%', min: 36, max: 46, maleMin: 40, maleMax: 52, minPlausible: 15, maxPlausible: 70, guideline: 'WHO' },
  { systemId: 'blood', name: 'MCV', patterns: [/\bmcv\b/i], unit: 'fL', min: 80, max: 100, minPlausible: 45, maxPlausible: 150, guideline: 'ICSH' },
  { systemId: 'blood', name: 'MCH', patterns: [/\bmch\b/i], unit: 'pg', min: 27, max: 32, minPlausible: 12, maxPlausible: 50, guideline: 'ICSH' },
  { systemId: 'blood', name: 'MCHC', patterns: [/\bmchc\b/i], unit: 'g/dL', min: 31.5, max: 34.5, minPlausible: 20, maxPlausible: 45, guideline: 'ICSH' },
  { systemId: 'blood', name: 'RBC Count', patterns: [/\brbc\b/i, /red\s*blood\s*cell/i], unit: 'M/µL', min: 3.8, max: 5.2, maleMin: 4.5, maleMax: 5.9, minPlausible: 1.5, maxPlausible: 10, guideline: 'ICSH' },
  {
    systemId: 'blood', name: 'WBC Count', patterns: [/\bwbc\b/i, /total\s*leukocyte/i, /\btlc\b/i], unit: 'K/µL', min: 4.0, max: 11.0, minPlausible: 0.5, maxPlausible: 100, guideline: 'ICSH',
    conversions: [{ pattern: /(?:cells\s*)?\/\s*cumm/i, convert: (v) => (v > 100 ? v / 1000 : v) }]
  },
  {
    systemId: 'blood', name: 'Platelets', patterns: [/platelet/i, /\bplt\b/i], unit: 'K/µL', min: 150, max: 450, minPlausible: 10, maxPlausible: 1500, guideline: 'ICSH',
    conversions: [
      { pattern: /lakhs?\s*\/\s*cumm/i, convert: (v) => v * 100 },
      { pattern: /(?:cells\s*)?\/\s*cumm/i, convert: (v) => (v > 100 ? v / 1000 : v) }
    ]
  },
  {
    systemId: 'blood', name: 'Ferritin', patterns: [/ferritin/i], unit: 'ng/mL', min: 20, max: 150, maleMin: 30, maleMax: 300, minPlausible: 1, maxPlausible: 5000, guideline: 'WHO',
    conversions: [{ pattern: /pmol\s*\/\s*l/i, convert: (v) => v * 0.445 }]
  },
  {
    systemId: 'blood', name: 'Serum Iron', patterns: [/serum\s*iron/i, /\biron\b/i], unit: 'µg/dL', min: 50, max: 170, minPlausible: 5, maxPlausible: 600, guideline: 'Standard Lab',
    conversions: [{ pattern: /[uµμ]\s*mol\s*\/\s*l/i, convert: (v) => v * 5.585 }]
  },

  // Inflammation
  { systemId: 'inflammation', name: 'ESR', patterns: [/\besr\b/i, /sedimentation\s*rate/i], unit: 'mm/hr', min: 0, max: 20, maleMin: 0, maleMax: 15, minPlausible: 0, maxPlausible: 150, guideline: 'ICSH' },
  {
    systemId: 'inflammation', name: 'hs-CRP', patterns: [/hs[\s-]*crp/i, /\bcrp\b/i, /c[\s-]*reactive/i], unit: 'mg/L', min: 0, max: 3.0, minPlausible: 0, maxPlausible: 300, guideline: 'AHA/CDC',
    conversions: [{ pattern: /mg\s*\/\s*dl/i, convert: (v) => v * 10 }]
  },
  {
    systemId: 'inflammation', name: 'Homocysteine', patterns: [/homocysteine/i], unit: 'µmol/L', min: 5, max: 15, minPlausible: 1, maxPlausible: 150, guideline: 'Standard Lab',
    conversions: [{ pattern: /mg\s*\/\s*l/i, convert: (v) => v * 7.397 }]
  },

  // Liver
  { systemId: 'liver', name: 'ALT', patterns: [/\balt\b/i, /\bsgpt\b/i], excludePatterns: [/ast\s*\/\s*alt/i, /alt\s*\/\s*ast/i], unit: 'U/L', min: 0, max: 35, maleMin: 0, maleMax: 45, minPlausible: 2, maxPlausible: 2000, guideline: 'AASLD' },
  { systemId: 'liver', name: 'AST', patterns: [/\bast\b/i, /\bsgot\b/i], excludePatterns: [/ast\s*\/\s*alt/i, /alt\s*\/\s*ast/i], unit: 'U/L', min: 0, max: 35, maleMin: 0, maleMax: 40, minPlausible: 2, maxPlausible: 2000, guideline: 'AASLD' },
  { systemId: 'liver', name: 'ALP', patterns: [/\balp\b/i, /alkaline\s*phosphatase/i], unit: 'U/L', min: 35, max: 104, minPlausible: 10, maxPlausible: 1500, guideline: 'Standard Lab' },
  { systemId: 'liver', name: 'GGT', patterns: [/\bggt\b/i, /gamma[\s-]*gt/i], unit: 'U/L', min: 0, max: 40, maleMin: 0, maleMax: 60, minPlausible: 2, maxPlausible: 2000, guideline: 'Standard Lab' },
  {
    systemId: 'liver', name: 'Total Bilirubin', patterns: [/total\s*bilirubin/i, /\bbilirubin\b/i], unit: 'mg/dL', min: 0.2, max: 1.2, minPlausible: 0.05, maxPlausible: 40, guideline: 'Standard Lab',
    conversions: [{ pattern: /[uµμ]\s*mol\s*\/\s*l/i, convert: (v) => v / 17.1 }]
  },
  {
    systemId: 'liver', name: 'Albumin', patterns: [/albumin/i], excludePatterns: [/microalbumin/i, /urine/i, /globulin/i], unit: 'g/dL', min: 3.5, max: 5.2, minPlausible: 1.0, maxPlausible: 8.0, guideline: 'Standard Lab',
    conversions: [{ pattern: /g\s*\/\s*l/i, convert: (v) => v / 10 }]
  },

  // Pancreas & Blood Sugar
  {
    systemId: 'pancreas', name: 'Fasting Blood Sugar', patterns: [/fasting\s*(blood)?\s*sugar/i, /fasting\s*glucose/i, /\bfbs\b/i], unit: 'mg/dL', min: 70, max: 100, minPlausible: 25, maxPlausible: 800, guideline: 'ADA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 18.016 }]
  },
  {
    systemId: 'pancreas', name: 'Post-Meal Sugar', patterns: [/ppbs/i, /post\s*prandial/i], unit: 'mg/dL', min: 70, max: 140, minPlausible: 30, maxPlausible: 800, guideline: 'ADA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 18.016 }]
  },
  {
    systemId: 'pancreas', name: 'HbA1c', patterns: [/hba1c/i, /\ba1c\b/i, /glycosylated/i], unit: '%', min: 4.0, max: 5.6, minPlausible: 3.0, maxPlausible: 20.0, guideline: 'ADA',
    conversions: [{ pattern: /mmol\s*\/\s*mol/i, convert: (v) => v * 0.09148 + 2.152 }]
  },
  { systemId: 'pancreas', name: 'Fasting Insulin', patterns: [/fasting\s*insulin/i, /\binsulin\b/i], unit: 'µIU/mL', min: 2.0, max: 15.0, minPlausible: 0.5, maxPlausible: 300, guideline: 'Standard Lab' },

  // Kidneys
  {
    systemId: 'kidneys', name: 'Creatinine', patterns: [/creatinine/i], excludePatterns: [/bun\s*\/\s*creat/i, /ratio/i], unit: 'mg/dL', min: 0.55, max: 1.05, maleMin: 0.7, maleMax: 1.3, minPlausible: 0.1, maxPlausible: 25, guideline: 'KDIGO',
    conversions: [{ pattern: /[uµμ]\s*mol\s*\/\s*l/i, convert: (v) => v / 88.4 }]
  },
  { systemId: 'kidneys', name: 'eGFR', patterns: [/egfr/i], unit: 'mL/min', min: 60, max: 120, minPlausible: 5, maxPlausible: 200, guideline: 'KDIGO' },
  {
    systemId: 'kidneys', name: 'Uric Acid', patterns: [/uric\s*acid/i], unit: 'mg/dL', min: 2.6, max: 6.0, maleMin: 3.5, maleMax: 7.2, minPlausible: 0.5, maxPlausible: 20, guideline: 'Standard Lab',
    conversions: [{ pattern: /[uµμ]\s*mol\s*\/\s*l/i, convert: (v) => v / 59.48 }]
  },
  {
    systemId: 'kidneys', name: 'BUN / Urea', patterns: [/\bbun\b/i, /blood\s*urea/i], excludePatterns: [/bun\s*\/\s*creat/i], unit: 'mg/dL', min: 7, max: 20, minPlausible: 2, maxPlausible: 200, guideline: 'KDIGO',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 2.801 }]
  },

  // Body Salts
  { systemId: 'salts', name: 'Sodium', patterns: [/sodium/i], unit: 'mEq/L', min: 136, max: 145, minPlausible: 100, maxPlausible: 180, guideline: 'Standard Lab' },
  { systemId: 'salts', name: 'Potassium', patterns: [/potassium/i], unit: 'mEq/L', min: 3.5, max: 5.1, minPlausible: 1.5, maxPlausible: 9.0, guideline: 'Standard Lab' },
  {
    systemId: 'salts', name: 'Calcium', patterns: [/calcium/i], unit: 'mg/dL', min: 8.6, max: 10.2, minPlausible: 4.0, maxPlausible: 18.0, guideline: 'Standard Lab',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 4.008 }]
  },
  {
    systemId: 'salts', name: 'Magnesium', patterns: [/magnesium/i], unit: 'mg/dL', min: 1.7, max: 2.4, minPlausible: 0.5, maxPlausible: 10.0, guideline: 'Standard Lab',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 2.431 }]
  },

  // Vitamins
  {
    systemId: 'vitamins', name: 'Vitamin D', patterns: [/vit(amin)?\s*d/i, /25[\s-]*oh/i], unit: 'ng/mL', min: 30, max: 100, guideline: 'Endocrine Society',
    conversions: [{ pattern: /nmol\s*\/\s*l/i, convert: (v) => v / 2.496 }]
  },
  {
    systemId: 'vitamins', name: 'Vitamin B12', patterns: [/vit(amin)?\s*b12/i, /\bb12\b/i, /cobalamin/i], unit: 'pg/mL', min: 211, max: 946, guideline: 'Standard Lab',
    conversions: [
      { pattern: /pmol\s*\/\s*l/i, convert: (v) => v * 1.355 },
      { pattern: /ng\s*\/\s*ml/i, convert: (v) => v * 1000 }
    ]
  },
  {
    systemId: 'vitamins', name: 'Folate', patterns: [/folate/i, /folic\s*acid/i], unit: 'ng/mL', min: 4.0, max: 20.0, guideline: 'WHO',
    conversions: [{ pattern: /nmol\s*\/\s*l/i, convert: (v) => v / 2.266 }]
  }
];

function roundSmart(val: number): number {
  if (val >= 100) return Math.round(val);
  if (val >= 10) return Math.round(val * 10) / 10;
  return Math.round(val * 100) / 100;
}

function extractMarkerValueFromLine(
  line: string,
  rule: MarkerRule
): { rawVal: number; rawUnit: string } | null {
  // Focus on text starting from the matched biomarker keyword so leading serial/code numbers are ignored
  let targetSlice = line;
  for (const rx of rule.patterns) {
    const m = rx.exec(line);
    if (m) {
      targetSlice = line.slice(m.index + m[0].length);
      break;
    }
  }

  // Remove dates, times, and reference ranges (e.g. 0.7 - 1.3 or 2021-12-24) so they aren't mistaken for results
  const cleaned = targetSlice
    .replace(/\b20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.](?:20\d{2}|\d{2})\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\(\s*\d+(?:\.\d+)?\s*[-–]\s*\d+(?:\.\d+)?\s*\)/g, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*[-–]\s*\d+(?:\.\d+)?\b/g, ' ');

  // 1. Prioritize a number immediately followed by a recognized lab unit
  const unitRx =
    /(\d+(?:\.\d+)?)\s*(mg\s*\/\s*dL|gm?\s*\/\s*dL|gm?%|g\s*\/\s*L|mmol\s*\/\s*mol|mmol\s*\/\s*L|[uµμ]\s*mol\s*\/\s*L|nmol\s*\/\s*L|pmol\s*\/\s*L|[uµμm]\s*IU\s*\/\s*mL|mIU\s*\/\s*L|ng\s*\/\s*mL|ng\s*\/\s*dL|pg\s*\/\s*mL|[uµμ]\s*g\s*\/\s*dL|mcg\s*\/\s*dL|[uµμ]\s*g\s*\/\s*L|IU\s*\/\s*mL|IU\s*\/\s*L|U\s*\/\s*L|mEq\s*\/\s*L|mm\s*\/\s*hr|mg\s*\/\s*L|mL\s*\/\s*min|fL|pg|M\s*\/\s*[uµμ]L|K\s*\/\s*[uµμ]L|lakhs?\s*\/\s*cumm|thou\s*\/\s*cumm|cells\s*\/\s*cumm|\/\s*cumm|mill\s*\/\s*cumm|%)/i;
  const unitMatch = cleaned.match(unitRx);
  if (unitMatch) {
    const rawVal = parseFloat(unitMatch[1]);
    const rawUnit = unitMatch[2].replace(/\s*\/\s*/g, '/').trim();
    if (!Number.isNaN(rawVal)) {
      return { rawVal, rawUnit };
    }
  }

  // 2. Fallback: find numbers after the matched keyword, skipping 4-digit years (1990-2035)
  const candidates = Array.from(cleaned.matchAll(/(\d+(?:\.\d+)?)/g));
  for (const m of candidates) {
    const val = parseFloat(m[1]);
    if (Number.isNaN(val)) continue;
    if (Number.isInteger(val) && val >= 1990 && val <= 2035 && rule.max < 500) {
      continue;
    }
    return { rawVal: val, rawUnit: '' };
  }

  return null;
}

function extractLabRangeFromLine(line: string): { labMin: number; labMax: number } | null {
  const cleaned = line
    .replace(/\b20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.](?:20\d{2}|\d{2})\b/g, ' ');
  const rangeMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/);
  if (rangeMatch) {
    const a = parseFloat(rangeMatch[1]);
    const b = parseFloat(rangeMatch[2]);
    if (!Number.isNaN(a) && !Number.isNaN(b) && b > a) {
      return { labMin: a, labMax: b };
    }
  }
  const upperMatch = cleaned.match(/(?:<|<=|up\s*to)\s*(\d+(?:\.\d+)?)/i);
  if (upperMatch) {
    const b = parseFloat(upperMatch[1]);
    if (!Number.isNaN(b) && b > 0) {
      return { labMin: 0, labMax: b };
    }
  }
  return null;
}

export function parseLabText(rawText: string, refSex: 'female' | 'male' | '' = ''): BodySystem[] {
  const lines = rawText.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean);
  const grouped = new Map<SystemId, Biomarker[]>();

  const isRatioLine = (text: string) =>
    /\b(?:ratio|index)\b/i.test(text) ||
    /\b(?:ast\s*\/\s*alt|alt\s*\/\s*ast|ldl\s*\/\s*hdl|tc\s*\/\s*hdl|tg\s*\/\s*hdl|bun\s*\/\s*creat|a\s*\/\s*g)\b/i.test(text);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isRatioLine(line)) continue;

    for (const rule of MARKER_RULES) {
      if (rule.excludePatterns?.some((ex) => ex.test(line))) continue;
      if (!rule.patterns.some((rx) => rx.test(line))) continue;

      // Try current line first, then look ahead up to 2 lines if the result wrapped onto the next line
      let combinedLine = line;
      let extracted = extractMarkerValueFromLine(combinedLine, rule);

      if (!extracted && i + 1 < lines.length && !isRatioLine(lines[i + 1])) {
        const nextStartsOtherMarker = MARKER_RULES.some(
          (r) => r.name !== rule.name && r.patterns.some((rx) => rx.test(lines[i + 1]))
        );
        if (!nextStartsOtherMarker) {
          combinedLine = `${line} ${lines[i + 1]}`;
          extracted = extractMarkerValueFromLine(combinedLine, rule);
        }
      }

      if (!extracted && i + 2 < lines.length && !isRatioLine(lines[i + 2])) {
        const next2StartsOtherMarker = MARKER_RULES.some(
          (r) => r.name !== rule.name && r.patterns.some((rx) => rx.test(lines[i + 2]))
        );
        if (!next2StartsOtherMarker) {
          combinedLine = `${combinedLine} ${lines[i + 2]}`;
          extracted = extractMarkerValueFromLine(combinedLine, rule);
        }
      }

      if (!extracted) break;
      const { rawVal, rawUnit } = extracted;

      let standardizedVal = rawVal;
      let activeConv: UnitConversion | undefined;
      const unitCheckTarget = rawUnit || combinedLine;
      if (rule.conversions) {
        for (const conv of rule.conversions) {
          if (conv.pattern.test(unitCheckTarget)) {
            standardizedVal = roundSmart(conv.convert(rawVal));
            activeConv = conv;
            break;
          }
        }
      }

      // Reject implausible footnote/serial numbers (e.g. Haemoglobin: 1, Triglycerides: 1, ALT: 0.75)
      if (rule.minPlausible !== undefined && standardizedVal < rule.minPlausible) {
        break;
      }
      if (rule.maxPlausible !== undefined && standardizedVal > rule.maxPlausible) {
        break;
      }

      const rawRange = extractLabRangeFromLine(combinedLine);
      const labMin = rawRange
        ? activeConv
          ? roundSmart(activeConv.convert(rawRange.labMin))
          : rawRange.labMin
        : undefined;
      const labMax = rawRange
        ? activeConv
          ? roundSmart(activeConv.convert(rawRange.labMax))
          : rawRange.labMax
        : undefined;

      const useMale = refSex === 'male';
      const min = useMale && rule.maleMin !== undefined ? rule.maleMin : rule.min;
      const max = useMale && rule.maleMax !== undefined ? rule.maleMax : rule.max;

      const list = grouped.get(rule.systemId) ?? [];
      if (!list.some((m) => m.name === rule.name)) {
        list.push({
          name: rule.name,
          value: standardizedVal,
          unit: rule.unit,
          min,
          max,
          ...(labMin !== undefined && labMax !== undefined ? { labMin, labMax } : {}),
          inputDisplay: rawUnit ? `${rawVal} ${rawUnit}` : `${rawVal} ${rule.unit}`,
          guideline: rule.guideline
        });
        grouped.set(rule.systemId, list);
      }
      break;
    }
  }

  const order: SystemId[] = [
    'thyroid',
    'cholesterol',
    'blood',
    'inflammation',
    'liver',
    'pancreas',
    'kidneys',
    'salts',
    'vitamins'
  ];

  const result: BodySystem[] = [];
  for (const sysId of order) {
    const markers = grouped.get(sysId);
    if (markers && markers.length > 0) {
      result.push({
        ...SYSTEM_TEMPLATES[sysId],
        markers
      });
    }
  }
  return result;
}
