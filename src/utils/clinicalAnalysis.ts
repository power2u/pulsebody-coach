import { isMarkerOutOfRange, type BodySystem, type ClientProfile } from '../types/health';

export interface ClinicalRatio {
  id: string;
  label: string;
  value: string;
  status: 'optimal' | 'borderline' | 'elevated';
  interpretation: string;
}

export interface DietActionItem {
  category: string;
  guidance: string;
}

export interface ClinicalAudit {
  ratios: ClinicalRatio[];
  dietActions: DietActionItem[];
  medTimings: string[];
  retestWindow: string;
}

function findMarkerValue(systems: BodySystem[], name: string): number | null {
  for (const s of systems) {
    const m = s.markers.find((mk) => mk.name.toLowerCase() === name.toLowerCase());
    if (m) return m.value;
  }
  return null;
}

function hasFlaggedMarker(systems: BodySystem[], names: string[]): boolean {
  const lower = names.map((n) => n.toLowerCase());
  return systems.some((s) =>
    s.markers.some((m) => lower.includes(m.name.toLowerCase()) && isMarkerOutOfRange(m))
  );
}

export function analyzeClinicalProfile(
  client: ClientProfile,
  systems: BodySystem[]
): ClinicalAudit {
  const ratios: ClinicalRatio[] = [];
  const dietActions: DietActionItem[] = [];
  const medTimings: string[] = [];

  const tg = findMarkerValue(systems, 'Triglycerides');
  const hdl = findMarkerValue(systems, 'HDL Cholesterol');
  const tc = findMarkerValue(systems, 'Total Cholesterol');
  const ldl = findMarkerValue(systems, 'LDL Cholesterol');
  const fbs = findMarkerValue(systems, 'Fasting Blood Sugar');
  const alt = findMarkerValue(systems, 'ALT');
  const ast = findMarkerValue(systems, 'AST');
  const bun = findMarkerValue(systems, 'BUN / Urea');
  const creat = findMarkerValue(systems, 'Creatinine');

  // 1. TG / HDL Ratio
  if (tg !== null && hdl !== null && hdl > 0) {
    const r = +(tg / hdl).toFixed(2);
    ratios.push({
      id: 'tg-hdl',
      label: 'TG / HDL Ratio',
      value: `${r}`,
      status: r < 2.0 ? 'optimal' : r <= 3.5 ? 'borderline' : 'elevated',
      interpretation:
        r < 2.0
          ? 'Insulin-sensitive lipid profile'
          : r <= 3.5
          ? 'Early insulin resistance / small-LDL signal'
          : 'Elevated atherogenic & insulin resistance risk',
    });
  }

  // 2. Total Cholesterol / HDL Ratio
  if (tc !== null && hdl !== null && hdl > 0) {
    const r = +(tc / hdl).toFixed(2);
    ratios.push({
      id: 'tc-hdl',
      label: 'TC / HDL Ratio',
      value: `${r}`,
      status: r < 3.5 ? 'optimal' : r < 5.0 ? 'borderline' : 'elevated',
      interpretation:
        r < 3.5 ? 'Favorable cardiovascular ratio' : r < 5.0 ? 'Standard risk ratio' : 'Elevated cardiovascular risk ratio',
    });
  }

  // 3. Non-HDL Cholesterol (if TC & HDL present and Non-HDL not already reported)
  const existingNonHdl = findMarkerValue(systems, 'Non-HDL Cholesterol');
  if (existingNonHdl === null && tc !== null && hdl !== null) {
    const nonHdl = Math.round(tc - hdl);
    ratios.push({
      id: 'non-hdl',
      label: 'Calc. Non-HDL',
      value: `${nonHdl} mg/dL`,
      status: nonHdl < 130 ? 'optimal' : nonHdl < 160 ? 'borderline' : 'elevated',
      interpretation:
        nonHdl < 130
          ? 'Within ACC/AHA target (<130 mg/dL)'
          : 'Total atherogenic particle burden above 130 mg/dL',
    });
  }

  // 4. TyG Index = ln(TG * FBS / 2)
  if (tg !== null && fbs !== null && tg > 0 && fbs > 0) {
    const tyg = +Math.log((tg * fbs) / 2).toFixed(2);
    ratios.push({
      id: 'tyg',
      label: 'TyG Index',
      value: `${tyg}`,
      status: tyg < 8.5 ? 'optimal' : tyg < 8.9 ? 'borderline' : 'elevated',
      interpretation:
        tyg < 8.5
          ? 'Normal triglyceride-glucose insulin sensitivity'
          : 'Elevated surrogate marker of insulin resistance (≥8.5)',
    });
  }

  // 5. AST / ALT (De Ritis) Ratio
  if (ast !== null && alt !== null && alt > 0) {
    const r = +(ast / alt).toFixed(2);
    const liverFlagged = hasFlaggedMarker(systems, ['ALT', 'AST']);
    ratios.push({
      id: 'ast-alt',
      label: 'AST / ALT Ratio',
      value: `${r}`,
      status: !liverFlagged ? 'optimal' : r > 2.0 ? 'elevated' : 'borderline',
      interpretation:
        !liverFlagged
          ? 'Balanced transaminase ratio'
          : r < 1.0
          ? 'ALT-predominant pattern (typical of metabolic/fatty liver)'
          : 'Elevated AST/ALT — discuss with physician',
    });
  }

  // 6. BUN / Creatinine Ratio
  if (bun !== null && creat !== null && creat > 0) {
    const r = +(bun / creat).toFixed(1);
    ratios.push({
      id: 'bun-creat',
      label: 'BUN / Creatinine',
      value: `${r}`,
      status: r >= 10 && r <= 20 ? 'optimal' : 'borderline',
      interpretation:
        r > 20
          ? 'Elevated (>20) — check hydration status or high protein load'
          : r < 10
          ? 'Low (<10) — check protein adequacy'
          : 'Balanced renal/hydration ratio (10–20)',
    });
  }

  // Diet-aware nutrition prescriptions
  const diet = (client.diet || '').toLowerCase();
  const isVegan = diet.includes('vegan');
  const isVeg = isVegan || diet.includes('vegetarian');
  const isEgg = diet.includes('eggetarian');

  if (hasFlaggedMarker(systems, ['Fasting Blood Sugar', 'Post-Meal Sugar', 'HbA1c', 'Fasting Insulin']) || (tg !== null && tg > 150)) {
    dietActions.push({
      category: 'Glycemic & Lipid Load',
      guidance: isVegan
        ? 'Sequence meals as fiber (salad/vegetables) → plant protein (tofu, tempeh, dal) → complex carbs; walk 10–15 min after main meals and add 1 tbsp ground flax/chia daily.'
        : isVeg
        ? 'Sequence meals as fiber → protein (paneer, Greek curd, dals) → whole grains; walk 10–15 min post-meal and replace refined oils with cold-pressed mustard/olive oil.'
        : 'Sequence meals as vegetables → lean protein (fish, eggs, chicken) → complex carbs; walk 10–15 min post-meal and include fatty fish or 1 tbsp ground flax daily.',
    });
  }

  if (ldl !== null && ldl > 130) {
    dietActions.push({
      category: 'LDL & ApoB Clearance',
      guidance:
        'Target 10–15 g/day soluble fiber (oats, barley, psyllium husk/isabgol, legumes) and swap ghee/butter/palm oil for nuts, seeds, and olive/mustard oil.',
    });
  }

  if (hasFlaggedMarker(systems, ['Haemoglobin', 'Ferritin', 'Serum Iron', 'MCV'])) {
    dietActions.push({
      category: 'Iron & Oxygen Transport',
      guidance: isVegan || isVeg
        ? 'Pair non-heme iron (rajma, chana, amaranth, spinach) with Vitamin C (amla, lemon, bell peppers); keep tea/coffee at least 60 min away from meals.'
        : isEgg
        ? 'Combine iron-rich legumes/greens with Vitamin C and include whole eggs; keep tea/coffee 60 min away from iron-rich meals.'
        : 'Include heme iron sources (lean meat, fish) alongside Vitamin C-rich greens; avoid tea/coffee within 60 min of meals.',
    });
  }

  if (hasFlaggedMarker(systems, ['Vitamin B12', 'Folate'])) {
    dietActions.push({
      category: 'B12 & Methylation',
      guidance: isVegan
        ? 'Plant diets lack active B12—use fortified nutritional yeast/plant milk and discuss methylcobalamin supplementation with your clinician.'
        : isVeg
        ? 'Include fermented dairy (curd, paneer) or B12-fortified foods, and discuss methylcobalamin supplementation if B12 remains <300 pg/mL.'
        : 'Include eggs, dairy, or fish 3–4x/week and confirm oral/sublingual B12 dosing with your clinician.',
    });
  }

  if (hasFlaggedMarker(systems, ['Vitamin D'])) {
    dietActions.push({
      category: 'Vitamin D Absorption',
      guidance:
        'Take Vitamin D3 with your largest fat-containing meal for optimal absorption and aim for 15–20 min of morning sun exposure.',
    });
  }

  if (hasFlaggedMarker(systems, ['ALT', 'AST', 'GGT'])) {
    dietActions.push({
      category: 'Hepatic Recovery',
      guidance:
        'Eliminate sugar-sweetened beverages, fruit juices, and alcohol; prioritize cruciferous vegetables, black coffee (if tolerated), and steady protein intake.',
    });
  }

  // Medication & nutrient timing checks
  const medsJoined = client.medications.join(' ').toLowerCase();
  if (medsJoined.includes('thyronorm') || medsJoined.includes('levothyroxine') || medsJoined.includes('eltroxin')) {
    medTimings.push(
      'Thyroid medication: Take on an empty stomach with plain water 30–60 min before breakfast; separate by 4 hours from iron, calcium, soy, and coffee.'
    );
  }
  if (medsJoined.includes('metformin')) {
    medTimings.push(
      'Metformin: Take with meals to minimize GI discomfort; monitor Vitamin B12 every 6–12 months as long-term use lowers B12 absorption.'
    );
  }
  if (medsJoined.includes('statin') || medsJoined.includes('atorvastatin') || medsJoined.includes('rosuvastatin')) {
    medTimings.push(
      'Statin therapy: Monitor muscle recovery/soreness and discuss CoQ10-rich foods or supplementation with your physician.'
    );
  }
  if (medsJoined.includes('pantoprazole') || medsJoined.includes('omeprazole') || medsJoined.includes('rabeprazole')) {
    medTimings.push(
      'Acid reducer (PPI): Prolonged use can reduce Vitamin B12, iron, and magnesium absorption—track these markers periodically.'
    );
  }

  // Re-test window
  const hasQuickMarkers = hasFlaggedMarker(systems, ['TSH', 'Haemoglobin', 'Ferritin', 'Potassium', 'Sodium']);
  const retestWindow = hasQuickMarkers
    ? '6–8 weeks for Thyroid / Iron / CBC follow-up; 12 weeks for HbA1c, Lipids, and Vitamin D.'
    : '12 weeks to evaluate nutrition, movement, and metabolic ratio response.';

  return {
    ratios,
    dietActions,
    medTimings,
    retestWindow,
  };
}
