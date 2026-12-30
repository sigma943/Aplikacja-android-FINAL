import {warsawDateIso, warsawTimeMs} from '../transit-time';
import {requestEinfoJson} from '../transport/http';
import {lineSuspended} from '../service-day';
import {isJourneyRunning} from './pks-service';

function processTimetable(ttData: any, dayIso: string, codeToCompare: string) {
  if (!ttData?.items) return [];
  const mapped: any[] = [];
  const normalizedCode = String(codeToCompare || '').trim();
  const normalizedCodeNumber = parseInt(normalizedCode, 10);
  ttData.items.forEach((item: any) => {
    if (lineSuspended('pks', String(item.line_name), dayIso)) return;
    item.journeys?.forEach((journey: any) => {
      const journeyCode = String(journey.stop_point_code || '').trim();
      const journeyCodeNumber = parseInt(journeyCode, 10);
      const isMatch =
        journeyCode === normalizedCode ||
        (!Number.isNaN(journeyCodeNumber) &&
          !Number.isNaN(normalizedCodeNumber) &&
          journeyCodeNumber === normalizedCodeNumber);

      if (isMatch && isJourneyRunning(journey.legends || [], dayIso)) {
        if (!Number.isFinite(warsawTimeMs(dayIso, journey.time))) return;
        mapped.push({
          journey_id: journey.journey_id,
          timetable_time: new Date(warsawTimeMs(dayIso, journey.time)).toISOString(),
          past: false,
          deviation: null,
          legends: journey.legends,
          route_description: item.description,
          line_name: item.line_name,
          vias: item.vias,
          operator_short_name: journey.operator,
        });
      }
    });
  });
  return mapped;
}

const pksTimetables = new Map<string, { expires: number; promise: Promise<any> }>();

export function fetchPksTimetableClient(areaId: string, day: string) {
  const key = areaId + ':' + day;
  const cached = pksTimetables.get(key);
  if (cached && cached.expires > Date.now()) return cached.promise;
  const promise = requestEinfoJson<any>('stop-point-timetable/' + encodeURIComponent(areaId) + '?day=' + day, {headers:{Accept:'application/json'}})
    .then(data => { if (data.success === false || !Array.isArray(data.items)) throw new Error('Nieprawidłowy rozkład PKS'); return data; })
    .catch(error => { pksTimetables.delete(key); throw error; });
  if (pksTimetables.size > 200) pksTimetables.delete(pksTimetables.keys().next().value!);
  pksTimetables.set(key, {expires:Date.now()+300_000,promise});
  return promise;
}

export async function fetchDeparturesClient(stopId: string, areaId?: string, code?: string, dateIso?: string) {
  const today = warsawDateIso();
  const days = dateIso ? [dateIso] : [today, warsawDateIso(1)];
  const wantsBoard = days.includes(today);
  const hasTimetable = Boolean(areaId && code);
  const [board, ...tables] = await Promise.allSettled([
    wantsBoard ? requestEinfoJson<any>('its/infoboard/nearest-departures/' + encodeURIComponent(stopId), {headers:{Accept:'application/json'}})
      .then(data => { if (!Array.isArray(data.journeys)) throw new Error('Nieprawidłowa tablica PKS'); return data; }) : Promise.resolve({journeys:[]}),
    ...(hasTimetable ? days.map(day => fetchPksTimetableClient(areaId!, day)) : []),
  ]);
  if (!hasTimetable && !wantsBoard) throw new Error('Brak identyfikatora rozkładu PKS dla tego dnia');
  const failedTables = tables.some(result => result.status === 'rejected');
  if ((board.status === 'rejected' || !wantsBoard) && (!hasTimetable || failedTables)) throw new Error('Nie udało się pobrać rozkładu PKS');
  const live = board.status === 'fulfilled' ? board.value.journeys.map((journey: any) => {
    const raw = String(journey.timetable_time || '');
    const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(raw);
    const ms = match ? warsawTimeMs(match[1], match[2]) : Date.parse(raw);
    return {...journey, provider_id:'pks', timetable_time: Number.isFinite(ms) ? new Date(ms).toISOString() : ''};
  }) : [];
  const scheduled = tables.flatMap((result,index) => result.status === 'fulfilled' ? processTimetable(result.value, days[index], code!) : []);
  const journeys = [...live];
  for (const journey of scheduled) {
    const duplicate = live.some((row: any) => row.line_name === journey.line_name && row.route_description === journey.route_description && row.timetable_time === journey.timetable_time);
    if (!duplicate) journeys.push(journey);
  }
  return {journeys: journeys.filter((journey: any) => {
    const ms = Date.parse(journey.timetable_time);
    if (!Number.isFinite(ms)) return false;
    const day = warsawDateIso(0, new Date(ms));
    if (lineSuspended('pks', String(journey.line_name), day)) return false;
    if (journey.provider_id === 'pks' && Array.isArray(journey.legends) && !isJourneyRunning(journey.legends, day)) return false;
    return (dateIso ? day === dateIso : ms >= Date.now()-900_000 && ms <= Date.now()+86400_000);
  }).sort((a: any,b: any) => Date.parse(a.timetable_time)-Date.parse(b.timetable_time)),
  warning: failedTables || (hasTimetable && board.status === 'rejected') ? 'PKS: część danych niedostępna; pokazano dostępny rozkład.' : undefined};
}

export {isJourneyRunning};
export {processTimetable};
export {pksTimetables};
