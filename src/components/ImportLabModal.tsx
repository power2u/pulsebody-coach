import React, { useMemo, useState } from 'react';
import { Upload, FileText, X, CheckCircle2 } from 'lucide-react';
import { extractTextFromPdf, parseLabText } from '../utils/labParser';
import type { BodySystem } from '../types/health';

interface ImportLabModalProps {
  onClose: () => void;
  onImport: (
    clientName: string,
    subtitle: string,
    reportLabel: string,
    medications: string[],
    allergies: string[],
    systems: BodySystem[]
  ) => void;
}

const SAMPLE_RAW_LAB = `TSH: 3.1 uIU/mL
Total Cholesterol: 218 mg/dL
LDL: 138 mg/dL
HDL: 46 mg/dL
Triglycerides: 162 mg/dL
Haemoglobin: 11.8 g/dL
Ferritin: 16 ng/mL
ESR: 14 mm/hr
ALT: 41 U/L
AST: 31 U/L
Fasting Blood Sugar: 109 mg/dL
HbA1c: 5.9 %
Creatinine: 0.85 mg/dL
Vitamin D: 18 ng/mL
Vitamin B12: 205 pg/mL`;

export const ImportLabModal: React.FC<ImportLabModalProps> = ({ onClose, onImport }) => {
  const [clientName, setClientName] = useState('Meera Nair');
  const [subtitle, setSubtitle] = useState('51F · Thyroid & Metabolic Reset');
  const [reportLabel, setReportLabel] = useState('24 Dec 2026 · Imported Lab');
  const [medsText, setMedsText] = useState('Thyronorm 50mcg');
  const [allergiesText, setAllergiesText] = useState('None known');
  const [rawText, setRawText] = useState(SAMPLE_RAW_LAB);
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [error, setError] = useState('');

  const previewSystems = useMemo(() => parseLabText(rawText), [rawText]);
  const previewTestCount = useMemo(
    () => previewSystems.reduce((sum, s) => sum + s.markers.length, 0),
    [previewSystems]
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
        setIsParsingPdf(true);
        const extracted = await extractTextFromPdf(file);
        if (!extracted.trim()) {
          setError('PDF appears to be a scanned image. Paste the values below or use a digital lab PDF.');
        } else {
          setRawText(extracted);
        }
      } catch {
        setError('Could not read this PDF. Please paste the lab text below.');
      } finally {
        setIsParsingPdf(false);
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (previewSystems.length === 0) {
      setError('No recognizable biomarkers found. Try lines like "HbA1c: 5.9 %" or "LDL: 138".');
      return;
    }
    const meds = medsText.split(',').map((s) => s.trim()).filter(Boolean);
    const allergies = allergiesText.split(',').map((s) => s.trim()).filter(Boolean);
    onImport(
      clientName.trim() || 'New Client',
      subtitle.trim() || 'Custom Lab Profile',
      reportLabel.trim() || 'Imported Report',
      meds,
      allergies,
      previewSystems
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Import Lab Report">
      <form className="modal-card" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <FileText size={16} color="var(--accent-primary)" />
            Import Client Lab Report (PDF / Text)
          </h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <label htmlFor="import-client-name" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Confirm Client Name
            </label>
            <input
              id="import-client-name"
              className="coach-textarea"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="import-report-label" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Report Label
            </label>
            <input
              id="import-report-label"
              className="coach-textarea"
              value={reportLabel}
              onChange={(e) => setReportLabel(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <label htmlFor="import-meds" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Current Medicines (comma-separated)
            </label>
            <input
              id="import-meds"
              className="coach-textarea"
              value={medsText}
              onChange={(e) => setMedsText(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="import-allergies" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Allergies
            </label>
            <input
              id="import-allergies"
              className="coach-textarea"
              value={allergiesText}
              onChange={(e) => setAllergiesText(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="import-subtitle" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Coaching Focus
          </label>
          <input
            id="import-subtitle"
            className="coach-textarea"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <label htmlFor="import-raw-text" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Upload Lab PDF / CSV or Paste Values
            </label>
            <label className="btn" style={{ height: 28, fontSize: 11.5, cursor: 'pointer' }}>
              <Upload size={12} /> {isParsingPdf ? 'Reading PDF…' : 'Upload PDF / CSV'}
              <input type="file" accept=".pdf,.txt,.csv" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
          </div>
          <textarea
            id="import-raw-text"
            className="coach-textarea"
            rows={5}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setError('');
            }}
          />
          {error && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 4 }}>{error}</p>}
        </div>

        {/* Live Detection Preview */}
        <div
          style={{
            padding: '8px 10px',
            borderRadius: '8px',
            background: 'var(--bg-surface-subtle)',
            border: '1px solid var(--border-subtle)',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <CheckCircle2 size={14} color="var(--status-success)" />
          <span>
            Detected <strong>{previewTestCount} tests</strong> across{' '}
            <strong>{previewSystems.length} body systems</strong> ({previewSystems.map((s) => s.name).join(', ') || 'none'})
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button id="btn-confirm-import" type="submit" className="btn btn-primary">
            Confirm &amp; Generate 3D Body
          </button>
        </div>
      </form>
    </div>
  );
};
