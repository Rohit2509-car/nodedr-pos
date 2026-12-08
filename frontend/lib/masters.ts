export const UQC_UNITS = [
  { code: 'PCS', label: 'Pieces (PCS)' },
  { code: 'NOS', label: 'Numbers (NOS)' },
  { code: 'KGS', label: 'Kilograms (KGS)' },
  { code: 'GMS', label: 'Grams (GMS)' },
  { code: 'LTR', label: 'Litres (LTR)' },
  { code: 'MLT', label: 'Millilitres (MLT)' },
  { code: 'MTR', label: 'Metres (MTR)' },
  { code: 'BOX', label: 'Boxes (BOX)' },
  { code: 'PAC', label: 'Packs (PAC)' },
  { code: 'SET', label: 'Sets (SET)' },
  { code: 'DOZ', label: 'Dozens (DOZ)' },
];

export const WEIGHED_UNITS = new Set(['KGS', 'GMS', 'LTR', 'MLT', 'MTR']);

export function isWeighedUnit(unit?: string): boolean {
  return WEIGHED_UNITS.has((unit || '').toUpperCase());
}
