import React, { useEffect, useMemo, useState } from 'react';
import { FileText, RefreshCw, X, ExternalLink, Upload, CheckCircle2 } from 'lucide-react';
import type { BodySystem, LabReport, RefSex } from '../types/health';
import { extractReportDateFromText, extractTextFromPdf, parseLabText } from '../utils/labParser';
import { getPdfFile, savePdfFile } from '../utils/pdfStorage';

interface ReportSourceModalProps {
  report: LabReport;
  refSex: RefSex;
  onClose: () => void;
  onSaveUpdate: (updated: {
    label: string;
    date: string;
    rawText?: string;
    sourceFileName?: string;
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
  const [pdfFileObj, setPdfFileObj] = useState<File | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(report.sourceFileName || null);
  const [saving, setSaving] = useState(false);
  const [crawling, setCrawling] = useState(false);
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
      setPdfFileObj(new File([stored.data], stored.name, { type: stored.type || 'application/pdf' }));
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [report.id]);

  const previewSystems = useMemo(
    () => (rawText.trim() ? parseLabText(rawText, refSex) : []),
    [rawText, refSex]
  );

  // Editable overrides for reconfirmed marker values: key = `${sysId}:${markerName}`
  const [overrides, setOverrides] = useState<Record<string, number>>({});

  const finalPreviewSystems = useMemo(() => {
    return previewSystems.map((sys) => ({
      ...sys,
      markers: sys.markers.map((m) => {
        const key = `${sys.id}:${m.name}`;
        return overrides[key] !== undefined ? { ...m, value: overrides[key] } : m;
      }),
    }));
  }, [previewSystems, overrides]);

  const previewMarkers = useMemo(
    () => finalPreviewSystems.flatMap((s) => s.markers.map((m) => ({ sysId: s.id, sysName: s.name, m }))),
    [finalPreviewSystems]
  );

  const handleRecrawlStoredPdf = async (fileToCrawl?: File) => {
    const targetFile = fileToCrawl || pdfFileObj;
    if (!targetFile) return;
    setCrawling(true);
    setReparseNote('');
    try {
      const extracted = await extractTextFromPdf(targetFile);
      if (!extracted.trim()) {
        setReparseNote('PDF appears to be a scanned image. Paste the lab text below to parse.');
        return;
      }
      setRawText(extracted);
      setOverrides({});
      const detected = extractReportDateFromText(extracted);
      if (detected) {
        setDate(detected);
        setReparseNote(`Re-crawled PDF & detected date: ${detected}. Review values below before saving.`);
      } else {
        setReparseNote('Re-crawled PDF text. Review detected values below before saving.');
      }
    } catch (err) {
      setReparseNote(err instanceof Error ? err.message : 'Could not re-crawl PDF.');
    } finally {
      setCrawling(false);
    }
  };

  const handleAttachPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await savePdfFile(report.id, file);
    setPdfFileObj(file);
    setPdfName(file.name);
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(URL.createObjectURL(file));
    await handleRecrawlStoredPdf(file);
  };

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
      if (reparse && rawText.trim() && finalPreviewSystems.length === 0) {
        setReparseNote('No recognizable biomarkers found in the text.');
        setSaving(false);
        return;
      }
      await onSaveUpdate({
        label: label.trim() || report.label,
        date: date || report.date,
        rawText: rawText.trim() ? rawText.slice(0, 50000) : report.rawText,
        ...(pdfName ? { sourceFileName: pdfName } : {}),
        ...(reparse && finalPreviewSystems.length > 0 ? { systems: finalPreviewSystems } : {}),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Re-crawl and Reconfirm Report">
      <div className="modal-card" style={{ maxWidth: 640 }}>
        <div className="modal-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <FileText size={16} color="var(--accent-primary)" />
            Re-crawl PDF &amp; Reconfirm Values
          </h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <div
          style={{
            padding: '8px 10px',
            borderRadius: '8px',
            background: 'var(--accent-soft)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            fontSize: '12px',
          }}
        >
          <span>
            {pdfUrl
              ? <>Stored PDF: <strong>{pdfName || 'report.pdf'}</strong></>
              : pdfName
              ? `Source: ${pdfName} (attach PDF below to re-crawl on this device)`
              : 'Attach the original PDF to store & re-crawl it anytime'}
          </span>
          <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            {pdfUrl && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                style={{ height: 28, fontSize: 11.5, textDecoration: 'none' }}
              >
                <ExternalLink size={12} /> Open PDF
              </a>
            )}
            {pdfFileObj && (
              <button
                type="button"
                className="btn btn-primary"
                style={{ height: 28, fontSize: 11.5 }}
                disabled={crawling}
                onClick={() => handleRecrawlStoredPdf()}
              >
                <RefreshCw size={12} /> {crawling ? 'Re-crawling…' : 'Re-crawl PDF'}
              </button>
            )}
            <label className="btn" style={{ height: 28, fontSize: 11.5, cursor: 'pointer' }}>
              <Upload size={12} /> {pdfFileObj ? 'Replace PDF' : 'Attach PDF'}
              <input type="file" accept=".pdf" onChange={handleAttachPdf} style={{ display: 'none' }} />
            </label>
          </div>
        </div>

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
              Extracted Lab Text
            </label>
            {rawText.trim() && (
              <button
                type="button"
                className="btn"
                style={{ height: 26, fontSize: 11 }}
                onClick={handleDetectDate}
              >
                Detect Date
              </button>
            )}
          </div>
          <textarea
            id="edit-raw-text"
            className="coach-textarea"
            rows={4}
            placeholder="Paste or re-crawl extracted lab text here..."
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setOverrides({});
            }}
          />
          {reparseNote && (
            <p style={{ fontSize: '11.5px', color: 'var(--accent-primary)', marginTop: 4 }}>{reparseNote}</p>
          )}
        </div>

        {/* Reconfirm Parsed Values Table */}
        {previewMarkers.length > 0 && (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: '8px',
              background: 'var(--bg-surface-subtle)',
              border: '1px solid var(--border-subtle)',
              fontSize: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <CheckCircle2 size={14} color="var(--status-success)" />
              <span>
                Reconfirm <strong>{previewMarkers.length}</strong> parsed biomarkers across{' '}
                <strong>{finalPreviewSystems.length}</strong> systems (edit any value if needed):
              </span>
            </div>
            <div style={{ maxHeight: 165, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '4px 6px 4px 0' }}>Test</th>
                    <th style={{ padding: '4px 6px' }}>Value</th>
                    <th style={{ padding: '4px 6px' }}>Lab Range</th>
                    <th style={{ padding: '4px 0 4px 6px' }}>Standard Range</th>
                  </tr>
                </thead>
                <tbody>
                  {previewMarkers.map(({ sysId, m }) => {
                    const key = `${sysId}:${m.name}`;
                    return (
                      <tr key={key} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '5px 6px 5px 0', fontWeight: 600 }}>{m.name}</td>
                        <td style={{ padding: '5px 6px' }}>
                          <input
                            type="number"
                            step="any"
                            value={m.value}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value);
                              if (!Number.isNaN(v)) {
                                setOverrides((prev) => ({ ...prev, [key]: v }));
                              }
                            }}
                            style={{
                              width: 72,
                              padding: '2px 6px',
                              borderRadius: 6,
                              border: '1px solid var(--border-strong)',
                              fontFamily: 'JetBrains Mono, monospace',
                              fontSize: '11.5px',
                            }}
                          />{' '}
                          <span style={{ color: 'var(--text-muted)' }}>{m.unit}</span>
                        </td>
                        <td style={{ padding: '5px 6px', color: 'var(--text-muted)' }}>
                          {typeof m.labMin === 'number' && typeof m.labMax === 'number'
                            ? `${m.labMin}–${m.labMax}`
                            : '—'}
                        </td>
                        <td style={{ padding: '5px 0 5px 6px', color: 'var(--text-muted)' }}>
                          {m.min}–{m.max}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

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
              <RefreshCw size={13} /> Confirm &amp; Save Values
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
