import type {Vehicle} from './transport/vehicle';

export function lineLabel(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const label = String(value).trim();
  return /^(?:[-–—?.]+|brak(?: linii| kursu)?|bez linii|nieznana|null|undefined|n\/a|\[object Object\])$/i.test(label) ? '' : label;
}

// Apply the preference even to cached or partial results and custom APIs.
// A break with a known line still belongs to the passenger service.
export function visibleFleet(rows: Vehicle[], includeInactive: boolean) {
  if (includeInactive) return rows;
  return rows.filter(v => {
    if (v.type === 'train' || v.provider === 'pkp_intercity') return true;
    if (v.isHistorical || v.status === 'inactive' || v.status === 'technical' || v.status === 'cached') return false;
    return Boolean(lineLabel(v.routeShortName ?? v.routeId));
  });
}
