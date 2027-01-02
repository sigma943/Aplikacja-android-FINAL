import {transitTimestamp} from './bus-operating-state';
import {readBusCoordinates} from './bus-coordinates';
import {lineLabel} from './vehicle-visibility';

export function pksTechnical(v: any) {
  return /^(true|1|tak)$/i.test(String(v?.journey?.route?.is_technical ?? '').trim());
}

export function pksLineName(v: any): string {
  const j = v?.journey;
  for (const field of [j?.line?.line_name, j?.line?.name, j?.line_name, j?.line,
    j?.route?.line_name, v?.line_name, v?.line?.line_name, v?.line?.name, v?.line, v?.routeShortName]) {
    const label = lineLabel(field);
    if (label) return label;
  }
  return '';
}

export function pksPosition(v: any, now: number) {
  if (!v || typeof v !== 'object') return null;
  const p = v.position ?? v.location ?? v;
  const coords = readBusCoordinates(p.lat ?? p.latitude, p.long ?? p.lon ?? p.lng ?? p.longitude);
  if (!coords) return null;
  const raw = p.position_date ?? p.timestamp ?? v.lastUpdate ?? v.updatedAt;
  if (raw === 0 || raw === '0') return null;
  const signalMs = !raw ? now : /^\d{10}(?:\d{3})?$/.test(String(raw))
    ? Number(raw) * (String(raw).length === 10 ? 1000 : 1)
    : transitTimestamp(raw);
  if (!Number.isFinite(signalMs) || now - signalMs > 420_000 || signalMs > now + 120_000) return null;
  return {...coords, signalMs};
}

export function pksRows(feed: any, now: number) {
  const rows = Array.isArray(feed) ? feed : feed?.items ?? feed?.vehicles;
  return Array.isArray(rows) ? rows.filter(v => pksPosition(v, now)) : [];
}

// A fast stale response or a yard-only feed must not mask a slower working feed.
// Retain unassigned vehicles for callers that explicitly request them.
export async function firstPksFleet(requests: Promise<any[]>[], signal?: AbortSignal) {
  let unassigned: any[] = [];
  try {
    return await Promise.any(requests.map(async request => {
      const rows = await request;
      signal?.throwIfAborted();
      if (rows.some(v => pksLineName(v) && !pksTechnical(v))) return rows;
      if (rows.length > unassigned.length) unassigned = rows;
      throw new Error('PKS: brak pozycji z przypisaną linią');
    }));
  } catch {
    signal?.throwIfAborted();
    return unassigned;
  }
}
