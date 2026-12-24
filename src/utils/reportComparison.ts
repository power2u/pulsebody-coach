import { isMarkerOutOfRange, type BodySystem, type LabReport, type SystemId } from '../types/health';

export type MarkerDirection = 'improved' | 'worsened' | 'stable';

export interface MarkerPoint {
  reportId: string;
  label: string;
  date: string;
  value: number;
  unit: string;
  outOfRange: boolean;
}

export interface MarkerTrend {
  name: string;
  unit: string;
  min: number;
  max: number;
  points: MarkerPoint[];
  firstValue: number;
  latestValue: number;
  prevValue?: number;
  netDelta: number;
  stepDelta?: number;
  direction: MarkerDirection;
  summaryText: string;
}

export interface PanelDeduction {
  systemId: SystemId;
  panelTitle: string;
  reportCount: number;
  trends: MarkerTrend[];
  deduction: string;
}

const PANEL_LABELS: Record<SystemId, string> = {
  blood: 'CBC & Iron (Blood)',
  cholesterol: 'Lipid Profile (Cholesterol)',
  liver: 'LFT (Liver)',
  kidneys: 'KFT (Kidneys)',
  thyroid: 'Thyroid Panel',
  pancreas: 'Blood Sugar & Pancreas',
  inflammation: 'Inflammation Markers',
  salts: 'Electrolytes',
  vitamins: 'Vitamins',
};

function distanceFromRange(val: number, min: number, max: number): number {
  if (val < min) return min - val;
  if (val > max) return val - max;
  return 0;
}

function classifyDirection(
  prevVal: number,
  currVal: number,
  min: number,
  max: number
): MarkerDirection {
  if (prevVal === currVal) return 'stable';
  const prevDist = distanceFromRange(prevVal, min, max);
  const currDist = distanceFromRange(currVal, min, max);

  if (prevDist === 0 && currDist === 0) return 'stable';
  if (currDist < prevDist) return 'improved';
  if (currDist > prevDist) return 'worsened';
  return 'stable';
}

/**
 * Populates each marker's `prev` field on the selected report using the most
 * recent earlier report for the same person that contains that marker.
 */
export function attachPreviousValues(
  reports: LabReport[],
  activeReportIdx: number
): BodySystem[] {
  const current = reports[activeReportIdx];
  if (!current) return [];

  return current.systems.map((sys) => ({
    ...sys,
    markers: sys.markers.map((marker) => {
      let prevVal: number | undefined = marker.prev;
      for (let i = activeReportIdx - 1; i >= 0; i--) {
        const prevSys = reports[i].systems.find((s) => s.id === sys.id);
        const prevMarker = prevSys?.markers.find((m) => m.name === marker.name);
        if (prevMarker) {
          prevVal = prevMarker.value;
          break;
        }
      }
      return {
        ...marker,
        prev: prevVal,
      };
    }),
  }));
}

/**
 * Deduces longitudinal changes across all chronological reports of a person,
 * grouped by clinical panel (CBC, Lipids, LFT, KFT, Thyroid, Sugar, etc.).
 */
export function deduceMultiReportChanges(reports: LabReport[]): PanelDeduction[] {
  if (reports.length < 2) return [];

  const systemOrder: SystemId[] = [
    'blood',
    'cholesterol',
    'liver',
    'kidneys',
    'thyroid',
    'pancreas',
    'inflammation',
    'salts',
    'vitamins',
  ];

  const deductions: PanelDeduction[] = [];

  for (const sysId of systemOrder) {
    const markerMap = new Map<
      string,
      { unit: string; min: number; max: number; points: MarkerPoint[] }
    >();
    const reportIdsWithSystem = new Set<string>();

    for (const rep of reports) {
      const sys = rep.systems.find((s) => s.id === sysId);
      if (!sys) continue;
      reportIdsWithSystem.add(rep.id);
      for (const m of sys.markers) {
        const existing = markerMap.get(m.name) ?? {
          unit: m.unit,
          min: m.min,
          max: m.max,
          points: [],
        };
        existing.min = m.min;
        existing.max = m.max;
        existing.points.push({
          reportId: rep.id,
          label: rep.label,
          date: rep.date,
          value: m.value,
          unit: m.unit,
          outOfRange: isMarkerOutOfRange(m),
        });
        markerMap.set(m.name, existing);
      }
    }

    if (reportIdsWithSystem.size < 2) continue;

    const trends: MarkerTrend[] = [];
    for (const [name, info] of markerMap.entries()) {
      if (info.points.length < 2) continue;
      const first = info.points[0];
      const latest = info.points[info.points.length - 1];
      const prev = info.points[info.points.length - 2];
      const netDelta = +(latest.value - first.value).toFixed(2);
      const stepDelta = +(latest.value - prev.value).toFixed(2);
      const direction = classifyDirection(first.value, latest.value, info.min, info.max);

      const trail = info.points.map((p) => p.value).join(' → ');
      let statusNote = 'within range';
      if (latest.outOfRange && !first.outOfRange) {
        statusNote = 'moved outside range';
      } else if (!latest.outOfRange && first.outOfRange) {
        statusNote = 'normalized into range';
      } else if (latest.outOfRange) {
        statusNote = latest.value > info.max ? 'remains high' : 'remains low';
      }

      trends.push({
        name,
        unit: info.unit,
        min: info.min,
        max: info.max,
        points: info.points,
        firstValue: first.value,
        latestValue: latest.value,
        prevValue: prev.value,
        netDelta,
        stepDelta,
        direction,
        summaryText: `${name}: ${trail} ${info.unit} (${statusNote})`,
      });
    }

    if (trends.length === 0) continue;

    const improved = trends.filter((t) => t.direction === 'improved');
    const worsened = trends.filter((t) => t.direction === 'worsened');
    const parts: string[] = [];
    if (improved.length > 0) {
      parts.push(`Improved: ${improved.map((t) => t.summaryText).join('; ')}`);
    }
    if (worsened.length > 0) {
      parts.push(`Needs attention: ${worsened.map((t) => t.summaryText).join('; ')}`);
    }
    if (parts.length === 0) {
      parts.push(`Stable across ${reportIdsWithSystem.size} reports (${trends.slice(0, 2).map((t) => t.summaryText).join('; ')})`);
    }

    deductions.push({
      systemId: sysId,
      panelTitle: PANEL_LABELS[sysId],
      reportCount: reportIdsWithSystem.size,
      trends,
      deduction: parts.join('. '),
    });
  }

  return deductions;
}
