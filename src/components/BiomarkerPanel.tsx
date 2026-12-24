import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, BookOpen, Activity, Volume2, VolumeX } from 'lucide-react';
import { getSystemFlagCount, isMarkerOutOfRange, type BodySystem, type SystemId } from '../types/health';

interface BiomarkerPanelProps {
  systems: BodySystem[];
  activeSystemId: SystemId | null;
  reportTab: 'report' | 'learn';
  isAutoPlaying?: boolean;
  onChangeTab: (tab: 'report' | 'learn') => void;
  onSelectSystem: (id: SystemId | null) => void;
  onToggleAutoPlay?: () => void;
}

const HINDI_SYSTEM_NAMES: Record<SystemId, string> = {
  thyroid: 'थायरॉइड (Thyroid)',
  cholesterol: 'कोलेस्ट्रॉल और हृदय (Cholesterol)',
  blood: 'रक्त और हीमोग्लोबिन (Blood)',
  inflammation: 'सूजन के संकेत (Inflammation)',
  liver: 'लिवर (Liver)',
  pancreas: 'पैंक्रियास और शुगर (Blood Sugar)',
  kidneys: 'किडनी (Kidneys)',
  salts: 'शरीर के लवण (Electrolytes)',
  vitamins: 'विटामिन्स (Vitamins)'
};

