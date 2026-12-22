import type { DataType, Movement, MovementType, PartLocation, RelationType } from '../types';

export type LabelTone = 'blue' | 'green' | 'orange' | 'violet' | 'gray' | 'red';

export const RELATION_TYPES: Record<RelationType, { out: string; in: string; tone: LabelTone }> = {
  alternative: { out: 'Zamjenski dio', in: 'Zamjenski dio', tone: 'blue' },
  kit: { out: 'Sadrži (dio kompleta)', in: 'Dio je kompleta', tone: 'violet' },
  accessory: { out: 'Potreban / dodatni dio', in: 'Dodatni dio za', tone: 'green' },
  replaced_by: { out: 'Zamijenjen novim', in: 'Zamjenjuje stari', tone: 'orange' },
};

export const MOVEMENT_TYPES: Record<MovementType, { label: string; tone: LabelTone }> = {
  initial: { label: 'Početno stanje', tone: 'gray' },
  in: { label: 'Ulaz', tone: 'green' },
  out: { label: 'Izlaz', tone: 'orange' },
  adjust: { label: 'Korekcija', tone: 'violet' },
  count: { label: 'Inventura', tone: 'blue' },
  transfer: { label: 'Premještaj', tone: 'gray' },
};

export const locationLabel = (l: string | null | undefined) => l || 'Bez lokacije';

/** Lokacije dijela; dio bez zapisa ima jednu (praznu) */
export const partLocations = (p: { quantity: number; location: string | null; locations?: PartLocation[] }): PartLocation[] =>
  (p.locations?.length ? p.locations : [{ id: 0, location: p.location || '', quantity: p.quantity }]);

/** "A-01-03" ili "A-01-03 → Dvorište" (premještaj); prazno ako lokacija nije zabilježena */
export const movementLocation = (m: Pick<Movement, 'type' | 'location' | 'location_to'>) =>
  (m.type === 'transfer' ? `${locationLabel(m.location)} → ${locationLabel(m.location_to)}` : m.location || '');

export const DATA_TYPES: Record<DataType, string> = { text: 'Tekst', number: 'Broj', select: 'Izbor s popisa', bool: 'Da / Ne' };

export const FUELS = ['', 'Benzin', 'Dizel', 'Hibrid', 'Električni', 'LPG'];

export function vehicleLabel(t: { name: string; power_kw: number | null; year_from: number | null; year_to: number | null }): string {
  const years = t.year_from ? ` (${t.year_from}–${t.year_to || ''})` : '';
  const power = t.power_kw ? ` · ${t.power_kw} kW / ${Math.round(t.power_kw * 1.36)} KS` : '';
  return `${t.name}${power}${years}`;
}

export const yearsLabel = (from: number | null, to: number | null) => (from ? `${from}–${to || ''}` : '');

export function formatAttrValue(a: { value: string | null; data_type: DataType; unit: string | null }): string {
  if (a.value === null || a.value === undefined || a.value === '') return '—';
  if (a.data_type === 'bool') return a.value === '1' ? 'Da' : 'Ne';
  return `${a.value}${a.unit ? ' ' + a.unit : ''}`;
}

export const partTitle = (p: { manufacturer_name: string | null; article_no: string | null }) =>
  [p.manufacturer_name, p.article_no].filter(Boolean).join(' ');

/** Glavna kategorija za cijela vozila za dijelove – takvo vozilo je uvijek jedan komad (količina 1 ili 0) */
export const DONOR_CATEGORY = 'Vozila za dijelove';
