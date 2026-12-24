import React, { useEffect, useState } from 'react';
import { FileText, RefreshCw, X, ExternalLink } from 'lucide-react';
import type { BodySystem, LabReport, RefSex } from '../types/health';
import { extractReportDateFromText, parseLabText } from '../utils/labParser';
import { getPdfFile } from '../utils/pdfStorage';

interface ReportSourceModalProps {
  report: LabReport;
  refSex: RefSex;
  onClose: () => void;
  onSaveUpdate: (updated: {
    label: string;
    date: string;
    rawText?: string;
    systems?: BodySystem[];
  }) => Promise<void>;
}

export const ReportSourceModal: React.FC<ReportSourceModalProps> = ({
  report,
  refSex,
  onClose,
  onSaveUpdate,
}) => {
  const [label, setLabel] = useState(report.label);
  const [date, setDate] = useState(report.date);
  const [rawText, setRawText] = useState(report.rawText || '');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(report.sourceFileName || null);
  const [saving, setSaving] = useState(false);
  const [reparseNote, setReparseNote] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    void (async () => {
      const stored = await getPdfFile(report.id);
      if (!active || !stored) return;
      const blob = new Blob([stored.data], { type: stored.type || 'application/pdf' });
      objectUrl = URL.createObjectURL(blob);
      setPdfUrl(objectUrl);
      setPdfName(stored.name);
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [report.id]);

  const handleDetectDate = () => {
    const detected = extractReportDateFromText(rawText);
    if (detected) {
      setDate(detected);
      setReparseNote(`Detected date: ${detected}`);
    } else {
      setReparseNote('No date found in text — set it manually above.');
    }
  };

  const handleSave = async (reparse: boolean) => {
    setSaving(true);
    try {
      const parsedSystems = reparse && rawText.trim() ? parseLabText(rawText, refSex) : undefined;
      if (reparse && (!parsedSystems || parsedSystems.length === 0)) {
        setReparseNote('No recognizable biomarkers found in the text.');
        setSaving(false);
        return;
      }
      await onSaveUpdate({
        label: label.trim() || report.label,
        date: date || report.date,
        rawText: rawText.trim() ? rawText.slice(0, 50000) : report.rawText,
        ...(parsedSystems ? { systems: parsedSystems } : {}),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Report Source and Edit">
      <div className="modal-card">
        <div className="modal-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <FileText size={16} color="var(--accent-primary)" />
            Source PDF &amp; Report Details
          </h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        {pdfUrl ? (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: '8px',
              background: 'var(--accent-soft)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              fontSize: '12px',
            }}
          >
            <span>Original PDF saved on this device: <strong>{pdfName || 'report.pdf'}</strong></span>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
              style={{ height: 28, fontSize: 11.5, textDecoration: 'none' }}
            >
              <ExternalLink size={12} /> Open PDF
            </a>
          </div>
        ) : (
          <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {pdfName
              ? `Source file: ${pdfName} (original binary PDF is stored locally on the device where it was uploaded; extracted text is backed up below).`
              : 'No original PDF binary stored for this report. You can still edit the date, label, or paste/re-parse the report text below.'}
          </p>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <label htmlFor="edit-report-label" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Report Label
            </label>
            <input
              id="edit-report-label"
              className="coach-textarea"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="edit-report-date" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Report Date
            </label>
            <input
              id="edit-report-date"
              type="date"
              className="coach-textarea"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <label htmlFor="edit-raw-text" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Extracted Lab Text (for safety &amp; re-parsing)
            </label>
            {rawText.trim() && (
              <button
                type="button"
                className="btn"
                style={{ height: 26, fontSize: 11 }}
                onClick={handleDetectDate}
              >
                Detect Date from Text
              </button>
            )}
          </div>
          <textarea
            id="edit-raw-text"
            className="coach-textarea"
            rows={7}
            placeholder="Paste or inspect extracted lab text here to re-parse biomarkers..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />
          {reparseNote && (
            <p style={{ fontSize: '11.5px', color: 'var(--accent-primary)', marginTop: 4 }}>{reparseNote}</p>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn"
            disabled={saving}
            onClick={() => handleSave(false)}
          >
            Save Date &amp; Label
          </button>
          {rawText.trim() && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving}
              onClick={() => handleSave(true)}
            >
              <RefreshCw size={13} /> Re-parse &amp; Save
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
