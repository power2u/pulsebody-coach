import React, { useMemo, useState } from 'react';
import { Upload, FileText, X, CheckCircle2, ArrowLeftRight } from 'lucide-react';
import { extractReportDateFromText, extractTextFromPdf, parseLabText } from '../utils/labParser';
import { isMarkerOutOfRange } from '../types/health';
import type { BodySystem, ClientProfile, RefSex } from '../types/health';

interface ImportLabModalProps {
  existingClients: ClientProfile[];
  defaultClientId?: string;
  onClose: () => void;
  onImport: (
    targetClientId: string | null,
    clientName: string,
    subtitle: string,
    reportLabel: string,
    reportDate: string,
    refSex: RefSex,
    diet: string,
    medications: string[],
    allergies: string[],
    systems: BodySystem[],
    rawText: string,
    sourceFileName: string,
    uploadedFile: File | null
  ) => void | Promise<void>;
}

const SAMPLE_SI_MIXED_LAB = `TSH: 3.1 uIU/mL
Total Cholesterol: 5.64 mmol/L
LDL: 3.57 mmol/L
HDL: 1.19 mmol/L
Triglycerides: 1.83 mmol/L
Haemoglobin: 118 g/L
Ferritin: 16 ng/mL
ESR: 14 mm/hr
ALT: 41 U/L
AST: 31 U/L
Fasting Blood Sugar: 6.05 mmol/L
HbA1c: 41 mmol/mol
Creatinine: 75 umol/L
Vitamin D: 45 nmol/L
Vitamin B12: 151 pmol/L`;

