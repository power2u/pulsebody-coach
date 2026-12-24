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

interface MarkerRule {
  systemId: SystemId;
  name: string;
  patterns: RegExp[];
  unit: string;
  min: number;
  max: number;
}

export const MARKER_RULES: MarkerRule[] = [
  // Thyroid
  { systemId: 'thyroid', name: 'TSH', patterns: [/\btsh\b/i, /thyroid\s*stimulating/i], unit: 'µIU/mL', min: 0.4, max: 4.2 },
  { systemId: 'thyroid', name: 'Free T4', patterns: [/\bfree\s*t4\b/i, /\bft4\b/i], unit: 'ng/dL', min: 0.8, max: 1.8 },
  { systemId: 'thyroid', name: 'T4', patterns: [/\bt4\b/i, /thyroxine/i], unit: 'µg/dL', min: 4.8, max: 11.7 },
  { systemId: 'thyroid', name: 'Free T3', patterns: [/\bfree\s*t3\b/i, /\bft3\b/i], unit: 'pg/mL', min: 2.0, max: 4.4 },
  { systemId: 'thyroid', name: 'T3', patterns: [/\bt3\b/i, /triiodothyronine/i], unit: 'ng/dL', min: 80, max: 200 },
  { systemId: 'thyroid', name: 'Anti-TPO', patterns: [/anti[\s-]*tpo/i, /thyroid\s*peroxidase/i], unit: 'IU/mL', min: 0, max: 34 },

  // Cholesterol & Heart
  { systemId: 'cholesterol', name: 'Total Cholesterol', patterns: [/total\s*cholesterol/i, /\bcholesterol\b/i], unit: 'mg/dL', min: 120, max: 200 },
  { systemId: 'cholesterol', name: 'LDL Cholesterol', patterns: [/\bldl\b/i, /low\s*density/i], unit: 'mg/dL', min: 0, max: 130 },
  { systemId: 'cholesterol', name: 'HDL Cholesterol', patterns: [/\bhdl\b/i, /high\s*density/i], unit: 'mg/dL', min: 40, max: 90 },
  { systemId: 'cholesterol', name: 'Non-HDL Cholesterol', patterns: [/non[\s-]*hdl/i], unit: 'mg/dL', min: 0, max: 130 },
  { systemId: 'cholesterol', name: 'VLDL Cholesterol', patterns: [/\bvldl\b/i], unit: 'mg/dL', min: 5, max: 30 },
  { systemId: 'cholesterol', name: 'Triglycerides', patterns: [/triglyceride/i, /\btg\b/i], unit: 'mg/dL', min: 0, max: 150 },
  { systemId: 'cholesterol', name: 'ApoB', patterns: [/\bapob\b/i, /apolipoprotein\s*b/i], unit: 'mg/dL', min: 40, max: 100 },
  { systemId: 'cholesterol', name: 'Lp(a)', patterns: [/lp\s*\(?\s*a\s*\)?/i, /lipoprotein\s*\(a\)/i], unit: 'mg/dL', min: 0, max: 30 },

  // Blood & Iron
  { systemId: 'blood', name: 'Haemoglobin', patterns: [/ha?emoglobin/i, /\bhb\b/i], unit: 'g/dL', min: 12.0, max: 15.0 },
  { systemId: 'blood', name: 'PCV', patterns: [/\bpcv\b/i, /hematocrit/i, /haematocrit/i], unit: '%', min: 36, max: 46 },
  { systemId: 'blood', name: 'MCV', patterns: [/\bmcv\b/i], unit: 'fL', min: 80, max: 100 },
  { systemId: 'blood', name: 'MCH', patterns: [/\bmch\b/i], unit: 'pg', min: 27, max: 32 },
  { systemId: 'blood', name: 'MCHC', patterns: [/\bmchc\b/i], unit: 'g/dL', min: 31.5, max: 34.5 },
  { systemId: 'blood', name: 'RBC Count', patterns: [/\brbc\b/i, /red\s*blood\s*cell/i], unit: 'M/µL', min: 3.8, max: 5.2 },
  { systemId: 'blood', name: 'WBC Count', patterns: [/\bwbc\b/i, /total\s*leukocyte/i, /\btlc\b/i], unit: 'K/µL', min: 4.0, max: 11.0 },
  { systemId: 'blood', name: 'Platelets', patterns: [/platelet/i, /\bplt\b/i], unit: 'K/µL', min: 150, max: 450 },
  { systemId: 'blood', name: 'Ferritin', patterns: [/ferritin/i], unit: 'ng/mL', min: 20, max: 150 },
  { systemId: 'blood', name: 'Serum Iron', patterns: [/serum\s*iron/i, /\biron\b/i], unit: 'µg/dL', min: 50, max: 170 },

  // Inflammation
  { systemId: 'inflammation', name: 'ESR', patterns: [/\besr\b/i, /sedimentation\s*rate/i], unit: 'mm/hr', min: 0, max: 20 },
  { systemId: 'inflammation', name: 'hs-CRP', patterns: [/hs[\s-]*crp/i, /\bcrp\b/i, /c[\s-]*reactive/i], unit: 'mg/L', min: 0, max: 3.0 },
  { systemId: 'inflammation', name: 'Homocysteine', patterns: [/homocysteine/i], unit: 'µmol/L', min: 5, max: 15 },

  // Liver
  { systemId: 'liver', name: 'ALT', patterns: [/\balt\b/i, /\bsgpt\b/i], unit: 'U/L', min: 0, max: 35 },
  { systemId: 'liver', name: 'AST', patterns: [/\bast\b/i, /\bsgot\b/i], unit: 'U/L', min: 0, max: 35 },
  { systemId: 'liver', name: 'ALP', patterns: [/\balp\b/i, /alkaline\s*phosphatase/i], unit: 'U/L', min: 35, max: 104 },
  { systemId: 'liver', name: 'GGT', patterns: [/\bggt\b/i, /gamma[\s-]*gt/i], unit: 'U/L', min: 0, max: 40 },
  { systemId: 'liver', name: 'Total Bilirubin', patterns: [/total\s*bilirubin/i, /\bbilirubin\b/i], unit: 'mg/dL', min: 0.2, max: 1.2 },
  { systemId: 'liver', name: 'Albumin', patterns: [/albumin/i], unit: 'g/dL', min: 3.5, max: 5.2 },

  // Pancreas & Blood Sugar
  { systemId: 'pancreas', name: 'Fasting Blood Sugar', patterns: [/fasting\s*(blood)?\s*sugar/i, /fasting\s*glucose/i, /\bfbs\b/i], unit: 'mg/dL', min: 70, max: 100 },
  { systemId: 'pancreas', name: 'Post-Meal Sugar', patterns: [/ppbs/i, /post\s*prandial/i], unit: 'mg/dL', min: 70, max: 140 },
  { systemId: 'pancreas', name: 'HbA1c', patterns: [/hba1c/i, /\ba1c\b/i, /glycosylated/i], unit: '%', min: 4.0, max: 5.6 },
  { systemId: 'pancreas', name: 'Fasting Insulin', patterns: [/fasting\s*insulin/i, /\binsulin\b/i], unit: 'µIU/mL', min: 2.0, max: 15.0 },

  // Kidneys
  { systemId: 'kidneys', name: 'Creatinine', patterns: [/creatinine/i], unit: 'mg/dL', min: 0.55, max: 1.05 },
  { systemId: 'kidneys', name: 'eGFR', patterns: [/egfr/i], unit: 'mL/min', min: 60, max: 120 },
  { systemId: 'kidneys', name: 'Uric Acid', patterns: [/uric\s*acid/i], unit: 'mg/dL', min: 2.6, max: 6.0 },
  { systemId: 'kidneys', name: 'BUN / Urea', patterns: [/\bbun\b/i, /blood\s*urea/i], unit: 'mg/dL', min: 7, max: 20 },

  // Body Salts
  { systemId: 'salts', name: 'Sodium', patterns: [/sodium/i], unit: 'mEq/L', min: 136, max: 145 },
  { systemId: 'salts', name: 'Potassium', patterns: [/potassium/i], unit: 'mEq/L', min: 3.5, max: 5.1 },
  { systemId: 'salts', name: 'Calcium', patterns: [/calcium/i], unit: 'mg/dL', min: 8.6, max: 10.2 },
  { systemId: 'salts', name: 'Magnesium', patterns: [/magnesium/i], unit: 'mg/dL', min: 1.7, max: 2.4 },

  // Vitamins
  { systemId: 'vitamins', name: 'Vitamin D', patterns: [/vit(amin)?\s*d/i, /25[\s-]*oh/i], unit: 'ng/mL', min: 30, max: 100 },
  { systemId: 'vitamins', name: 'Vitamin B12', patterns: [/vit(amin)?\s*b12/i, /\bb12\b/i, /cobalamin/i], unit: 'pg/mL', min: 211, max: 946 },
  { systemId: 'vitamins', name: 'Folate', patterns: [/folate/i, /folic\s*acid/i], unit: 'ng/mL', min: 4.0, max: 20.0 }
];

export function parseLabText(rawText: string): BodySystem[] {
  const lines = rawText.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean);
  const grouped = new Map<SystemId, Biomarker[]>();

  for (const line of lines) {
    for (const rule of MARKER_RULES) {
      if (rule.patterns.some((rx) => rx.test(line))) {
        // Extract the first numeric value after the matched keyword if possible
        const numMatch = line.match(/(?:[:=\s])(\d+(?:\.\d+)?)/) || line.match(/(\d+(?:\.\d+)?)/);
        if (!numMatch) break;
        const val = parseFloat(numMatch[1]);
        if (Number.isNaN(val)) break;

        const list = grouped.get(rule.systemId) ?? [];
        if (!list.some((m) => m.name === rule.name)) {
          list.push({
            name: rule.name,
            value: val,
            unit: rule.unit,
            min: rule.min,
            max: rule.max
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
