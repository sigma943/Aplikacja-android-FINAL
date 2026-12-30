import {isMpkPassengerLine} from './mpk-passenger-lines';
export interface MpkCalendar {
  source?: string;
  updates?: Array<MpkCalendar & {validFrom:string;validUntil:string}>;
  calendar: Array<Record<string, string>>;
  exceptions: Array<{ service_id: string; date: string; exception_type: string }>;
}

export function mpkServicesOnDate(calendar: MpkCalendar, dateIso: string): string[] {
  const date = dateIso.replace(/-/g, '');
  const update = calendar.updates?.find(c => c.validFrom <= date && date <= c.validUntil);
  if (update) return mpkServicesOnDate(update, dateIso);
  const weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date(`${dateIso}T12:00:00Z`).getUTCDay()];
  const active = new Set(calendar.calendar.filter((row) => row.start_date <= date && row.end_date >= date && row[weekday] === '1').map((row) => row.service_id));
  for (const exception of calendar.exceptions) {
    if (exception.date !== date) continue;
    if (exception.exception_type === '1') active.add(exception.service_id);
    if (exception.exception_type === '2') active.delete(exception.service_id);
  }
  // The September edition overlaps a non-school Thursday with Christmas Eve.
  if (date === '20261224' && calendar.source?.endsWith('gtfs-01-10-2026-31-12-2026-25-09-2026-09-14-02.zip') && active.has('4')) active.delete('1');
  return [...active];
}

export function mpkBoardEntries(payload: unknown, observedAtMs = Date.now()) {
  if (!Array.isArray(payload)) throw new Error('Invalid MPK stop board response');
  return payload.filter((row) => row && !row.is_last_stop && isMpkPassengerLine(row.linia) && row.czas_odjazdu).map((row) => ({
    line: String(row.linia), trip_headsign: row.kierunek || row.przystanek_koncowy,
    departure_time: String(row.czas_odjazdu), real_departure_time: row.czas_odjazdu_real || undefined,
    trip_id: row.trip_id, vehicle: row.nb, realtime_source: row.czas_odjazdu_real ? 'stop-board' as const : undefined,
    board_is_past: row.is_past === true,
    board_at_stop: row.at_stop === true,
    board_observed_at_ms: observedAtMs,
    board_time_precision_ms: /^\d{1,2}:\d{2}$/.test(String(row.czas_odjazdu_real || row.czas_odjazdu)) ? 59_999 : 0,
  }));
}
