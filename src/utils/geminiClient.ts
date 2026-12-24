import type { BodySystem, ClientProfile } from '../types/health';
import { analyzeClinicalProfile } from './clinicalAnalysis';
import { deduceMultiReportChanges } from './reportComparison';

const STORAGE_KEY_GEMINI = 'vireliqa_gemini_api_key_v1';

export function getSavedGeminiKey(): string {
  const envKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;
  if (envKey && envKey.trim()) return envKey.trim();
  try {
    return localStorage.getItem(STORAGE_KEY_GEMINI) || '';
  } catch {
    return '';
  }
}

export function saveGeminiKey(key: string): void {
  try {
    if (key.trim()) localStorage.setItem(STORAGE_KEY_GEMINI, key.trim());
    else localStorage.removeItem(STORAGE_KEY_GEMINI);
  } catch {
    // ignore storage errors
  }
}

export async function generateGeminiClinicalSummary(
  apiKey: string,
  client: ClientProfile,
  systems: BodySystem[],
  reportLabel: string,
  reportDate: string
): Promise<string> {
  const clinical = analyzeClinicalProfile(client, systems);
  const deductions = deduceMultiReportChanges(client.reports);

  const markerLines = systems.flatMap((s) =>
    s.markers.map(
      (m) =>
        `- ${s.name} | ${m.name}: ${m.value} ${m.unit} (Standard: ${m.min}-${m.max}${
          typeof m.labMin === 'number' && typeof m.labMax === 'number'
            ? `, Lab: ${m.labMin}-${m.labMax}`
            : ''
        })`
    )
  );

  const prompt = `You are a clinical dietitian and metabolic health coach. Analyze the following anonymized lab report data and provide a clear, concise, actionable clinical summary in 3 short sections:
1. Metabolic & Organ Health Assessment (2-3 sentences)
2. Top 3 Priority Nutrition & Lifestyle Actions (tailored to the client's diet and medications)
3. Follow-up & Questions for Physician (2 bullet points)

Client Context:
- Ref Sex: ${client.refSex || 'Unspecified'}
- Diet: ${client.diet || 'Unspecified'}
- Medications: ${client.medications.join(', ') || 'None'}
- Allergies: ${client.allergies.join(', ') || 'None'}
- Active Report: ${reportLabel} (${reportDate})

Biomarkers:
${markerLines.join('\n')}

Calculated Ratios:
${clinical.ratios.map((r) => `- ${r.label}: ${r.value} (${r.interpretation})`).join('\n') || 'None'}

Multi-Report Trends (${client.reports.length} reports):
${deductions.map((d) => `- ${d.panelTitle}: ${d.deduction}`).join('\n') || 'Single report only'}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey.trim()
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 700,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  return text;
}
