import React from 'react';
import { Sparkles, CheckSquare, Pill, TrendingUp, GitCompareArrows } from 'lucide-react';
import { getSystemFlagCount, isMarkerOutOfRange, type BodySystem, type ClientProfile, type SystemId } from '../types/health';
import { deduceMultiReportChanges } from '../utils/reportComparison';

interface CoachWorkspaceProps {
  client: ClientProfile;
  systems: BodySystem[];
  activeSystemId: SystemId | null;
  selectedHabits: Set<string>;
  notesByKey: Record<string, string>;
  onToggleHabit: (habitKey: string) => void;
  onChangeNote: (noteKey: string, text: string) => void;
}

export const CoachWorkspace: React.FC<CoachWorkspaceProps> = ({
  client,
  systems,
  activeSystemId,
  selectedHabits,
  notesByKey,
  onToggleHabit,
  onChangeNote
}) => {
  const focusSystem =
    systems.find((s) => s.id === activeSystemId) ||
    systems.find((s) => getSystemFlagCount(s) > 0) ||
    systems[0];

  if (!focusSystem) return null;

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

  // Drug-nutrient interaction hint
  const medsJoined = client.medications.join(' ').toLowerCase();
  let medHint: string | null = null;
  if (medsJoined.includes('metformin')) {
    medHint = 'Med Note: Long-term Metformin can lower Vitamin B12—keep an eye on B12 levels.';
  } else if (medsJoined.includes('statin') || medsJoined.includes('atorvastatin') || medsJoined.includes('rosuvastatin')) {
    medHint = 'Med Note: Statin therapy can occasionally cause muscle fatigue; monitor recovery & CoQ10-rich foods.';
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
            Coach Action Plan — {focusSystem.name}
          </h3>
          <p className="panel-desc" style={{ fontSize: '12px' }}>
            Select habits to include in the client&apos;s One-Tap Doctor &amp; Client Pack
          </p>
        </div>
        <span className="tag-pill">{clientSelectedCount} selected</span>
      </div>

      {/* Medications & Allergies Strip */}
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
        </div>
        {medHint && <div style={{ color: '#0369a1', fontSize: '11.5px' }}>{medHint}</div>}
      </div>

      {/* What Changed Strip */}
      {topChanges.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: '11.5px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: 'var(--text-secondary)' }}>
            <TrendingUp size={13} /> What changed:
          </span>
          {topChanges.map((c) => (
            <span key={c.name} className="tag-pill">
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
