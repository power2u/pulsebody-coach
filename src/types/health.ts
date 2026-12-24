export type SystemId =
  | 'thyroid'
  | 'cholesterol'
  | 'blood'
  | 'inflammation'
  | 'liver'
  | 'pancreas'
  | 'kidneys'
  | 'salts'
  | 'vitamins';

export interface Biomarker {
  name: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  labMin?: number;
  labMax?: number;
  prev?: number;
  inputDisplay?: string;
  guideline?: string;
}

export interface BodySystem {
  id: SystemId;
  name: string;
  shortDesc: string;
  learnMore: string;
  cameraTarget: [number, number, number];
  cameraPos: [number, number, number];
  anchor3D: [number, number, number];
  talkingPoint: string;
  habits: string[];
  markers: Biomarker[];
}

export interface LabReport {
  id: string;
  label: string;
  date: string;
  systems: BodySystem[];
  rawText?: string;
  sourceFileName?: string;
}

export type RefSex = 'female' | 'male' | '';

export interface ClientProfile {
  id: string;
  name: string;
  displayName: string;
  subtitle: string;
  refSex?: RefSex;
  diet?: string;
  medications: string[];
  allergies: string[];
  reports: LabReport[];
}

export function isMarkerOutOfRange(marker: Biomarker): boolean {
  return marker.value < marker.min || marker.value > marker.max;
}

export function getSystemFlagCount(sys: BodySystem): number {
  return sys.markers.filter(isMarkerOutOfRange).length;
}
