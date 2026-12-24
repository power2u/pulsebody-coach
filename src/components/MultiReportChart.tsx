import React, { useMemo, useState } from 'react';
import { LineChart, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { ClientProfile, SystemId } from '../types/health';
import { deduceMultiReportChanges, type MarkerTrend } from '../utils/reportComparison';

interface MultiReportChartProps {
  client: ClientProfile;
  activeSystemId: SystemId | null;
}

export const MultiReportChart: React.FC<MultiReportChartProps> = ({
  client,
  activeSystemId,
}) => {
  const deductions = useMemo(
    () => deduceMultiReportChanges(client.reports),
    [client.reports]
  );

  const [selectedPanelId, setSelectedPanelId] = useState<SystemId | 'all'>('all');
  const [selectedMarkerName, setSelectedMarkerName] = useState<string>('');

  const effectivePanelId =
    selectedPanelId !== 'all'
      ? selectedPanelId
      : activeSystemId && deductions.some((d) => d.systemId === activeSystemId)
      ? activeSystemId
      : 'all';

  const visibleTrends: MarkerTrend[] = useMemo(() => {
    const panels =
      effectivePanelId === 'all'
        ? deductions
        : deductions.filter((d) => d.systemId === effectivePanelId);
    return panels.flatMap((p) => p.trends);
  }, [deductions, effectivePanelId]);

  const activeTrend: MarkerTrend | null = useMemo(() => {
    if (visibleTrends.length === 0) return null;
    const found = visibleTrends.find((t) => t.name === selectedMarkerName);
    if (found) return found;
    // Prefer a marker that changed or is outside range
    return (
      visibleTrends.find((t) => t.direction !== 'stable') || visibleTrends[0]
    );
  }, [visibleTrends, selectedMarkerName]);

  if (client.reports.length < 2) {
    return null;
  }

  if (deductions.length === 0) {
    return (
      <div className="panel-card">
        <div className="panel-header">
          <h3 style={{ fontSize: '15px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
            <LineChart size={15} color="var(--accent-primary)" />
            Multi-Report Trend Chart ({client.reports.length} reports)
          </h3>
        </div>
        <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
          No overlapping biomarkers found across these {client.reports.length} reports yet. Import reports containing matching tests (e.g. CBC, Lipids, KFT, LFT) to plot trends.
        </p>
      </div>
    );
  }

  const allTrends = deductions.flatMap((d) => d.trends);
  const improvedCount = allTrends.filter((t) => t.direction === 'improved').length;
  const worsenedCount = allTrends.filter((t) => t.direction === 'worsened').length;
  const stableCount = allTrends.filter((t) => t.direction === 'stable').length;

  // Compute SVG chart geometry for activeTrend
  const svgW = 540;
  const svgH = 210;
  const padL = 46;
  const padR = 24;
  const padT = 26;
  const padB = 42;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const renderChart = (trend: MarkerTrend) => {
    const vals = trend.points.map((p) => p.value);
    const minVal = Math.min(...vals, trend.min);
    const maxVal = Math.max(...vals, trend.max);
    const span = maxVal - minVal || 1;
    const yMin = minVal - span * 0.18;
    const yMax = maxVal + span * 0.18;
    const ySpan = yMax - yMin || 1;

    const toX = (i: number) =>
      trend.points.length === 1
        ? padL + plotW / 2
        : padL + (i / (trend.points.length - 1)) * plotW;
    const toY = (v: number) => padT + plotH - ((v - yMin) / ySpan) * plotH;

    const safeTop = Math.max(padT, Math.min(padT + plotH, toY(trend.max)));
    const safeBot = Math.max(padT, Math.min(padT + plotH, toY(trend.min)));
    const safeH = Math.max(2, safeBot - safeTop);

    const polylinePoints = trend.points
      .map((p, idx) => `${toX(idx)},${toY(p.value)}`)
      .join(' ');

    return (
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label={`Trend chart for ${trend.name}`}
      >
        {/* Standard Reference Range Band */}
        <rect
          x={padL}
          y={safeTop}
          width={plotW}
          height={safeH}
          fill="rgba(30, 107, 75, 0.12)"
          rx={4}
        />
        <line
          x1={padL}
          y1={safeTop}
          x2={padL + plotW}
          y2={safeTop}
          stroke="rgba(30, 107, 75, 0.4)"
          strokeDasharray="4 4"
        />
        <line
          x1={padL}
          y1={safeBot}
          x2={padL + plotW}
          y2={safeBot}
          stroke="rgba(30, 107, 75, 0.4)"
          strokeDasharray="4 4"
        />

        {/* Y-axis min/max labels */}
        <text x={padL - 6} y={safeTop + 4} textAnchor="end" fontSize="10" fill="#1e6b4b" fontFamily="JetBrains Mono, monospace">
          {trend.max}
        </text>
        <text x={padL - 6} y={safeBot + 4} textAnchor="end" fontSize="10" fill="#1e6b4b" fontFamily="JetBrains Mono, monospace">
          {trend.min}
        </text>

        {/* Trend line */}
        <polyline
          fill="none"
          stroke="#14453d"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polylinePoints}
        />

        {/* Data points & X-axis dates */}
        {trend.points.map((pt, idx) => {
          const cx = toX(idx);
          const cy = toY(pt.value);
          const dotColor = pt.outOfRange ? '#b85627' : '#1e6b4b';
          return (
            <g key={`${pt.reportId}-${idx}`}>
              <circle
                cx={cx}
                cy={cy}
                r={5.5}
                fill={dotColor}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill={dotColor}
                fontFamily="JetBrains Mono, monospace"
              >
                {pt.value}
              </text>
              <text
                x={cx}
                y={svgH - 18}
                textAnchor="middle"
                fontSize="10"
                fill="#4a5852"
                fontFamily="JetBrains Mono, monospace"
              >
                {pt.date}
              </text>
              <text
                x={cx}
                y={svgH - 6}
                textAnchor="middle"
                fontSize="9.5"
                fill="#737f79"
              >
                {pt.label.length > 14 ? `${pt.label.slice(0, 13)}…` : pt.label}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div className="panel-card">
      <div className="panel-header">
        <div>
          <h3 style={{ fontSize: '15px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
            <LineChart size={15} color="var(--accent-primary)" />
            Longitudinal Marker Trends ({client.reports.length} reports)
          </h3>
          <p className="panel-desc" style={{ fontSize: '12px' }}>
            Green band shows standard clinical range ({activeTrend ? `${activeTrend.min}–${activeTrend.max} ${activeTrend.unit}` : ''})
          </p>
        </div>

        <select
          aria-label="Filter trend chart by panel"
          className="select-input"
          value={selectedPanelId}
          onChange={(e) => {
            setSelectedPanelId(e.target.value as SystemId | 'all');
            setSelectedMarkerName('');
          }}
        >
          <option value="all">All Panels ({allTrends.length})</option>
          {deductions.map((d) => (
            <option key={d.systemId} value={d.systemId}>
              {d.panelTitle} ({d.trends.length})
            </option>
          ))}
        </select>
      </div>

      {/* Marker selector chips */}
      <div className="system-chip-row" role="tablist" aria-label="Select biomarker to plot">
        {visibleTrends.map((t) => {
          const isSelected = activeTrend?.name === t.name;
          return (
            <button
              key={t.name}
              type="button"
              className={`system-chip ${isSelected ? 'active' : ''} ${t.direction === 'worsened' ? 'flagged' : ''}`}
              onClick={() => setSelectedMarkerName(t.name)}
            >
              {t.name}
            </button>
          );
        })}
      </div>

      {/* Main SVG Trend Chart */}
      {activeTrend && (
        <div
          style={{
            padding: '10px 8px 6px',
            borderRadius: '10px',
            background: 'var(--bg-surface-subtle)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 8px 6px', flexWrap: 'wrap', gap: 6 }}>
            <strong style={{ fontSize: '13px' }}>
              {activeTrend.name} ({activeTrend.unit})
            </strong>
            <span
              className="tag-pill font-mono-num"
              style={{
                color:
                  activeTrend.direction === 'improved'
                    ? 'var(--status-success)'
                    : activeTrend.direction === 'worsened'
                    ? 'var(--status-warning)'
                    : 'var(--text-secondary)',
              }}
            >
              {activeTrend.direction === 'improved' && <TrendingUp size={12} style={{ display: 'inline', marginRight: 4 }} />}
              {activeTrend.direction === 'worsened' && <TrendingDown size={12} style={{ display: 'inline', marginRight: 4 }} />}
              {activeTrend.direction === 'stable' && <Minus size={12} style={{ display: 'inline', marginRight: 4 }} />}
              Net {activeTrend.netDelta > 0 ? `+${activeTrend.netDelta}` : activeTrend.netDelta} {activeTrend.unit}
            </span>
          </div>
          {renderChart(activeTrend)}
        </div>
      )}

      {/* Multi-Report Visual Summary */}
      <div
        style={{
          padding: '10px 12px',
          borderRadius: '10px',
          background: 'var(--accent-soft)',
          border: '1px solid var(--border-subtle)',
          fontSize: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <div style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
          Multi-Report Summary ({client.reports.length} reports)
        </div>
        <div style={{ color: 'var(--text-primary)', lineHeight: 1.45 }}>
          Across <strong>{allTrends.length}</strong> recurring markers:{' '}
          <strong style={{ color: 'var(--status-success)' }}>{improvedCount} improved</strong>,{' '}
          <strong style={{ color: 'var(--status-warning)' }}>{worsenedCount} need attention</strong>,{' '}
          and <strong>{stableCount} stable</strong>.
        </div>
        {deductions.slice(0, 3).map((d) => (
          <div key={d.systemId} style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
            <strong>{d.panelTitle}:</strong> {d.deduction}
          </div>
        ))}
      </div>
    </div>
  );
};
