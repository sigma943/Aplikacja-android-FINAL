import type {Journey,JourneyLeg} from '../journey-planner';
import {warsawDateIso} from '../transit-time';
import {serviceDay} from '../service-day';
import {withRequestDeadline} from '../request-deadline';
import {fetchPksTimetableClient,processTimetable} from './pks-departures';

// The three-group PKS GTFS does not contain individual exclusions (l, S, b...).
// Check only boarding platforms in proposed journeys. An unavailable or ambiguous
// platform is not evidence that a bus has been cancelled.
export async function checkSpecialPksJourneys(journeys:Journey[],signal:AbortSignal) {
  const boards = new Map<string,Promise<Set<string>>>();
  let uncertain = false;
  async function allows(leg:JourneyLeg) {
    if (leg.provider !== 'pks') return true;
    const date = warsawDateIso(0,new Date(leg.departure));
    if (!serviceDay(date).label) return true;
    const points = leg.from.pksStopPoints?.length ? leg.from.pksStopPoints : [leg.from];
    if (points.length !== 1 || !points[0].areaId || !points[0].code) {
      uncertain = true;
      return true;
    }
    const areaId = points[0].areaId, code = points[0].code;
    const key = JSON.stringify([areaId,code,date]);
    if (!boards.has(key)) {
      if (boards.size >= 6) { uncertain = true; return true; }
      boards.set(key,withRequestDeadline(async () => {
        const table = await fetchPksTimetableClient(areaId,date);
        const rows = processTimetable(table,date,code);
        return new Set(rows.map(row => row.line_name+':'+Date.parse(row.timetable_time)));
      },signal,4000));
    }
    try {
      return (await boards.get(key)!).has(leg.line+':'+leg.departure);
    } catch {
      signal.throwIfAborted();
      uncertain = true;
      return true;
    }
  }
  const keep = await Promise.all(journeys.map(async journey=>(await Promise.all(journey.legs.map(allows))).every(Boolean)));
  return {journeys:journeys.filter((_,i)=>keep[i]),uncertain};
}
