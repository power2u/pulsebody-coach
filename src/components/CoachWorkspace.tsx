import React, { useState } from 'react';
import { Sparkles, CheckSquare, Pill, TrendingUp, GitCompareArrows, HeartPulse, Utensils, Bot, KeyRound } from 'lucide-react';
import { getSystemFlagCount, isMarkerOutOfRange, type BodySystem, type ClientProfile, type SystemId } from '../types/health';
import { deduceMultiReportChanges } from '../utils/reportComparison';
import { analyzeClinicalProfile } from '../utils/clinicalAnalysis';
import { generateGeminiClinicalSummary, getSavedGeminiKey, saveGeminiKey } from '../utils/geminiClient';

interface CoachWorkspaceProps {
  client: ClientProfile;
  reportLabel: string;
  reportDate: string;
  systems: BodySystem[];
  activeSystemId: SystemId | null;
  selectedHabits: Set<string>;
  notesByKey: Record<string, string>;
  onToggleHabit: (habitKey: string) => void;
  onChangeNote: (noteKey: string, text: string) => void;
}

export const CoachWorkspace: React.FC<CoachWorkspaceProps> = ({
  client,
  reportLabel,
  reportDate,
  systems,
  activeSystemId,
  selectedHabits,
  notesByKey,
  onToggleHabit,
  onChangeNote
}) => {
  const [geminiKey, setGeminiKey] = useState(() => getSavedGeminiKey());
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [aiSummary, setAiSummary] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const focusSystem =
    systems.find((s) => s.id === activeSystemId) ||
    systems.find((s) => getSystemFlagCount(s) > 0) ||
    systems[0];

  if (!focusSystem) return null;

  const handleGenerateAi = async () => {
    if (!geminiKey.trim()) {
      setShowKeyInput(true);
      setAiError('Enter your free Google AI Studio Gemini API key to generate AI insights.');
      return;
    }
    setAiError('');
    setAiLoading(true);
    try {
      saveGeminiKey(geminiKey);
      const text = await generateGeminiClinicalSummary(
        geminiKey,
        client,
        systems,
        reportLabel,
        reportDate
      );
      setAiSummary(text);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate AI summary.');
    } finally {
      setAiLoading(false);
    }
  };

  const clinical = analyzeClinicalProfile(client, systems);

  // Cross-system metabolic / energy cluster detection
  const hasSugarFlag = systems.some((s) => s.id === 'pancreas' && s.markers.some(isMarkerOutOfRange));
  const hasLipidFlag = systems.some((s) => s.id === 'cholesterol' && s.markers.some(isMarkerOutOfRange));
  const hasBloodOrVitFlag = systems.some(
    (s) => (s.id === 'blood' || s.id === 'vitamins') && s.markers.some(isMarkerOutOfRange)
  );

  let clusterInsight: string | null = null;
  if (hasSugarFlag && hasLipidFlag) {
    clusterInsight =
      'Metabolic Cluster: Elevated glucose/HbA1c + lipid markers often move together. Post-meal walks and higher soluble fiber will improve both simultaneously.';
  } else if (hasBloodOrVitFlag) {
    clusterInsight =
      'Energy Cluster: Low haemoglobin/red-cell indices paired with low Vitamin D or B12 are top reversible drivers of daytime fatigue.';
  }

  // What Changed top deltas (step change vs previous report)
  const topChanges = systems
    .flatMap((s) =>
      s.markers
        .filter((m) => typeof m.prev === 'number' && m.value !== m.prev)
        .map((m) => ({
          name: m.name,
          delta: +(m.value - (m.prev as number)).toFixed(2),
          unit: m.unit
        }))
    )
    .slice(0, 4);

  // Multi-report longitudinal panel deductions (CBC, Lipids, LFT, KFT, etc.)
  const panelDeductions = deduceMultiReportChanges(client.reports);

  const clientSelectedCount = Array.from(selectedHabits).filter((k) =>
    k.startsWith(`${client.id}:`)
  ).length;

  const noteKey = `${client.id}:${focusSystem.id}`;

  return (
    <div className="panel-card">
      <div className="panel-header">
        <div>
          <h3 style={{ fontSize: '15px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckSquare size={15} color="var(--accent-primary)" />
            Clinical &amp; Coaching Plan — {focusSystem.name}
          </h3>
          <p className="panel-desc" style={{ fontSize: '12px' }}>
            Select habits to include in the client&apos;s Doctor &amp; Dietitian Pack
          </p>
        </div>
        <span className="tag-pill">{clientSelectedCount} selected</span>
      </div>

      {/* Gemini Free-Tier AI Intelligence */}
      <div
        style={{
          padding: '10px 12px',
          borderRadius: '10px',
          background: 'var(--bg-surface-subtle)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '12.5px', fontWeight: 700 }}>
            <Bot size={14} color="var(--accent-primary)" />
            AI Clinical Intelligence (Gemini Free Tier)
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn"
              style={{ height: 28, fontSize: 11.5, padding: '0 8px' }}
              onClick={() => setShowKeyInput((v) => !v)}
              title="Set Gemini API Key"
            >
              <KeyRound size={12} /> {geminiKey ? 'Key Set' : 'API Key'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ height: 28, fontSize: 11.5, padding: '0 10px' }}
              onClick={handleGenerateAi}
              disabled={aiLoading}
            >
              <Sparkles size={12} /> {aiLoading ? 'Analyzing…' : 'Analyze with AI'}
            </button>
          </div>
        </div>

        {showKeyInput && (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="password"
              className="coach-textarea"
              placeholder="Paste free Gemini API key (aistudio.google.com)…"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              style={{ flex: 1, minWidth: 180 }}
            />
            <button
              type="button"
              className="btn"
              style={{ height: 32, fontSize: 11.5 }}
              onClick={() => {
                saveGeminiKey(geminiKey);
                setShowKeyInput(false);
                setAiError('');
              }}
            >
              Save Key
            </button>
          </div>
        )}

        {aiError && <div style={{ color: '#b85627', fontSize: '11.5px' }}>{aiError}</div>}

        {aiSummary && (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: '8px',
              background: '#ffffff',
              border: '1px solid var(--border-subtle)',
              fontSize: '12px',
              lineHeight: 1.5,
              whiteSpace: 'pre-wrap',
              color: 'var(--text-primary)',
            }}
          >
            {aiSummary}
          </div>
        )}
      </div>

      {/* Medications, Diet & Allergies Strip */}
      <div
        style={{
          padding: '8px 10px',
          borderRadius: '10px',
          background: 'var(--bg-surface-subtle)',
          border: '1px solid var(--border-subtle)',
          fontSize: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 4
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Pill size={13} color="var(--accent-primary)" />
          <strong>Meds:</strong>{' '}
          <span>{client.medications.length ? client.medications.join(', ') : 'None'}</span>
          <span style={{ color: 'var(--border-strong)' }}>|</span>
          <strong>Allergies:</strong>{' '}
          <span>{client.allergies.length ? client.allergies.join(', ') : 'None known'}</span>
          {client.diet && (
            <>
              <span style={{ color: 'var(--border-strong)' }}>|</span>
              <strong>Diet:</strong> <span>{client.diet}</span>
            </>
          )}
        </div>
        {clinical.medTimings.map((mt) => (
          <div key={mt} style={{ color: 'var(--accent-primary)', fontSize: '11.5px' }}>
            {mt}
          </div>
        ))}
      </div>

      {/* Metabolic & Clinical Ratios */}
      {clinical.ratios.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
            <HeartPulse size={13} color="var(--accent-primary)" /> Metabolic &amp; Clinical Ratios
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 6 }}>
            {clinical.ratios.map((r) => {
              const badgeColor =
                r.status === 'optimal'
                  ? 'var(--status-success)'
                  : r.status === 'borderline'
                  ? '#b45309'
                  : '#b85627';
              return (
                <div
                  key={r.id}
                  style={{
                    padding: '7px 9px',
                    borderRadius: '8px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '11.5px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{r.label}</span>
                    <span className="font-mono-num" style={{ fontWeight: 700, color: badgeColor }}>
                      {r.value}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: 2 }}>
                    {r.interpretation}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* What Changed Strip */}
      {topChanges.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: '11.5px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: 'var(--text-secondary)' }}>
            <TrendingUp size={13} /> What changed:
          </span>
          {topChanges.map((c) => (
            <span key={c.name} className="tag-pill font-mono-num">
              {c.name} {c.delta > 0 ? `↑ +${c.delta}` : `↓ ${c.delta}`}
            </span>
          ))}
        </div>
      )}

      {/* Multi-Report Panel Deductions */}
      {panelDeductions.length > 0 && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '10px',
            background: 'var(--bg-surface-subtle)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '12.5px', fontWeight: 700 }}>
              <GitCompareArrows size={14} color="var(--accent-primary)" />
              Multi-Report Panel Deductions ({client.reports.length} reports)
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 190, overflowY: 'auto' }}>
            {panelDeductions.map((panel) => (
              <div
                key={panel.systemId}
                style={{
                  padding: '6px 8px',
                  borderRadius: '8px',
                  background: '#fff',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '11.5px'
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 2, color: 'var(--text-primary)' }}>
                  {panel.panelTitle} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>({panel.reportCount} reports)</span>
                </div>
                <div style={{ color: 'var(--text-secondary)', lineHeight: 1.4 }}>{panel.deduction}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dietitian Nutrition Protocol */}
      {clinical.dietActions.length > 0 && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '10px',
            background: 'var(--accent-soft)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            fontSize: '12px'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--accent-primary)' }}>
            <Utensils size={13} /> Clinical Dietitian Protocol{client.diet ? ` (${client.diet})` : ''}
          </span>
          {clinical.dietActions.map((da) => (
            <div key={da.category} style={{ fontSize: '11.5px', lineHeight: 1.45, color: 'var(--text-primary)' }}>
              <strong>{da.category}:</strong> {da.guidance}
            </div>
          ))}
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', borderTop: '1px solid var(--border-subtle)', paddingTop: 4 }}>
            <strong>Suggested Re-test:</strong> {clinical.retestWindow}
          </div>
        </div>
      )}

      {clusterInsight && (
        <div className="cluster-alert">
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Sparkles size={13} /> Cross-System Pattern:
          </strong>{' '}
          {clusterInsight}
        </div>
      )}

      <div className="coach-insight">
        <strong>Coach insight ({focusSystem.name}):</strong> {focusSystem.talkingPoint}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {focusSystem.habits.map((habit) => {
          const habitKey = `${client.id}:${focusSystem.id}:${habit}`;
          const checked = selectedHabits.has(habitKey);
          return (
            <label key={habitKey} className="habit-item">
              <input type="checkbox" checked={checked} onChange={() => onToggleHabit(habitKey)} />
              <span>{habit}</span>
            </label>
          );
        })}
      </div>

      <div>
        <label
          htmlFor="coach-note-input"
          style={{ display: 'block', fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px' }}
        >
          Custom coach note for {focusSystem.name}
        </label>
        <textarea
          id="coach-note-input"
          className="coach-textarea"
          rows={2}
          placeholder="Add personalized context (e.g., pair iron-rich meals with lemon, re-test in 8 weeks)..."
          value={notesByKey[noteKey] || ''}
          onChange={(e) => onChangeNote(noteKey, e.target.value)}
        />
      </div>
    </div>
  );
};
