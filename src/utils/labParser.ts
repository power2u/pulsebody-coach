import * as pdfjsLib from 'pdfjs-dist';
import type { BodySystem, Biomarker, SystemId } from '../types/health';
import { SYSTEM_TEMPLATES } from '../data/clients';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export async function extractTextFromPdf(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    pages.push(strings.join(' '));
  }

  return pages.join('\n');
}

interface UnitConversion {
  pattern: RegExp;
  convert: (val: number) => number;
}

interface MarkerRule {
  systemId: SystemId;
  name: string;
  patterns: RegExp[];
  unit: string;
  min: number;
  max: number;
  maleMin?: number;
  maleMax?: number;
  guideline?: string;
  conversions?: UnitConversion[];
}

export const MARKER_RULES: MarkerRule[] = [
  // Thyroid
  { systemId: 'thyroid', name: 'TSH', patterns: [/\btsh\b/i, /thyroid\s*stimulating/i], unit: 'µIU/mL', min: 0.4, max: 4.2, guideline: 'ATA / Endocrine Society' },
  {
    systemId: 'thyroid', name: 'Free T4', patterns: [/\bfree\s*t4\b/i, /\bft4\b/i], unit: 'ng/dL', min: 0.8, max: 1.8, guideline: 'ATA',
    conversions: [{ pattern: /pmol\s*\/\s*l/i, convert: (v) => v / 12.87 }]
  },
  {
    systemId: 'thyroid', name: 'T4', patterns: [/\bt4\b/i, /thyroxine/i], unit: 'µg/dL', min: 4.8, max: 11.7, guideline: 'ATA',
    conversions: [{ pattern: /nmol\s*\/\s*l/i, convert: (v) => v / 12.87 }]
  },
  {
    systemId: 'thyroid', name: 'Free T3', patterns: [/\bfree\s*t3\b/i, /\bft3\b/i], unit: 'pg/mL', min: 2.0, max: 4.4, guideline: 'ATA',
    conversions: [{ pattern: /pmol\s*\/\s*l/i, convert: (v) => v / 1.536 }]
  },
  {
    systemId: 'thyroid', name: 'T3', patterns: [/\bt3\b/i, /triiodothyronine/i], unit: 'ng/dL', min: 80, max: 200, guideline: 'ATA',
    conversions: [{ pattern: /nmol\s*\/\s*l/i, convert: (v) => v * 65.1 }]
  },
  { systemId: 'thyroid', name: 'Anti-TPO', patterns: [/anti[\s-]*tpo/i, /thyroid\s*peroxidase/i], unit: 'IU/mL', min: 0, max: 34, guideline: 'ATA' },

  // Cholesterol & Heart
  {
    systemId: 'cholesterol', name: 'Total Cholesterol', patterns: [/total\s*cholesterol/i, /\bcholesterol\b/i], unit: 'mg/dL', min: 120, max: 200, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },
  {
    systemId: 'cholesterol', name: 'LDL Cholesterol', patterns: [/\bldl\b/i, /low\s*density/i], unit: 'mg/dL', min: 0, max: 130, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },
  {
    systemId: 'cholesterol', name: 'HDL Cholesterol', patterns: [/\bhdl\b/i, /high\s*density/i], unit: 'mg/dL', min: 40, max: 90, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },
  {
    systemId: 'cholesterol', name: 'Non-HDL Cholesterol', patterns: [/non[\s-]*hdl/i], unit: 'mg/dL', min: 0, max: 130, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },
  {
    systemId: 'cholesterol', name: 'VLDL Cholesterol', patterns: [/\bvldl\b/i], unit: 'mg/dL', min: 5, max: 30, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 38.67 }]
  },
  {
    systemId: 'cholesterol', name: 'Triglycerides', patterns: [/triglyceride/i, /\btg\b/i], unit: 'mg/dL', min: 0, max: 150, guideline: 'ACC/AHA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 88.57 }]
  },
  {
    systemId: 'cholesterol', name: 'ApoB', patterns: [/\bapob\b/i, /apolipoprotein\s*b/i], unit: 'mg/dL', min: 40, max: 100, guideline: 'ESC/EAS',
    conversions: [{ pattern: /g\s*\/\s*l/i, convert: (v) => v * 100 }]
  },
  { systemId: 'cholesterol', name: 'Lp(a)', patterns: [/lp\s*\(?\s*a\s*\)?/i, /lipoprotein\s*\(a\)/i], unit: 'mg/dL', min: 0, max: 30, guideline: 'ESC/EAS' },

  // Blood & Iron
  {
    systemId: 'blood', name: 'Haemoglobin', patterns: [/ha?emoglobin/i, /\bhb\b/i], unit: 'g/dL', min: 12.0, max: 15.0, maleMin: 13.5, maleMax: 17.5, guideline: 'WHO',
    conversions: [
      { pattern: /g\s*\/\s*l/i, convert: (v) => v / 10 },
      { pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 1.611 }
    ]
  },
  { systemId: 'blood', name: 'PCV', patterns: [/\bpcv\b/i, /hematocrit/i, /haematocrit/i], unit: '%', min: 36, max: 46, maleMin: 40, maleMax: 52, guideline: 'WHO' },
  { systemId: 'blood', name: 'MCV', patterns: [/\bmcv\b/i], unit: 'fL', min: 80, max: 100, guideline: 'ICSH' },
  { systemId: 'blood', name: 'MCH', patterns: [/\bmch\b/i], unit: 'pg', min: 27, max: 32, guideline: 'ICSH' },
  { systemId: 'blood', name: 'MCHC', patterns: [/\bmchc\b/i], unit: 'g/dL', min: 31.5, max: 34.5, guideline: 'ICSH' },
  { systemId: 'blood', name: 'RBC Count', patterns: [/\brbc\b/i, /red\s*blood\s*cell/i], unit: 'M/µL', min: 3.8, max: 5.2, maleMin: 4.5, maleMax: 5.9, guideline: 'ICSH' },
  { systemId: 'blood', name: 'WBC Count', patterns: [/\bwbc\b/i, /total\s*leukocyte/i, /\btlc\b/i], unit: 'K/µL', min: 4.0, max: 11.0, guideline: 'ICSH' },
  { systemId: 'blood', name: 'Platelets', patterns: [/platelet/i, /\bplt\b/i], unit: 'K/µL', min: 150, max: 450, guideline: 'ICSH' },
  { systemId: 'blood', name: 'Ferritin', patterns: [/ferritin/i], unit: 'ng/mL', min: 20, max: 150, maleMin: 30, maleMax: 300, guideline: 'WHO' },
  {
    systemId: 'blood', name: 'Serum Iron', patterns: [/serum\s*iron/i, /\biron\b/i], unit: 'µg/dL', min: 50, max: 170, guideline: 'Standard Lab',
    conversions: [{ pattern: /[uµ]mol\s*\/\s*l/i, convert: (v) => v * 5.585 }]
  },

  // Inflammation
  { systemId: 'inflammation', name: 'ESR', patterns: [/\besr\b/i, /sedimentation\s*rate/i], unit: 'mm/hr', min: 0, max: 20, maleMin: 0, maleMax: 15, guideline: 'ICSH' },
  { systemId: 'inflammation', name: 'hs-CRP', patterns: [/hs[\s-]*crp/i, /\bcrp\b/i, /c[\s-]*reactive/i], unit: 'mg/L', min: 0, max: 3.0, guideline: 'AHA/CDC' },
  { systemId: 'inflammation', name: 'Homocysteine', patterns: [/homocysteine/i], unit: 'µmol/L', min: 5, max: 15, guideline: 'Standard Lab' },

  // Liver
  { systemId: 'liver', name: 'ALT', patterns: [/\balt\b/i, /\bsgpt\b/i], unit: 'U/L', min: 0, max: 35, maleMin: 0, maleMax: 45, guideline: 'AASLD' },
  { systemId: 'liver', name: 'AST', patterns: [/\bast\b/i, /\bsgot\b/i], unit: 'U/L', min: 0, max: 35, maleMin: 0, maleMax: 40, guideline: 'AASLD' },
  { systemId: 'liver', name: 'ALP', patterns: [/\balp\b/i, /alkaline\s*phosphatase/i], unit: 'U/L', min: 35, max: 104, guideline: 'Standard Lab' },
  { systemId: 'liver', name: 'GGT', patterns: [/\bggt\b/i, /gamma[\s-]*gt/i], unit: 'U/L', min: 0, max: 40, maleMin: 0, maleMax: 60, guideline: 'Standard Lab' },
  {
    systemId: 'liver', name: 'Total Bilirubin', patterns: [/total\s*bilirubin/i, /\bbilirubin\b/i], unit: 'mg/dL', min: 0.2, max: 1.2, guideline: 'Standard Lab',
    conversions: [{ pattern: /[uµ]mol\s*\/\s*l/i, convert: (v) => v / 17.1 }]
  },
  {
    systemId: 'liver', name: 'Albumin', patterns: [/albumin/i], unit: 'g/dL', min: 3.5, max: 5.2, guideline: 'Standard Lab',
    conversions: [{ pattern: /g\s*\/\s*l/i, convert: (v) => v / 10 }]
  },

  // Pancreas & Blood Sugar
  {
    systemId: 'pancreas', name: 'Fasting Blood Sugar', patterns: [/fasting\s*(blood)?\s*sugar/i, /fasting\s*glucose/i, /\bfbs\b/i], unit: 'mg/dL', min: 70, max: 100, guideline: 'ADA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 18.016 }]
  },
  {
    systemId: 'pancreas', name: 'Post-Meal Sugar', patterns: [/ppbs/i, /post\s*prandial/i], unit: 'mg/dL', min: 70, max: 140, guideline: 'ADA',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 18.016 }]
  },
  {
    systemId: 'pancreas', name: 'HbA1c', patterns: [/hba1c/i, /\ba1c\b/i, /glycosylated/i], unit: '%', min: 4.0, max: 5.6, guideline: 'ADA',
    conversions: [{ pattern: /mmol\s*\/\s*mol/i, convert: (v) => v * 0.09148 + 2.152 }]
  },
  { systemId: 'pancreas', name: 'Fasting Insulin', patterns: [/fasting\s*insulin/i, /\binsulin\b/i], unit: 'µIU/mL', min: 2.0, max: 15.0, guideline: 'Standard Lab' },

  // Kidneys
  {
    systemId: 'kidneys', name: 'Creatinine', patterns: [/creatinine/i], unit: 'mg/dL', min: 0.55, max: 1.05, maleMin: 0.7, maleMax: 1.3, guideline: 'KDIGO',
    conversions: [{ pattern: /[uµ]mol\s*\/\s*l/i, convert: (v) => v / 88.4 }]
  },
  { systemId: 'kidneys', name: 'eGFR', patterns: [/egfr/i], unit: 'mL/min', min: 60, max: 120, guideline: 'KDIGO' },
  {
    systemId: 'kidneys', name: 'Uric Acid', patterns: [/uric\s*acid/i], unit: 'mg/dL', min: 2.6, max: 6.0, maleMin: 3.5, maleMax: 7.2, guideline: 'Standard Lab',
    conversions: [{ pattern: /[uµ]mol\s*\/\s*l/i, convert: (v) => v / 59.48 }]
  },
  {
    systemId: 'kidneys', name: 'BUN / Urea', patterns: [/\bbun\b/i, /blood\s*urea/i], unit: 'mg/dL', min: 7, max: 20, guideline: 'KDIGO',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 2.801 }]
  },

  // Body Salts
  { systemId: 'salts', name: 'Sodium', patterns: [/sodium/i], unit: 'mEq/L', min: 136, max: 145, guideline: 'Standard Lab' },
  { systemId: 'salts', name: 'Potassium', patterns: [/potassium/i], unit: 'mEq/L', min: 3.5, max: 5.1, guideline: 'Standard Lab' },
  {
    systemId: 'salts', name: 'Calcium', patterns: [/calcium/i], unit: 'mg/dL', min: 8.6, max: 10.2, guideline: 'Standard Lab',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 4.008 }]
  },
  {
    systemId: 'salts', name: 'Magnesium', patterns: [/magnesium/i], unit: 'mg/dL', min: 1.7, max: 2.4, guideline: 'Standard Lab',
    conversions: [{ pattern: /mmol\s*\/\s*l/i, convert: (v) => v * 2.431 }]
  },

  // Vitamins
  {
    systemId: 'vitamins', name: 'Vitamin D', patterns: [/vit(amin)?\s*d/i, /25[\s-]*oh/i], unit: 'ng/mL', min: 30, max: 100, guideline: 'Endocrine Society',
    conversions: [{ pattern: /nmol\s*\/\s*l/i, convert: (v) => v / 2.496 }]
  },
  {
    systemId: 'vitamins', name: 'Vitamin B12', patterns: [/vit(amin)?\s*b12/i, /\bb12\b/i, /cobalamin/i], unit: 'pg/mL', min: 211, max: 946, guideline: 'Standard Lab',
    conversions: [{ pattern: /pmol\s*\/\s*l/i, convert: (v) => v * 1.355 }]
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

export function parseLabText(rawText: string, refSex: 'female' | 'male' | '' = ''): BodySystem[] {
  const lines = rawText.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean);
  const grouped = new Map<SystemId, Biomarker[]>();

  for (const line of lines) {
    for (const rule of MARKER_RULES) {
      if (rule.patterns.some((rx) => rx.test(line))) {
        const numMatch = line.match(/(?:[:=\s])(\d+(?:\.\d+)?)(?:\s*([a-zA-Zµ%/]+))?/) || line.match(/(\d+(?:\.\d+)?)(?:\s*([a-zA-Zµ%/]+))?/);
        if (!numMatch) break;
        const rawVal = parseFloat(numMatch[1]);
        if (Number.isNaN(rawVal)) break;
        const rawUnit = numMatch[2] ? numMatch[2].trim() : '';

        let standardizedVal = rawVal;
        if (rule.conversions) {
          for (const conv of rule.conversions) {
            if (conv.pattern.test(line)) {
              standardizedVal = roundSmart(conv.convert(rawVal));
              break;
            }
          }
        }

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
            inputDisplay: rawUnit ? `${rawVal} ${rawUnit}` : `${rawVal} ${rule.unit}`,
            guideline: rule.guideline
          });
          grouped.set(rule.systemId, list);
        }
        break;
      }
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