export const ImportLabModal: React.FC<ImportLabModalProps> = ({
  existingClients,
  defaultClientId,
  onClose,
  onImport,
}) => {
  const [targetClientId, setTargetClientId] = useState<string>(defaultClientId || '');
  const [clientName, setClientName] = useState('');
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isDateAutoDetected, setIsDateAutoDetected] = useState(false);
  const [isDateManuallyEdited, setIsDateManuallyEdited] = useState(false);
  const [refSex, setRefSex] = useState<RefSex>('');
  const [reportLabel, setReportLabel] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [diet, setDiet] = useState('');
  const [medsText, setMedsText] = useState('');
  const [allergiesText, setAllergiesText] = useState('');
  const [rawText, setRawText] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [sourceFileName, setSourceFileName] = useState('');
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const selectedExisting = existingClients.find((c) => c.id === targetClientId) || null;
  const effectiveSex: RefSex = selectedExisting?.refSex || refSex;

  const previewSystems = useMemo(() => parseLabText(rawText, effectiveSex), [rawText, effectiveSex]);
  const previewMarkers = useMemo(
    () => previewSystems.flatMap((s) => s.markers),
    [previewSystems]
  );

  const applyExtractedText = (text: string, forceDateUpdate = false) => {
    setRawText(text);
    const detected = extractReportDateFromText(text);
    if (detected && (forceDateUpdate || !isDateManuallyEdited)) {
      setReportDate(detected);
      setIsDateAutoDetected(true);
    }
  };

  const handleTrySiMixed = () => {
    applyExtractedText(SAMPLE_SI_MIXED_LAB);
    setError('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploadedFile(file);
    setSourceFileName(file.name);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
        setIsParsingPdf(true);
        const extracted = await extractTextFromPdf(file);
        if (!extracted.trim()) {
          setError('PDF appears to be a scanned image. Paste the values below or use a digital lab PDF.');
        } else {
          applyExtractedText(extracted, true);
        }
      } catch (err: unknown) {
        const name = (err as { name?: string })?.name || '';
        const msg = err instanceof Error ? err.message : '';
        if (name === 'PasswordException' || msg.toLowerCase().includes('password')) {
          setError('This PDF is password-protected. Unlock it first or paste the lab values below.');
        } else {
          setError(`Could not read this PDF${msg ? ` (${msg})` : ''}. Please paste the lab text below.`);
        }
      } finally {
        setIsParsingPdf(false);
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        applyExtractedText(reader.result, true);
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewSystems.length === 0) {
      setError('No recognizable biomarkers found. Try lines like "HbA1c: 5.9 %" or "LDL: 138 mg/dL".');
      return;
    }
    const meds = medsText.split(',').map((s) => s.trim()).filter(Boolean);
    const allergies = allergiesText.split(',').map((s) => s.trim()).filter(Boolean);
    setIsSaving(true);
    try {
      await onImport(
        targetClientId || null,
        clientName.trim() || selectedExisting?.name || 'New Client',
        subtitle.trim() || selectedExisting?.subtitle || 'Custom Lab Profile',
        reportLabel.trim() || `Report ${reportDate || new Date().toISOString().slice(0, 10)}`,
        reportDate || new Date().toISOString().slice(0, 10),
        effectiveSex,
        diet || selectedExisting?.diet || '',
        meds.length ? meds : selectedExisting?.medications || [],
        allergies.length ? allergies : selectedExisting?.allergies || [],
        previewSystems,
        rawText,
        sourceFileName,
        uploadedFile
      );
    } finally {
      setIsSaving(false);
    }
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

        {existingClients.length > 0 && (
          <div>
            <label htmlFor="import-target-client" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Add Report To
            </label>
            <select
              id="import-target-client"
              className="coach-textarea"
              value={targetClientId}
              onChange={(e) => setTargetClientId(e.target.value)}
            >
              <option value="">+ New Person</option>
              {existingClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.reports.length} {c.reports.length === 1 ? 'report' : 'reports'})
                </option>
              ))}
            </select>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1fr)', gap: 10 }}>
          <div>
            <label htmlFor="import-client-name" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Person Name
            </label>
            <input
              id="import-client-name"
              className="coach-textarea"
              placeholder="e.g., Meera Nair"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="import-report-date" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Report Date{' '}
              {isDateAutoDetected && (
                <span style={{ color: 'var(--status-success)', fontWeight: 600 }}>(from lab)</span>
              )}
            </label>
            <input
              id="import-report-date"
              type="date"
              className="coach-textarea"
              value={reportDate}
              onChange={(e) => {
                setReportDate(e.target.value);
                setIsDateManuallyEdited(true);
                setIsDateAutoDetected(false);
              }}
            />
          </div>
          <div>
            <label htmlFor="import-ref-sex" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Ref Sex
            </label>
            <select
              id="import-ref-sex"
              className="coach-textarea"
              value={refSex}
              onChange={(e) => setRefSex(e.target.value as RefSex)}
            >
              <option value="">Select…</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
          <div>
            <label htmlFor="import-report-label" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Report Label
            </label>
            <input
              id="import-report-label"
              className="coach-textarea"
              placeholder="e.g., Follow-up Panel"
              value={reportLabel}
              onChange={(e) => setReportLabel(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="import-subtitle" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Coaching Focus
            </label>
            <input
              id="import-subtitle"
              className="coach-textarea"
              placeholder="e.g., Thyroid & Metabolic"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="import-diet" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Diet
            </label>
            <select
              id="import-diet"
              className="coach-textarea"
              value={diet}
              onChange={(e) => setDiet(e.target.value)}
            >
              <option value="">Select…</option>
              <option value="Vegetarian">Vegetarian</option>
              <option value="Eggetarian">Eggetarian</option>
              <option value="Non-Vegetarian">Non-Vegetarian</option>
              <option value="Vegan">Vegan</option>
            </select>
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
              placeholder="e.g., Thyronorm 50mcg"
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
              placeholder="e.g., None known"
              value={allergiesText}
              onChange={(e) => setAllergiesText(e.target.value)}
            />
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6, flexWrap: 'wrap' }}>
            <label htmlFor="import-raw-text" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Upload Lab PDF / CSV or Paste Values
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="btn"
                style={{ height: 28, fontSize: 11.5 }}
                onClick={handleTrySiMixed}
              >
                <ArrowLeftRight size={12} /> Try SI / Mixed Units
              </button>
              <label className="btn" style={{ height: 28, fontSize: 11.5, cursor: 'pointer' }}>
                <Upload size={12} /> {isParsingPdf ? 'Reading PDF…' : 'Upload PDF / CSV'}
                <input type="file" accept=".pdf,.txt,.csv" onChange={handleFileUpload} style={{ display: 'none' }} />
              </label>
            </div>
          </div>
          <textarea
            id="import-raw-text"
            className="coach-textarea"
            rows={5}
            placeholder={"Paste lab values (e.g., TSH: 3.1 uIU/mL, Total Cholesterol: 5.6 mmol/L) or upload a PDF / CSV..."}
            value={rawText}
            onChange={(e) => {
              applyExtractedText(e.target.value);
              setError('');
            }}
          />
          {error && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 4 }}>{error}</p>}
        </div>

        {/* Live Detection Preview */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '8px',
            background: 'var(--bg-surface-subtle)',
            border: '1px solid var(--border-subtle)',
            fontSize: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={14} color={previewMarkers.length > 0 ? 'var(--status-success)' : 'var(--text-muted)'} />
            <span>
              {rawText.trim() ? (
                <>
                  Detected <strong>{previewMarkers.length} tests</strong> across{' '}
                  <strong>{previewSystems.length} body systems</strong>
                </>
              ) : (
                'Paste lab values or upload a PDF/CSV to detect biomarkers'
              )}
            </span>
          </div>

          {previewMarkers.length > 0 && (
            <div style={{ maxHeight: 150, overflowY: 'auto', borderTop: '1px solid var(--border-subtle)', paddingTop: 6 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '4px 6px 6px 0', fontWeight: 500 }}>Test</th>
                    <th style={{ padding: '4px 6px 6px', fontWeight: 500 }}>Lab Input</th>
                    <th style={{ padding: '4px 6px 6px', fontWeight: 500 }}>Standardized</th>
                    <th style={{ padding: '4px 0 6px 6px', fontWeight: 500 }}>Standard Range</th>
                  </tr>
                </thead>
                <tbody>
                  {previewMarkers.map((m) => {
                    const flagged = isMarkerOutOfRange(m);
                    return (
                      <tr key={m.name} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '6px 6px 6px 0', fontWeight: 600 }}>{m.name}</td>
                        <td style={{ padding: '6px', color: 'var(--text-muted)' }}>{m.inputDisplay || `${m.value} ${m.unit}`}</td>
                        <td style={{ padding: '6px', fontWeight: 600, color: flagged ? '#dc2626' : 'var(--text-primary)' }}>
                          {m.value} {m.unit}
                        </td>
                        <td style={{ padding: '6px 0 6px 6px', color: 'var(--text-muted)' }}>
                          {m.min}–{m.max} {m.guideline ? `(${m.guideline})` : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button id="btn-confirm-import" type="submit" className="btn btn-primary" disabled={isSaving}>
            {isSaving ? 'Saving…' : 'Save & Generate 3D Body'}
          </button>
        </div>
      </form>
    </div>
  );
};
