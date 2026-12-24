import type { ClientProfile, BodySystem } from '../types/health';

export const SYSTEM_TEMPLATES: Record<string, Omit<BodySystem, 'markers'>> = {
  thyroid: {
    id: 'thyroid',
    name: 'Thyroid',
    shortDesc: "A small gland in the neck. Its hormones set the body's speed.",
    learnMore: 'TSH signals the thyroid to produce T3 and T4, regulating metabolism, temperature, and daily energy.',
    cameraTarget: [0, 1.38, 0],
    cameraPos: [0.15, 1.44, 1.45],
    anchor3D: [0, 1.38, 0.08],
    talkingPoint: 'Check whether fatigue symptoms align with thyroid or are driven by iron/Vitamin D.',
    habits: [
      'Maintain morning sunlight & iodized salt intake',
      'Include selenium-rich foods (2 Brazil nuts or eggs/week)'
    ]
  },
  cholesterol: {
    id: 'cholesterol',
    name: 'Cholesterol',
    shortDesc: 'Fats that travel in the blood, through the heart and arteries.',
    learnMore: 'LDL carries cholesterol to arteries while HDL helps clear it back to the liver. Balance matters more than any single number.',
    cameraTarget: [0.04, 0.92, 0.05],
    cameraPos: [0.25, 1.02, 1.5],
    anchor3D: [0.05, 0.94, 0.12],
    talkingPoint: 'Focus on soluble fiber, healthy fats, and zone-2 movement to improve LDL/HDL ratio.',
    habits: [
      'Add 1 tbsp ground flaxseed or soaked chia daily',
      'Swap refined cooking oil for cold-pressed mustard or olive oil',
      'Aim for 150 mins brisk walking per week'
    ]
  },
  blood: {
    id: 'blood',
    name: 'Blood',
    shortDesc: 'Red blood cells carry oxygen to muscles and brain for daily energy.',
    learnMore: 'Haemoglobin, PCV, MCV, and MCH reflect oxygen-carrying capacity and red blood cell size.',
    cameraTarget: [0, 0.85, 0],
    cameraPos: [-0.35, 0.95, 1.9],
    anchor3D: [-0.14, 0.95, 0.1],
    talkingPoint: 'Low Hb + low MCV points toward iron deficiency; pair iron-rich meals with Vitamin C and avoid tea/coffee around meals.',
    habits: [
      'Pair iron-rich foods (spinach, lentils, dates) with Vitamin C (lemon/amla)',
      'Avoid tea or coffee within 60 mins of meals',
      'Discuss ferritin & iron supplementation with physician'
    ]
  },
  inflammation: {
    id: 'inflammation',
    name: 'Inflammation',
    shortDesc: 'Signs in the blood that the body is reacting to stress or recovery.',
    learnMore: 'ESR measures how quickly red blood cells settle; mild elevation can reflect recovery load, sleep debt, or low-grade inflammation.',
    cameraTarget: [0.12, 1.12, 0],
    cameraPos: [0.45, 1.18, 1.65],
    anchor3D: [0.14, 1.12, 0.08],
    talkingPoint: 'Track inflammation alongside sleep quality, stress, and ultra-processed food intake.',
    habits: [
      'Prioritize 7.5+ hours of consistent sleep',
      'Include turmeric + black pepper or fresh ginger daily'
    ]
  },
  liver: {
    id: 'liver',
    name: 'Liver',
    shortDesc: 'Handles food and medicines, and makes bile and essential proteins.',
    learnMore: 'ALT, AST, ALP, and GGT reflect liver cell turnover and bile flow—key indicators of metabolic and dietary load.',
    cameraTarget: [-0.14, 0.56, 0.05],
    cameraPos: [-0.35, 0.65, 1.4],
    anchor3D: [-0.16, 0.56, 0.12],
    talkingPoint: 'Liver enzymes respond rapidly to cutting liquid sugars, late-night meals, and alcohol.',
    habits: [
      'Keep 2L+ daily hydration & cruciferous veggies (broccoli, cabbage)',
      'Finish dinner at least 3 hours before bedtime'
    ]
  },
  pancreas: {
    id: 'pancreas',
    name: 'Pancreas & Sugar',
    shortDesc: 'Makes insulin, which moves sugar from the blood into your cells.',
    learnMore: 'Fasting sugar gives a morning snapshot, while HbA1c reflects your 3-month average blood glucose.',
    cameraTarget: [0.06, 0.42, 0.05],
    cameraPos: [0.22, 0.48, 1.32],
    anchor3D: [0.08, 0.42, 0.12],
    talkingPoint: 'Post-meal 10-minute walks and protein-first breakfasts are the fastest levers for HbA1c.',
    habits: [
      'Take a 10–15 min walk within 20 mins after dinner',
      'Start meals with fiber/protein before carbohydrates',
      'Target 25g+ protein at breakfast to flatten glucose spikes'
    ]
  },
  kidneys: {
    id: 'kidneys',
    name: 'Kidneys',
    shortDesc: "Filter waste from the blood and balance your body's fluids.",
    learnMore: 'Creatinine and uric acid show how smoothly kidneys clear metabolic byproducts.',
    cameraTarget: [0, 0.34, -0.05],
    cameraPos: [0.42, 0.42, 1.55],
    anchor3D: [-0.18, 0.34, 0.04],
    talkingPoint: 'Steady daytime hydration supports healthy kidney filtration and uric acid clearance.',
    habits: [
      'Sip water steadily through the day rather than chugging at night'
    ]
  },
  salts: {
    id: 'salts',
    name: 'Body Salts',
    shortDesc: 'Electrolytes that power nerve signals, heartbeat, and muscle function.',
    learnMore: 'Sodium and potassium keep cellular hydration, blood pressure, and muscle contraction steady.',
    cameraTarget: [0, 0.18, 0.04],
    cameraPos: [0, 0.25, 1.65],
    anchor3D: [0, 0.18, 0.1],
    talkingPoint: 'Balance sodium with potassium-rich whole foods like leafy greens and coconut water.',
    habits: [
      'Include potassium-rich foods (banana, coconut water, sweet potato)'
    ]
  },
  vitamins: {
    id: 'vitamins',
    name: 'Vitamins',
    shortDesc: 'Essential micronutrients for bone strength, mood, and nerve repair.',
    learnMore: 'Vitamin D and B12 are among the most common silent drivers of low energy and poor recovery.',
    cameraTarget: [0, -0.05, 0.04],
    cameraPos: [-0.2, 0.05, 1.75],
    anchor3D: [0.14, -0.02, 0.1],
    talkingPoint: 'Low Vitamin D & B12 are high-impact, easy-to-correct wins for client energy within 6–8 weeks.',
    habits: [
      '15 mins mid-morning sunlight (arms/legs) 4x/week',
      'Discuss Vitamin D3 + K2 and B12 supplementation with physician'
    ]
  }
};