export const BiomarkerPanel: React.FC<BiomarkerPanelProps> = ({
  systems,
  activeSystemId,
  reportTab,
  onChangeTab,
  onSelectSystem
}) => {
  const [speechLang, setSpeechLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [isSpeaking, setIsSpeaking] = useState(false);

  const activeIdx = activeSystemId ? systems.findIndex((s) => s.id === activeSystemId) : -1;
  const activeSystem = activeIdx >= 0 ? systems[activeIdx] : null;

  const totalTests = systems.reduce((sum, s) => sum + s.markers.length, 0);
  const totalFlagged = systems.reduce((sum, s) => sum + getSystemFlagCount(s), 0);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [activeSystemId]);

  const handleReadAloud = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;

    if (isSpeaking) {
      synth.cancel();
      setIsSpeaking(false);
      return;
    }

    let text = '';
    if (!activeSystem) {
      text =
        speechLang === 'hi-IN'
          ? `इस रिपोर्ट में ${systems.length} अंगों के ${totalTests} टेस्ट हैं। इनमें से ${totalFlagged} टेस्ट सामान्य सीमा से बाहर हैं।`
          : `Report overview: ${totalTests} tests across ${systems.length} body parts. ${totalFlagged} markers are outside the lab's range.`;
    } else {
      const flagged = activeSystem.markers.filter(isMarkerOutOfRange);
      if (speechLang === 'hi-IN') {
        const markerLines = activeSystem.markers
          .map((m) => {
            const status = m.value < m.min ? 'कम है' : m.value > m.max ? 'ज्यादा है' : 'सामान्य है';
            return `${m.name} ${m.value} ${m.unit} है, जो ${status}।`;
          })
          .join(' ');
        text = `${HINDI_SYSTEM_NAMES[activeSystem.id]}। ${
          flagged.length > 0 ? `${flagged.length} टेस्ट सामान्य सीमा से बाहर हैं।` : 'सभी टेस्ट सामान्य सीमा में हैं।'
        } ${markerLines}`;
      } else {
        const markerLines = activeSystem.markers
          .map((m) => {
            const status = m.value < m.min ? 'below range' : m.value > m.max ? 'above range' : 'within range';
            return `${m.name} is ${m.value} ${m.unit}, ${status}.`;
          })
          .join(' ');
        text = `${activeSystem.name}. ${activeSystem.shortDesc} ${markerLines}`;
      }
    }

    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = speechLang;
    utter.rate = 0.95;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    synth.speak(utter);
  };

  return (
    <div className="panel-card">
      {/* System Quick-Select Chips */}
      <div className="system-chip-row" role="tablist" aria-label="Filter by body system">
        <button
          type="button"
          className={`system-chip ${!activeSystem ? 'active' : ''}`}
          onClick={() => onSelectSystem(null)}
        >
          All ({systems.length})
        </button>
        {systems.map((sys) => {
          const isActive = sys.id === activeSystemId;
          const flags = getSystemFlagCount(sys);
          return (
            <button
              key={sys.id}
              type="button"
              className={`system-chip ${isActive ? 'active' : ''} ${flags > 0 ? 'flagged' : ''}`}
              onClick={() => onSelectSystem(sys.id)}
            >
              {sys.name}
              {flags > 0 ? ` (${flags})` : ''}
            </button>
          );
        })}
      </div>

      {/* Header & Results / Context toggle */}
      <div className="panel-header">
        <div>
          <div className="panel-title-row">
            <h2>{activeSystem ? activeSystem.name : 'Biomarker Overview'}</h2>
            <span className="step-counter">
              {activeSystem
                ? `${activeSystem.markers.length} ${activeSystem.markers.length === 1 ? 'test' : 'tests'}`
                : `${systems.length} systems`}
            </span>
          </div>
          <p className="panel-desc">
            {activeSystem
              ? reportTab === 'learn'
                ? activeSystem.learnMore
                : activeSystem.shortDesc
              : `${totalTests} ${totalTests === 1 ? 'test' : 'tests'} across ${systems.length} systems · ${totalFlagged} outside reference range.`}
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Results or Clinical Context">
          <button
            id="tab-my-report"
            type="button"
            className={reportTab === 'report' ? 'active' : ''}
            onClick={() => onChangeTab('report')}
          >
            <Activity size={12} style={{ display: 'inline', marginRight: 4 }} />
            Results
          </button>
          <button
            id="tab-learn"
            type="button"
            className={reportTab === 'learn' ? 'active' : ''}
            onClick={() => onChangeTab('learn')}
          >
            <BookOpen size={12} style={{ display: 'inline', marginRight: 4 }} />
            Context
          </button>
        </div>
      </div>

      {/* Status Badge + Read Aloud EN / HI */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        {activeSystem ? (
          <span className={`status-badge ${getSystemFlagCount(activeSystem) > 0 ? 'warning' : 'success'}`}>
            {getSystemFlagCount(activeSystem) > 0
              ? `${activeSystem.markers.length} ${activeSystem.markers.length === 1 ? 'test' : 'tests'}, ${getSystemFlagCount(activeSystem)} outside range`
              : `${activeSystem.markers.length} ${activeSystem.markers.length === 1 ? 'test' : 'tests'}, all in range`}
          </span>
        ) : (
          <span className={`status-badge ${totalFlagged > 0 ? 'warning' : 'success'}`}>
            {totalFlagged > 0 ? `${totalFlagged} ${totalFlagged === 1 ? 'marker needs' : 'markers need'} attention` : 'All markers within lab range'}
          </span>
        )}

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <div className="segmented" aria-label="Voice language">
            <button
              type="button"
              className={speechLang === 'en-IN' ? 'active' : ''}
              onClick={() => setSpeechLang('en-IN')}
              style={{ padding: '3px 7px', fontSize: 11 }}
            >
              EN
            </button>
            <button
              type="button"
              className={speechLang === 'hi-IN' ? 'active' : ''}
              onClick={() => setSpeechLang('hi-IN')}
              style={{ padding: '3px 7px', fontSize: 11 }}
            >
              हिन्दी
            </button>
          </div>
          <button
            id="btn-read-aloud"
            type="button"
            className="btn"
            style={{ height: 28, padding: '0 9px', fontSize: 11.5 }}
            onClick={handleReadAloud}
            title="Read values aloud"
          >
            {isSpeaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
            {isSpeaking ? 'Stop' : 'Listen'}
          </button>
        </div>
      </div>

      {/* Biomarker Range Sliders OR Flagged Overview */}
      {!activeSystem ? (
        <div className="markers-list">
          {systems.filter((s) => getSystemFlagCount(s) > 0).length === 0 ? (
            <div className="status-badge success" style={{ padding: '12px', borderRadius: '10px' }}>
              Every marker in this report is within the lab&apos;s reference range.
            </div>
          ) : (
            systems
              .filter((s) => getSystemFlagCount(s) > 0)
              .map((sys) => {
                const flaggedMarkers = sys.markers.filter(isMarkerOutOfRange);
                return (
                  <button
                    key={sys.id}
                    type="button"
                    className="overview-row"
                    onClick={() => onSelectSystem(sys.id)}
                  >
                    <div>
                      <div className="marker-name">{sys.name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {flaggedMarkers.map((m) => `${m.name}: ${m.value} ${m.unit}`).join(' · ')}
                      </div>
                    </div>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#d97706', whiteSpace: 'nowrap' }}>
                      Inspect →
                    </span>
                  </button>
                );
              })
          )}
        </div>
      ) : (
        <div className="markers-list">
          {activeSystem.markers.map((m) => {
            const out = isMarkerOutOfRange(m);
            const span = m.max - m.min || 1;
            const visualMin = m.min - span * 0.25;
            const visualMax = m.max + span * 0.25;
            const pct = Math.max(4, Math.min(96, ((m.value - visualMin) / (visualMax - visualMin)) * 100));
            const rangeLeft = ((m.min - visualMin) / (visualMax - visualMin)) * 100;
            const rangeWidth = ((m.max - m.min) / (visualMax - visualMin)) * 100;

            let rangeLabel = 'Within standard range';
            if (m.value < m.min) rangeLabel = 'Below standard range';
            if (m.value > m.max) rangeLabel = 'Above standard range';

            const delta = typeof m.prev === 'number' ? +(m.value - m.prev).toFixed(2) : null;
            const labValueText = m.inputDisplay || `${m.value} ${m.unit}`;

            return (
              <div key={m.name} className="marker-item">
                <div className="marker-top" style={{ alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <span className="marker-name">{m.name}</span>
                    {delta !== null && delta !== 0 && (
                      <span className="marker-delta">
                        ({delta > 0 ? `↑ +${delta}` : `↓ ${delta}`} vs prev)
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginLeft: 'auto' }}>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                        Lab Value
                      </div>
                      <span className="font-mono-num" style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {labValueText}
                      </span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                        Standard Value
                      </div>
                      <span className={`marker-value font-mono-num ${out ? 'flagged' : ''}`}>
                        {m.value} {m.unit}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="range-track">
                  <div className="range-safe" style={{ left: `${rangeLeft}%`, width: `${rangeWidth}%` }} />
                  {typeof m.labMin === 'number' && typeof m.labMax === 'number' && (
                    <div
                      title={`Lab range: ${m.labMin}–${m.labMax} ${m.unit}`}
                      style={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: `${Math.max(0, Math.min(100, ((m.labMin - visualMin) / (visualMax - visualMin)) * 100))}%`,
                        width: `${Math.max(2, Math.min(100, ((m.labMax - m.labMin) / (visualMax - visualMin)) * 100))}%`,
                        borderLeft: '2px dashed #14453d',
                        borderRight: '2px dashed #14453d',
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                  <div className={`range-dot ${out ? 'flagged' : ''}`} style={{ left: `${pct}%` }} />
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                    marginTop: 6,
                    fontSize: '11.5px',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span>
                      <strong>Standard Range:</strong>{' '}
                      <span className="font-mono-num">{m.min} – {m.max} {m.unit}</span>
                      {m.guideline ? ` (${m.guideline})` : ''}
                    </span>
                    <span className={out ? 'flagged-text' : ''} style={{ fontWeight: 600 }}>{rangeLabel}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span>
                      <strong>Lab Range:</strong>{' '}
                      {typeof m.labMin === 'number' && typeof m.labMax === 'number' ? (
                        <span className="font-mono-num">{m.labMin} – {m.labMax} {m.unit}</span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>Not specified in report</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* System Navigation */}
      <div className="tour-nav">
        <button
          id="btn-tour-back"
          type="button"
          className="btn"
          disabled={activeIdx === -1}
          onClick={() => {
            if (activeIdx <= 0) onSelectSystem(null);
            else onSelectSystem(systems[activeIdx - 1].id);
          }}
        >
          <ChevronLeft size={14} /> Previous
        </button>

        {activeIdx !== -1 && (
          <button type="button" className="btn" onClick={() => onSelectSystem(null)}>
            Overview
          </button>
        )}

        <button
          id="btn-tour-next"
          type="button"
          className="btn btn-primary"
          onClick={() => {
            if (activeIdx === -1) onSelectSystem(systems[0].id);
            else if (activeIdx < systems.length - 1) onSelectSystem(systems[activeIdx + 1].id);
            else onSelectSystem(null);
          }}
        >
          {activeIdx === -1
            ? `Inspect ${systems[0]?.name}`
            : activeIdx < systems.length - 1
            ? `${systems[activeIdx + 1].name}`
            : 'All Systems'}
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
};
