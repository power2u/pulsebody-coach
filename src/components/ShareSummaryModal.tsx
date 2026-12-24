import React, { useState } from 'react';
import { Copy, Check, Printer, X, Stethoscope } from 'lucide-react';
import { isMarkerOutOfRange, type ClientProfile, type LabReport } from '../types/health';
import { analyzeClinicalProfile } from '../utils/clinicalAnalysis';
import { deduceMultiReportChanges } from '../utils/reportComparison';

interface ShareSummaryModalProps {
  client: ClientProfile;
  report: LabReport;
  selectedHabits: Set<string>;
  notesByKey: Record<string, string>;
  onClose: () => void;
}

export const ShareSummaryModal: React.FC<ShareSummaryModalProps> = ({
  client,
  report,
  selectedHabits,
  notesByKey,
  onClose
}) => {
  const [copied, setCopied] = useState(false);

  const prefix = `${client.id}:`;
  const chosenHabits = Array.from(selectedHabits)
    .filter((k) => k.startsWith(prefix))
    .map((k) => `• ${k.split(':').slice(2).join(':')}`);

  const notes = Object.entries(notesByKey)
    .filter(([k, v]) => k.startsWith(prefix) && v.trim())
    .map(([k, v]) => `• [${k.split(':')[1].toUpperCase()}] ${v.trim()}`);

  const flagged = report.systems.flatMap((s) =>
    s.markers.filter(isMarkerOutOfRange).map((m) => {
      const delta = typeof m.prev === 'number' ? +(m.value - m.prev).toFixed(2) : null;
      const deltaStr = delta !== null && delta !== 0 ? ` (${delta > 0 ? `+${delta}` : delta} vs prev)` : '';
      return `• ${s.name} — ${m.name}: ${m.value} ${m.unit}${deltaStr} [Range ${m.min}–${m.max}]`;
    })
  );

  const clinical = analyzeClinicalProfile(client, report.systems);
  const panelDeductions = deduceMultiReportChanges(client.reports);

  // Auto-generate smart doctor questions from flagged systems
  const doctorQuestions: string[] = [];
  const hasFlag = (sysId: string) =>
    report.systems.some((s) => s.id === sysId && s.markers.some(isMarkerOutOfRange));

  if (hasFlag('blood')) {
    doctorQuestions.push('• Haemoglobin/RBC indices are below range — should we test Ferritin & Iron studies?');
  }
  if (hasFlag('pancreas')) {
    doctorQuestions.push('• Glucose/HbA1c is mildly elevated — can we review a 12-week lifestyle re-test target?');
  }
  if (hasFlag('cholesterol')) {
    doctorQuestions.push('• Lipid markers are above range — do you recommend ApoB/Lp(a) or repeat lipids in 3 months?');
  }
  if (hasFlag('vitamins')) {
    doctorQuestions.push('• Vitamin D/B12 are low — what maintenance dose & duration do you advise?');
  }
  if (hasFlag('liver')) {
    doctorQuestions.push('• Liver enzymes are elevated — should we check an abdominal ultrasound or repeat LFT?');
  }
  if (doctorQuestions.length === 0) {
    doctorQuestions.push('• All markers look stable — when should we schedule the next routine check-up?');
  }

  const summary = [
    `VIRELIQA CLINICAL & COACHING PACK — ${client.displayName}`,
    `Report: ${report.label} (${report.date})${client.diet ? ` | Diet: ${client.diet}` : ''}`,
    `Medicines: ${client.medications.length ? client.medications.join(', ') : 'None'} | Allergies: ${
      client.allergies.length ? client.allergies.join(', ') : 'None known'
    }`,
    '',
    'Key Focus Markers & Changes:',
    flagged.length ? flagged.join('\n') : '• All markers within lab range',
    ...(clinical.ratios.length
      ? [
          '',
          'Metabolic & Clinical Ratios:',
          ...clinical.ratios.map((r) => `• ${r.label}: ${r.value} — ${r.interpretation}`)
        ]
      : []),
    ...(panelDeductions.length
      ? [
          '',
          `Multi-Report Longitudinal Deductions (${client.reports.length} reports):`,
          ...panelDeductions.map((p) => `• ${p.panelTitle}: ${p.deduction}`)
        ]
      : []),
    ...(clinical.dietActions.length
      ? [
          '',
          'Clinical Dietitian Protocol:',
          ...clinical.dietActions.map((d) => `• ${d.category}: ${d.guidance}`),
          `• Suggested Re-test: ${clinical.retestWindow}`
        ]
      : []),
    '',
    'Agreed Coaching Habits:',
    chosenHabits.length ? chosenHabits.join('\n') : '• (Select habits in Coach Mode to include them here)',
    ...(notes.length ? ['', 'Coach Notes:', notes.join('\n')] : []),
    '',
    'Questions for Next Doctor Visit:',
    doctorQuestions.join('\n')
  ].join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Vireliqa Doctor and Client Pack">
      <div className="modal-card">
        <div className="modal-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Stethoscope size={16} color="var(--accent-primary)" />
            Vireliqa Doctor &amp; Dietitian Pack
          </h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <pre className="summary-pre">{summary}</pre>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={() => window.print()}>
            <Printer size={14} /> Print / PDF
          </button>
          <button id="btn-copy-takeaway" type="button" className="btn btn-primary" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied!' : 'Copy for WhatsApp / Doctor'}
          </button>
        </div>
      </div>
    </div>
  );
};