export const INITIAL_CLIENTS: ClientProfile[] = [
  {
    id: 'asha',
    name: 'Asha Sharma',
    displayName: "Asha's body",
    subtitle: '34F · Energy, Iron & Metabolic Coaching',
    medications: ['Vitamin D3 60,000 IU (weekly)'],
    allergies: ['Sulfa drugs'],
    reports: [
      {
        id: 'dec2026',
        label: '12 Dec 2026 · Full check-up',
        date: '2026-12-12',
        systems: [
          {
            ...SYSTEM_TEMPLATES.thyroid,
            talkingPoint: 'Thyroid markers are well balanced. Reassure Asha that her fatigue is driven by low haemoglobin & Vitamin D rather than thyroid.',
            markers: [
              { name: 'TSH', value: 2.9, unit: 'µIU/mL', min: 0.4, max: 4.2, prev: 3.1 },
              { name: 'T4', value: 8.1, unit: 'µg/dL', min: 4.8, max: 11.7, prev: 7.9 },
              { name: 'T3', value: 118, unit: 'ng/dL', min: 80, max: 200, prev: 115 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.cholesterol,
            talkingPoint: 'Total & LDL cholesterol are mildly elevated, though HDL is protective at 52. Focus on soluble fiber and brisk walking.',
            markers: [
              { name: 'Total Cholesterol', value: 212, unit: 'mg/dL', min: 120, max: 200, prev: 226 },
              { name: 'LDL Cholesterol', value: 134, unit: 'mg/dL', min: 0, max: 130, prev: 142 },
              { name: 'HDL Cholesterol', value: 52, unit: 'mg/dL', min: 40, max: 90, prev: 49 },
              { name: 'Triglycerides', value: 130, unit: 'mg/dL', min: 0, max: 150, prev: 145 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.blood,
            markers: [
              { name: 'Haemoglobin', value: 11.4, unit: 'g/dL', min: 12.0, max: 15.0, prev: 11.6 },
              { name: 'PCV', value: 35.1, unit: '%', min: 36.0, max: 46.0, prev: 35.8 },
              { name: 'MCV', value: 78, unit: 'fL', min: 80, max: 100, prev: 79 },
              { name: 'MCH', value: 25.3, unit: 'pg', min: 27, max: 32, prev: 25.8 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.inflammation,
            markers: [{ name: 'ESR', value: 18, unit: 'mm/hr', min: 0, max: 20, prev: 16 }]
          },
          {
            ...SYSTEM_TEMPLATES.liver,
            markers: [
              { name: 'ALT', value: 28, unit: 'U/L', min: 0, max: 35, prev: 30 },
              { name: 'AST', value: 24, unit: 'U/L', min: 0, max: 35, prev: 25 },
              { name: 'ALP', value: 82, unit: 'U/L', min: 35, max: 104, prev: 84 },
              { name: 'GGT', value: 22, unit: 'U/L', min: 0, max: 40, prev: 24 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.pancreas,
            talkingPoint: 'Fasting sugar (108) and HbA1c (5.8%) sit in the early pre-diabetic zone—very responsive to post-dinner walks.',
            markers: [
              { name: 'Fasting Blood Sugar', value: 108, unit: 'mg/dL', min: 70, max: 100, prev: 102 },
              { name: 'HbA1c', value: 5.8, unit: '%', min: 4.0, max: 5.6, prev: 5.6 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.kidneys,
            markers: [
              { name: 'Creatinine', value: 0.78, unit: 'mg/dL', min: 0.55, max: 1.05, prev: 0.8 },
              { name: 'Uric Acid', value: 4.6, unit: 'mg/dL', min: 2.6, max: 6.0, prev: 4.8 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.salts,
            markers: [
              { name: 'Sodium', value: 139, unit: 'mEq/L', min: 136, max: 145, prev: 140 },
              { name: 'Potassium', value: 4.2, unit: 'mEq/L', min: 3.5, max: 5.1, prev: 4.1 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.vitamins,
            markers: [
              { name: 'Vitamin D', value: 19, unit: 'ng/mL', min: 30, max: 100, prev: 22 },
              { name: 'Vitamin B12', value: 210, unit: 'pg/mL', min: 211, max: 946, prev: 240 }
            ]
          }
        ]
      },
      {
        id: 'nov2026',
        label: '10 Nov 2026 · Cholesterol',
        date: '2026-11-10',
        systems: [
          {
            ...SYSTEM_TEMPLATES.cholesterol,
            talkingPoint: 'Baseline lipid panel prior to starting flaxseed and daily walking routine.',
            markers: [
              { name: 'Total Cholesterol', value: 226, unit: 'mg/dL', min: 120, max: 200 },
              { name: 'LDL Cholesterol', value: 142, unit: 'mg/dL', min: 0, max: 130 },
              { name: 'HDL Cholesterol', value: 49, unit: 'mg/dL', min: 40, max: 90 },
              { name: 'Triglycerides', value: 145, unit: 'mg/dL', min: 0, max: 150 }
            ]
          }
        ]
      }
    ]
  },
  {
    id: 'rohan',
    name: 'Rohan Verma',
    displayName: "Rohan's body",
    subtitle: '42M · Stress, Lipids & Liver Recovery',
    medications: ['Metformin 500mg', 'Atorvastatin 10mg'],
    allergies: ['Penicillin'],
    reports: [
      {
        id: 'dec2026_r',
        label: '18 Dec 2026 · Executive Panel',
        date: '2026-12-18',
        systems: [
          {
            ...SYSTEM_TEMPLATES.thyroid,
            markers: [{ name: 'TSH', value: 2.1, unit: 'µIU/mL', min: 0.4, max: 4.2, prev: 2.3 }]
          },
          {
            ...SYSTEM_TEMPLATES.cholesterol,
            talkingPoint: 'High Triglycerides (198) paired with low HDL (37) reflect refined-carb intake and sedentary desk hours.',
            markers: [
              { name: 'Triglycerides', value: 198, unit: 'mg/dL', min: 0, max: 150, prev: 215 },
              { name: 'HDL Cholesterol', value: 37, unit: 'mg/dL', min: 40, max: 90, prev: 36 },
              { name: 'LDL Cholesterol', value: 124, unit: 'mg/dL', min: 0, max: 130, prev: 128 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.liver,
            talkingPoint: 'ALT (48) & GGT (52) are mildly elevated—great candidate for a 30-day alcohol-free & early-dinner reset.',
            markers: [
              { name: 'ALT', value: 48, unit: 'U/L', min: 0, max: 35, prev: 54 },
              { name: 'AST', value: 34, unit: 'U/L', min: 0, max: 35, prev: 38 },
              { name: 'GGT', value: 52, unit: 'U/L', min: 0, max: 40, prev: 58 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.pancreas,
            markers: [
              { name: 'Fasting Blood Sugar', value: 94, unit: 'mg/dL', min: 70, max: 100, prev: 97 },
              { name: 'HbA1c', value: 5.4, unit: '%', min: 4.0, max: 5.6, prev: 5.5 }
            ]
          },
          {
            ...SYSTEM_TEMPLATES.vitamins,
            markers: [
              { name: 'Vitamin D', value: 24, unit: 'ng/mL', min: 30, max: 100, prev: 18 },
              { name: 'Vitamin B12', value: 340, unit: 'pg/mL', min: 211, max: 946, prev: 310 }
            ]
          }
        ]
      }
    ]
  }
];
